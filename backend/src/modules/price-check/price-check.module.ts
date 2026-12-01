import { Module } from '@nestjs/common';
import { CatalogImportModule } from '@/modules/catalog-import/catalog-import.module';
import { RfqModule } from '@/modules/rfq/rfq.module';
import { PriceCheckController } from './price-check.controller';
import { PriceCheckWebhookController } from './price-check-webhook.controller';
import { PriceCheckService } from './price-check.service';

@Module({
  imports: [CatalogImportModule, RfqModule],
  controllers: [PriceCheckController, PriceCheckWebhookController],
  providers: [PriceCheckService],
})
export class PriceCheckModule {}
