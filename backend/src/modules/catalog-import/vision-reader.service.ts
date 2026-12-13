import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { raise } from '@/common/errors/app-errors';
import { parseDate } from '@/common/tabular/tabular-parser';
import { ugToDiscount, discountToUg } from '@/common/listing/supplier-listing';
import type { ExtractedProduct } from './ai-client.service';

const ListingSchema = z.object({
  products: z.array(
    z.object({
      name: z.string(),
      ug_percent: z.number().nullable(),
      discount_percent: z.number().nullable(),
      price: z.number().nullable(),
      expiry: z.string().nullable(),
      note: z.string().nullable(),
      uncertain: z.boolean(),
    }),
  ),
});

const SYSTEM_PROMPT = `You transcribe supplier listings for a pharmacy purchasing platform in Algeria.

Wholesalers send their offers as pictures: screenshots of tables, photographed price lists, scanned PDFs, or a photo of a product box with the offer written on top of it. Your transcription is loaded into the pharmacy's catalog and used to decide what to order, so a wrong digit in a dosage or a rate costs real money and, for a medicine, can mean the wrong product. Copy what is printed; never complete, correct or guess.

What the columns mean:
- PRODUIT / PRODUITS / DESIGNATION: the product name, usually with dosage, form and pack size ("ATORIN 80MG CP B/30"). Copy it character for character, in the original capitalisation. A long name may wrap onto a second line: join the two lines into one name.
- UG: "unités gratuites" — free units per 100 paid, a percentage (50 means buy 10, get 5 free). Often above 100. Goes in ug_percent.
- RM or RM% or REMISE: a discount percentage. Goes in discount_percent.
- PPA / PRIX: the price, in dinars. Goes in price as a plain number (5 627,60 becomes 5627.6).
- DATE / EXP / PEREMPTION: the expiry, month and year. Return it as MM/YYYY.
- MG (marge): ignore it.

Tables are often printed as two blocks side by side, each with its own PRODUITS / DATE / UG header. Read the whole left block top to bottom, then the right block. Each product gets the values on its own row of its own block.

On a photo of a product box, the name comes from the packaging (brand, product, variant such as ADULTE or BEBE) and the offer from the text written over the photo ("150 % UG 08/2027" is ug_percent 150, expiry 08/2027). One picture can show several such photos: return one product per photo.

Rules:
- Return every product row you can see, in reading order. Do not skip rows and do not merge two rows.
- A value that is absent is null. A value of 0 that is printed is 0, not null.
- If any character of a row is hard to read (blurred, cut off, covered), still give your best reading and set uncertain to true for that row, so a pharmacist checks it. Set it to false only when the whole row is clearly legible.
- Short remarks attached to a row ("limité", "arrivage") go in note; otherwise note is null.
- Chat interface elements, headers, page numbers and totals are not products.
- If the picture contains no product listing at all, return an empty products list.`;

type ImageMediaType = 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';

export interface VisionFile {
  buffer: Buffer;
  mimetype?: string | null;
  originalname?: string | null;
}

/**
 * Reads supplier listings from pictures and scanned PDFs with a Claude
 * vision model. Optional: active only when an Anthropic API key is set.
 */
@Injectable()
export class VisionReaderService {
  private readonly logger = new Logger(VisionReaderService.name);
  private readonly client: Anthropic | null;
  private readonly model: string;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('ANTHROPIC_API_KEY')?.trim();
    this.model =
      config.get<string>('VISION_READER_MODEL')?.trim() || 'claude-opus-5-5';
    this.client = apiKey ? new Anthropic({ apiKey, maxRetries: 2 }) : null;
    if (!this.client) {
      this.logger.warn(
        'ANTHROPIC_API_KEY is not set — importing listings from pictures is disabled',
      );
    }
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  static supports(file: VisionFile): boolean {
    return mediaTypeOf(file) !== null;
  }

  /** Reads each file in turn and returns all products found, in order. */
  async readListings(files: VisionFile[]): Promise<ExtractedProduct[]> {
    const products: ExtractedProduct[] = [];
    for (const [index, file] of files.entries()) {
      const found = await this.readOne(file);
      this.logger.log(
        `Vision reader: ${found.length} products in file ${index + 1}/${files.length}`,
      );
      products.push(...found);
    }
    return products;
  }

