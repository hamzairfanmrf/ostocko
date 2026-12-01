import { Injectable, Logger } from '@nestjs/common';
import { ActivityAction, ActivityCategory } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationService } from '@/modules/notification/notification.service';
import { ActivityService } from '@/modules/activity/activity.service';
import type {
  BillingInterval,
  Prisma,
  SubscriptionHistoryEventType,
  SubscriptionStatus,
} from '@db';
import type { ProviderWebhookEvent } from './providers/billing-provider.abstract';
import { ACTIVE_SUBSCRIPTION_STATUSES } from './billing.constants';

const SUBSCRIPTION_EVENT_PREFIX = 'subscription.';

const PADDLE_STATUS_MAP: Record<string, SubscriptionStatus> = {
  trialing: 'TRIALING',
  active: 'ACTIVE',
  past_due: 'PAST_DUE',
  paused: 'PAUSED',
  canceled: 'CANCELED',
};

const CUSTOM_DATA_ORG_KEY = 'app_organization_id';
const CUSTOM_DATA_PLAN_KEY = 'app_plan_id';
const CUSTOM_DATA_PRICE_KEY = 'app_price_id';

/** Maps subscription history events to the activity feed's curated actions. */
const SUBSCRIPTION_HISTORY_ACTION: Record<
  SubscriptionHistoryEventType,
  ActivityAction
> = {
  SUBSCRIBED: ActivityAction.ACTIVATED,
  TRIAL_STARTED: ActivityAction.ACTIVATED,
  TRIAL_ENDED: ActivityAction.TRIAL_ENDED,
  RENEWED: ActivityAction.RENEWED,
  PLAN_CHANGED: ActivityAction.PLAN_CHANGED,
  CANCELED: ActivityAction.CANCELED,
  PAUSED: ActivityAction.PAUSED,
  RESUMED: ActivityAction.RESUMED,
  PAST_DUE: ActivityAction.PAST_DUE,
  RECOVERED: ActivityAction.RECOVERED,
  EXPIRED: ActivityAction.EXPIRED,
};

/**
 * Subscribes Paddle subscription webhooks onto the local
 * organization_subscriptions ledger (Phase 3.1).
 *
 * Provider state is authoritative: every subscription.* event rewrites the
 * matching row (identified by the providerSubscriptionId unique key). The row
 * is located by the provider customer mapping, falling back to the checkout
 * custom_data when the mapping was lost — so a subscription never fails to
 * land because of a missing local customer row.
 */
@Injectable()
export class BillingSubscriptionEventsService {
  private readonly logger = new Logger(BillingSubscriptionEventsService.name);

