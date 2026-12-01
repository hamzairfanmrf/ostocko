import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { raise } from '@/common/errors/app-errors';
import { assertPharmacy, requireOrgId } from '@/common/helpers/org.helpers';
import { buildPaginationParams } from '@/common/helpers/pagination.helpers';
import { buildSupplierDiscoveryWhere } from '@/common/helpers/supplier-location.helper';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import {
  isSpreadsheetFile,
  parseTabularFile,
} from '@/common/tabular/tabular-parser';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { MulterFile } from '@/modules/uploads/storage/storage.interface';
import {
  analyzeLines,
  buildSupplierPlan,
  type CandidateProduct,
  type PriceCheckInputLine,
  type PriceCheckLine,
} from './price-check.engine';
import { searchKey, signature } from './product-matcher';
import { linesFromRows, linesFromText } from './invoice-text';
import { extractPdfText, isImageFile, isPdfFile } from './pdf-text';
import { OcrClientService } from '@/modules/catalog-import/ocr-client.service';
import type { OcrWebhookPayload } from '@/modules/catalog-import/ocr-client.service';
import { AiClientService } from '@/modules/catalog-import/ai-client.service';
import { RfqService } from '@/modules/rfq/rfq.service';
import type { CreateRfqDto } from '@/modules/rfq/dto/create-rfq.dto';
import type { CreatePriceCheckDto } from './dto/create-price-check.dto';

export const MAX_PRICE_CHECK_LINES = 1000;
const SEARCH_KEY_BATCH = 40;
const MAX_CANDIDATES = 20_000;
const ALLOWED_SORT = new Set(['createdAt', 'potentialSavings', 'name']);
// A PDF with fewer characters than this has no usable text layer (a scan).
const MIN_PDF_TEXT_CHARS = 40;
// The OCR service normally answers within a minute or two.
const OCR_TIMEOUT_MS = 15 * 60 * 1000;
export const PRICE_CHECK_WEBHOOK_PATH = '/api/price-check-webhook';

const SUMMARY_SELECT = {
  id: true,
  name: true,
  fileName: true,
  currency: true,
  lineCount: true,
  matchedCount: true,
  currentTotal: true,
  bestTotal: true,
  potentialSavings: true,
  status: true,
  errorMessage: true,
  rfqId: true,
  createdAt: true,
} as const;

type SummaryRow = Prisma.PriceCheckGetPayload<{
  select: typeof SUMMARY_SELECT;
}>;

@Injectable()
export class PriceCheckService {
  private readonly logger = new Logger(PriceCheckService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ocr: OcrClientService,
    private readonly ai: AiClientService,
    private readonly rfqs: RfqService,
  ) {}

  /** What can be read on this installation, so the UI can say so up front. */
  capabilities() {
    return {
      spreadsheets: true,
      // PDFs exported by software carry real text and need no OCR.
      textPdf: true,
      // Scanned PDFs and photos go through the external OCR service.
      scansAndPhotos: this.ocr.isConfigured(),
      // Last-resort line extraction when OCR text has no readable table.
      aiExtraction: this.ai.isConfigured(),
    };
  }

  async create(
    user: AuthenticatedUser,
    dto: CreatePriceCheckDto,
    file?: MulterFile,
  ) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const name =
      dto.name?.trim() ||
      file?.originalname ||
      `Price check ${new Date().toISOString().slice(0, 10)}`;

    const source = await this.readInput(dto, file);
    if (source.kind === 'needs-ocr') {
      return this.submitToOcr(user, orgId, name, source.file);
    }

