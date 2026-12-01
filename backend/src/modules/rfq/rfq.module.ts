import { Module } from '@nestjs/common';
import { NotificationModule } from '@/modules/notification/notification.module';
import { BillingModule } from '@/modules/billing/billing.module';
import { RfqController } from './rfq.controller';
import { RfqService } from './rfq.service';

/**
 * RFQ lifecycle module (Phase 2.1). Repositories are provided globally by
 * RepositoriesModule. NotificationModule is imported for Phase 2.3 event hooks.
 */
@Module({
  imports: [NotificationModule, BillingModule],
  controllers: [RfqController],
  providers: [RfqService],
  exports: [RfqService],
})
export class RfqModule {}
