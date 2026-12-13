/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment */
import { Injectable, Logger } from '@nestjs/common';
import {
  extractLines,
  isSpreadsheetFile,
  parseTabularFile,
  tableToText,
  type ParsedTable,
} from '@/common/tabular/tabular-parser';
import {
  looksLikeListing,
  parseListingPages,
  parseListingText,
  ugToDiscount,
  type ListingLine,
} from '@/common/listing/supplier-listing';
import { extractPdfPages, isPdfFile } from '@/common/pdf/pdf-pages';
import { createHash } from 'node:crypto';
import {
  ActivityAction,
  ActivityCategory,
  CatalogStatus,
  CatalogSourceType,
} from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { raise } from '@/common/errors/app-errors';
import { safeErrorMessage } from '@/common/errors/error.utils';
import { requireOrgId } from '@/common/helpers/org.helpers';
import {
  buildDateRangeFilter,
  buildPaginationParams,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import { NotificationService } from '@/modules/notification/notification.service';
import { ActivityService } from '@/modules/activity/activity.service';
import { UploadsService } from '@/modules/uploads/uploads.service';
import { OcrClientService } from './ocr-client.service';
import { VisionReaderService } from './vision-reader.service';
import { AiClientService, type ExtractedProduct } from './ai-client.service';
import type { OcrWebhookPayload } from './ocr-client.service';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { CreateCatalogDto } from './dto/create-catalog.dto';
import type { ListCatalogQueryDto } from './dto/list-catalog-query.dto';
import type { ListCatalogProductsQueryDto } from './dto/list-catalog-products-query.dto';
import type { ConfirmCatalogDto } from './dto/confirm-catalog.dto';
import type { UpdateCatalogProductDto } from './dto/update-catalog-product.dto';
import type { AddCatalogProductDto } from './dto/add-catalog-product.dto';
import type { UpdateCatalogDto } from './dto/update-catalog.dto';
import type { MulterFile } from '@/modules/uploads/storage/storage.interface';
import type { PaginatedResult } from '@/common/types/paginated-response.type';
import type { CatalogResponseDto } from './dto/catalog-response.dto';
import type { CatalogProductResponseDto } from './dto/catalog-product-response.dto';
import type { NotificationEmailData } from '@/modules/email/templates';

const ALLOWED_SORT = new Set([
  'createdAt',
  'updatedAt',
  'status',
  'sourceType',
]);

const CATALOG_DATE_FIELDS = new Set(['createdAt', 'updatedAt']);

// ---- empty / low-content guards (reject before AI) ----
const MIN_CATALOG_TEXT_LENGTH = 50;
const MIN_CATALOG_WORDS = 3;
const MIN_OCR_TEXT_LENGTH = 30;
const MIN_FILE_BYTES = 1;

function getTextStats(text: string): { trimmed: string; words: string[] } {
  const trimmed = (text ?? '').trim();
  const words = trimmed.match(/\b[a-zA-Z]{3,}\b/g) ?? [];
  return { trimmed, words };
}

function isInsufficientTextContent(text: string): boolean {
  const { trimmed, words } = getTextStats(text);
  if (!trimmed) return true;
  if (trimmed.length < MIN_CATALOG_TEXT_LENGTH) return true;
  if (words.length < MIN_CATALOG_WORDS) return true;
  return false;
}

function isInsufficientOcrContent(text: string): boolean {
  const { trimmed, words } = getTextStats(text);
  if (!trimmed) return true;
  if (trimmed.length < MIN_OCR_TEXT_LENGTH) return true;
  if (words.length < MIN_CATALOG_WORDS) return true;
  return false;
}

/**
 * Turn a raw error (including timeouts and Prisma overflow) into a
 * user-visible, retry-actionable message stored on `catalog.errorMessage`.
 * Previously this was always the generic "AI extraction failed".
 */
function formatCatalogError(err: unknown, fallback: string): string {
  const raw = safeErrorMessage(err, fallback);
  const lower = raw.toLowerCase();
  if (
    lower.includes('numeric field overflow') ||
    lower.includes('value out of range') ||
    (lower.includes('decimal') && lower.includes('overflow'))
  ) {
    return 'One or more product prices exceeded the allowed range (max 99,999,999.99). The import was partially sanitized — please review prices and retry.';
  }
  if (
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('abort')
  ) {
    return raw; // already contains timeout + retry hint from AiClient/OcrClient
  }
  return raw;
}

@Injectable()
export class CatalogImportService {
  private readonly logger = new Logger(CatalogImportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ocrClient: OcrClientService,
    private readonly vision: VisionReaderService,
    private readonly aiClient: AiClientService,
    private readonly notifications: NotificationService,
    private readonly activities: ActivityService,
    private readonly uploadsService: UploadsService,
  ) {}

  async create(
    user: AuthenticatedUser,
    dto: CreateCatalogDto,
    files?: MulterFile[],
  ): Promise<CatalogResponseDto> {
    const pharmacyId = requireOrgId(user);

    // ---- early reject empty / low-content before hashing / persisting ----
    if (dto.sourceType === CatalogSourceType.FILE) {
      const firstFile = files?.[0];
      if (!firstFile?.buffer) raise('FILE_REQUIRED');
      if (firstFile.buffer.length < MIN_FILE_BYTES) raise('CATALOG_EMPTY_FILE');
      // Empty PDF/image wrappers still have bytes; deeper check is in processOcrResult (OCR text).
      // Reject obviously tiny files (e.g. 0-50 bytes) as insufficient as well
      if (firstFile.buffer.length < 50) {
        const textProbe = firstFile.buffer.toString('utf-8').trim();
        // If file decodes to near-empty text and is tiny, reject upfront
        if (!textProbe || isInsufficientTextContent(textProbe)) {
          // For binary PDFs/images textProbe will be garbage with length >50, so we only reject
          // when the decoded probe is itself insufficient and file is tiny (<50b)
          if (firstFile.buffer.length === 0 || textProbe.length < 20)
            raise('CATALOG_EMPTY_FILE');
        }
      }
    } else {
      const raw = dto.rawText ?? '';
      const { trimmed } = getTextStats(raw);
      if (!trimmed) raise('CATALOG_EMPTY_CONTENT');
      if (isInsufficientTextContent(raw)) raise('CATALOG_INSUFFICIENT_CONTENT');
    }

    const contentHash = this.computeContentHash(dto, files);

    const existing = await this.prisma.catalog.findFirst({
      where: {
        pharmacyId,
        contentHash,
        deletedAt: null,
        status: { not: CatalogStatus.FAILED },
      },
      select: { id: true, status: true },
    });
    if (existing) raise('CATALOG_DUPLICATE_HASH');

    const file = files?.[0];
    const fileName = files?.map((f) => f.originalname).join(', ') ?? null;
    const mimeType = file?.mimetype ?? null;
    let fileUrl: string | null = null;
    if (dto.sourceType === CatalogSourceType.FILE && file?.buffer) {
      try {
        const saved = await this.uploadsService.saveCatalogFile(file);
        fileUrl = saved.url;
      } catch (e) {
        this.logger.warn(
          `Failed to persist catalog file for ${dto.name}: ${e}`,
        );
      }
    }

    const supplierId = await this.resolveSupplier(pharmacyId, dto);

    const catalog = await this.prisma.catalog.create({
      data: {
        name: dto.name,
        sourceType: dto.sourceType,
        fileName,
        fileUrl,
        mimeType,
        rawText: dto.rawText ?? null,
        contentHash,
        status: CatalogStatus.PENDING,
        pharmacyId,
        createdById: user.id,
        externalSupplierId: supplierId,
      },
    });

    const pdfListing =
      dto.sourceType === CatalogSourceType.FILE
        ? await this.readPdfListing(files ?? [])
        : null;

    if (dto.sourceType === CatalogSourceType.TEXT) {
      this.processTextCatalog(catalog.id, dto.rawText ?? '').catch((err) =>
        this.logger.error(
          `Background text processing failed for catalog ${catalog.id}`,
          err,
        ),
      );
    } else if (
      files?.[0]?.buffer &&
      isSpreadsheetFile(files[0].originalname, files[0].mimetype)
    ) {
      // Spreadsheets never need OCR: map known columns directly, or hand the
      // rows to the AI as text when the header isn't recognisable.
      this.processSpreadsheetCatalog(catalog.id, files[0]).catch((err) =>
        this.logger.error(
          `Background spreadsheet processing failed for catalog ${catalog.id}`,
          err,
        ),
      );
    } else if (pdfListing) {
      // A PDF with real text (most wholesaler stock lists): read directly.
      this.processTextCatalog(catalog.id, '', pdfListing).catch((err) =>
        this.logger.error(
          `Background PDF processing failed for catalog ${catalog.id}`,
          err,
        ),
      );
    } else if (
      this.vision.isConfigured() &&
      files?.length &&
      files.every((f) => VisionReaderService.supports(f))
    ) {
      // Screenshots, photos and scanned PDFs: read by the vision model.
      this.processVisionCatalog(catalog.id, files).catch((err) =>
        this.logger.error(
          `Background picture processing failed for catalog ${catalog.id}`,
          err,
        ),
      );
    } else {
      try {
        const firstFile = files?.[0];
        if (!firstFile?.buffer) raise('FILE_REQUIRED');

        const ocrResponse = await this.ocrClient.submitAsync(
          firstFile.buffer.toString('base64'),
          firstFile.originalname ?? 'catalog',
          firstFile.mimetype ?? 'application/octet-stream',
        );

        await this.prisma.catalog.update({
          where: { id: catalog.id },
          data: {
            status: CatalogStatus.OCR_PROCESSING,
            ocrRequestId: ocrResponse.requestId,
            queuedAt: new Date(),
          },
        });
      } catch (err) {
        this.logger.error(
          `OCR submission failed for catalog ${catalog.id}`,
          err,
        );
        const msg = formatCatalogError(err, 'OCR submission failed');
        await this.prisma.catalog.update({
          where: { id: catalog.id },
          data: {
            status: CatalogStatus.FAILED,
            processedAt: new Date(),
            errorMessage: msg,
          },
        });
        await this.activities.record({
          category: ActivityCategory.CATALOG,
          action: ActivityAction.FAILED,
          title: `Catalog import failed: ${catalog.name}`,
          message: msg,
          organizationId: pharmacyId,
          actor: user,
          data: { catalogId: catalog.id, catalogName: catalog.name },
          entityType: 'catalog',
          entityId: catalog.id,
        });
        return this.findById(pharmacyId, catalog.id);
      }
    }

    await this.activities.record({
      category: ActivityCategory.CATALOG,
      action: ActivityAction.IMPORTED,
      title: `Catalog imported: ${catalog.name}`,
      message: `${catalog.name} was imported and is being processed`,
      organizationId: pharmacyId,
      actor: user,
      data: { catalogId: catalog.id, catalogName: catalog.name },
      entityType: 'catalog',
      entityId: catalog.id,
    });

    return this.findById(pharmacyId, catalog.id);
  }

  /**
   * Pasted WhatsApp-style listings ("Zostine 20…….90%") are read without AI.
   * Returns null for anything else, which then goes to the AI extractor.
   */
  private readListingText(
    catalogId: string,
    rawText: string,
  ): ExtractedProduct[] | null {
    const result = parseListingText(rawText);
    if (!looksLikeListing(rawText, result)) return null;
    this.logger.log(
      `Text catalog ${catalogId}: ${result.lines.length} listing lines read directly (${result.skipped.length} skipped)`,
    );
    return result.lines.map(listingLineToProduct);
  }

  /**
   * PDFs that carry real text and a recognisable table (PRODUIT / PPA / RM% /
   * Exp. / UG…) — read without OCR or AI. Null when the PDF is a scan or has
   * no such table.
   */
  private async readPdfListing(
    files: MulterFile[],
  ): Promise<ExtractedProduct[] | null> {
    const pdfs = files.filter(
      (f) => f.buffer?.length && isPdfFile(f.originalname, f.mimetype),
    );
    if (pdfs.length === 0 || pdfs.length !== files.length) return null;
    const products: ExtractedProduct[] = [];
    for (const file of pdfs) {
      const pdf = await extractPdfPages(file.buffer).catch(() => null);
      if (!pdf || pdf.charCount < 40) return null;
      const { lines } = parseListingPages(pdf.pages);
      if (lines.length === 0) return null;
      products.push(...lines.map(listingLineToProduct));
    }
    this.logger.log(
      `PDF catalog: ${products.length} lines read from the text layer (no OCR/AI)`,
    );
    return products;
  }

  /** What can be imported on this installation, so the UI can say so up front. */
  capabilities() {
    const pictures =
      this.vision.isConfigured() || this.ocrClient.isConfigured();
    return {
      pastedText: true,
      spreadsheets: true,
      // PDFs exported by software carry real text and need no AI.
      textPdf: true,
      pictures,
      scannedPdf: pictures,
    };
  }

  /** Pictures / scans → products via the vision reader, then the usual review. */
  private async processVisionCatalog(
    catalogId: string,
    files: MulterFile[],
  ): Promise<void> {
    await this.prisma.catalog.update({
      where: { id: catalogId },
      data: { status: CatalogStatus.CLASSIFYING },
    });
    let products: ExtractedProduct[];
    try {
      products = await this.vision.readListings(files);
    } catch (err) {
      const msg = formatCatalogError(err, 'The pictures could not be read');
      this.logger.error(`Vision catalog ${catalogId} failed: ${msg}`);
      const catalog = await this.prisma.catalog.update({
        where: { id: catalogId },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: msg,
        },
        select: { pharmacyId: true, name: true },
      });
      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.FAILED,
        title: `Catalog import failed: ${catalog.name}`,
        message: msg,
        organizationId: catalog.pharmacyId,
        data: { catalogId, catalogName: catalog.name },
        entityType: 'catalog',
        entityId: catalogId,
      });
      return;
    }
    // The same product can appear on two screenshots: keep the last reading.
    const byName = new Map<string, ExtractedProduct>();
    for (const p of products) byName.set(p.productName.toLowerCase(), p);
    await this.processTextCatalog(catalogId, '', [...byName.values()]);
  }

  private async processSpreadsheetCatalog(
    catalogId: string,
    file: MulterFile,
  ): Promise<void> {
    let table: ParsedTable;
    try {
      table = parseTabularFile(file.buffer, file.originalname);
    } catch (err) {
      this.logger.warn(
        `Unreadable spreadsheet for catalog ${catalogId}: ${err}`,
      );
      await this.processTextCatalog(catalogId, '');
      return;
    }
    const lines = extractLines(table);
    if (lines.length === 0) {
      await this.processTextCatalog(catalogId, tableToText(table));
      return;
    }
    const products: ExtractedProduct[] = lines.map((l) => ({
      productName: l.name,
      description: l.code ? `Code: ${l.code}` : null,
      unitPrice:
        l.price ??
        (l.total != null && l.quantity ? l.total / l.quantity : null),
      currency: l.currency,
      discountPercent: l.discountPercent,
      quantity: l.quantity,
      promoQuantity: null,
      freeQuantity: null,
      // A "UG" column in a wholesaler price list is a percentage.
      ugPercent: l.freeUnits,
      manufacturer: l.manufacturer,
      expiryDate: l.expiryDate,
    }));
    this.logger.log(
      `Spreadsheet catalog ${catalogId}: ${products.length} rows mapped directly (no OCR/AI)`,
    );
    await this.processTextCatalog(catalogId, '', products);
  }

  /** Currency to assume when a document doesn't state one. */
  private async orgCurrency(organizationId: string): Promise<string> {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { currency: true },
    });
    return org?.currency ?? 'USD';
  }

  private async processTextCatalog(
    catalogId: string,
    rawText: string,
    /** Products already extracted deterministically (spreadsheet import) — skips AI. */
    preExtracted?: ExtractedProduct[],
  ): Promise<void> {
    await this.prisma.catalog.update({
      where: { id: catalogId },
      data: { status: CatalogStatus.CLASSIFYING },
    });

    // ---- reject empty / very low content before calling AI ----
    if (!preExtracted && isInsufficientTextContent(rawText)) {
      const errMsg = !getTextStats(rawText).trimmed
        ? 'The provided catalog content is empty. Please provide text with product information.'
        : 'The provided catalog content is too short or does not contain enough readable product information. Please provide a catalog with at least a few product entries.';
      this.logger.warn(
        `Rejecting text catalog ${catalogId}: insufficient content (len=${getTextStats(rawText).trimmed.length})`,
      );
      await this.prisma.catalog.update({
        where: { id: catalogId },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: errMsg,
        },
      });
      const cat = await this.prisma.catalog.findUnique({
        where: { id: catalogId },
        select: { pharmacyId: true, name: true },
      });
      if (cat) {
        await this.notifications.notifyCatalogFailed(cat.pharmacyId, {
          rfqTitle: cat.name,
          rfqNumber: errMsg,
        });
        await this.activities.record({
          category: ActivityCategory.CATALOG,
          action: ActivityAction.FAILED,
          title: `Catalog import failed: ${cat.name}`,
          message: errMsg,
          organizationId: cat.pharmacyId,
          data: { catalogId, catalogName: cat.name },
          entityType: 'catalog',
          entityId: catalogId,
        });
      }
      return;
    }

    try {
      const products =
        preExtracted ??
        this.readListingText(catalogId, rawText) ??
        (await this.aiClient.extractProductsFromText(rawText));

      const catalog = await this.prisma.catalog.findUniqueOrThrow({
        where: { id: catalogId },
        select: {
          id: true,
          name: true,
          pharmacyId: true,
          externalSupplierId: true,
        },
      });

      if (products.length === 0) {
        this.logger.warn(
          `No valid products extracted for text catalog ${catalogId}`,
        );
        await this.prisma.catalog.update({
          where: { id: catalogId },
          data: {
            status: CatalogStatus.FAILED,
            processedAt: new Date(),
            errorMessage:
              'No valid products could be extracted from the provided text',
          },
        });
        const failNotifData: NotificationEmailData = {
          rfqTitle: catalog.name,
          rfqNumber: 'No valid products extracted',
        };
        await this.notifications.notifyCatalogFailed(
          catalog.pharmacyId,
          failNotifData,
        );
        await this.activities.record({
          category: ActivityCategory.CATALOG,
          action: ActivityAction.FAILED,
          title: `Catalog import failed: ${catalog.name}`,
          message:
            'No valid products could be extracted from the provided text',
          organizationId: catalog.pharmacyId,
          data: { catalogId, catalogName: catalog.name },
          entityType: 'catalog',
          entityId: catalogId,
        });
        return;
      }

      const fallbackCurrency = await this.orgCurrency(catalog.pharmacyId);
      await this.prisma.catalogProduct.createMany({
        data: products.map((p) => ({
          catalogId: catalog.id,
          productName: p.productName,
          description: (p as any).description ?? null,
          unitPrice: p.unitPrice,
          currency: p.currency ?? fallbackCurrency,
          discountPercent: effectiveDiscount(p),
          quantity: p.quantity,
          promoQuantity: p.promoQuantity,
          freeQuantity: p.freeQuantity,
          ugPercent: p.ugPercent ?? null,
          manufacturer: p.manufacturer,
          expiryDate: p.expiryDate ? new Date(p.expiryDate) : null,
        })),
        skipDuplicates: true,
      });

      await this.prisma.catalog.update({
        where: { id: catalog.id },
        data: {
          status: CatalogStatus.REVIEW_REQUIRED,
          processedAt: new Date(),
        },
      });

      const supplier = catalog.externalSupplierId
        ? await this.prisma.externalSupplier.findUnique({
            where: { id: catalog.externalSupplierId },
            select: { name: true },
          })
        : null;

      const notifData: NotificationEmailData = {
        rfqTitle: catalog.name,
        actorOrgName: supplier?.name ?? undefined,
        itemCount: products.length,
      };
      await this.notifications.notifyCatalogProcessed(
        catalog.pharmacyId,
        notifData,
      );

      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.PROCESSED,
        title: `Catalog processed: ${catalog.name}`,
        message: `${products.length} product(s) extracted from ${catalog.name}`,
        organizationId: catalog.pharmacyId,
        data: {
          catalogId,
          catalogName: catalog.name,
          productCount: products.length,
        },
        entityType: 'catalog',
        entityId: catalogId,
      });

      this.logger.log(
        `Text catalog ${catalog.id} processed: ${products.length} products extracted`,
      );
    } catch (err) {
      this.logger.error(
        `AI extraction failed for text catalog ${catalogId}`,
        err,
      );
      const msg = formatCatalogError(err, 'AI extraction failed');
      await this.prisma.catalog.update({
        where: { id: catalogId },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: msg,
        },
      });
      const failNotifData: NotificationEmailData = {
        rfqTitle: 'Unknown',
        rfqNumber: msg,
      };

      const cat = await this.prisma.catalog.findUnique({
        where: { id: catalogId },
        select: { pharmacyId: true, name: true },
      });
      if (cat) {
        failNotifData.rfqTitle = cat.name;
        await this.notifications.notifyCatalogFailed(
          cat.pharmacyId,
          failNotifData,
        );
        await this.activities.record({
          category: ActivityCategory.CATALOG,
          action: ActivityAction.FAILED,
          title: `Catalog import failed: ${cat.name}`,
          message: msg,
          organizationId: cat.pharmacyId,
          data: { catalogId: catalogId, catalogName: cat.name },
          entityType: 'catalog',
          entityId: catalogId,
        });
      }
    }
  }

  async list(
    user: AuthenticatedUser,
    query: ListCatalogQueryDto,
  ): Promise<PaginatedResult<CatalogResponseDto>> {
    const pharmacyId = requireOrgId(user);
    const { skip, take, orderBy } = buildPaginationParams(query, ALLOWED_SORT);

    const where: Record<string, unknown> = {
      pharmacyId,
      deletedAt: null,
      ...(buildDateRangeFilter(
        query.dateFrom,
        query.dateTo,
        resolveDateField(query.dateField, CATALOG_DATE_FIELDS),
      ) ?? {}),
    };
    if (query.status) where.status = query.status;
    if (query.externalSupplierId)
      where.externalSupplierId = query.externalSupplierId;
    if (query.search) {
      (where as any).OR = [
        { fileName: { contains: query.search, mode: 'insensitive' } },
        { supplierName: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.catalog.findMany({
        where: where as never,
        orderBy,
        skip,
        take,
        include: {
          externalSupplier: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              city: true,
              country: true,
            },
          },
          _count: {
            select: {
              products: { where: { deletedAt: null } },
            },
          },
        },
      }),
      this.prisma.catalog.count({ where: where as never }),
    ]);

    return toPaginatedResult(
      rows.map((r) => this.toDto(r)),
      total,
      skip / take + 1,
      take,
    );
  }

  async getById(
    user: AuthenticatedUser,
    id: string,
  ): Promise<CatalogResponseDto> {
    const pharmacyId = requireOrgId(user);
    return this.findById(pharmacyId, id);
  }

  async confirm(
    user: AuthenticatedUser,
    id: string,
    _dto: ConfirmCatalogDto,
  ): Promise<CatalogResponseDto> {
    const pharmacyId = requireOrgId(user);

    const catalog = await this.prisma.catalog.findFirst({
      where: { id, pharmacyId, deletedAt: null },
    });
    if (!catalog) raise('CATALOG_IMPORT_NOT_FOUND');
    if (catalog.status === CatalogStatus.COMPLETED)
      raise('CATALOG_ALREADY_CONFIRMED');
    if (catalog.status !== CatalogStatus.REVIEW_REQUIRED)
      raise('CATALOG_NOT_REVIEWABLE');

    await this.prisma.catalog.update({
      where: { id },
      data: {
        status: CatalogStatus.COMPLETED,
        confirmedById: user.id,
        confirmedAt: new Date(),
      },
    });

    const notifData: NotificationEmailData = {
      rfqTitle: catalog.name,
      actorOrgName: catalog.supplierName ?? undefined,
    };
    await this.notifications.notifyCatalogConfirmed(pharmacyId, notifData);

    await this.activities.record({
      category: ActivityCategory.CATALOG,
      action: ActivityAction.CONFIRMED,
      title: `Catalog confirmed: ${catalog.name}`,
      message: `${catalog.name} was confirmed and is now active`,
      organizationId: pharmacyId,
      actor: user,
      data: { catalogId: id, catalogName: catalog.name },
      entityType: 'catalog',
      entityId: id,
    });

    return this.findById(pharmacyId, id);
  }

  async update(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateCatalogDto,
  ): Promise<CatalogResponseDto> {
    const pharmacyId = requireOrgId(user);

    const catalog = await this.prisma.catalog.findFirst({
      where: { id, pharmacyId, deletedAt: null },
    });
    if (!catalog) raise('CATALOG_IMPORT_NOT_FOUND');

    await this.prisma.catalog.update({
      where: { id },
      data: {
        ...(dto.supplierName !== undefined && {
          supplierName: dto.supplierName,
        }),
        ...(dto.supplierEmail !== undefined && {
          supplierEmail: dto.supplierEmail,
        }),
        ...(dto.supplierPhone !== undefined && {
          supplierPhone: dto.supplierPhone,
        }),
      },
    });

    return this.findById(pharmacyId, id);
  }

  async updateProduct(
    user: AuthenticatedUser,
    catalogId: string,
    productId: string,
    dto: UpdateCatalogProductDto,
  ): Promise<CatalogProductResponseDto> {
    const pharmacyId = requireOrgId(user);
    await this.assertCatalogEditable(pharmacyId, catalogId);

    const product = await this.prisma.catalogProduct.findFirst({
      where: { id: productId, catalogId, deletedAt: null },
    });
    if (!product) raise('CATALOG_PRODUCT_NOT_FOUND');

    // Optional catalog move — searchable dropdown like supplier side
    let targetCatalogId = catalogId;
    if ((dto as any).catalogId !== undefined) {
      const newCatalogId = (dto as any).catalogId as string | null;
      if (newCatalogId) {
        // Validate target catalog belongs to same pharmacy
        const target = await this.prisma.catalog.findFirst({
          where: { id: newCatalogId, pharmacyId, deletedAt: null },
          select: { id: true, status: true },
        });
        if (!target) raise('CATALOG_IMPORT_NOT_FOUND');
        // Don't allow moving into a non-editable catalog (same guard as add)
        if (
          target.status === CatalogStatus.PENDING ||
          target.status === CatalogStatus.PROCESSING ||
          target.status === CatalogStatus.OCR_PROCESSING ||
          target.status === CatalogStatus.CLASSIFYING ||
          target.status === CatalogStatus.FAILED
        ) {
          raise('CATALOG_NOT_REVIEWABLE');
        }
        targetCatalogId = target.id;
      } else {
        raise('CATALOG_IMPORT_NOT_FOUND');
      }
    }

    // Enforce unique productName within target catalog if name is changing or catalog is moving
    if (dto.productName !== undefined || targetCatalogId !== catalogId) {
      const nameToCheck = dto.productName ?? product.productName;
      const dup = await this.prisma.catalogProduct.findFirst({
        where: {
          catalogId: targetCatalogId,
          productName: nameToCheck,
          deletedAt: null,
          id: { not: productId },
        },
        select: { id: true },
      });
      if (dup) raise('DUPLICATE_RECORD');
    }

    const updated = await this.prisma.catalogProduct.update({
      where: { id: productId },
      data: {
        ...(targetCatalogId !== catalogId && { catalogId: targetCatalogId }),
        ...(dto.productName !== undefined && { productName: dto.productName }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...((dto as any).imageUrl !== undefined && {
          imageUrl: (dto as any).imageUrl,
        }),
        ...(dto.unitPrice !== undefined && { unitPrice: dto.unitPrice }),
        ...(dto.currency !== undefined && { currency: dto.currency }),
        ...(dto.discountPercent !== undefined && {
          discountPercent: dto.discountPercent,
        }),
        ...(dto.quantity !== undefined && { quantity: dto.quantity }),
        ...(dto.promoQuantity !== undefined && {
          promoQuantity: dto.promoQuantity,
        }),
        ...(dto.freeQuantity !== undefined && {
          freeQuantity: dto.freeQuantity,
        }),
        ...(dto.ugPercent !== undefined && {
          ugPercent: dto.ugPercent,
          // A UG rate implies its discount unless one is given explicitly.
          ...(dto.discountPercent === undefined && {
            discountPercent: ugToDiscount(dto.ugPercent),
          }),
        }),
        ...(dto.manufacturer !== undefined && {
          manufacturer: dto.manufacturer,
        }),
        ...(dto.expiryDate !== undefined && {
          expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        }),
      },
    });

    return this.toProductDto(updated);
  }

  async addProduct(
    user: AuthenticatedUser,
    catalogId: string,
    dto: AddCatalogProductDto,
  ): Promise<CatalogProductResponseDto> {
    const pharmacyId = requireOrgId(user);
    await this.assertCatalogEditable(pharmacyId, catalogId);

    const product = await this.prisma.catalogProduct.create({
      data: {
        catalogId,
        productName: dto.productName,
        description: dto.description ?? null,
        imageUrl: (dto as any).imageUrl ?? null,
        unitPrice: dto.unitPrice ?? null,
        currency: dto.currency ?? null,
        discountPercent: effectiveDiscount(dto),
        quantity: dto.quantity ?? null,
        promoQuantity: dto.promoQuantity ?? null,
        freeQuantity: dto.freeQuantity ?? null,
        ugPercent: dto.ugPercent ?? null,
        manufacturer: dto.manufacturer ?? null,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
      },
    });

    return this.toProductDto(product);
  }

  async getProducts(
    user: AuthenticatedUser,
    catalogId: string,
    query: ListCatalogProductsQueryDto,
  ): Promise<PaginatedResult<CatalogProductResponseDto>> {
    const pharmacyId = requireOrgId(user);
    const { skip, take, orderBy } = buildPaginationParams(
      query,
      new Set([
        'productName',
        'unitPrice',
        'currency',
        'createdAt',
        'updatedAt',
      ]),
    );

    const where: Record<string, unknown> = {
      catalogId,
      deletedAt: null,
      catalog: { pharmacyId, deletedAt: null },
    };
    if (query.search) {
      const term = query.search.trim();
      if (term) {
        (where as any).OR = [
          { productName: { contains: term, mode: 'insensitive' } },
          { manufacturer: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
        ];
      }
    }

    const [rows, total] = await Promise.all([
      this.prisma.catalogProduct.findMany({
        where: where as never,
        orderBy,
        skip,
        take,
      }),
      this.prisma.catalogProduct.count({ where: where as never }),
    ]);

    return toPaginatedResult(
      rows.map((p) => this.toProductDto(p)),
      total,
      skip / take + 1,
      take,
    );
  }

  async listExternalSupplierProducts(
    user: AuthenticatedUser,
    externalSupplierId: string,
    query: ListCatalogProductsQueryDto,
  ): Promise<PaginatedResult<CatalogProductResponseDto>> {
    const pharmacyId = requireOrgId(user);
    // Verify external supplier belongs to pharmacy
    const supplier = await this.prisma.externalSupplier.findFirst({
      where: { id: externalSupplierId, pharmacyId, deletedAt: null },
      select: { id: true },
    });
    if (!supplier) raise('SUPPLIER_NOT_FOUND');

    const { skip, take, orderBy } = buildPaginationParams(
      query,
      new Set([
        'productName',
        'unitPrice',
        'currency',
        'createdAt',
        'updatedAt',
      ]),
    );

    const where: Record<string, unknown> = {
      deletedAt: null,
      catalog: {
        pharmacyId,
        externalSupplierId,
        deletedAt: null,
        status: 'COMPLETED',
      },
    };
    if ((query as unknown as { search?: string }).search) {
      const term = (query as unknown as { search: string }).search.trim();
      if (term) {
        (where as any).OR = [
          { productName: { contains: term, mode: 'insensitive' } },
          { manufacturer: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
        ];
      }
    }

    const [rows, total] = await Promise.all([
      this.prisma.catalogProduct.findMany({
        where: where as never,
        orderBy,
        skip,
        take,
      }),
      this.prisma.catalogProduct.count({ where: where as never }),
    ]);

    return toPaginatedResult(
      rows.map((p) => this.toProductDto(p)),
      total,
      skip / take + 1,
      take,
    );
  }

  async remove(user: AuthenticatedUser, id: string): Promise<void> {
    const pharmacyId = requireOrgId(user);

    const catalog = await this.prisma.catalog.findFirst({
      where: { id, pharmacyId, deletedAt: null },
    });
    if (!catalog) raise('CATALOG_IMPORT_NOT_FOUND');

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.catalogProduct.updateMany({
        where: { catalogId: id, deletedAt: null },
        data: { deletedAt: now, deletedBy: user.id },
      }),
      this.prisma.catalog.update({
        where: { id },
        data: { deletedAt: now, deletedBy: user.id },
      }),
    ]);
  }

  async removeProduct(
    user: AuthenticatedUser,
    catalogId: string,
    productId: string,
  ): Promise<void> {
    const pharmacyId = requireOrgId(user);
    await this.assertCatalogEditable(pharmacyId, catalogId);

    const product = await this.prisma.catalogProduct.findFirst({
      where: { id: productId, catalogId, deletedAt: null },
    });
    if (!product) raise('CATALOG_PRODUCT_NOT_FOUND');

    await this.prisma.catalogProduct.update({
      where: { id: productId },
      data: { deletedAt: new Date(), deletedBy: user.id },
    });
  }

  async processOcrFailure(
    ocrRequestId: string,
    errorMessage?: string,
  ): Promise<void> {
    const catalog = await this.prisma.catalog.findUnique({
      where: { ocrRequestId },
    });
    if (!catalog) {
      this.logger.warn(`No catalog found for ocrRequestId=${ocrRequestId}`);
      return;
    }
    if (catalog.status !== CatalogStatus.OCR_PROCESSING) return;

    this.logger.error(
      `OCR processing failed for catalog ${catalog.id}: ${errorMessage ?? 'Unknown error'}`,
    );

    await this.prisma.catalog.update({
      where: { id: catalog.id },
      data: {
        status: CatalogStatus.FAILED,
        processedAt: new Date(),
        errorMessage: errorMessage
          ? safeErrorMessage(errorMessage)
          : 'OCR processing failed',
      },
    });

    const notifData: NotificationEmailData = {
      rfqTitle: catalog.name,
      rfqNumber: errorMessage
        ? safeErrorMessage(errorMessage)
        : 'OCR processing failed',
    };
    await this.notifications.notifyCatalogFailed(catalog.pharmacyId, notifData);

    await this.activities.record({
      category: ActivityCategory.CATALOG,
      action: ActivityAction.FAILED,
      title: `Catalog import failed: ${catalog.name}`,
      message: errorMessage
        ? safeErrorMessage(errorMessage)
        : 'OCR processing failed',
      organizationId: catalog.pharmacyId,
      actorName: 'OCR',
      data: { catalogId: catalog.id, catalogName: catalog.name },
      entityType: 'catalog',
      entityId: catalog.id,
    });
  }

  async processOcrResult(
    ocrRequestId: string,
    ocrResult: NonNullable<OcrWebhookPayload['result']>,
  ): Promise<void> {
    const catalog = await this.prisma.catalog.findUnique({
      where: { ocrRequestId },
    });
    if (!catalog) {
      this.logger.warn(`No catalog found for ocrRequestId=${ocrRequestId}`);
      return;
    }
    if (catalog.status !== CatalogStatus.OCR_PROCESSING) return;

    this.logger.log(`Processing OCR result for catalog ${catalog.id}`);

    const ocrText = ocrResult.pages.map((p) => p.text).join('\n');

    // ---- reject empty / very low OCR content before calling AI ----
    if (isInsufficientOcrContent(ocrText)) {
      const errMsg = !getTextStats(ocrText).trimmed
        ? 'The uploaded file appears to be empty — no readable text was detected. Please upload a valid catalog file with product information.'
        : 'The uploaded file contains too little readable text to extract products. Please upload a clearer file with product details (at least a few product entries).';
      this.logger.warn(
        `Rejecting catalog ${catalog.id}: insufficient OCR content (len=${getTextStats(ocrText).trimmed.length})`,
      );
      await this.prisma.catalog.update({
        where: { id: catalog.id },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          ocrResultText: ocrText || null,
          errorMessage: errMsg,
        },
      });
      await this.notifications.notifyCatalogFailed(catalog.pharmacyId, {
        rfqTitle: catalog.name,
        rfqNumber: errMsg,
      });
      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.FAILED,
        title: `Catalog import failed: ${catalog.name}`,
        message: errMsg,
        organizationId: catalog.pharmacyId,
        actorName: 'OCR',
        data: { catalogId: catalog.id, catalogName: catalog.name },
        entityType: 'catalog',
        entityId: catalog.id,
      });
      return;
    }

    await this.prisma.catalog.update({
      where: { id: catalog.id },
      data: {
        status: CatalogStatus.CLASSIFYING,
        ocrResultText: ocrText,
      },
    });

    try {
      const fallbackCurrency = await this.orgCurrency(catalog.pharmacyId);
      const { totalProducts } = await this.aiClient.extractProductsPerPage(
        ocrResult,
        async (pageNumber, products) => {
          await this.prisma.catalogProduct.createMany({
            data: products.map((p) => ({
              catalogId: catalog.id,
              pageNumber,
              productName: p.productName,
              description: (p as any).description ?? null,
              unitPrice: p.unitPrice,
              currency: p.currency ?? fallbackCurrency,
              discountPercent: effectiveDiscount(p),
              quantity: p.quantity,
              promoQuantity: p.promoQuantity,
              freeQuantity: p.freeQuantity,
              ugPercent: p.ugPercent ?? null,
              manufacturer: p.manufacturer,
              expiryDate: p.expiryDate ? new Date(p.expiryDate) : null,
            })),
            skipDuplicates: true,
          });
        },
      );

      if (totalProducts === 0) {
        this.logger.warn(
          `No valid products extracted for catalog ${catalog.id}`,
        );
        await this.prisma.catalog.update({
          where: { id: catalog.id },
          data: {
            status: CatalogStatus.FAILED,
            processedAt: new Date(),
            errorMessage:
              'No valid products could be extracted from the provided files',
          },
        });
        const failNotifData: NotificationEmailData = {
          rfqTitle: catalog.name,
          rfqNumber: 'No valid products extracted',
        };
        await this.notifications.notifyCatalogFailed(
          catalog.pharmacyId,
          failNotifData,
        );
        await this.activities.record({
          category: ActivityCategory.CATALOG,
          action: ActivityAction.FAILED,
          title: `Catalog import failed: ${catalog.name}`,
          message:
            'No valid products could be extracted from the provided files',
          organizationId: catalog.pharmacyId,
          actorName: 'OCR',
          data: { catalogId: catalog.id, catalogName: catalog.name },
          entityType: 'catalog',
          entityId: catalog.id,
        });
        return;
      }

      await this.prisma.catalog.update({
        where: { id: catalog.id },
        data: {
          status: CatalogStatus.REVIEW_REQUIRED,
          processedAt: new Date(),
        },
      });

      const supplier = catalog.externalSupplierId
        ? await this.prisma.externalSupplier.findUnique({
            where: { id: catalog.externalSupplierId },
            select: { name: true },
          })
        : null;

      const notifData: NotificationEmailData = {
        rfqTitle: catalog.name,
        actorOrgName: supplier?.name ?? undefined,
        itemCount: totalProducts,
      };
      await this.notifications.notifyCatalogProcessed(
        catalog.pharmacyId,
        notifData,
      );

      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.PROCESSED,
        title: `Catalog processed: ${catalog.name}`,
        message: `${totalProducts} product(s) extracted from ${catalog.name}`,
        organizationId: catalog.pharmacyId,
        actorName: 'OCR',
        data: {
          catalogId: catalog.id,
          catalogName: catalog.name,
          productCount: totalProducts,
        },
        entityType: 'catalog',
        entityId: catalog.id,
      });

      this.logger.log(
        `Catalog ${catalog.id} processed: ${totalProducts} products extracted across ${ocrResult.pages.length} pages`,
      );
    } catch (err) {
      this.logger.error(`AI extraction failed for catalog ${catalog.id}`, err);
      const msg = formatCatalogError(err, 'AI extraction failed');
      await this.prisma.catalog.update({
        where: { id: catalog.id },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: msg,
        },
      });
      const failNotifData: NotificationEmailData = {
        rfqTitle: catalog.name,
        rfqNumber: msg,
      };
      await this.notifications.notifyCatalogFailed(
        catalog.pharmacyId,
        failNotifData,
      );
      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.FAILED,
        title: `Catalog import failed: ${catalog.name}`,
        message: msg,
        organizationId: catalog.pharmacyId,
        actorName: 'OCR',
        data: { catalogId: catalog.id, catalogName: catalog.name },
        entityType: 'catalog',
        entityId: catalog.id,
      });
    }
  }

  async retry(
    user: AuthenticatedUser,
    id: string,
  ): Promise<CatalogResponseDto> {
    const pharmacyId = requireOrgId(user);

    const catalog = await this.prisma.catalog.findFirst({
      where: { id, pharmacyId, deletedAt: null },
    });
    if (!catalog) raise('CATALOG_IMPORT_NOT_FOUND');
    if (catalog.status !== CatalogStatus.FAILED) raise('CATALOG_NOT_RETRYABLE');

    const isFileSource = catalog.sourceType === CatalogSourceType.FILE;
    const sourceText = isFileSource ? catalog.ocrResultText : catalog.rawText;

    if (!sourceText && isFileSource && catalog.fileUrl) {
      // The file was persisted but OCR never produced text (OCR submission
      // failure, OCR service error, or scheduler timeout). Re-read the stored
      // file and re-submit it to OCR so the retry can actually proceed.
      return this.resubmitFileForOcr(user, catalog);
    }

    if (!sourceText) raise('CATALOG_NO_SOURCE_TEXT');
    // ---- reject empty / very low content on retry before AI ----
    const isLow =
      catalog.sourceType === CatalogSourceType.TEXT
        ? isInsufficientTextContent(sourceText)
        : isInsufficientOcrContent(sourceText);
    if (isLow) {
      const errMsg = !getTextStats(sourceText).trimmed
        ? catalog.sourceType === CatalogSourceType.TEXT
          ? 'The catalog content is empty. Please provide text with product information.'
          : 'The uploaded file contains no readable text. Please re-upload a valid catalog file.'
        : 'The catalog content is too short or does not contain enough readable product information. Please provide a catalog with at least a few product entries.';
      await this.prisma.catalog.update({
        where: { id },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: errMsg,
        },
      });
      await this.notifications.notifyCatalogFailed(catalog.pharmacyId, {
        rfqTitle: catalog.name,
        rfqNumber: errMsg,
      });
      return this.findById(pharmacyId, id);
    }

    this.logger.log(
      `Retrying catalog ${catalog.id} (source: ${catalog.sourceType})`,
    );

    // Soft-delete any existing products from a partial previous attempt
    await this.prisma.catalogProduct.updateMany({
      where: { catalogId: id, deletedAt: null },
      data: { deletedAt: new Date(), deletedBy: user.id },
    });

    await this.prisma.catalog.update({
      where: { id },
      data: {
        status: CatalogStatus.CLASSIFYING,
        errorMessage: null,
        processedAt: null,
      },
    });

    try {
      const products = await this.aiClient.extractProductsFromText(sourceText);

      if (products.length === 0) {
        this.logger.warn(
          `No valid products extracted on retry for catalog ${id}`,
        );
        await this.prisma.catalog.update({
          where: { id },
          data: {
            status: CatalogStatus.FAILED,
            processedAt: new Date(),
            errorMessage:
              'No valid products could be extracted from the provided text',
          },
        });
        const failNotifData: NotificationEmailData = {
          rfqTitle: catalog.name,
          rfqNumber: 'No valid products extracted',
        };
        await this.notifications.notifyCatalogFailed(
          catalog.pharmacyId,
          failNotifData,
        );
        return this.findById(pharmacyId, id);
      }

      const fallbackCurrency = await this.orgCurrency(pharmacyId);
      await this.prisma.catalogProduct.createMany({
        data: products.map((p) => ({
          catalogId: id,
          productName: p.productName,
          description: (p as any).description ?? null,
          unitPrice: p.unitPrice,
          currency: p.currency ?? fallbackCurrency,
          discountPercent: effectiveDiscount(p),
          quantity: p.quantity,
          promoQuantity: p.promoQuantity,
          freeQuantity: p.freeQuantity,
          ugPercent: p.ugPercent ?? null,
          manufacturer: p.manufacturer,
          expiryDate: p.expiryDate ? new Date(p.expiryDate) : null,
        })),
        skipDuplicates: true,
      });

      await this.prisma.catalog.update({
        where: { id },
        data: {
          status: CatalogStatus.REVIEW_REQUIRED,
          processedAt: new Date(),
        },
      });

      const supplier = catalog.externalSupplierId
        ? await this.prisma.externalSupplier.findUnique({
            where: { id: catalog.externalSupplierId },
            select: { name: true },
          })
        : null;

      const notifData: NotificationEmailData = {
        rfqTitle: catalog.name,
        actorOrgName: supplier?.name ?? undefined,
        itemCount: products.length,
      };
      await this.notifications.notifyCatalogProcessed(
        catalog.pharmacyId,
        notifData,
      );

      this.logger.log(
        `Catalog ${id} retry succeeded: ${products.length} products extracted`,
      );
    } catch (err) {
      this.logger.error(`Retry AI extraction failed for catalog ${id}`, err);
      const msg = formatCatalogError(err, 'AI extraction failed');
      await this.prisma.catalog.update({
        where: { id },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: msg,
        },
      });
      const failNotifData: NotificationEmailData = {
        rfqTitle: catalog.name,
        rfqNumber: msg,
      };
      await this.notifications.notifyCatalogFailed(
        catalog.pharmacyId,
        failNotifData,
      );
    }

    return this.findById(pharmacyId, id);
  }

  private async resubmitFileForOcr(
    user: AuthenticatedUser,
    catalog: {
      id: string;
      name: string;
      pharmacyId: string;
      fileUrl: string | null;
      fileName: string | null;
      mimeType: string | null;
    },
  ): Promise<CatalogResponseDto> {
    if (!catalog.fileUrl) raise('CATALOG_NO_SOURCE_TEXT');
    const fileId = catalog.fileUrl.split('/').pop();
    if (!fileId) raise('CATALOG_NO_SOURCE_TEXT');

    let file: { data: Buffer; mime: string };
    try {
      file = await this.uploadsService.readCatalogFile(fileId);
    } catch (e) {
      this.logger.warn(`Stored file missing for catalog ${catalog.id}: ${e}`);
      raise('CATALOG_NO_SOURCE_TEXT');
    }

    try {
      const ocrResponse = await this.ocrClient.submitAsync(
        file.data.toString('base64'),
        catalog.fileName ?? 'catalog',
        catalog.mimeType ?? file.mime,
      );
      await this.prisma.catalog.update({
        where: { id: catalog.id },
        data: {
          status: CatalogStatus.OCR_PROCESSING,
          ocrRequestId: ocrResponse.requestId,
          queuedAt: new Date(),
          errorMessage: null,
          processedAt: null,
        },
      });
      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.IMPORTED,
        title: `Catalog retried: ${catalog.name}`,
        message: `${catalog.name} was retried and is being re-processed`,
        organizationId: catalog.pharmacyId,
        actor: user,
        data: { catalogId: catalog.id, catalogName: catalog.name },
        entityType: 'catalog',
        entityId: catalog.id,
      });
      return this.findById(catalog.pharmacyId, catalog.id);
    } catch (err) {
      this.logger.error(
        `OCR resubmission failed for catalog ${catalog.id}`,
        err,
      );
      const msg = formatCatalogError(err, 'OCR submission failed');
      await this.prisma.catalog.update({
        where: { id: catalog.id },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: msg,
        },
      });
      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.FAILED,
        title: `Catalog import failed: ${catalog.name}`,
        message: msg,
        organizationId: catalog.pharmacyId,
        actor: user,
        data: { catalogId: catalog.id, catalogName: catalog.name },
        entityType: 'catalog',
        entityId: catalog.id,
      });
      return this.findById(catalog.pharmacyId, catalog.id);
    }
  }

  private async findById(
    pharmacyId: string,
    id: string,
  ): Promise<CatalogResponseDto> {
    const catalog = await this.prisma.catalog.findFirst({
      where: { id, pharmacyId, deletedAt: null },
      include: {
        externalSupplier: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            city: true,
            country: true,
          },
        },
        products: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' as const },
        },
      },
    });
    if (!catalog) raise('CATALOG_IMPORT_NOT_FOUND');

    return {
      ...this.toDto(catalog),
      products: catalog.products.map((p) => this.toProductDto(p)),
    };
  }

  private async assertCatalogEditable(
    pharmacyId: string,
    catalogId: string,
  ): Promise<void> {
    const catalog = await this.prisma.catalog.findFirst({
      where: { id: catalogId, pharmacyId, deletedAt: null },
      select: { id: true, status: true },
    });
    if (!catalog) raise('CATALOG_IMPORT_NOT_FOUND');
    if (
      catalog.status === CatalogStatus.PENDING ||
      catalog.status === CatalogStatus.PROCESSING ||
      catalog.status === CatalogStatus.OCR_PROCESSING ||
      catalog.status === CatalogStatus.CLASSIFYING ||
      catalog.status === CatalogStatus.FAILED
    ) {
      raise('CATALOG_NOT_REVIEWABLE');
    }
  }

  private async resolveSupplier(
    pharmacyId: string,
    dto: CreateCatalogDto,
  ): Promise<string> {
    const existing = await this.prisma.externalSupplier.findFirst({
      where: { id: dto.externalSupplierId, pharmacyId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) raise('SUPPLIER_NOT_FOUND');
    return existing.id;
  }

  private computeContentHash(
    dto: CreateCatalogDto,
    files?: MulterFile[],
  ): string {
    const hash = createHash('sha256');
    if (dto.sourceType === CatalogSourceType.FILE) {
      for (const f of files ?? []) {
        hash.update(f.buffer);
      }
    } else {
      hash.update(Buffer.from(dto.rawText ?? '', 'utf-8'));
    }
    return hash.digest('hex');
  }

  private toDto(catalog: {
    id: string;
    name: string;
    sourceType: CatalogSourceType;
    fileName: string | null;
    fileUrl: string | null;
    mimeType: string | null;
    rawText: string | null;
    ocrResultText: string | null;
    status: CatalogStatus;
    errorMessage: string | null;
    externalSupplierId: string | null;
    confirmedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    externalSupplier?: {
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
      city: string | null;
      country: string | null;
    } | null;
    products?: unknown[];
    _count?: { products: number };
  }): CatalogResponseDto {
    return {
      id: catalog.id,
      name: catalog.name,
      sourceType: catalog.sourceType,
      fileName: catalog.fileName,
      fileUrl: catalog.fileUrl,
      mimeType: catalog.mimeType,
      rawText: catalog.rawText,
      ocrResultText: catalog.ocrResultText,
      status: catalog.status,
      errorMessage: catalog.errorMessage,
      externalSupplierId: catalog.externalSupplierId,
      externalSupplierName: catalog.externalSupplier?.name ?? null,
      externalSupplierEmail: catalog.externalSupplier?.email ?? null,
      externalSupplierPhone: catalog.externalSupplier?.phone ?? null,
      externalSupplierCity: catalog.externalSupplier?.city ?? null,
      externalSupplierCountry: catalog.externalSupplier?.country ?? null,
      confirmedAt: catalog.confirmedAt,
      createdAt: catalog.createdAt,
      updatedAt: catalog.updatedAt,
      _count: catalog._count,
    };
  }

  private toProductDto(product: {
    id: string;
    catalogId: string;
    productName: string;
    description?: string | null;
    imageUrl?: string | null;
    unitPrice: number | null | { toString(): string };
    currency: string | null;
    discountPercent: number | null | { toString(): string };
    quantity: number | null;
    promoQuantity: number | null;
    freeQuantity: number | null;
    ugPercent?: number | null | { toString(): string };
    manufacturer: string | null;
    expiryDate: Date | null;
    pageNumber: number | null;
    createdAt: Date;
    updatedAt: Date;
  }): CatalogProductResponseDto {
    return {
      id: product.id,
      catalogId: product.catalogId,
      productName: product.productName,
      description: (product as any).description ?? null,
      imageUrl: (product as any).imageUrl ?? null,
      unitPrice: product.unitPrice != null ? Number(product.unitPrice) : null,
      currency: product.currency,
      discountPercent:
        product.discountPercent != null
          ? Number(product.discountPercent)
          : null,
      quantity: product.quantity,
      promoQuantity: product.promoQuantity,
      freeQuantity: product.freeQuantity,
      ugPercent: product.ugPercent != null ? Number(product.ugPercent) : null,
      manufacturer: product.manufacturer,
      expiryDate: product.expiryDate,
      pageNumber: product.pageNumber ?? null,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    };
  }
}

/** The discount to store: the stated one, else the equivalent of the UG. */
function effectiveDiscount(p: {
  discountPercent?: number | null;
  ugPercent?: number | null;
}): number | null {
  if (p.discountPercent != null) return p.discountPercent;
  return p.ugPercent != null ? ugToDiscount(p.ugPercent) : null;
}

function listingLineToProduct(line: ListingLine): ExtractedProduct {
  return {
    productName: line.name.slice(0, 500),
    description: line.note,
    unitPrice: line.price,
    currency: null,
    discountPercent: line.discountPercent,
    quantity: null,
    promoQuantity: null,
    freeQuantity: null,
    ugPercent: line.ugPercent,
    manufacturer: null,
    expiryDate: line.expiryDate,
  };
}
