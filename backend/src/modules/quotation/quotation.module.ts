import { Module } from '@nestjs/common';
import { NotificationModule } from '@/modules/notification/notification.module';
import { ComparisonModule } from '@/modules/comparison/comparison.module';
import { BillingModule } from '@/modules/billing/billing.module';
import {
  QuotationController,
  QuotationRfqController,
  QuotationReviewController,
} from './quotation.controller';
import { QuotationService } from './quotation.service';

/**
 * Quotation management module (Phase 2.2). Repositories are provided globally by
 * RepositoriesModule. NotificationModule is imported for Phase 2.3 event hooks.
 * ComparisonModule is imported for read-model rebuild triggers. BillingModule is
 * imported for paywall entitlement checks on quotation submission.
 */
@Module({
  imports: [NotificationModule, ComparisonModule, BillingModule],
  controllers: [
    QuotationController,
    QuotationRfqController,
    QuotationReviewController,
  ],
  providers: [QuotationService],
  exports: [QuotationService],
})
export class QuotationModule {}
