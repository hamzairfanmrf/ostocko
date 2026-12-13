import { Module } from '@nestjs/common';
import { NotificationModule } from '@/modules/notification/notification.module';
import { UploadsModule } from '@/modules/uploads/uploads.module';
import { CatalogImportController } from './catalog-import.controller';
import { CatalogImportService } from './catalog-import.service';
import { OcrClientService } from './ocr-client.service';
import { VisionReaderService } from './vision-reader.service';
import { AiClientService } from './ai-client.service';
import { OcrWebhookController } from './ocr-webhook.controller';
import { CatalogImportScheduler } from './catalog-import.scheduler';

@Module({
  imports: [NotificationModule, UploadsModule],
  controllers: [CatalogImportController, OcrWebhookController],
  providers: [
    CatalogImportService,
    OcrClientService,
    AiClientService,
    VisionReaderService,
    CatalogImportScheduler,
  ],
  exports: [OcrClientService, AiClientService, VisionReaderService],
})
export class CatalogImportModule {}
