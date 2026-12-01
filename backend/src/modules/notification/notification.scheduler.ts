import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NotificationService } from './notification.service';

/**
 * Drives the time-based notification jobs:
 * - a frequent flush that batches quotation emails into per-recipient digests
 * - a daily scan that warns invited suppliers of approaching RFQ deadlines
 * - an hourly scan that reminds orgs with incomplete profiles (one-time)
 *
 * The service methods are self-contained and log their own failures, so these
 * thin wrappers only schedule and record a heartbeat.
 */
@Injectable()
export class NotificationScheduler {
  private readonly logger = new Logger(NotificationScheduler.name);

  constructor(private readonly notifications: NotificationService) {}

  @Cron(CronExpression.EVERY_5_MINUTES, { name: 'quotation-digest-flush' })
  async flushQuotationDigests(): Promise<void> {
    const delivered = await this.notifications.flushAggregatedEmails();
    if (delivered > 0) {
      this.logger.log(`Flushed ${delivered} quotation digest email(s)`);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_8AM, { name: 'rfq-expiring-scan' })
  async scanExpiringRfqs(): Promise<void> {
    const notified = await this.notifications.scanExpiringRfqs();
    if (notified > 0) {
      this.logger.log(`Sent ${notified} RFQ-expiring notification(s)`);
    }
  }

  @Cron(CronExpression.EVERY_HOUR, { name: 'profile-incomplete-reminder' })
  async scanIncompleteProfiles(): Promise<void> {
    const notified = await this.notifications.scanIncompleteProfiles();
    if (notified > 0) {
      this.logger.log(`Sent ${notified} profile completion reminder(s)`);
    }
  }
}