  /** Serializes processing per provider subscription so concurrent webhook
   *  deliveries for the same subscription (e.g. `subscription.created` plus
   *  `subscription.activated` landing together) cannot both observe the row as
   *  absent and duplicate the history entry. */
  private readonly subscriptionLocks = new Map<string, Promise<void>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly activities: ActivityService,
  ) {}

  private withSubscriptionLock<T>(
    key: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    const previous = this.subscriptionLocks.get(key) ?? Promise.resolve();
    const run = previous.then(operation, operation);
    const tail = run.then(
      () => {
        if (this.subscriptionLocks.get(key) === tail) {
          this.subscriptionLocks.delete(key);
        }
      },
      () => {
        if (this.subscriptionLocks.get(key) === tail) {
          this.subscriptionLocks.delete(key);
        }
      },
    );
    this.subscriptionLocks.set(key, tail);
    return run;
  }

  /** Whether the event type is a subscription lifecycle event. */
  isSubscriptionEvent(eventType: string): boolean {
    return eventType.startsWith(SUBSCRIPTION_EVENT_PREFIX);
  }

  /**
   * Applies a subscription event. Returns true when the event was consumed,
   * false when it should be ignored (unknown provider, un-routable event, or
   * no plan/price resolution).
   */
  async process(
    event: ProviderWebhookEvent,
    providerId: string,
  ): Promise<boolean> {
    if (!this.isSubscriptionEvent(event.eventType)) return false;

    const data = asRecord(event.data);
    const providerSubscriptionId = str(data.id);
    if (!providerSubscriptionId) return false;

    return this.withSubscriptionLock(providerSubscriptionId, () =>
      this.processLocked(event, providerId, providerSubscriptionId),
    );
  }

  private async processLocked(
    event: ProviderWebhookEvent,
    providerId: string,
    providerSubscriptionId: string,
  ): Promise<boolean> {
    const data = asRecord(event.data);
    const providerStatus = str(data.status);
    if (!providerStatus) return false;

    const localStatus = PADDLE_STATUS_MAP[providerStatus.toLowerCase()];
    if (!localStatus) return false;

    const extracted = extractSubscriptionDetails(data);

    // The provider price id in the event's items is authoritative. The
    // custom_data snapshot written at checkout goes stale once the customer
    // changes plans, so resolve the local plan/price from the provider id
    // whenever it maps — falling back to the checkout snapshot otherwise.
    let details = extracted;
    if (extracted.itemPriceId) {
      const mapped = await this.prisma.planPrice.findFirst({
        where: {
          providerId,
          providerPriceId: extracted.itemPriceId,
          status: 'ACTIVE',
        },
        select: { id: true, planId: true },
      });
      if (mapped) {
        details = {
          ...extracted,
          planPriceId: mapped.id,
          planId: mapped.planId,
        };
      }
    }

    if (!details.planId || !details.planPriceId) {
      this.logger.warn(
        `Subscription ${providerSubscriptionId} could not be mapped to a local plan/price`,
      );
      return false;
    }

    const providerCustomerId = str(data.customerId) || undefined;
    let billingCustomer = providerCustomerId
      ? await this.prisma.billingCustomer.findUnique({
          where: {
            providerId_providerCustomerId: {
              providerId,
              providerCustomerId,
            },
          },
        })
      : null;

    const organizationId =
      billingCustomer?.organizationId ??
      str(customData(data, CUSTOM_DATA_ORG_KEY));
    if (!organizationId) return false;

    if (!billingCustomer) {
      billingCustomer = await this.prisma.billingCustomer.upsert({
        where: {
          organizationId_providerId: { organizationId, providerId },
        },
        create: {
          organizationId,
          providerId,
          providerCustomerId: providerCustomerId ?? '',
          email: details.email,
        },
        update: {
          ...(providerCustomerId ? { providerCustomerId } : {}),
          email: details.email || undefined,
        },
      });
    }

    const existing = await this.prisma.organizationSubscription.findUnique({
      where: {
        providerId_providerSubscriptionId: {
          providerId,
          providerSubscriptionId,
        },
      },
    });

    // A brand-new provider subscription supersedes any previously active one
    // for the org. Demote the old row first so the partial unique index on
    // active subscriptions never blocks the insert and the ledger keeps a
    // single active subscription (the provider-confirmed newest).
    if (!existing) {
      await this.prisma.organizationSubscription.updateMany({
        where: {
          organizationId,
          status: { in: [...ACTIVE_SUBSCRIPTION_STATUSES] },
        },
        data: { status: 'CANCELED' },
      });
    }

    const row = {
      planId: details.planId,
      planPriceId: details.planPriceId,
      status: localStatus,
      providerStatus,
      currency: details.currency,
      amount: details.amount,
      billingInterval: details.billingInterval as BillingInterval,
      billingIntervalCount: details.billingIntervalCount,
      currentPeriodStart: details.currentPeriodStart,
      currentPeriodEnd: details.currentPeriodEnd,
      startedAt: details.startedAt,
      firstBilledAt: details.firstBilledAt,
      nextBilledAt: details.nextBilledAt,
      canceledAt: details.canceledAt,
      trialStart: details.trialStart,
      trialEnd: details.trialEnd,
    };

    const subscription = await this.prisma.organizationSubscription.upsert({
      where: {
        providerId_providerSubscriptionId: {
          providerId,
          providerSubscriptionId,
        },
      },
      create: {
        ...row,
        organizationId,
        billingCustomerId: billingCustomer.id,
        providerId,
        providerSubscriptionId,
      },
      update: row,
    });

    await this.applyLifecycle(
      subscription,
      existing,
      details,
      localStatus,
      event,
      organizationId,
    );

    // The provider confirmed a subscription — release the checkout claim for
    // this org so a subsequent plan purchase is allowed.
    await this.prisma.organizationSubscriptionIntent.updateMany({
      where: { organizationId, status: 'PENDING' },
      data: { status: 'COMPLETED' },
    });

    this.logger.log(
      `Subscription synced: org=${organizationId} sub=${providerSubscriptionId} status=${localStatus}`,
    );
    return true;
  }

  /**
   * Phase 3.2 — after the local row is synced, records the immutable history
   * entry for the transition and confirms matching pending scheduled changes.
   * History is the provider-confirmed audit trail: a row is written once per
   * confirmed transition, never updated.
   */
  private async applyLifecycle(
    subscription: {
      id: string;
      planId: string;
      planPriceId: string;
      status: SubscriptionStatus;
    },
    existing: {
      id: string;
      planId: string;
      planPriceId: string;
      status: SubscriptionStatus;
    } | null,
    details: SubscriptionDetails,
    localStatus: SubscriptionStatus,
    event: ProviderWebhookEvent,
    organizationId: string,
  ): Promise<void> {
    const historyType = this.determineHistoryEvent(
      subscription,
      existing,
      localStatus,
      event.eventType,
    );
    if (historyType) {
      await this.prisma.subscriptionHistory.create({
        data: {
          subscriptionId: subscription.id,
          eventType: historyType,
          fromStatus: existing?.status ?? null,
          toStatus: localStatus,
          fromPlanId: existing?.planId ?? null,
          toPlanId: subscription.planId,
          fromPlanPriceId: existing?.planPriceId ?? null,
          toPlanPriceId: subscription.planPriceId,
          providerEventId: event.eventId,
          amount: details.amount,
          currency: details.currency,
          metadata: event.data as Prisma.InputJsonValue,
        },
      });

      // Notify the org admins of the confirmed transition (immediate email).
      await this.notifications.notifySubscriptionLifecycle(
        organizationId,
        historyType,
        {
          id: subscription.id,
          planId: subscription.planId,
          amount: details.amount,
          currency: details.currency,
          billingInterval: details.billingInterval,
          billingIntervalCount: details.billingIntervalCount,
          currentPeriodEnd: details.currentPeriodEnd,
          trialEnd: details.trialEnd,
        },
      );

      await this.activities.record({
        category: ActivityCategory.SUBSCRIPTION,
        action:
          SUBSCRIPTION_HISTORY_ACTION[historyType] ?? ActivityAction.UPDATED,
        title: `Subscription ${historyType.toLowerCase().replaceAll('_', ' ')}`,
        message: `Subscription ${historyType.toLowerCase().replaceAll('_', ' ')} via billing provider`,
        organizationId,
        actorName: 'System',
        data: { subscriptionId: subscription.id, eventType: historyType },
        entityType: 'subscription',
        entityId: subscription.id,
      });
    }

    await this.confirmScheduledChanges(subscription, localStatus);
  }

  private determineHistoryEvent(
    subscription: { planPriceId: string },
    existing: { planPriceId: string; status: SubscriptionStatus } | null,
    localStatus: SubscriptionStatus,
    eventType: string,
  ): SubscriptionHistoryEventType | null {
    if (eventType === 'subscription.renewed') return 'RENEWED';

    if (!existing) {
      return localStatus === 'TRIALING' ? 'TRIAL_STARTED' : 'SUBSCRIBED';
    }

    const planChanged = existing.planPriceId !== subscription.planPriceId;
    if (planChanged) return 'PLAN_CHANGED';

    if (existing.status === localStatus) return null;

    const from = existing.status;
    const to = localStatus;
    if (to === 'CANCELED') return 'CANCELED';
    if (to === 'PAUSED') return 'PAUSED';
    if (to === 'PAST_DUE') return 'PAST_DUE';
    if (to === 'ACTIVE' && from === 'PAUSED') return 'RESUMED';
    if (to === 'ACTIVE' && from === 'PAST_DUE') return 'RECOVERED';
    if (to === 'ACTIVE' && from === 'TRIALING') return 'TRIAL_ENDED';
    if (to === 'ACTIVE') return 'SUBSCRIBED';
    return null;
  }

  /** Flips PENDING scheduled changes to APPLIED once the provider confirms. */
  private async confirmScheduledChanges(
    subscription: { id: string; planPriceId: string },
    localStatus: SubscriptionStatus,
  ): Promise<void> {
    if (localStatus === 'CANCELED') {
      await this.prisma.subscriptionScheduledChange.updateMany({
        where: {
          subscriptionId: subscription.id,
          changeType: 'CANCEL',
          status: 'PENDING',
        },
        data: { status: 'APPLIED', providerStatus: 'canceled' },
      });
    }
    if (localStatus === 'PAUSED') {
      await this.prisma.subscriptionScheduledChange.updateMany({
        where: {
          subscriptionId: subscription.id,
          changeType: 'PAUSE',
          status: 'PENDING',
        },
        data: { status: 'APPLIED', providerStatus: 'paused' },
      });
    }
    if (localStatus === 'ACTIVE') {
      await this.prisma.subscriptionScheduledChange.updateMany({
        where: {
          subscriptionId: subscription.id,
          status: 'PENDING',
          targetPlanPriceId: subscription.planPriceId,
        },
        data: { status: 'APPLIED', providerStatus: 'active' },
      });
    }
  }
}

