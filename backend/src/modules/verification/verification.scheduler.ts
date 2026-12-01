import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NotificationType } from '@db';
import { NotificationRepository } from '@/repositories/notification.repository';
import { OrganizationVerificationRepository } from '@/repositories/organization-verification.repository';
import { NotificationService } from '@/modules/notification/notification.service';
import { GRACE_APPROACHING_DAYS } from './verification.constants';

/**
 * Daily scan over unverified organizations whose grace deadline is approaching
 * or has expired. Each reminder is emitted at most once per organization
 * (idempotency check against existing notifications), so repeated runs never
 * spam admins. Enforcement itself is computed from the deadline on access —
 * these notifications only inform the organization.
 */
@Injectable()
export class VerificationScheduler {
  private readonly logger = new Logger(VerificationScheduler.name);

  constructor(
    private readonly verificationRepo: OrganizationVerificationRepository,
    private readonly notifRepo: NotificationRepository,
    private readonly notifications: NotificationService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_8AM, {
    name: 'verification-deadline-scan',
  })
  async scanDeadlines(): Promise<void> {
    const now = new Date();
    const [approaching, expired] = await Promise.all([
      this.verificationRepo.findUnverifiedWithDeadlineWithin(
        GRACE_APPROACHING_DAYS,
        now,
      ),
      this.verificationRepo.findUnverifiedWithExpiredDeadline(now),
    ]);

    let approachedCount = 0;
    let expiredCount = 0;

    for (const row of approaching) {
      if (!row.verificationDeadline) continue;
      if (
        await this.notifRepo.existsVerificationDeadlineNotice(
          row.organizationId,
          NotificationType.VERIFICATION_DEADLINE_APPROACHING,
        )
      ) {
        continue;
      }
      await this.notifications.notifyOrgAdmins({
        organizationId: row.organizationId,
        type: NotificationType.VERIFICATION_DEADLINE_APPROACHING,
        title: 'Verification deadline approaching',
        message: `Your verification deadline is ${row.verificationDeadline.toISOString()}. Complete your verification before the deadline to keep marketplace access.`,
        data: {
          deadline: row.verificationDeadline.toISOString(),
          orgName: row.organization.name,
        },
        emailMode: 'immediate',
      });
      approachedCount++;
    }

    for (const row of expired) {
      if (!row.verificationDeadline) continue;
      if (
        await this.notifRepo.existsVerificationDeadlineNotice(
          row.organizationId,
          NotificationType.VERIFICATION_DEADLINE_EXPIRED,
        )
      ) {
        continue;
      }
      await this.notifications.notifyOrgAdmins({
        organizationId: row.organizationId,
        type: NotificationType.VERIFICATION_DEADLINE_EXPIRED,
        title: 'Verification deadline expired',
        message:
          'Your verification deadline has passed. Marketplace access is restricted until you complete verification.',
        data: {
          deadline: row.verificationDeadline.toISOString(),
          orgName: row.organization.name,
        },
        emailMode: 'immediate',
      });
      expiredCount++;
    }

    if (approachedCount > 0 || expiredCount > 0) {
      this.logger.log(
        `Verification deadline scan: approached=${approachedCount} expired=${expiredCount}`,
      );
    }
  }
}
