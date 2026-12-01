import { Module } from '@nestjs/common';
import { NotificationModule } from '@/modules/notification/notification.module';
import { BillingModule } from '@/modules/billing/billing.module';
import { UploadsModule } from '@/modules/uploads/uploads.module';
import { SupplierCatalogController } from './supplier-catalog.controller';
import { SupplierCatalogPublicController } from './supplier-catalog-public.controller';
import { SupplierCatalogWebhookController } from './supplier-catalog-webhook.controller';
import { SupplierCatalogService } from './supplier-catalog.service';
import { OcrClientService } from '@/modules/catalog-import/ocr-client.service';
import { AiClientService } from '@/modules/catalog-import/ai-client.service';

@Module({
  imports: [NotificationModule, BillingModule, UploadsModule],
  controllers: [
    SupplierCatalogController,
    SupplierCatalogPublicController,
    SupplierCatalogWebhookController,
  ],
  providers: [SupplierCatalogService, OcrClientService, AiClientService],
  exports: [SupplierCatalogService],
})
export class SupplierCatalogModule {}