interface SubscriptionDetails {
  planId: string | null;
  planPriceId: string | null;
  itemPriceId: string | null;
  email: string;
  currency: string;
  amount: number;
  billingInterval: string;
  billingIntervalCount: number;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  startedAt: Date | null;
  firstBilledAt: Date | null;
  nextBilledAt: Date | null;
  canceledAt: Date | null;
  trialStart: Date | null;
  trialEnd: Date | null;
}

function extractSubscriptionDetails(
  data: Record<string, unknown>,
): SubscriptionDetails {
  const items = Array.isArray(data.items) ? data.items : [];
  const firstItem = items.length > 0 ? asRecord(items[0]) : {};
  const price = asRecord(firstItem.price ?? {});
  const trialDates = asRecord(firstItem.trialDates ?? {});

  const itemCustomData = customData(firstItem, CUSTOM_DATA_PRICE_KEY)
    ? firstItem
    : price;

  const planId =
    str(customData(data, CUSTOM_DATA_PLAN_KEY)) ??
    str(customData(itemCustomData, CUSTOM_DATA_PLAN_KEY)) ??
    null;
  const planPriceId =
    str(customData(data, CUSTOM_DATA_PRICE_KEY)) ??
    str(customData(itemCustomData, CUSTOM_DATA_PRICE_KEY)) ??
    null;

  const unitPrice = asRecord(price.unitPrice ?? {});
  const billingCycle = asRecord(price.billingCycle ?? {});

  const currency = str(unitPrice.currencyCode) || str(data.currencyCode) || '';
  const amount = int(unitPrice.amount);
  const billingInterval = str(billingCycle.interval) || '';
  const billingIntervalCount = int(billingCycle.frequency) || 1;

  const currentBillingPeriod = asRecord(data.currentBillingPeriod ?? {});
  const periodStart =
    currentBillingPeriod.startsAt ?? currentBillingPeriod.start;
  const periodEnd = currentBillingPeriod.endsAt ?? currentBillingPeriod.end;
  const trialStart = trialDates.startsAt ?? trialDates.start;
  const trialEnd = trialDates.endsAt ?? trialDates.end;

  return {
    planId,
    planPriceId,
    itemPriceId: str(price.id),
    email: str(asRecord(asRecord(data.billingDetails ?? {}).email ?? {})) || '',
    currency,
    amount,
    billingInterval,
    billingIntervalCount,
    currentPeriodStart: dateOf(periodStart),
    currentPeriodEnd: dateOf(periodEnd),
    startedAt: dateOf(data.startedAt),
    firstBilledAt: dateOf(data.firstBilledAt),
    nextBilledAt: dateOf(data.nextBilledAt),
    canceledAt: dateOf(data.canceledAt),
    trialStart: dateOf(trialStart),
    trialEnd: dateOf(trialEnd),
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function str(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 0) return value;
  if (typeof value === 'number') return String(value);
  return null;
}

function int(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = parseInt(value, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function dateOf(value: unknown): Date | null {
  const s = str(value);
  if (!s) return null;
  const date = new Date(s);
  return Number.isNaN(date.getTime()) ? null : date;
}

function customData(record: Record<string, unknown>, key: string): unknown {
  const cd = asRecord(record.customData);
  return cd[key];
}