    const { lines, totals, currency } = await this.analyze(orgId, source.lines);
    const created = await this.prisma.priceCheck.create({
      data: {
        organizationId: orgId,
        createdById: user.id,
        name,
        fileName: file?.originalname ?? null,
        currency,
        lineCount: totals.lineCount,
        matchedCount: totals.matchedCount,
        currentTotal: totals.currentTotal,
        bestTotal: totals.bestTotal,
        potentialSavings: totals.potentialSavings,
        lines: lines as unknown as Prisma.InputJsonValue,
      },
      select: SUMMARY_SELECT,
    });
    return this.toDetail(created, lines);
  }

  /** Validates the lines, loads supplier offers and runs the comparison. */
  private async analyze(orgId: string, input: PriceCheckInputLine[]) {
    if (input.length === 0) raise('PRICE_CHECK_NO_LINES');
    if (input.length > MAX_PRICE_CHECK_LINES) {
      raise('PRICE_CHECK_TOO_MANY_LINES');
    }
    const pharmacy = await this.prisma.organization.findFirst({
      where: { id: orgId, deletedAt: null },
      select: {
        currency: true,
        city: true,
        municipality: true,
        state: true,
        country: true,
      },
    });
    if (!pharmacy) raise('USER_NO_ORG');

    const candidates = await this.findCandidates(input, pharmacy);
    return { ...analyzeLines(input, candidates), currency: pharmacy.currency };
  }

  // ── Scanned documents (OCR) ──────────────────────────────────────────────

  private async submitToOcr(
    user: AuthenticatedUser,
    orgId: string,
    name: string,
    file: MulterFile,
  ) {
    if (!this.ocr.isConfigured()) {
      raise('OCR_SERVICE_ERROR', {
        message:
          'This file is a scan or a photo, and document reading (OCR) is not set up on this platform yet. Upload the Excel/CSV or a PDF exported by your supplier software, or paste the lines.',
        details: { reason: 'not_configured' },
      });
    }
    const org = await this.prisma.organization.findFirst({
      where: { id: orgId },
      select: { currency: true },
    });
    const { requestId } = await this.ocr.submitAsync(
      file.buffer.toString('base64'),
      file.originalname ?? 'order',
      file.mimetype ?? 'application/octet-stream',
      PRICE_CHECK_WEBHOOK_PATH,
    );
    const created = await this.prisma.priceCheck.create({
      data: {
        organizationId: orgId,
        createdById: user.id,
        name,
        fileName: file.originalname ?? null,
        currency: org?.currency ?? 'USD',
        lineCount: 0,
        matchedCount: 0,
        currentTotal: 0,
        bestTotal: 0,
        potentialSavings: 0,
        lines: [],
        status: 'PROCESSING',
        ocrRequestId: requestId,
      },
      select: SUMMARY_SELECT,
    });
    return this.toDetail(created, []);
  }

  /** OCR finished: read the lines, compare prices, complete the check. */
  async handleOcrResult(
    requestId: string,
    result: NonNullable<OcrWebhookPayload['result']>,
  ): Promise<void> {
    const check = await this.prisma.priceCheck.findFirst({
      where: { ocrRequestId: requestId, status: 'PROCESSING' },
      select: { id: true, organizationId: true },
    });
    if (!check) {
      this.logger.warn(`OCR result for unknown price check ${requestId}`);
      return;
    }

    try {
      const input = await this.linesFromOcr(result);
      const { lines, totals } = await this.analyze(check.organizationId, input);
      await this.prisma.priceCheck.update({
        where: { id: check.id },
        data: {
          status: 'COMPLETED',
          lineCount: totals.lineCount,
          matchedCount: totals.matchedCount,
          currentTotal: totals.currentTotal,
          bestTotal: totals.bestTotal,
          potentialSavings: totals.potentialSavings,
          lines: lines as unknown as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      await this.fail(check.id, clientMessage(err));
    }
  }

  async handleOcrFailure(requestId: string, reason?: string): Promise<void> {
    const check = await this.prisma.priceCheck.findFirst({
      where: { ocrRequestId: requestId, status: 'PROCESSING' },
      select: { id: true },
    });
    if (!check) return;
    this.logger.warn(
      `OCR failed for price check ${check.id}: ${reason ?? '?'}`,
    );
    await this.fail(
      check.id,
      'The document could not be read. Try a sharper scan or photo, or upload the Excel/CSV.',
    );
  }

  private async fail(id: string, message: string): Promise<void> {
    await this.prisma.priceCheck.update({
      where: { id },
      data: { status: 'FAILED', errorMessage: message.slice(0, 500) },
    });
  }

  /**
   * OCR output → order lines. Detected tables are the most reliable source,
   * then the page text; the AI extractor is the last resort and only used
   * when it is configured.
   */
  private async linesFromOcr(
    result: NonNullable<OcrWebhookPayload['result']>,
  ): Promise<PriceCheckInputLine[]> {
    const fromTables = (result.tables ?? []).flatMap((t) =>
      linesFromRows((t.rows ?? []).map((r) => r.map((c) => String(c ?? '')))),
    );
    if (fromTables.length > 0) return fromTables;

    const text =
      result.text?.trim() || (result.pages ?? []).map((p) => p.text).join('\n');
    const fromText = linesFromText(text);
    if (fromText.length > 0 || !this.ai.isConfigured() || !text.trim()) {
      return fromText;
    }

    const products = await this.ai.extractProductsFromText(text);
    return products.map((p, index) => ({
      rowNumber: index + 1,
      name: p.productName,
      quantity: p.quantity ?? null,
      currentPrice: p.unitPrice ?? null,
    }));
  }

  // ── Turn a price check into a request for quotations ─────────────────────

  /**
   * Creates a draft RFQ from the lines worth acting on, addressed to every
   * supplier that lists one of them — so they confirm price and stock.
   */
  async createRfq(
    user: AuthenticatedUser,
    id: string,
    includeUnmatched = false,
  ): Promise<{ rfqId: string; itemCount: number; supplierCount: number }> {
    assertPharmacy(user);
    const orgId = requireOrgId(user);
    const row = await this.prisma.priceCheck.findFirst({
      where: { id, organizationId: orgId, deletedAt: null },
      select: { id: true, name: true, status: true, lines: true },
    });
    if (!row) raise('PRICE_CHECK_NOT_FOUND');
    if (row.status !== 'COMPLETED') raise('PRICE_CHECK_NOT_READY');

    const lines = (row.lines as unknown as PriceCheckLine[]).filter(
      (l) =>
        l.status === 'CHEAPER' ||
        l.status === 'NO_CURRENT_PRICE' ||
        (includeUnmatched && l.status === 'NO_MATCH'),
    );
    if (lines.length === 0) raise('PRICE_CHECK_NOTHING_TO_ORDER');

    // Same product on two lines of the order → one RFQ item.
    const items = new Map<string, { productName: string; quantity: number }>();
    for (const l of lines) {
      const productName = l.name.trim().slice(0, 200);
      const key = productName.toLowerCase();
      const existing = items.get(key);
      if (existing) existing.quantity += l.quantity;
      else items.set(key, { productName, quantity: Math.max(1, l.quantity) });
    }
    const supplierIds = [
      ...new Set(lines.flatMap((l) => l.offers.map((o) => o.supplierId))),
    ];

    const dto: CreateRfqDto = {
      // "facture.pdf" → "facture"
      title:
        row.name.replace(/\.[a-z0-9]{2,5}$/i, '').slice(0, 200) || row.name,
      items: [...items.values()],
      supplierIds,
      status: 'DRAFT',
    };
    const rfq = (await this.rfqs.create(user, dto)) as { id: string };
    await this.prisma.priceCheck.update({
      where: { id: row.id },
      data: { rfqId: rfq.id },
    });
    return {
      rfqId: rfq.id,
      itemCount: items.size,
      supplierCount: supplierIds.length,
    };
  }

  async list(
    user: AuthenticatedUser,
    query: {
      page?: number;
      limit?: number;
      sortBy?: string;
      order?: 'asc' | 'desc';
    },
  ) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);
    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_SORT,
    );
    const where = { organizationId: orgId, deletedAt: null };
    const [rows, total] = await Promise.all([
      this.prisma.priceCheck.findMany({
        where,
        orderBy,
        skip,
        take,
        select: SUMMARY_SELECT,
      }),
      this.prisma.priceCheck.count({ where }),
    ]);
    return toPaginatedResult(
      rows.map((r) => this.toSummary(r)),
      total,
      page,
      limit,
    );
  }

  async getById(user: AuthenticatedUser, id: string) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);
    const row = await this.prisma.priceCheck.findFirst({
      where: { id, organizationId: orgId, deletedAt: null },
      select: { ...SUMMARY_SELECT, lines: true },
    });
    if (!row) raise('PRICE_CHECK_NOT_FOUND');
    if (
      row.status === 'PROCESSING' &&
      Date.now() - row.createdAt.getTime() > OCR_TIMEOUT_MS
    ) {
      // The OCR service never called back — stop the spinner.
      const message =
        'Reading this document took too long. Please upload it again.';
      await this.fail(row.id, message);
      row.status = 'FAILED';
      row.errorMessage = message;
    }
    return this.toDetail(row, row.lines as unknown as PriceCheckLine[]);
  }

  async remove(user: AuthenticatedUser, id: string): Promise<void> {
    assertPharmacy(user);
    const orgId = requireOrgId(user);
    const { count } = await this.prisma.priceCheck.updateMany({
      where: { id, organizationId: orgId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (count === 0) raise('PRICE_CHECK_NOT_FOUND');
  }

  // ── Input parsing ────────────────────────────────────────────────────────

  private async readInput(
    dto: CreatePriceCheckDto,
    file?: MulterFile,
  ): Promise<
    | { kind: 'lines'; lines: PriceCheckInputLine[] }
    | { kind: 'needs-ocr'; file: MulterFile }
  > {
    if (file?.buffer?.length) {
      const { originalname, mimetype } = file;
      if (isSpreadsheetFile(originalname, mimetype)) {
        try {
          const table = parseTabularFile(file.buffer, originalname);
          return { kind: 'lines', lines: linesFromRows(table.rows) };
        } catch {
          raise('PRICE_CHECK_NO_LINES');
        }
      }
      if (isPdfFile(originalname, mimetype)) {
        // Most supplier software exports PDFs with real text: no OCR needed.
        const pdf = await extractPdfText(file.buffer).catch(() => null);
        if (pdf && pdf.charCount >= MIN_PDF_TEXT_CHARS) {
          const lines = linesFromRows(pdf.rows);
          if (lines.length > 0) return { kind: 'lines', lines };
        }
        return { kind: 'needs-ocr', file };
      }
      if (isImageFile(originalname, mimetype)) {
        return { kind: 'needs-ocr', file };
      }
      raise('INVALID_FILE_TYPE', {
        message:
          'Upload a spreadsheet (.xlsx, .xls, .ods, .csv), a PDF, or a photo of the order (.jpg, .png).',
      });
    }
    if (dto.text?.trim()) {
      return { kind: 'lines', lines: linesFromText(dto.text) };
    }
    raise('FILE_REQUIRED');
  }

  // ── Candidate lookup ─────────────────────────────────────────────────────

  /**
   * Catalog products that could match any line: active, priced in the
   * pharmacy's currency, from suppliers this pharmacy is allowed to discover.
   */
  private async findCandidates(
    input: PriceCheckInputLine[],
    pharmacy: {
      currency: string;
      city: string | null;
      municipality: string | null;
      state: string | null;
      country: string | null;
    },
  ): Promise<CandidateProduct[]> {
    const keys = new Set<string>();
    for (const line of input) {
      const key = searchKey(signature(line.name));
      if (!key) continue;
      keys.add(key);
      // Also search by prefix so a one-letter typo late in a long word
      // ("amoxiciline") still finds the correctly spelled product.
      if (key.length >= 6) keys.add(key.slice(0, 5));
    }
    if (keys.size === 0) return [];

    const base: Prisma.SupplierProductWhereInput = {
      deletedAt: null,
      isActive: true,
      unitPrice: { gt: 0 },
      currency: pharmacy.currency,
      organization: {
        type: 'SUPPLIER',
        status: 'ACTIVE',
        deletedAt: null,
        OR: buildSupplierDiscoveryWhere(pharmacy),
      },
      AND: [
        {
          OR: [
            { catalogId: null },
            { catalog: { status: 'COMPLETED', deletedAt: null } },
          ],
        },
      ],
    };

    const seen = new Set<string>();
    const out: CandidateProduct[] = [];
    const allKeys = [...keys];
    for (let i = 0; i < allKeys.length; i += SEARCH_KEY_BATCH) {
      if (out.length >= MAX_CANDIDATES) break;
      const batch = allKeys.slice(i, i + SEARCH_KEY_BATCH);
      const rows = await this.prisma.supplierProduct.findMany({
        where: {
          ...base,
          OR: batch.map((k) => ({
            productName: { contains: k, mode: 'insensitive' as const },
          })),
        },
        take: MAX_CANDIDATES - out.length,
        select: {
          id: true,
          productName: true,
          unitPrice: true,
          discountPercent: true,
          promoQuantity: true,
          freeQuantity: true,
          isClearance: true,
          clearancePrice: true,
          expiryDate: true,
          organizationId: true,
          organization: { select: { name: true, minOrderAmount: true } },
        },
      });
      for (const r of rows) {
        if (seen.has(r.id)) continue;
        seen.add(r.id);
        out.push({
          id: r.id,
          productName: r.productName,
          supplierId: r.organizationId,
          supplierName: r.organization.name,
          supplierMinOrderAmount:
            r.organization.minOrderAmount != null
              ? Number(r.organization.minOrderAmount)
              : null,
          unitPrice: Number(r.unitPrice),
          discountPercent:
            r.discountPercent != null ? Number(r.discountPercent) : null,
          promoQuantity: r.promoQuantity,
          freeQuantity: r.freeQuantity,
          isClearance: r.isClearance,
          clearancePrice:
            r.clearancePrice != null ? Number(r.clearancePrice) : null,
          expiryDate: r.expiryDate ? r.expiryDate.toISOString() : null,
        });
      }
    }
    return out;
  }

  // ── Mapping ──────────────────────────────────────────────────────────────

  private toSummary(row: SummaryRow) {
    return {
      id: row.id,
      name: row.name,
      fileName: row.fileName,
      currency: row.currency,
      lineCount: row.lineCount,
      matchedCount: row.matchedCount,
      currentTotal: Number(row.currentTotal),
      bestTotal: Number(row.bestTotal),
      potentialSavings: Number(row.potentialSavings),
      status: row.status,
      errorMessage: row.errorMessage,
      rfqId: row.rfqId,
      createdAt: row.createdAt,
    };
  }

  private toDetail(row: SummaryRow, lines: PriceCheckLine[]) {
    return {
      ...this.toSummary(row),
      lines,
      supplierPlan: buildSupplierPlan(lines),
    };
  }
}

/** A message safe to show the user for a failed background read. */
function clientMessage(err: unknown): string {
  const response = (err as { getResponse?: () => unknown })?.getResponse?.();
  const message = (response as { message?: unknown } | undefined)?.message;
  return typeof message === 'string'
    ? message
    : 'The document was read, but no product lines could be found in it.';
}