  private async readOne(file: VisionFile): Promise<ExtractedProduct[]> {
    const client = this.client;
    if (!client) {
      raise('AI_SERVICE_ERROR', {
        message: 'Reading pictures is not set up on this platform yet.',
        details: { reason: 'not_configured' },
      });
    }
    const mediaType = mediaTypeOf(file);
    if (!mediaType) raise('INVALID_FILE_TYPE');
    const data = file.buffer.toString('base64');

    const source: Anthropic.Beta.BetaContentBlockParam =
      mediaType === 'application/pdf'
        ? {
            type: 'document',
            source: { type: 'base64', media_type: 'application/pdf', data },
          }
        : {
            type: 'image',
            source: { type: 'base64', media_type: mediaType, data },
          };

    const request = () =>
      client.beta.messages.parse({
        model: this.model,
        max_tokens: 16000,
        // If a safety classifier declines the request, let the API re-run
        // it on Anthropic's recommended fallback model.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: {
          effort: 'medium',
          format: zodOutputFormat(ListingSchema),
        },
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: [
              source,
              {
                type: 'text',
                text: 'Transcribe the supplier listing in this file.',
              },
            ],
          },
        ],
      });

    let response: Awaited<ReturnType<typeof request>>;
    try {
      response = await request();
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) {
        this.logger.error('Vision reader: the Anthropic API key was rejected');
        raise('AI_SERVICE_ERROR', {
          message: 'Reading pictures is misconfigured (API key rejected).',
          details: { reason: 'auth' },
        });
      }
      if (err instanceof Anthropic.RateLimitError) {
        raise('AI_SERVICE_ERROR', {
          message: 'The picture reader is busy. Please try again in a minute.',
          details: { reason: 'rate_limited' },
        });
      }
      if (err instanceof Anthropic.APIError) {
        this.logger.error(
          `Vision reader API error ${err.status}: ${err.message}`,
        );
        const status = (err as { status?: number }).status;
        raise('AI_SERVICE_ERROR', { details: { status } });
      }
      throw err;
    }

    if (response.stop_reason === 'refusal') {
      raise('AI_SERVICE_ERROR', {
        message: 'This picture could not be read automatically.',
        details: { reason: 'refusal' },
      });
    }
    if (response.stop_reason === 'max_tokens' || !response.parsed_output) {
      raise('AI_SERVICE_ERROR', {
        message:
          'This picture has too many lines to read in one go. Split it into smaller pictures.',
        details: { reason: response.stop_reason ?? 'unparsed' },
      });
    }

    return response.parsed_output.products
      .map(toProduct)
      .filter((p): p is ExtractedProduct => p !== null);
  }
}

function mediaTypeOf(
  file: VisionFile,
): ImageMediaType | 'application/pdf' | null {
  const mime = (file.mimetype ?? '').toLowerCase();
  const name = (file.originalname ?? '').toLowerCase();
  if (mime === 'application/pdf' || name.endsWith('.pdf'))
    return 'application/pdf';
  if (mime === 'image/png' || name.endsWith('.png')) return 'image/png';
  if (mime === 'image/webp' || name.endsWith('.webp')) return 'image/webp';
  if (mime === 'image/gif' || name.endsWith('.gif')) return 'image/gif';
  if (mime === 'image/jpeg' || mime === 'image/jpg' || /\.jpe?g$/.test(name)) {
    return 'image/jpeg';
  }
  return null;
}

/** One transcribed row → a catalog product, with out-of-range values dropped. */
export function toProduct(
  row: z.infer<typeof ListingSchema>['products'][number],
): ExtractedProduct | null {
  const name = row.name.replace(/\s+/g, ' ').trim();
  if (name.length < 2) return null;
  let ug =
    row.ug_percent != null && row.ug_percent >= 0 && row.ug_percent <= 1000
      ? row.ug_percent
      : null;
  let discount =
    row.discount_percent != null &&
    row.discount_percent >= 0 &&
    row.discount_percent < 100
      ? row.discount_percent
      : null;
  if (ug != null && discount == null) discount = ugToDiscount(ug);
  else if (discount != null && ug == null) ug = discountToUg(discount);

  const notes = [
    row.uncertain ? 'À vérifier / check this line' : null,
    row.note?.trim() || null,
  ].filter(Boolean);

  return {
    productName: name.slice(0, 500),
    description: notes.length ? notes.join(' — ') : null,
    unitPrice: row.price != null && row.price > 0.05 ? row.price : null,
    currency: null,
    discountPercent: discount,
    quantity: null,
    promoQuantity: null,
    freeQuantity: null,
    ugPercent: ug,
    manufacturer: null,
    expiryDate: row.expiry ? parseDate(row.expiry) : null,
  };
}
