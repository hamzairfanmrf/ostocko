/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { Injectable, Logger } from '@nestjs/common';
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
import { BillingEntitlementsService } from '@/modules/billing/billing-entitlements.service';
import { FEATURE_KEYS } from '@/modules/billing/billing.constants';
import { UploadsService } from '@/modules/uploads/uploads.service';
import { OcrClientService } from '@/modules/catalog-import/ocr-client.service';
import { AiClientService } from '@/modules/catalog-import/ai-client.service';
import type { OcrWebhookPayload } from '@/modules/catalog-import/ocr-client.service';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { CreateSupplierCatalogDto } from './dto/create-supplier-catalog.dto';
import type { ListSupplierCatalogQueryDto } from './dto/list-supplier-catalog-query.dto';
import type { ListSupplierCatalogProductsQueryDto } from './dto/list-supplier-catalog-products-query.dto';
import type { ConfirmSupplierCatalogDto } from './dto/confirm-supplier-catalog.dto';
import type { UpdateSupplierCatalogDto } from './dto/update-supplier-catalog.dto';
import type { UpdateSupplierCatalogProductDto } from './dto/update-supplier-catalog-product.dto';
import type { AddSupplierCatalogProductDto } from './dto/add-supplier-catalog-product.dto';
import type { MulterFile } from '@/modules/uploads/storage/storage.interface';
import type { PaginatedResult } from '@/common/types/paginated-response.type';
import type { SupplierCatalogResponseDto } from './dto/supplier-catalog-response.dto';
import type { SupplierProductResponseDto } from '@/modules/supplier-products/dto/supplier-product-response.dto';
const ALLOWED_SORT = new Set([
  'createdAt',
  'updatedAt',
  'status',
  'sourceType',
  'name',
]);
const CATALOG_DATE_FIELDS = new Set(['createdAt', 'updatedAt']);

// ---- empty / low-content guards (mirror pharmacy catalog) ----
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

@Injectable()
export class SupplierCatalogService {
  private readonly logger = new Logger(SupplierCatalogService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ocrClient: OcrClientService,
    private readonly aiClient: AiClientService,
    private readonly notifications: NotificationService,
    private readonly activities: ActivityService,
    private readonly entitlements: BillingEntitlementsService,
    private readonly uploadsService: UploadsService,
  ) {}

  private assertSupplier(user: AuthenticatedUser): string {
    const orgId = requireOrgId(user);
    if (user.organization?.type !== 'SUPPLIER') raise('NOT_SUPPLIER');
    return orgId;
  }

