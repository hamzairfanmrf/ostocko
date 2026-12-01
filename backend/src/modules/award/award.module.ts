import { Module } from '@nestjs/common';
import { NotificationModule } from '@/modules/notification/notification.module';
import { ComparisonModule } from '@/modules/comparison/comparison.module';
import { AwardController } from './award.controller';
import { AwardOutcomeController } from './award-outcome.controller';
import { SupplierAwardController } from './supplier-award.controller';
import { AwardService } from './award.service';
import { AwardReadService } from './award-read.service';
import { AwardOutcomeService } from './award-outcome.service';

/**
 * Award management module. Handles award-allocation creation (pharmacy accepts
 * quotations), PurchaseOrder generation, delivery outcome recording, and
 * read-only rollup queries.
 *
 * Repositories are provided globally by RepositoriesModule (including
 * PurchaseOrderRepository). NotificationModule is imported for supplier award
 * notification events. ComparisonModule is imported for read-model rebuild triggers.
 */
@Module({
  imports: [NotificationModule, ComparisonModule],
  controllers: [
    AwardController,
    AwardOutcomeController,
    SupplierAwardController,
  ],
  providers: [AwardService, AwardReadService, AwardOutcomeService],
  // AwardService is not consumed by any other module — no export needed.
})
export class AwardModule {}
