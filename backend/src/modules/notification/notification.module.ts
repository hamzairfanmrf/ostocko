import { Module } from '@nestjs/common';
import { EmailModule } from '@/modules/email/email.module';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';
import { NotificationScheduler } from './notification.scheduler';

/**
 * Phase 2.3 notification infrastructure. Repositories are provided globally by
 * RepositoriesModule; this module wires the dispatcher, the in-app read API,
 * and the scheduled digest / expiring-RFQ jobs. NotificationService is exported
 * so feature modules (RFQ, quotation, award) can emit events at their hooks.
 */
@Module({
  imports: [EmailModule],
  controllers: [NotificationController],
  providers: [NotificationService, NotificationScheduler],
  exports: [NotificationService],
})
export class NotificationModule {}
