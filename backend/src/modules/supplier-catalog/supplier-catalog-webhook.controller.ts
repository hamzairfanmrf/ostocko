import { Body, Controller, Headers, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';
import { SupplierCatalogService } from './supplier-catalog.service';
import type { OcrWebhookPayload } from '@/modules/catalog-import/ocr-client.service';

@ApiTags('supplier-catalog-webhook')
@Controller('supplier-catalog-webhook')
export class SupplierCatalogWebhookController {
  constructor(private readonly service: SupplierCatalogService) {}

  @Public()
  @Post()
  async handle(
    @Body() body: OcrWebhookPayload,
    @Headers('x-ocr-signature') _sig?: string,
  ) {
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
