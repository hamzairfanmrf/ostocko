import { HttpException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { raise } from '@/common/errors/app-errors';
import { parseNumber } from '@/common/tabular/tabular-parser';

const CHUNK_LINES = 80;

const CURRENCY_ALIASES: Record<string, string> = {
  DA: 'DZD',
  DT: 'TND',
  DH: 'MAD',
  LE: 'EGP',
  LL: 'LBP',
  LS: 'SYP',
  SP: 'SYP',
  SD: 'SDG',
  RD: 'RWF',
  FG: 'GNF',
};

/**
 * Normalises a currency marker found in the document. Returns null when the
 * document doesn't state one — the caller then uses the importing
 * organization's currency (never silently USD: a DZD price list read as USD
 * would be ~135× off after conversion).
 */
export function resolveCurrency(raw: string | null | undefined): string | null {
  const cleaned = raw?.trim().toUpperCase() ?? '';
  if (!cleaned) return null;
  if (CURRENCY_ALIASES[cleaned]) return CURRENCY_ALIASES[cleaned];
  if (/^[A-Z]{3}$/.test(cleaned)) return cleaned;
  if (cleaned === '$' || cleaned === 'US$') return 'USD';
  if (cleaned === '€') return 'EUR';
  return null;
}

function toIsoDate(dateStr: string): string | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  if (!trimmed) return null;

  // Already ISO: YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  // YYYY/MM/DD
  const slashMatch = trimmed.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (slashMatch) {
    return `${slashMatch[1]}-${slashMatch[2].padStart(2, '0')}-${slashMatch[3].padStart(2, '0')}`;
  }

  // Normalize separators to '/'
  const normalized = trimmed.replace(/[./-]/g, '/');
  const parts = normalized.split('/');

  if (parts.length === 3) {
    const a = parts[0].padStart(2, '0');
    const b = parts[1].padStart(2, '0');
    const c = parts[2];

    if (c.length === 4) {
      const day = parseInt(a, 10);
      const month = parseInt(b, 10);
      const year = c;

      // If first part > 12 → DD/MM/YYYY
      // If second part > 12 and ≤ 31 → MM/DD/YYYY
      // If both ≤ 12 → ambiguous, default to DD/MM/YYYY
      if (day > 12) {
        return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
      }
      if (month > 12 && month <= 31) {
        return `${year}-${day.toString().padStart(2, '0')}-${month.toString().padStart(2, '0')}`;
      }
      // ambiguous or both ≤ 12: default DD/MM/YYYY
      return `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
    }
  }

  // Try native Date parser for text dates (e.g. "Dec 11, 2004", "11 Dec 2004")
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }

  return null;
}

export interface ExtractedProduct {
  productName: string;
  description?: string | null;
  imageUrl?: string | null;
  unitPrice: number | null;
  currency?: string | null;
  discountPercent?: number | null;
  quantity?: number | null;
  promoQuantity?: number | null;
  freeQuantity?: number | null;
  /** Free units per 100 paid ("UG"), when the listing states it. */
  ugPercent?: number | null;
  manufacturer?: string | null;
  expiryDate?: string | null;
}

interface OcrPage {
  page_number: number;
  text: string;
  confidence: number;
}

export interface OcrResultData {
  text: string;
  pages: OcrPage[];
  tables?: unknown[];
  layout?: unknown[];
}

interface AiChatResponse {
  id: string;
  provider: string;
  model: string;
  content: string;
  finish_reason: string;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

@Injectable()
export class AiClientService {
  private readonly logger = new Logger(AiClientService.name);
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly promptSlug: string;
  private readonly aiTimeoutMs: number;
  private totalTokens = 0;

  constructor(config: ConfigService) {
    this.baseUrl = (config.get<string>('AI_SERVICE_URL') ?? '').trim();
    this.apiKey = (config.get<string>('AI_SERVICE_API_KEY') ?? '').trim();
    this.promptSlug = (config.get<string>('MAIN_PROMPT_SLUG') ?? '').trim();
    // Env-configurable: AI_TIMEOUT_MS (per-chunk). Default 45s.
    const raw = config.get<string>('AI_TIMEOUT_MS');
    const parsed = raw ? Number(raw) : 45_000;
    this.aiTimeoutMs = Number.isFinite(parsed) && parsed > 0 ? parsed : 45_000;
  }

  isConfigured(): boolean {
    return Boolean(this.baseUrl && this.apiKey && this.promptSlug);
  }

  async extractProducts(ocrResult: OcrResultData): Promise<ExtractedProduct[]> {
    const allProducts: ExtractedProduct[] = [];
    this.totalTokens = 0;
    const stats = { ok: 0, failed: 0 };

    for (const page of ocrResult.pages) {
      const chunks = this.chunkText(page.text, CHUNK_LINES);

      for (let i = 0; i < chunks.length; i++) {
        const products = await this.callChunk(
          () => this.callAi(chunks[i], page.page_number, i + 1, chunks.length),
          stats,
        );
        allProducts.push(...products);
      }
    }
    this.assertSomeChunkSucceeded(stats);

    const cleaned = this.cleanProducts(allProducts);

    this.logger.log(
      `AI extraction complete: ${allProducts.length} raw → ${cleaned.length} clean products (${this.totalTokens} tokens)`,
    );

    return cleaned;
  }

  async extractProductsPerPage(
    ocrResult: OcrResultData,
    onPageProducts: (
      pageNumber: number,
      products: ExtractedProduct[],
    ) => Promise<void>,
  ): Promise<{ totalProducts: number }> {
    this.totalTokens = 0;
    const seenNames = new Set<string>();
    let totalProducts = 0;
    const stats = { ok: 0, failed: 0 };

    for (const page of ocrResult.pages) {
      const chunks = this.chunkText(page.text, CHUNK_LINES);
      const pageProducts: ExtractedProduct[] = [];

      for (let i = 0; i < chunks.length; i++) {
        const products = await this.callChunk(
          () => this.callAi(chunks[i], page.page_number, i + 1, chunks.length),
          stats,
        );
        pageProducts.push(...products);
      }

      const normalized = this.normalizeProducts(pageProducts);
      const newProducts: ExtractedProduct[] = [];

      for (const p of normalized) {
        const key = p.productName.toLowerCase();
        if (seenNames.has(key)) continue;
        seenNames.add(key);
        newProducts.push(p);
      }

      if (newProducts.length > 0) {
        await onPageProducts(page.page_number, newProducts);
      }

      totalProducts += newProducts.length;

      this.logger.log(
        `Page ${page.page_number}: ${pageProducts.length} raw → ${newProducts.length} new products (${this.totalTokens} total tokens)`,
      );
    }

    this.assertSomeChunkSucceeded(stats);

    this.logger.log(
      `AI extraction complete: ${totalProducts} products across ${ocrResult.pages.length} pages (${this.totalTokens} tokens)`,
    );

    return { totalProducts };
  }

  async extractProductsFromText(rawText: string): Promise<ExtractedProduct[]> {
    this.totalTokens = 0;
    const chunks = this.chunkText(rawText, CHUNK_LINES);
    const allProducts: ExtractedProduct[] = [];
    const stats = { ok: 0, failed: 0 };

    for (let i = 0; i < chunks.length; i++) {
      const products = await this.callChunk(
        () => this.callAiRaw({ raw_text: chunks[i] }, i + 1, chunks.length),
        stats,
      );
      allProducts.push(...products);
    }
    this.assertSomeChunkSucceeded(stats);

    const cleaned = this.cleanProducts(allProducts);

    this.logger.log(
      `AI text extraction complete: ${allProducts.length} raw → ${cleaned.length} clean products (${this.totalTokens} tokens)`,
    );

    return cleaned;
  }

  private chunkText(text: string, maxLines: number): string[] {
    const lines = text.split('\n');
    const chunks: string[] = [];
    for (let i = 0; i < lines.length; i += maxLines) {
      chunks.push(lines.slice(i, i + maxLines).join('\n'));
    }
    return chunks;
  }

  private async callAi(
    text: string,
    pageNum: number,
    chunk: number,
    total: number,
  ): Promise<ExtractedProduct[]> {
    const data = { raw_text: text };
    this.logger.debug(
      `AI request page ${pageNum}, chunk ${chunk}/${total} (${text.length} chars)`,
    );

    return this.callAiRaw(data, chunk, total);
  }

  private async callAiRaw(
    data: Record<string, string>,
    chunk?: number,
    total?: number,
  ): Promise<ExtractedProduct[]> {
    if (!this.isConfigured()) {
      raise('AI_SERVICE_ERROR', {
        message:
          'Product extraction is not available: the AI gateway is not configured.',
        details: { reason: 'not_configured' },
      });
    }
    const requestBody = {
      prompt_slug: this.promptSlug,
      data,
      max_tokens: 4096,
    };

    const label = chunk ? `(chunk ${chunk}/${total})` : '';

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.aiTimeoutMs);

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/v1/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timeout);
      const isTimeout =
        err instanceof Error &&
        (err.name === 'AbortError' || err.name === 'TimeoutError');
      if (isTimeout) {
        this.logger.error(
          `AI service timed out ${label} after ${this.aiTimeoutMs}ms`,
        );
        raise('AI_SERVICE_ERROR', {
          message: `AI classifier timed out ${label} after ${this.aiTimeoutMs / 1000}s. Please retry — the catalog format may be too large.`,
          details: {
            reason: 'timeout',
            timeoutMs: this.aiTimeoutMs,
            chunk,
            total,
          },
        });
      }
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(`AI service network error ${label}: ${msg}`);
      raise('AI_SERVICE_ERROR', {
        details: { reason: 'network', chunk, total },
      });
    }
    clearTimeout(timeout);

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      const truncated = errorText.slice(0, 500);
      this.logger.error(
        `AI service error ${label} (${response.status}): ${truncated}`,
      );
      raise('AI_SERVICE_ERROR', {
        details: { status: response.status, chunk, total },
      });
    }

    const aiResponse = (await response.json()) as AiChatResponse;

    this.logger.debug(
      `AI response ${label}: model=${aiResponse.model}, tokens=${aiResponse.usage?.total_tokens ?? '?'}`,
    );

    if (!aiResponse.content) {
      this.logger.error(`AI service returned empty content ${label}`);
      raise('AI_SERVICE_ERROR', {
        message: `AI classifier returned empty content ${label}. Try a smaller file or plain text paste.`,
        details: { reason: 'empty_content', chunk, total },
      });
    }

    this.totalTokens += aiResponse.usage?.total_tokens ?? 0;

    return this.parseProducts(aiResponse.content);
  }

  private normalizeProducts(products: ExtractedProduct[]): ExtractedProduct[] {
    // DB column limits — Decimal(10,2) => max 99_999_999.99 , Decimal(5,2) => max 999.99
    // but business max for discount is 100. Quantities are Int (2_147_483_647).
    const MAX_UNIT_PRICE = 99_999_999.99;
    const MAX_DISCOUNT = 100;
    const MAX_INT = 2_147_483_647;

    let removed = 0;

    const filtered = products.filter((p) => {
      if (
        !p.productName ||
        typeof p.productName !== 'string' ||
        !p.productName.trim()
      ) {
        removed++;
        return false;
      }
      return true;
    });

    const normalised = filtered.map((p) => {
      let unitPrice: number | null = null;
      if (
        p.unitPrice != null &&
        !Number.isNaN(p.unitPrice) &&
        Number(p.unitPrice) > 0
      ) {
        const rounded = Math.round(Number(p.unitPrice) * 100) / 100;
        if (rounded > MAX_UNIT_PRICE) {
          this.logger.warn(
            `normalizeProducts: unitPrice ${rounded} exceeds Decimal(10,2) limit for "${p.productName}" — storing as null`,
          );
          unitPrice = null;
        } else {
          unitPrice = rounded;
        }
      }

      let discountPercent: number | null = null;
      if (
        p.discountPercent != null &&
        !Number.isNaN(Number(p.discountPercent))
      ) {
        const rounded = Math.round(Number(p.discountPercent) * 100) / 100;
        if (rounded < 0 || rounded > MAX_DISCOUNT) {
          this.logger.warn(
            `normalizeProducts: discountPercent ${rounded} out of 0-${MAX_DISCOUNT} for "${p.productName}" — storing as null`,
          );
          discountPercent = null;
        } else {
          discountPercent = rounded;
        }
      }

      const clampInt = (v: unknown): number | null => {
        if (v == null || Number.isNaN(Number(v)) || Number(v) <= 0) return null;
        const floored = Math.floor(Number(v));
        if (floored > MAX_INT) {
          this.logger.warn(
            `normalizeProducts: quantity ${floored} exceeds Int max for "${p.productName}" — capping to ${MAX_INT}`,
          );
          return MAX_INT;
        }
        return floored;
      };

      return {
        ...p,
        productName: p.productName.trim(),
        description: (p.description as string | null)?.trim() || null,
        manufacturer: p.manufacturer?.trim() ?? null,
        currency: resolveCurrency(p.currency),
        unitPrice,
        discountPercent,
        quantity: clampInt(p.quantity),
        promoQuantity: clampInt(p.promoQuantity),
        freeQuantity: clampInt(p.freeQuantity),
        expiryDate:
          typeof p.expiryDate === 'string'
            ? toIsoDate(p.expiryDate)
            : (p.expiryDate ?? null),
      };
    });

    if (removed > 0) {
      this.logger.warn(
        `normalizeProducts: removed ${removed} of ${products.length} products (missing productName)`,
      );
    }

    return normalised;
  }

  /**
   * Full clean pipeline — normalize then deduplicate by productName.
   */
  private cleanProducts(products: ExtractedProduct[]): ExtractedProduct[] {
    const normalised = this.normalizeProducts(products);

    const seen = new Set<string>();
    const deduplicated: ExtractedProduct[] = [];

    for (const p of normalised) {
      const key = p.productName.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      deduplicated.push(p);
    }

    const removed = products.length - deduplicated.length;
    if (removed > 0) {
      this.logger.warn(
        `cleanProducts: removed ${removed} of ${products.length} products (missing productName or duplicate)`,
      );
    }

    return deduplicated;
  }

  /** Exposed for tests: tolerant parsing of a model reply into products. */
  parseProducts(content: string): ExtractedProduct[] {
    const items = extractJsonArray(content);
    if (!items) {
      this.logger.error(
        `AI response contained no product array: ${content.slice(0, 300)}`,
      );
      raise('AI_SERVICE_PARSE_ERROR', {
        details: { snippet: content.slice(0, 500) },
      });
    }

    const num = (v: unknown): number | null => {
      if (v == null || v === '') return null;
      if (typeof v === 'number') return Number.isFinite(v) ? v : null;
      return typeof v === 'string' ? parseNumber(v) : null;
    };
    const str = (v: unknown): string | null =>
      typeof v === 'string' && v.trim() ? v.trim() : null;

    const result: ExtractedProduct[] = [];
    items.forEach((raw, i) => {
      if (!raw || typeof raw !== 'object') return;
      const item = raw as Record<string, unknown>;
      const productName =
        str(item.productName) ?? str(item.name) ?? str(item.designation);
      if (!productName) {
        this.logger.warn(
          `Product at index ${i} missing productName — skipping`,
        );
        return;
      }
      result.push({
        productName,
        description: str(item.description),
        unitPrice: num(item.unitPrice ?? item.price),
        currency: str(item.currency),
        discountPercent: num(item.discountPercent ?? item.discount),
        quantity: num(item.quantity),
        promoQuantity: num(item.promoQuantity),
        freeQuantity: num(item.freeQuantity ?? item.freeUnits),
        manufacturer: str(item.manufacturer),
        expiryDate:
          typeof item.expiryDate === 'string'
            ? toIsoDate(item.expiryDate)
            : null,
      });
    });
    return result;
  }

  /**
   * Runs one chunk; a chunk whose reply can't be parsed is skipped (logged)
   * instead of failing the whole catalog. Network/timeout errors still throw.
   */
  private async callChunk(
    run: () => Promise<ExtractedProduct[]>,
    stats: { ok: number; failed: number },
  ): Promise<ExtractedProduct[]> {
    try {
      const products = await run();
      stats.ok++;
      return products;
    } catch (err) {
      const code =
        err instanceof HttpException
          ? (err.getResponse() as { code?: string } | string | null)
          : null;
      if (
        code &&
        typeof code === 'object' &&
        code.code === 'AI_SERVICE_PARSE_ERROR'
      ) {
        stats.failed++;
        return [];
      }
      throw err;
    }
  }

  private assertSomeChunkSucceeded(stats: { ok: number; failed: number }) {
    if (stats.ok === 0 && stats.failed > 0) {
      raise('AI_SERVICE_PARSE_ERROR', {
        details: { failedChunks: stats.failed },
      });
    }
    if (stats.failed > 0) {
      this.logger.warn(
        `AI extraction: ${stats.failed} chunk(s) unparseable and skipped, ${stats.ok} succeeded`,
      );
    }
  }
}

/**
 * Pulls the product array out of a model reply: bare JSON, fenced code
 * blocks, prose around the JSON, or an object wrapping the array
 * ({"products": [...]}).
 */
export function extractJsonArray(content: string): unknown[] | null {
  const candidates: string[] = [];
  const trimmed = content.trim();
  candidates.push(trimmed);
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) candidates.push(fence[1].trim());
  const firstBracket = trimmed.indexOf('[');
  const lastBracket = trimmed.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    candidates.push(trimmed.slice(firstBracket, lastBracket + 1));
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const c of candidates) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(c);
    } catch {
      continue;
    }
    if (Array.isArray(parsed)) return parsed as unknown[];
    if (parsed && typeof parsed === 'object') {
      const arr = Object.values(parsed as Record<string, unknown>).find(
        Array.isArray,
      );
      if (arr) return arr as unknown[];
    }
  }
  return null;
}
