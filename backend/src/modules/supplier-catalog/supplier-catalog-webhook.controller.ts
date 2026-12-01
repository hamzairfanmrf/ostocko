import {
  Controller,
  HttpException,
  Logger,
  Post,
  RawBody,
  Req,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '@/common/decorators/public.decorator';
import { SupplierCatalogService } from './supplier-catalog.service';
import { verifyOcrWebhook } from '@/modules/catalog-import/ocr-webhook.controller';
import type { OcrWebhookPayload } from '@/modules/catalog-import/ocr-client.service';

@ApiTags('supplier-catalog-webhook')
@Controller('supplier-catalog-webhook')
export class SupplierCatalogWebhookController {
  private readonly logger = new Logger(SupplierCatalogWebhookController.name);
  private readonly webhookSecret: string | undefined;

  constructor(
    config: ConfigService,
    private readonly service: SupplierCatalogService,
  ) {
    this.webhookSecret =
      config.get<string>('OCR_WEBHOOK_SECRET')?.trim() || undefined;
  }

  @Public()
  @Post()
  async handle(@Req() req: Request, @RawBody() rawBody: Buffer) {
    // This endpoint is public: only a correctly signed callback from the
    // OCR service may change a supplier's catalog.
    const rejection = verifyOcrWebhook(this.webhookSecret, req, rawBody);
    if (rejection) {
      this.logger.warn(`Rejected supplier OCR webhook: ${rejection.error}`);
      throw new HttpException({ error: rejection.error }, rejection.status);
    }

    const body = req.body as OcrWebhookPayload;
    if (body.status === 'failed') {
      await this.service.processOcrFailure(
        body.request_id,
        body.error?.message,
      );
    } else if (body.status === 'completed' && body.result) {
      await this.service.processOcrResult(body.request_id, body.result);
    }
    return { received: true };
  }
}