  async create(
    user: AuthenticatedUser,
    dto: CreateSupplierCatalogDto,
    files?: MulterFile[],
  ): Promise<SupplierCatalogResponseDto> {
    const organizationId = this.assertSupplier(user);
    await this.entitlements.assertFeatureAllowed(
      organizationId,
      FEATURE_KEYS.CATALOG_IMPORT,
    );

    // ---- early reject empty / low-content before hashing / persisting ----
    if (dto.sourceType === CatalogSourceType.FILE) {
      const firstFile = files?.[0];
      if (!firstFile?.buffer) raise('FILE_REQUIRED');
      if (firstFile.buffer.length < MIN_FILE_BYTES) raise('CATALOG_EMPTY_FILE');
      if (firstFile.buffer.length < 50) {
        const textProbe = firstFile.buffer.toString('utf-8').trim();
        if (!textProbe || isInsufficientTextContent(textProbe)) {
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
    const existing = await this.prisma.supplierCatalog.findFirst({
      where: {
        organizationId,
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
    // Persist catalog file so it is viewable (pdf/image) — reuse uploads service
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

    const catalog = await this.prisma.supplierCatalog.create({
      data: {
        name: dto.name,
        sourceType: dto.sourceType,
        fileName,
        fileUrl,
        mimeType,
        rawText: dto.rawText ?? null,
        contentHash,
        status: CatalogStatus.PENDING,
        organizationId,
        createdById: user.id,
      },
    });

    if (dto.sourceType === CatalogSourceType.TEXT) {
      this.processTextCatalog(catalog.id, dto.rawText ?? '').catch((err) =>
        this.logger.error(
          `Background text processing failed for supplier catalog ${catalog.id}`,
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
          '/api/supplier-catalog-webhook',
        );
        await this.prisma.supplierCatalog.update({
          where: { id: catalog.id },
          data: {
            status: CatalogStatus.OCR_PROCESSING,
            ocrRequestId: ocrResponse.requestId,
            queuedAt: new Date(),
          },
        });
      } catch (err) {
        this.logger.error(
          `OCR submission failed for supplier catalog ${catalog.id}`,
          err,
        );
        await this.prisma.supplierCatalog.update({
          where: { id: catalog.id },
          data: {
            status: CatalogStatus.FAILED,
            processedAt: new Date(),
            errorMessage: err instanceof Error ? safeErrorMessage(err) : null,
          },
        });
        await this.activities.record({
          category: ActivityCategory.CATALOG,
          action: ActivityAction.FAILED,
          title: `Supplier catalog import failed: ${catalog.name}`,
          message:
            err instanceof Error
              ? safeErrorMessage(err, 'OCR submission failed')
              : 'OCR submission failed',
          organizationId,
          actor: user,
          data: { catalogId: catalog.id, catalogName: catalog.name },
          entityType: 'catalog',
          entityId: catalog.id,
        });
        return this.findById(organizationId, catalog.id);
      }
    }

    await this.activities.record({
      category: ActivityCategory.CATALOG,
      action: ActivityAction.IMPORTED,
      title: `Supplier catalog imported: ${catalog.name}`,
      message: `${catalog.name} was imported and is being processed`,
      organizationId,
      actor: user,
      data: { catalogId: catalog.id, catalogName: catalog.name },
      entityType: 'catalog',
      entityId: catalog.id,
    });
    return this.findById(organizationId, catalog.id);
  }

  private async processTextCatalog(
    catalogId: string,
    rawText: string,
  ): Promise<void> {
    await this.prisma.supplierCatalog.update({
      where: { id: catalogId },
      data: { status: CatalogStatus.CLASSIFYING },
    });

    if (isInsufficientTextContent(rawText)) {
      const errMsg = !getTextStats(rawText).trimmed
        ? 'The provided catalog content is empty. Please provide text with product information.'
        : 'The provided catalog content is too short or does not contain enough readable product information. Please provide a catalog with at least a few product entries.';
      this.logger.warn(
        `Rejecting text supplier catalog ${catalogId}: insufficient content`,
      );
      await this.prisma.supplierCatalog.update({
        where: { id: catalogId },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: errMsg,
        },
      });
      const cat = await this.prisma.supplierCatalog.findUnique({
        where: { id: catalogId },
        select: { organizationId: true, name: true },
      });
      if (cat) {
        await this.notifications.notifyCatalogFailed(cat.organizationId, {
          rfqTitle: cat.name,
          rfqNumber: errMsg,
        });
        await this.activities.record({
          category: ActivityCategory.CATALOG,
          action: ActivityAction.FAILED,
          title: `Supplier catalog import failed: ${cat.name}`,
          message: errMsg,
          organizationId: cat.organizationId,
          data: { catalogId, catalogName: cat.name },
          entityType: 'catalog',
          entityId: catalogId,
        });
      }
      return;
    }

    try {
      const products = await this.aiClient.extractProductsFromText(rawText);
      const catalog = await this.prisma.supplierCatalog.findUniqueOrThrow({
        where: { id: catalogId },
        select: {
          id: true,
          name: true,
          organizationId: true,
          createdById: true,
        },
      });
      if (products.length === 0) {
        await this.prisma.supplierCatalog.update({
          where: { id: catalogId },
          data: {
            status: CatalogStatus.FAILED,
            processedAt: new Date(),
            errorMessage:
              'No valid products could be extracted from the provided text',
          },
        });
        await this.notifications.notifyCatalogFailed(catalog.organizationId, {
          rfqTitle: catalog.name,
          rfqNumber: 'No valid products extracted',
        });
        await this.activities.record({
          category: ActivityCategory.CATALOG,
          action: ActivityAction.FAILED,
          title: `Supplier catalog import failed: ${catalog.name}`,
          message:
            'No valid products could be extracted from the provided text',
          organizationId: catalog.organizationId,
          data: { catalogId, catalogName: catalog.name },
          entityType: 'catalog',
          entityId: catalogId,
        });
        return;
      }
      // enforce supplier_products limit
      await this.assertProductLimit(catalog.organizationId, products.length);
      // create supplier_products linked to catalog
      // Use createMany with per-product duplicate handling via upsert fallback — we use simple loop with skip on duplicate productName
      for (const p of products) {
        try {
          await this.prisma.supplierProduct.create({
            data: {
              organizationId: catalog.organizationId,
              catalogId: catalog.id,
              createdById: catalog.createdById,
              productName: p.productName,
              description: null,
              unitPrice: p.unitPrice,
              currency: p.currency,
              discountPercent: p.discountPercent,
              quantity: p.quantity,
              promoQuantity: p.promoQuantity,
              freeQuantity: p.freeQuantity,
              manufacturer: p.manufacturer,
              expiryDate: p.expiryDate ? new Date(p.expiryDate) : null,
              isActive: true,
            },
          });
        } catch (e) {
          // ignore duplicate productName (P2002)
          if ((e as { code: string }).code !== 'P2002') throw e;
        }
      }
      await this.prisma.supplierCatalog.update({
        where: { id: catalog.id },
        data: {
          status: CatalogStatus.REVIEW_REQUIRED,
          processedAt: new Date(),
        },
      });
      await this.notifications.notifyCatalogProcessed(catalog.organizationId, {
        rfqTitle: catalog.name,
        itemCount: products.length,
      });
      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.PROCESSED,
        title: `Supplier catalog processed: ${catalog.name}`,
        message: `${products.length} product(s) extracted from ${catalog.name}`,
        organizationId: catalog.organizationId,
        data: {
          catalogId,
          catalogName: catalog.name,
          productCount: products.length,
        },
        entityType: 'catalog',
        entityId: catalogId,
      });
      this.logger.log(
        `Text supplier catalog ${catalog.id} processed: ${products.length} products`,
      );
    } catch (err) {
      this.logger.error(
        `AI extraction failed for text supplier catalog ${catalogId}`,
        err,
      );
      const msg =
        err instanceof Error
          ? safeErrorMessage(err, 'AI extraction failed')
          : 'AI extraction failed';
      await this.prisma.supplierCatalog.update({
        where: { id: catalogId },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: msg,
        },
      });
      const cat = await this.prisma.supplierCatalog.findUnique({
        where: { id: catalogId },
        select: { organizationId: true, name: true },
      });
      if (cat) {
        await this.notifications.notifyCatalogFailed(cat.organizationId, {
          rfqTitle: cat.name,
          rfqNumber: msg,
        });
        await this.activities.record({
          category: ActivityCategory.CATALOG,
          action: ActivityAction.FAILED,
          title: `Supplier catalog import failed: ${cat.name}`,
          message: msg,
          organizationId: cat.organizationId,
          data: { catalogId, catalogName: cat.name },
          entityType: 'catalog',
          entityId: catalogId,
        });
      }
    }
  }

  async list(
    user: AuthenticatedUser,
    query: ListSupplierCatalogQueryDto,
  ): Promise<PaginatedResult<SupplierCatalogResponseDto>> {
    const organizationId = this.assertSupplier(user);
    const { skip, take, orderBy } = buildPaginationParams(query, ALLOWED_SORT);
    const where: Record<string, unknown> = {
      organizationId,
      deletedAt: null,
      ...(buildDateRangeFilter(
        query.dateFrom,
        query.dateTo,
        resolveDateField(query.dateField, CATALOG_DATE_FIELDS),
      ) ?? {}),
    };
    if (query.status) where.status = query.status;
    if (query.search) {
      const s = query.search.trim();
      if (s)
        where.OR = [
          { name: { contains: s, mode: 'insensitive' } },
          { fileName: { contains: s, mode: 'insensitive' } },
        ];
    }
    const [rows, total] = await Promise.all([
      this.prisma.supplierCatalog.findMany({
        where: where as never,
        orderBy,
        skip,
        take,
        include: {
          _count: { select: { products: { where: { deletedAt: null } } } },
        },
      }),
      this.prisma.supplierCatalog.count({ where: where as never }),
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
  ): Promise<SupplierCatalogResponseDto> {
    const organizationId = this.assertSupplier(user);
    return this.findById(organizationId, id);
  }

  async getByIdPublic(
    organizationId: string,
    id: string,
  ): Promise<SupplierCatalogResponseDto> {
    const cat = await this.prisma.supplierCatalog.findFirst({
      where: { id, organizationId, deletedAt: null, status: 'COMPLETED' },
      include: {
        products: {
          where: { deletedAt: null, isActive: true },
          orderBy: { createdAt: 'asc' },
        },
        _count: { select: { products: { where: { deletedAt: null } } } },
      },
    });
    if (!cat) raise('CATALOG_IMPORT_NOT_FOUND');
    const dto = this.toDto(cat);
    dto.products = cat.products.map((p) => this.toProductDto(p));
    return dto;
  }

  async listPublic(
    organizationId: string,
    query: ListSupplierCatalogQueryDto,
  ): Promise<PaginatedResult<SupplierCatalogResponseDto>> {
    const { skip, take, orderBy } = buildPaginationParams(query, ALLOWED_SORT);
    const where: Record<string, unknown> = {
      organizationId,
      deletedAt: null,
      status: 'COMPLETED',
      ...(buildDateRangeFilter(
        query.dateFrom,
        query.dateTo,
        resolveDateField(query.dateField, CATALOG_DATE_FIELDS),
      ) ?? {}),
    };
    if (query.search) {
      const s = query.search.trim();
      if (s)
        where.OR = [
          { name: { contains: s, mode: 'insensitive' } },
          { fileName: { contains: s, mode: 'insensitive' } },
        ];
    }
    const [rows, total] = await Promise.all([
      this.prisma.supplierCatalog.findMany({
        where: where as never,
        orderBy,
        skip,
        take,
        include: {
          _count: {
            select: {
              products: { where: { deletedAt: null, isActive: true } },
            },
          },
        },
      }),
      this.prisma.supplierCatalog.count({ where: where as never }),
    ]);
    return toPaginatedResult(
      rows.map((r) => this.toDto(r)),
      total,
      skip / take + 1,
      take,
    );
  }

  async confirm(
    user: AuthenticatedUser,
    id: string,
    _dto: ConfirmSupplierCatalogDto,
  ): Promise<SupplierCatalogResponseDto> {
    const organizationId = this.assertSupplier(user);
    const catalog = await this.prisma.supplierCatalog.findFirst({
      where: { id, organizationId, deletedAt: null },
    });
    if (!catalog) raise('CATALOG_IMPORT_NOT_FOUND');
    if (catalog.status === CatalogStatus.COMPLETED)
      raise('CATALOG_ALREADY_CONFIRMED');
    if (catalog.status !== CatalogStatus.REVIEW_REQUIRED)
      raise('CATALOG_NOT_REVIEWABLE');
    await this.prisma.supplierCatalog.update({
      where: { id },
      data: {
        status: CatalogStatus.COMPLETED,
        confirmedById: user.id,
        confirmedAt: new Date(),
      },
    });
    await this.notifications.notifyCatalogConfirmed(organizationId, {
      rfqTitle: catalog.name,
    });
    await this.activities.record({
      category: ActivityCategory.CATALOG,
      action: ActivityAction.CONFIRMED,
      title: `Supplier catalog confirmed: ${catalog.name}`,
      message: `${catalog.name} was confirmed and is now active`,
      organizationId,
      actor: user,
      data: { catalogId: id, catalogName: catalog.name },
      entityType: 'catalog',
      entityId: id,
    });
    return this.findById(organizationId, id);
  }

  async update(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateSupplierCatalogDto,
  ): Promise<SupplierCatalogResponseDto> {
    const organizationId = this.assertSupplier(user);
    const catalog = await this.prisma.supplierCatalog.findFirst({
      where: { id, organizationId, deletedAt: null },
    });
    if (!catalog) raise('CATALOG_IMPORT_NOT_FOUND');
    await this.prisma.supplierCatalog.update({
      where: { id },
      data: { ...(dto.name !== undefined && { name: dto.name }) },
    });
    return this.findById(organizationId, id);
  }

  async updateProduct(
    user: AuthenticatedUser,
    catalogId: string,
    productId: string,
    dto: UpdateSupplierCatalogProductDto,
  ): Promise<SupplierProductResponseDto> {
    const organizationId = this.assertSupplier(user);
    await this.assertCatalogEditable(organizationId, catalogId);
    const product = await this.prisma.supplierProduct.findFirst({
      where: { id: productId, catalogId, organizationId, deletedAt: null },
    });
    if (!product) raise('CATALOG_PRODUCT_NOT_FOUND');

    // Searchable dropdown: allow moving product to another catalog (same supplier)
    let targetCatalogId = catalogId;
    if ((dto as any).catalogId !== undefined) {
      const newId = (dto as any).catalogId as string | null;
      if (newId && newId !== catalogId) {
        const target = await this.prisma.supplierCatalog.findFirst({
          where: { id: newId, organizationId, deletedAt: null },
          select: { id: true, status: true },
        });
        if (!target) raise('CATALOG_IMPORT_NOT_FOUND');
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
      }
    }

    const nameToCheck = dto.productName ?? product.productName;
    if (nameToCheck !== product.productName || targetCatalogId !== catalogId) {
      const dup = await this.prisma.supplierProduct.findFirst({
        where: {
          organizationId,
          productName: nameToCheck,
          deletedAt: null,
          id: { not: productId },
        },
        select: { id: true },
      });
      if (dup) raise('DUPLICATE_RECORD');
    }

    const updated = await this.prisma.supplierProduct.update({
      where: { id: productId },
      data: {
        ...(targetCatalogId !== catalogId && { catalogId: targetCatalogId }),
        ...(dto.productName !== undefined && { productName: dto.productName }),
        ...(dto.description !== undefined && { description: dto.description }),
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
        ...(dto.manufacturer !== undefined && {
          manufacturer: dto.manufacturer,
        }),
        ...(dto.expiryDate !== undefined && {
          expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        }),
        ...(dto.imageUrl !== undefined && { imageUrl: dto.imageUrl }),
      },
    });
    return this.toProductDto(updated as any);
  }

  async addProduct(
    user: AuthenticatedUser,
    catalogId: string,
    dto: AddSupplierCatalogProductDto,
  ): Promise<SupplierProductResponseDto> {
    const organizationId = this.assertSupplier(user);
    await this.assertCatalogEditable(organizationId, catalogId);
    await this.entitlements.assertFeatureAllowed(
      organizationId,
      FEATURE_KEYS.SUPPLIER_PRODUCTS,
    );
    const dup = await this.prisma.supplierProduct.findFirst({
      where: { organizationId, productName: dto.productName, deletedAt: null },
      select: { id: true },
    });
    if (dup) raise('DUPLICATE_RECORD');
    const catalog = await this.prisma.supplierCatalog.findFirst({
      where: { id: catalogId, organizationId, deletedAt: null },
      select: { id: true },
    });
    if (!catalog) raise('CATALOG_IMPORT_NOT_FOUND');
    const product = await this.prisma.supplierProduct.create({
      data: {
        organizationId,
        catalogId,
        createdById: user.id,
        productName: dto.productName,
        description: dto.description ?? null,
        unitPrice: dto.unitPrice,
        currency: dto.currency ?? null,
        discountPercent: dto.discountPercent ?? null,
        quantity: dto.quantity ?? null,
        promoQuantity: dto.promoQuantity ?? null,
        freeQuantity: dto.freeQuantity ?? null,
        manufacturer: dto.manufacturer ?? null,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        imageUrl: dto.imageUrl ?? null,
        isActive: true,
      },
    });
    return this.toProductDto(product as any);
  }

  async getProducts(
    user: AuthenticatedUser,
    catalogId: string,
    query: ListSupplierCatalogProductsQueryDto,
  ): Promise<PaginatedResult<SupplierProductResponseDto>> {
    const organizationId = this.assertSupplier(user);
    const { skip, take, orderBy } = buildPaginationParams(
      query,
      new Set([
        'productName',
        'unitPrice',
        'currency',
        'manufacturer',
        'createdAt',
        'updatedAt',
      ]),
    );
    const where: Record<string, unknown> & {
      OR?: {
        productName?: { contains: string; mode: 'insensitive' };
        manufacturer?: { contains: string; mode: 'insensitive' };
        description?: { contains: string; mode: 'insensitive' };
      };
    } = {
      catalogId,
      organizationId,
      deletedAt: null,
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
      this.prisma.supplierProduct.findMany({
        where: where as never,
        orderBy,
        skip,
        take,
      }),
      this.prisma.supplierProduct.count({ where: where as never }),
    ]);
    return toPaginatedResult(
      rows.map((p) => this.toProductDto(p as any)),
      total,
      skip / take + 1,
      take,
    );
  }

  async getProductsPublic(
    organizationId: string,
    catalogId: string,
    query: ListSupplierCatalogProductsQueryDto,
  ): Promise<PaginatedResult<SupplierProductResponseDto>> {
    const catalog = await this.prisma.supplierCatalog.findFirst({
      where: {
        id: catalogId,
        organizationId,
        deletedAt: null,
        status: 'COMPLETED',
      },
      select: { id: true },
    });
    if (!catalog) raise('CATALOG_IMPORT_NOT_FOUND');
    const { skip, take, orderBy } = buildPaginationParams(
      query,
      new Set([
        'productName',
        'unitPrice',
        'currency',
        'manufacturer',
        'createdAt',
        'updatedAt',
      ]),
    );
    const where: Record<string, unknown> & {
      OR?: {
        productName?: { contains: string; mode: 'insensitive' };
        manufacturer?: { contains: string; mode: 'insensitive' };
      };
    } = {
      catalogId,
      organizationId,
      deletedAt: null,
      isActive: true,
    };
    if (query.search) {
      const term = query.search.trim();
      if (term) {
        (where as any).OR = [
          { productName: { contains: term, mode: 'insensitive' } },
          { manufacturer: { contains: term, mode: 'insensitive' } },
        ];
      }
    }
    const [rows, total] = await Promise.all([
      this.prisma.supplierProduct.findMany({
        where: where as never,
        orderBy,
        skip,
        take,
      }),
      this.prisma.supplierProduct.count({ where: where as never }),
    ]);
    return toPaginatedResult(
      rows.map((p) => this.toProductDto(p as any)),
      total,
      skip / take + 1,
      take,
    );
  }

  async remove(user: AuthenticatedUser, id: string): Promise<void> {
    const organizationId = this.assertSupplier(user);
    const catalog = await this.prisma.supplierCatalog.findFirst({
      where: { id, organizationId, deletedAt: null },
    });
    if (!catalog) raise('CATALOG_IMPORT_NOT_FOUND');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.supplierProduct.updateMany({
        where: { catalogId: id, deletedAt: null },
        data: { deletedAt: now, deletedBy: user.id },
      }),
      this.prisma.supplierCatalog.update({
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
    const organizationId = this.assertSupplier(user);
    await this.assertCatalogEditable(organizationId, catalogId);
    const product = await this.prisma.supplierProduct.findFirst({
      where: { id: productId, catalogId, organizationId, deletedAt: null },
    });
    if (!product) raise('CATALOG_PRODUCT_NOT_FOUND');
    await this.prisma.supplierProduct.update({
      where: { id: productId },
      data: { deletedAt: new Date(), deletedBy: user.id },
    });
  }

  async processOcrFailure(
    ocrRequestId: string,
    errorMessage?: string,
  ): Promise<void> {
    const catalog = await this.prisma.supplierCatalog.findUnique({
      where: { ocrRequestId },
    });
    if (!catalog) {
      this.logger.warn(
        `No supplier catalog found for ocrRequestId=${ocrRequestId}`,
      );
      return;
    }
    if (catalog.status !== CatalogStatus.OCR_PROCESSING) return;
    this.logger.error(
      `OCR processing failed for supplier catalog ${catalog.id}: ${errorMessage ?? 'Unknown error'}`,
    );
    await this.prisma.supplierCatalog.update({
      where: { id: catalog.id },
      data: {
        status: CatalogStatus.FAILED,
        processedAt: new Date(),
        errorMessage: errorMessage
          ? safeErrorMessage(errorMessage)
          : 'OCR processing failed',
      },
    });
    await this.notifications.notifyCatalogFailed(catalog.organizationId, {
      rfqTitle: catalog.name,
      rfqNumber: errorMessage
        ? safeErrorMessage(errorMessage)
        : 'OCR processing failed',
    });
    await this.activities.record({
      category: ActivityCategory.CATALOG,
      action: ActivityAction.FAILED,
      title: `Supplier catalog import failed: ${catalog.name}`,
      message: errorMessage
        ? safeErrorMessage(errorMessage)
        : 'OCR processing failed',
      organizationId: catalog.organizationId,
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
    const catalog = await this.prisma.supplierCatalog.findUnique({
      where: { ocrRequestId },
    });
    if (!catalog) {
      this.logger.warn(
        `No supplier catalog found for ocrRequestId=${ocrRequestId}`,
      );
      return;
    }
    if (catalog.status !== CatalogStatus.OCR_PROCESSING) return;
    this.logger.log(`Processing OCR result for supplier catalog ${catalog.id}`);
    const ocrText = ocrResult.pages.map((p) => p.text).join('\n');

    if (isInsufficientOcrContent(ocrText)) {
      const errMsg = !getTextStats(ocrText).trimmed
        ? 'The uploaded file appears to be empty — no readable text was detected. Please upload a valid catalog file with product information.'
        : 'The uploaded file contains too little readable text to extract products. Please upload a clearer file with product details (at least a few product entries).';
      this.logger.warn(
        `Rejecting supplier catalog ${catalog.id}: insufficient OCR content`,
      );
      await this.prisma.supplierCatalog.update({
        where: { id: catalog.id },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          ocrResultText: ocrText || null,
          errorMessage: errMsg,
        },
      });
      await this.notifications.notifyCatalogFailed(catalog.organizationId, {
        rfqTitle: catalog.name,
        rfqNumber: errMsg,
      });
      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.FAILED,
        title: `Supplier catalog import failed: ${catalog.name}`,
        message: errMsg,
        organizationId: catalog.organizationId,
        actorName: 'OCR',
        data: { catalogId: catalog.id, catalogName: catalog.name },
        entityType: 'catalog',
        entityId: catalog.id,
      });
      return;
    }

    await this.prisma.supplierCatalog.update({
      where: { id: catalog.id },
      data: { status: CatalogStatus.CLASSIFYING, ocrResultText: ocrText },
    });
    try {
      const { totalProducts } = await this.aiClient.extractProductsPerPage(
        ocrResult,
        async (pageNumber, products) => {
          // enforce limit per batch
          await this.assertProductLimit(
            catalog.organizationId,
            products.length,
          );
          for (const p of products) {
            try {
              await this.prisma.supplierProduct.create({
                data: {
                  organizationId: catalog.organizationId,
                  catalogId: catalog.id,
                  createdById: catalog.createdById,
                  productName: p.productName,
                  unitPrice: p.unitPrice,
                  currency: p.currency,
                  discountPercent: p.discountPercent,
                  quantity: p.quantity,
                  promoQuantity: p.promoQuantity,
                  freeQuantity: p.freeQuantity,
                  manufacturer: p.manufacturer,
                  expiryDate: p.expiryDate ? new Date(p.expiryDate) : null,
                  isActive: true,
                },
              });
            } catch (e) {
              if ((e as { code: string }).code !== 'P2002') throw e;
            }
          }
        },
      );
      if (totalProducts === 0) {
        await this.prisma.supplierCatalog.update({
          where: { id: catalog.id },
          data: {
            status: CatalogStatus.FAILED,
            processedAt: new Date(),
            errorMessage:
              'No valid products could be extracted from the provided files',
          },
        });
        await this.notifications.notifyCatalogFailed(catalog.organizationId, {
          rfqTitle: catalog.name,
          rfqNumber: 'No valid products extracted',
        });
        await this.activities.record({
          category: ActivityCategory.CATALOG,
          action: ActivityAction.FAILED,
          title: `Supplier catalog import failed: ${catalog.name}`,
          message:
            'No valid products could be extracted from the provided files',
          organizationId: catalog.organizationId,
          actorName: 'OCR',
          data: { catalogId: catalog.id, catalogName: catalog.name },
          entityType: 'catalog',
          entityId: catalog.id,
        });
        return;
      }
      await this.prisma.supplierCatalog.update({
        where: { id: catalog.id },
        data: {
          status: CatalogStatus.REVIEW_REQUIRED,
          processedAt: new Date(),
        },
      });
      await this.notifications.notifyCatalogProcessed(catalog.organizationId, {
        rfqTitle: catalog.name,
        itemCount: totalProducts,
      });
      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.PROCESSED,
        title: `Supplier catalog processed: ${catalog.name}`,
        message: `${totalProducts} product(s) extracted from ${catalog.name}`,
        organizationId: catalog.organizationId,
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
        `Supplier catalog ${catalog.id} processed: ${totalProducts} products across ${ocrResult.pages.length} pages`,
      );
    } catch (err) {
      this.logger.error(
        `AI extraction failed for supplier catalog ${catalog.id}`,
        err,
      );
      const msg =
        err instanceof Error
          ? safeErrorMessage(err, 'AI extraction failed')
          : 'AI extraction failed';
      await this.prisma.supplierCatalog.update({
        where: { id: catalog.id },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: msg,
        },
      });
      await this.notifications.notifyCatalogFailed(catalog.organizationId, {
        rfqTitle: catalog.name,
        rfqNumber: msg,
      });
      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.FAILED,
        title: `Supplier catalog import failed: ${catalog.name}`,
        message: msg,
        organizationId: catalog.organizationId,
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
  ): Promise<SupplierCatalogResponseDto> {
    const organizationId = this.assertSupplier(user);
    const catalog = await this.prisma.supplierCatalog.findFirst({
      where: { id, organizationId, deletedAt: null },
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
      await this.prisma.supplierCatalog.update({
        where: { id },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: errMsg,
        },
      });
      await this.notifications.notifyCatalogFailed(catalog.organizationId, {
        rfqTitle: catalog.name,
        rfqNumber: errMsg,
      });
      return this.findById(organizationId, id);
    }
    // soft-delete existing catalog products
    await this.prisma.supplierProduct.updateMany({
      where: { catalogId: id, deletedAt: null },
      data: { deletedAt: new Date(), deletedBy: user.id },
    });
    await this.prisma.supplierCatalog.update({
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
        await this.prisma.supplierCatalog.update({
          where: { id },
          data: {
            status: CatalogStatus.FAILED,
            processedAt: new Date(),
            errorMessage:
              'No valid products could be extracted from the provided text',
          },
        });
        await this.notifications.notifyCatalogFailed(catalog.organizationId, {
          rfqTitle: catalog.name,
          rfqNumber: 'No valid products extracted',
        });
        return this.findById(organizationId, id);
      }
      await this.assertProductLimit(organizationId, products.length);
      for (const p of products) {
        try {
          await this.prisma.supplierProduct.create({
            data: {
              organizationId,
              catalogId: id,
              createdById: user.id,
              productName: p.productName,
              unitPrice: p.unitPrice,
              currency: p.currency,
              discountPercent: p.discountPercent,
              quantity: p.quantity,
              promoQuantity: p.promoQuantity,
              freeQuantity: p.freeQuantity,
              manufacturer: p.manufacturer,
              expiryDate: p.expiryDate ? new Date(p.expiryDate) : null,
              isActive: true,
            },
          });
        } catch (e) {
          if ((e as { code: string }).code !== 'P2002') throw e;
        }
      }
      await this.prisma.supplierCatalog.update({
        where: { id },
        data: {
          status: CatalogStatus.REVIEW_REQUIRED,
          processedAt: new Date(),
        },
      });
      await this.notifications.notifyCatalogProcessed(catalog.organizationId, {
        rfqTitle: catalog.name,
        itemCount: products.length,
      });
      this.logger.log(
        `Supplier catalog ${id} retry succeeded: ${products.length} products`,
      );
    } catch (err) {
      this.logger.error(
        `Retry AI extraction failed for supplier catalog ${id}`,
        err,
      );
      await this.prisma.supplierCatalog.update({
        where: { id },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage:
            err instanceof Error
              ? safeErrorMessage(err, 'AI extraction failed')
              : 'AI extraction failed',
        },
      });
      await this.notifications.notifyCatalogFailed(catalog.organizationId, {
        rfqTitle: catalog.name,
        rfqNumber: 'AI extraction failed',
      });
    }
    return this.findById(organizationId, id);
  }

  private async resubmitFileForOcr(
    user: AuthenticatedUser,
    catalog: {
      id: string;
      name: string;
      organizationId: string;
      fileUrl: string | null;
      fileName: string | null;
      mimeType: string | null;
    },
  ): Promise<SupplierCatalogResponseDto> {
    if (!catalog.fileUrl) raise('CATALOG_NO_SOURCE_TEXT');
    const fileId = catalog.fileUrl.split('/').pop();
    if (!fileId) raise('CATALOG_NO_SOURCE_TEXT');

    let file: { data: Buffer; mime: string };
    try {
      file = await this.uploadsService.readCatalogFile(fileId);
    } catch (e) {
      this.logger.warn(
        `Stored file missing for supplier catalog ${catalog.id}: ${e}`,
      );
      raise('CATALOG_NO_SOURCE_TEXT');
    }

    try {
      const ocrResponse = await this.ocrClient.submitAsync(
        file.data.toString('base64'),
        catalog.fileName ?? 'catalog',
        catalog.mimeType ?? file.mime,
        '/api/supplier-catalog-webhook',
      );
      await this.prisma.supplierCatalog.update({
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
        title: `Supplier catalog retried: ${catalog.name}`,
        message: `${catalog.name} was retried and is being re-processed`,
        organizationId: catalog.organizationId,
        actor: user,
        data: { catalogId: catalog.id, catalogName: catalog.name },
        entityType: 'catalog',
        entityId: catalog.id,
      });
      return this.findById(catalog.organizationId, catalog.id);
    } catch (err) {
      this.logger.error(
        `OCR resubmission failed for supplier catalog ${catalog.id}`,
        err,
      );
      await this.prisma.supplierCatalog.update({
        where: { id: catalog.id },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: err instanceof Error ? safeErrorMessage(err) : null,
        },
      });
      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.FAILED,
        title: `Supplier catalog import failed: ${catalog.name}`,
        message:
          err instanceof Error
            ? safeErrorMessage(err, 'OCR submission failed')
            : 'OCR submission failed',
        organizationId: catalog.organizationId,
        actor: user,
        data: { catalogId: catalog.id, catalogName: catalog.name },
        entityType: 'catalog',
        entityId: catalog.id,
      });
      return this.findById(catalog.organizationId, catalog.id);
    }
  }

  private async findById(
    organizationId: string,
    id: string,
  ): Promise<SupplierCatalogResponseDto> {
    const catalog = await this.prisma.supplierCatalog.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: {
        products: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'asc' as const },
        },
        _count: { select: { products: { where: { deletedAt: null } } } },
      },
    });
    if (!catalog) raise('CATALOG_IMPORT_NOT_FOUND');
    return {
      ...this.toDto(catalog),
      products: catalog.products.map((p) => this.toProductDto(p)),
    };
  }

  private async assertCatalogEditable(
    organizationId: string,
    catalogId: string,
  ): Promise<void> {
    const catalog = await this.prisma.supplierCatalog.findFirst({
      where: { id: catalogId, organizationId, deletedAt: null },
      select: { id: true, status: true },
    });
    if (!catalog) raise('CATALOG_IMPORT_NOT_FOUND');
    if (
      catalog.status === CatalogStatus.PENDING ||
      catalog.status === CatalogStatus.PROCESSING ||
      catalog.status === CatalogStatus.OCR_PROCESSING ||
      catalog.status === CatalogStatus.CLASSIFYING ||
      catalog.status === CatalogStatus.FAILED
    )
      raise('CATALOG_NOT_REVIEWABLE');
  }

  private async assertProductLimit(
    organizationId: string,
    additional: number,
  ): Promise<void> {
    // Use entitlement check for supplier_products - if plan has limit, enforce
    const check = await this.entitlements.checkFeature(
      organizationId,
      FEATURE_KEYS.SUPPLIER_PRODUCTS,
    );
    if (check.limit != null && check.usage != null) {
      if (check.usage + additional > check.limit) {
        raise('FEATURE_NOT_ALLOWED', {
          message: `Catalog would exceed product limit (${check.usage}/${check.limit}). Remove products or upgrade.`,
          details: {
            feature: FEATURE_KEYS.SUPPLIER_PRODUCTS,
            limit: check.limit,
            usage: check.usage,
            additional,
          },
        });
      }
    }
  }

  private computeContentHash(
    dto: CreateSupplierCatalogDto,
    files?: MulterFile[],
  ): string {
    const hash = createHash('sha256');
    if (dto.sourceType === CatalogSourceType.FILE) {
      for (const f of files ?? []) hash.update(f.buffer);
    } else {
      hash.update(Buffer.from(dto.rawText ?? '', 'utf-8'));
    }
    return hash.digest('hex');
  }

  private toDto(catalog: any): SupplierCatalogResponseDto {
    return {
      id: (catalog as { id: string }).id,
      name: (catalog as { name: string }).name,
      sourceType: (catalog as { sourceType: import('@db').CatalogSourceType })
        .sourceType,
      fileName: (catalog as { fileName: string | null }).fileName ?? null,
      fileUrl: (catalog as { fileUrl: string | null }).fileUrl ?? null,
      mimeType: (catalog as { mimeType: string | null }).mimeType,
      rawText: (catalog as { rawText: string | null }).rawText,
      ocrResultText: (catalog as { ocrResultText: string | null })
        .ocrResultText,
      status: (catalog as { status: import('@db').CatalogStatus }).status,
      errorMessage: (catalog as { errorMessage: string | null }).errorMessage,
      confirmedAt: (catalog as { confirmedAt: Date | null }).confirmedAt,
      createdAt: (catalog as { createdAt: Date }).createdAt,
      updatedAt: (catalog as { updatedAt: Date }).updatedAt,
      _count: (catalog as { _count: { products: number } })._count,
    };
  }

  private toProductDto(p: any): SupplierProductResponseDto {
    return {
      id: (p as { id: string }).id,
      organizationId: (p as { organizationId: string }).organizationId,
      productName: (p as { productName: string }).productName,
      description: (p as { description: string | null }).description ?? null,
      unitPrice:
        (p as { unitPrice: number | null }).unitPrice != null
          ? Number((p as { unitPrice: number | null }).unitPrice)
          : null,
      currency: (p as { currency: string | null }).currency,
      discountPercent:
        (p as { discountPercent: number | null }).discountPercent != null
          ? Number((p as { discountPercent: number | null }).discountPercent)
          : null,
      quantity: (p as { quantity: number | null }).quantity,
      promoQuantity: (p as { promoQuantity: number | null }).promoQuantity,
      freeQuantity: (p as { freeQuantity: number | null }).freeQuantity,
      manufacturer: (p as { manufacturer: string | null }).manufacturer,
      expiryDate: (p as { expiryDate: Date | null }).expiryDate,
      catalogId: (p as { catalogId: string | null }).catalogId ?? null,
      imageUrl: (p as { imageUrl: string | null }).imageUrl ?? null,
      isActive: (p as { isActive: boolean }).isActive ?? true,
      isClearance: (p as { isClearance?: boolean }).isClearance ?? false,
      clearancePrice:
        (p as { clearancePrice?: unknown }).clearancePrice != null
          ? Number((p as { clearancePrice?: unknown }).clearancePrice)
          : null,
      createdAt: (p as { createdAt: Date }).createdAt,
      updatedAt: (p as { updatedAt: Date }).updatedAt,
    };
  }
}
