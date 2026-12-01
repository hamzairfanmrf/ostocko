import {
  Controller,
  HttpException,
  Logger,
  Post,
  RawBody,
  Req,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '@/common/decorators/public.decorator';
import { verifyOcrWebhook } from '@/modules/catalog-import/ocr-webhook.controller';
import type { OcrWebhookPayload } from '@/modules/catalog-import/ocr-client.service';
import { PriceCheckService } from './price-check.service';

/** OCR service callback for scanned orders / invoices sent to a price check. */
@ApiExcludeController()
@Controller('price-check-webhook')
export class PriceCheckWebhookController {
  private readonly logger = new Logger(PriceCheckWebhookController.name);
  private readonly webhookSecret: string | undefined;

  constructor(
    config: ConfigService,
    private readonly service: PriceCheckService,
  ) {
    this.webhookSecret =
      config.get<string>('OCR_WEBHOOK_SECRET')?.trim() || undefined;
  }

  @Public()
  @Post()
  handle(@Req() req: Request, @RawBody() rawBody: Buffer) {
    const rejection = verifyOcrWebhook(this.webhookSecret, req, rawBody);
    if (rejection) {
      this.logger.warn(`Rejected price-check OCR webhook: ${rejection.error}`);
      throw new HttpException({ error: rejection.error }, rejection.status);
    }

    const body = req.body as OcrWebhookPayload;
    // Acknowledge straight away; matching can take a few seconds.
    const work =
      body.status === 'completed' && body.result
        ? this.service.handleOcrResult(body.request_id, body.result)
        : this.service.handleOcrFailure(body.request_id, body.error?.message);
    work.catch((err: unknown) =>
      this.logger.error(
        `Price-check OCR handling failed for ${body.request_id}`,
        err instanceof Error ? err.stack : String(err),
      ),
    );
    return { received: true };
  }
}
