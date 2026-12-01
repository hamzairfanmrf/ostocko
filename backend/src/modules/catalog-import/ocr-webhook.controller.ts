import { Controller, Post, Req, Res, RawBody, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';

import { createHmac, timingSafeEqual } from 'node:crypto';
import { CatalogImportService } from './catalog-import.service';
import type { OcrWebhookPayload } from './ocr-client.service';
import type { Request, Response } from 'express';

const SIGNATURE_TOLERANCE_SECONDS = 300;

@ApiExcludeController()
@Controller('ocr-webhook')
export class OcrWebhookController {
  private readonly logger = new Logger(OcrWebhookController.name);
  private readonly webhookSecret: string | undefined;

  constructor(
    config: ConfigService,
    private readonly catalogService: CatalogImportService,
  ) {
    this.webhookSecret =
      config.get<string>('OCR_WEBHOOK_SECRET')?.trim() || undefined;
    if (!this.webhookSecret) {
      this.logger.warn(
        'OCR_WEBHOOK_SECRET is not set — OCR webhooks will be rejected until it is configured',
      );
    }
  }

  @Public()
  @Post()
  handleWebhook(
    @Req() req: Request,
    @Res() res: Response,
    @RawBody() rawBody: Buffer,
  ): void {
    const rejection = verifyOcrWebhook(this.webhookSecret, req, rawBody);
    if (rejection) {
      this.logger.warn(`Rejected OCR webhook: ${rejection.error}`);
      res.status(rejection.status).json({ error: rejection.error });
      return;
    }

    const payload = req.body as OcrWebhookPayload;

    this.logger.log(
      `OCR webhook received: request=${payload.request_id}, status=${payload.status}`,
    );

    res.status(200).json({ received: true });

    if (payload.status === 'completed' && payload.result) {
      this.catalogService
        .processOcrResult(payload.request_id, payload.result)
        .catch((err) => {
          this.logger.error(
            `Async OCR processing error for ${payload.request_id}`,
            err,
          );
        });
    } else if (payload.status === 'failed') {
      this.logger.error(
        `OCR processing failed for request ${payload.request_id}: ${payload.error?.message ?? 'Unknown error'}`,
      );
      this.catalogService
        .processOcrFailure(payload.request_id, payload.error?.message)
        .catch((err) => {
          this.logger.error(
            `Async OCR failure handler error for ${payload.request_id}`,
            err,
          );
        });
    }
  }
}

/**
 * Verifies an OCR service callback: HMAC-SHA256 over
 * `timestamp:requestId:rawBody` with the shared secret, within a 5-minute
 * window. Returns null when valid, or the HTTP status + error to reply with.
 * Shared by every controller the OCR service calls back.
 */
export function verifyOcrWebhook(
  secret: string | undefined,
  req: Request,
  rawBody: Buffer | undefined,
): { status: number; error: string } | null {
  if (!secret) return { status: 503, error: 'OCR webhook not configured' };

  const signature = req.headers['x-ocr-signature'] as string | undefined;
  const requestId = req.headers['x-ocr-request-id'] as string | undefined;
  const timestampStr = req.headers['x-ocr-timestamp'] as string | undefined;
  if (!signature || !requestId || !timestampStr) {
    return { status: 401, error: 'Missing webhook headers' };
  }

  const timestamp = parseInt(timestampStr, 10);
  if (Number.isNaN(timestamp)) {
    return { status: 401, error: 'Invalid timestamp' };
  }
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > SIGNATURE_TOLERANCE_SECONDS) {
    return { status: 401, error: 'Timestamp expired' };
  }

  if (!rawBody) return { status: 400, error: 'Missing body' };
  const message = `${timestamp}:${requestId}:${rawBody.toString('utf-8')}`;
  const expectedSig = createHmac('sha256', secret)
    .update(message)
    .digest('hex');
  if (!signaturesMatch(signature, expectedSig)) {
    return { status: 401, error: 'Invalid signature' };
  }
  return null;
}

/** Constant-time comparison of two hex signatures (accepts an optional `sha256=` prefix). */
export function signaturesMatch(
  received: string,
  expectedHex: string,
): boolean {
  const normalized = received
    .trim()
    .replace(/^sha256=/i, '')
    .toLowerCase();
  if (
    !/^[0-9a-f]+$/.test(normalized) ||
    normalized.length !== expectedHex.length
  ) {
    return false;
  }
  return timingSafeEqual(
    Buffer.from(normalized, 'hex'),
    Buffer.from(expectedHex, 'hex'),
  );
}
