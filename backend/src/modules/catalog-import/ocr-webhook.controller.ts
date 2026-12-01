import { Controller, Post, Req, Res, RawBody, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';

import { createHmac } from 'node:crypto';
import { CatalogImportService } from './catalog-import.service';
import type { OcrWebhookPayload } from './ocr-client.service';
import type { Request, Response } from 'express';

const SIGNATURE_TOLERANCE_SECONDS = 300;

@ApiExcludeController()
@Controller('ocr-webhook')
export class OcrWebhookController {
  private readonly logger = new Logger(OcrWebhookController.name);
  private readonly webhookSecret: string;

  constructor(
    config: ConfigService,
    private readonly catalogService: CatalogImportService,
  ) {
    this.webhookSecret = config.getOrThrow<string>('OCR_WEBHOOK_SECRET');

    const masked =
      this.webhookSecret.length > 8
        ? this.webhookSecret.slice(0, 4) + '***' + this.webhookSecret.slice(-4)
        : '(too-short)';
    console.log(`[OCR Webhook] Secret loaded: ${masked}`);
  }

  @Public()
  @Post()
  handleWebhook(
    @Req() req: Request,
    @Res() res: Response,
    @RawBody() rawBody: Buffer,
  ): void {
    const signature = req.headers['x-ocr-signature'] as string | undefined;
    const requestId = req.headers['x-ocr-request-id'] as string | undefined;
    const timestampStr = req.headers['x-ocr-timestamp'] as string | undefined;

    if (!signature || !requestId || !timestampStr) {
      this.logger.warn('Missing webhook headers');
      res.status(401).json({ error: 'Missing webhook headers' });
      return;
    }

    const timestamp = parseInt(timestampStr, 10);
    if (Number.isNaN(timestamp)) {
      res.status(401).json({ error: 'Invalid timestamp' });
      return;
    }

    const now = Math.floor(Date.now() / 1000);
    if (Math.abs(now - timestamp) > SIGNATURE_TOLERANCE_SECONDS) {
      this.logger.warn(`Webhook timestamp expired: ${timestamp}`);
      res.status(401).json({ error: 'Timestamp expired' });
      return;
    }

    const bodyStr = rawBody.toString('utf-8');
    const message = `${timestamp}:${requestId}:${bodyStr}`;
    const expectedSig = createHmac('sha256', this.webhookSecret)
      .update(message)
      .digest('hex');

    console.log('--- OCR WEBHOOK VERIFICATION (SKIPPED) ---');
    console.log(`  Request ID: ${requestId}`);
    console.log(`  Timestamp: ${timestamp}`);
    console.log(`  Signature (received): ${signature}`);
    console.log(`  Signature (expected): ${expectedSig}`);
    console.log(`  Body length: ${bodyStr.length}`);
    console.log(`  Body (first 200): ${bodyStr.slice(0, 200)}`);
    console.log('  → Check disabled temporarily');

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
