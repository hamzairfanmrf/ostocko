import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationService } from '@/modules/notification/notification.service';

/** How far ahead of the period end the org is warned. */
const EXPIRING_WINDOW_DAYS = 7;

/**
 * Daily scan over active subscriptions whose billing period ends within the
 * window. Each subscription is warned at most once (idempotency check inside
 * NotificationService against the stored `subscriptionId`), so repeated runs
 * never spam admins. Expiry itself is provider-authoritative; this only
 * informs the organization ahead of time.
 */
@Injectable()
export class BillingSubscriptionScheduler {
  private readonly logger = new Logger(BillingSubscriptionScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_8AM, {
    name: 'subscription-expiring-scan',
  })
  async scanExpiringSubscriptions(): Promise<void> {
    const now = new Date();
    const threshold = new Date(
      now.getTime() + EXPIRING_WINDOW_DAYS * 24 * 60 * 60 * 1000,
    );

    const subscriptions = await this.prisma.organizationSubscription.findMany({
      where: {
        status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] },
        currentPeriodEnd: { not: null, lte: threshold },
      },
      select: {
        id: true,
        organizationId: true,
        planId: true,
        amount: true,
        currency: true,
        billingInterval: true,
        billingIntervalCount: true,
        currentPeriodEnd: true,
        trialEnd: true,
      },
    });

    let notified = 0;
    for (const sub of subscriptions) {
      if (!sub.currentPeriodEnd || sub.currentPeriodEnd <= now) continue;
      await this.notifications.notifySubscriptionExpiring(sub.organizationId, {
        id: sub.id,
        planId: sub.planId,
        amount: sub.amount,
        currency: sub.currency,
        billingInterval: sub.billingInterval,
        billingIntervalCount: sub.billingIntervalCount,
        currentPeriodEnd: sub.currentPeriodEnd,
        trialEnd: sub.trialEnd,
      });
      notified++;
    }

    if (notified > 0) {
      this.logger.log(`Sent ${notified} subscription-expiring notification(s)`);
    }
  }
}
