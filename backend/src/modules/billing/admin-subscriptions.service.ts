import { Injectable, Logger } from '@nestjs/common';
import { ActivityAction, ActivityCategory } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { raise } from '@/common/errors/app-errors';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import { NotificationService } from '@/modules/notification/notification.service';
import { ActivityService } from '@/modules/activity/activity.service';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type {
  BillingInterval,
  Prisma,
  SubscriptionHistoryEventType,
  SubscriptionStatus,
} from '@db';
import type {
  ProviderConfiguration,
  ProviderWebhookEvent,
} from './providers/billing-provider.abstract';
import { ProviderRegistryService } from './providers/provider-registry.service';
import { BillingSubscriptionEventsService } from './billing-subscription-events.service';
import { BillingEntitlementsService } from './billing-entitlements.service';
import { BillingCustomersService } from './billing-customers.service';
import { ACTIVE_SUBSCRIPTION_STATUSES } from './billing.constants';
import {
  toAdminPendingIntentResponse,
  toOrganizationSubscriptionResponse,
  toSubscriptionScheduledChangeResponse,
} from './billing.serializers';
import type { GrantSubscriptionDto } from './dto/grant-subscription.dto';
import type { CancelSubscriptionDto } from './dto/cancel-subscription.dto';
import type { ChangePlanDto } from './dto/change-plan.dto';
import type { RenewSubscriptionDto } from './dto/renew-subscription.dto';
import type { ResetSubscriptionUsageDto } from './dto/reset-subscription-usage.dto';

/**
 * Admin subscription management (Phase 3.3).
 *
 * Gives platform admins full control over any organization's subscription,
 * covering two very different backings:
 *
 * - MANUAL subscriptions are provisioned directly (no provider): used for the
 *   platform's own organization and partners that settle locally. Admin can
 *   grant, cancel, pause, resume, change plan, renew and reset usage entirely
 *   locally.
 * - PROVIDER subscriptions are owned by the billing provider (Paddle is
 *   authoritative). Admin mutations are delegated to the provider and the
 *   local ledger is kept in sync through the shared webhook processor, either
 *   via the provider webhook or an explicit reconcile.
 */
@Injectable()
export class AdminSubscriptionsService {
  private readonly logger = new Logger(AdminSubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ProviderRegistryService,
    private readonly settingsCache: SettingsCacheService,
    private readonly subscriptionEvents: BillingSubscriptionEventsService,
    private readonly entitlements: BillingEntitlementsService,
    private readonly customers: BillingCustomersService,
    private readonly notifications: NotificationService,
    private readonly activities: ActivityService,
  ) {}

  // ── Grant (manual provisioning) ───────────────────────────────────────────

  /** Grants a plan to an organization directly, bypassing the provider. */
  async grant(user: AuthenticatedUser, dto: GrantSubscriptionDto) {
    const settings = await this.settingsCache.getSettings();
    if (!settings.billingEnabled) raise('BILLING_DISABLED');

    const org = await this.prisma.organization.findUnique({
      where: { id: dto.organizationId },
      select: { id: true, name: true, type: true },
    });
    if (!org) raise('ORG_NOT_FOUND');

    const plan = await this.prisma.plan.findFirst({
      where: { id: dto.planId, organizationType: org.type, status: 'ACTIVE' },
    });
    if (!plan) raise('PLAN_NOT_AVAILABLE');

    const price = await this.resolveGrantPrice(plan.id, dto.priceId);
    if (!price) raise('PRICE_NOT_FOUND');

    const existingActive = await this.prisma.organizationSubscription.findFirst(
      {
        where: {
          organizationId: org.id,
          status: { in: [...ACTIVE_SUBSCRIPTION_STATUSES] },
        },
      },
    );
    if (existingActive) raise('SUBSCRIPTION_ACTIVE_EXISTS');

    const trialDays = dto.trialDays && plan.allowTrial ? dto.trialDays : null;
    const now = new Date();
    const periodEnd = trialDays
      ? new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000)
      : this.addInterval(
          now,
          price.billingInterval,
          price.billingIntervalCount,
        );
    const status: SubscriptionStatus = trialDays ? 'TRIALING' : 'ACTIVE';

    const subscription = await this.prisma.organizationSubscription.create({
      data: {
        organizationId: org.id,
        planId: plan.id,
        planPriceId: price.id,
        status,
        billingSource: 'MANUAL',
        grantedById: user.id,
        currency: price.currency,
        amount: price.amount,
        billingInterval: price.billingInterval,
        billingIntervalCount: price.billingIntervalCount,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        startedAt: now,
        nextBilledAt: periodEnd,
        trialStart: trialDays ? now : null,
        trialEnd: trialDays ? periodEnd : null,
      },
      include: { plan: { select: { name: true } } },
    });

    // A granted subscription supersedes any in-flight checkout claim so the
    // org is never blocked behind an abandoned payment.
    await this.prisma.organizationSubscriptionIntent.updateMany({
      where: { organizationId: org.id, status: 'PENDING' },
      data: { status: 'COMPLETED' },
    });

    await this.writeHistory(
      subscription,
      subscription,
      trialDays ? 'TRIAL_STARTED' : 'SUBSCRIBED',
      {
        grantedById: user.id,
        billingSource: 'MANUAL',
        reason: dto.reason ?? null,
      },
    );

    await this.notifyLifecycle(
      org.id,
      trialDays ? 'TRIAL_STARTED' : 'SUBSCRIBED',
      subscription,
    );

    await this.activities.record({
      category: ActivityCategory.SUBSCRIPTION,
      action: ActivityAction.ACTIVATED,
      title: `Subscription activated: ${plan.name}`,
      message: `${org.name} subscribed to ${plan.name}${trialDays ? ' (trial)' : ''}`,
      organizationId: org.id,
      actor: user,
      data: {
        subscriptionId: subscription.id,
        organizationId: org.id,
        planName: plan.name,
        trial: Boolean(trialDays),
      },
      entityType: 'subscription',
      entityId: subscription.id,
    });

    this.logger.log(
      `Subscription granted: org=${org.id} plan=${plan.id} status=${status} by=${user.id}`,
    );
    return {
      ok: true,
      subscription: toOrganizationSubscriptionResponse(subscription),
    };
  }

  private async resolveGrantPrice(planId: string, priceId?: string) {
    if (priceId) {
      const price = await this.prisma.planPrice.findFirst({
        where: { id: priceId, planId, status: 'ACTIVE' },
      });
      if (price) return price;
    }
    return this.prisma.planPrice.findFirst({
      where: { planId, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
    });
  }

  // ── Lifecycle management ──────────────────────────────────────────────────

  /** Cancels a subscription. MANUAL applies locally; PROVIDER delegates. */
  async cancel(
    user: AuthenticatedUser,
    id: string,
    dto: CancelSubscriptionDto,
  ) {
    const subscription = await this.loadSubscription(id);

    if (subscription.billingSource === 'MANUAL') {
      if (
        !ACTIVE_SUBSCRIPTION_STATUSES.includes(subscription.status as never)
      ) {
        raise('SUBSCRIPTION_NOT_ACTIVE');
      }
      const updated = await this.prisma.organizationSubscription.update({
        where: { id },
        data: { status: 'CANCELED', canceledAt: new Date() },
      });
      await this.writeHistory(subscription, updated, 'CANCELED', {
        canceledBy: user.id,
        reason: dto.reason ?? null,
      });
      await this.notifyLifecycle(
        subscription.organizationId,
        'CANCELED',
        updated,
      );
      await this.activities.record({
        category: ActivityCategory.SUBSCRIPTION,
        action: ActivityAction.CANCELED,
        title: 'Subscription canceled',
        message: `Subscription for org ${subscription.organizationId} was canceled`,
        organizationId: subscription.organizationId,
        actor: user,
        data: { subscriptionId: id },
        entityType: 'subscription',
        entityId: id,
      });
      this.logger.log(
        `Subscription canceled (manual): sub=${id} by=${user.id}`,
      );
      return { ok: true, status: updated.status, billingSource: 'MANUAL' };
    }

    return this.cancelProvider(user, subscription, dto);
  }

  private async cancelProvider(
    _user: AuthenticatedUser,
    subscription: NonNullable<
      Awaited<ReturnType<typeof this.loadSubscription>>
    >,
    dto: CancelSubscriptionDto,
  ) {
    const ctx = await this.resolveProviderContext(subscription.providerId);
    try {
      const result = await ctx.provider.cancelSubscription(
        {
          subscriptionId: subscription.providerSubscriptionId as string,
          effectiveFrom: dto.effectiveFrom ?? 'next_billing_period',
          reason: dto.reason,
        },
        ctx.configuration,
      );

      const immediate =
        (dto.effectiveFrom ?? 'next_billing_period') === 'immediately';
      const effectiveAt = result.scheduledChange?.effectiveAt
        ? new Date(result.scheduledChange.effectiveAt)
        : immediate
          ? new Date()
          : null;

      await this.prisma.subscriptionScheduledChange.create({
        data: {
          subscriptionId: subscription.id,
          changeType: 'CANCEL',
          status: immediate ? 'APPLIED' : 'PENDING',
          effectiveAt,
          providerStatus: result.status,
          reason: dto.reason ?? null,
        },
      });

      if (immediate) await this.reconcileSubscription(subscription);

      this.logger.log(
        `Subscription canceled (provider): sub=${subscription.id} by=${_user.id}`,
      );
      return {
        ok: true,
        status: result.status,
        effectiveAt,
        billingSource: 'PROVIDER',
      };
    } catch (err) {
      this.logger.warn(
        `Provider subscription cancel failed: sub=${subscription.id}`,
        err,
      );
      raise('SUBSCRIPTION_CANCEL_FAILED');
    }
  }

  /** Pauses a subscription. MANUAL applies locally; PROVIDER schedules it. */
  async pause(user: AuthenticatedUser, id: string) {
    const subscription = await this.loadSubscription(id);

    if (subscription.billingSource === 'MANUAL') {
      if (subscription.status !== 'ACTIVE') raise('SUBSCRIPTION_NOT_ACTIVE');
      const updated = await this.prisma.organizationSubscription.update({
        where: { id },
        data: { status: 'PAUSED' },
      });
      await this.writeHistory(subscription, updated, 'PAUSED', {
        pausedBy: user.id,
      });
      await this.notifyLifecycle(
        subscription.organizationId,
        'PAUSED',
        updated,
      );
      await this.activities.record({
        category: ActivityCategory.SUBSCRIPTION,
        action: ActivityAction.PAUSED,
        title: 'Subscription paused',
        message: 'The organization subscription was paused',
        organizationId: subscription.organizationId,
        actor: user,
        data: { subscriptionId: id },
        entityType: 'subscription',
        entityId: id,
      });
      return { ok: true, status: updated.status, billingSource: 'MANUAL' };
    }

    const ctx = await this.resolveProviderContext(subscription.providerId);
    try {
      const result = await ctx.provider.updateSubscription(
        {
          subscriptionId: subscription.providerSubscriptionId as string,
          scheduledChange: {
            action: 'pause',
            effectiveFrom: 'next_billing_period',
          },
        },
        ctx.configuration,
      );
      const scheduledChange =
        await this.prisma.subscriptionScheduledChange.create({
          data: {
            subscriptionId: subscription.id,
            changeType: 'PAUSE',
            status: 'PENDING',
            effectiveAt: null,
            providerStatus: result.status,
            reason: 'Paused by admin',
          },
        });
      return {
        ok: true,
        status: result.status,
        billingSource: 'PROVIDER',
        scheduledChange: toSubscriptionScheduledChangeResponse(scheduledChange),
      };
    } catch (err) {
      this.logger.warn(
        `Provider subscription pause failed: sub=${subscription.id}`,
        err,
      );
      raise('SUBSCRIPTION_PAUSE_FAILED');
    }
  }

  /** Resumes a paused subscription (or clears a scheduled cancellation). */
  async resume(user: AuthenticatedUser, id: string) {
    const subscription = await this.loadSubscription(id);

    if (subscription.billingSource === 'MANUAL') {
      if (subscription.status !== 'PAUSED') raise('SUBSCRIPTION_NOT_RESUMABLE');
      const updated = await this.prisma.organizationSubscription.update({
        where: { id },
        data: { status: 'ACTIVE' },
      });
      await this.writeHistory(subscription, updated, 'RESUMED', {
        resumedBy: user.id,
      });
      await this.notifyLifecycle(
        subscription.organizationId,
        'RESUMED',
        updated,
      );
      await this.activities.record({
        category: ActivityCategory.SUBSCRIPTION,
        action: ActivityAction.RESUMED,
        title: 'Subscription resumed',
        message: 'The organization subscription was resumed',
        organizationId: subscription.organizationId,
        actor: user,
        data: { subscriptionId: id },
        entityType: 'subscription',
        entityId: id,
      });
      return { ok: true, status: updated.status, billingSource: 'MANUAL' };
    }

    const ctx = await this.resolveProviderContext(subscription.providerId);
    try {
      const result = await ctx.provider.resumeSubscription(
        {
          subscriptionId: subscription.providerSubscriptionId as string,
          effectiveFrom: 'immediately',
        },
        ctx.configuration,
      );
      await this.prisma.subscriptionScheduledChange.updateMany({
        where: {
          subscriptionId: subscription.id,
          changeType: 'CANCEL',
          status: 'PENDING',
        },
        data: { status: 'CANCELED', providerStatus: 'resumed' },
      });
      await this.reconcileSubscription(subscription);
      return { ok: true, status: result.status, billingSource: 'PROVIDER' };
    } catch (err) {
      this.logger.warn(
        `Provider subscription resume failed: sub=${subscription.id}`,
        err,
      );
      raise('SUBSCRIPTION_RESUME_FAILED');
    }
  }

  /** Changes the subscription's plan. MANUAL flips locally; PROVIDER delegates. */
  async changePlan(user: AuthenticatedUser, id: string, dto: ChangePlanDto) {
    const subscription = await this.loadSubscription(id);

    const target = await this.prisma.planPrice.findFirst({
      where: { id: dto.priceId, status: 'ACTIVE' },
      include: { plan: { select: { id: true, name: true } } },
    });
    if (!target) raise('PRICE_NOT_FOUND');
    if (target.id === subscription.planPriceId) raise('SUBSCRIPTION_SAME_PLAN');

    if (subscription.billingSource === 'MANUAL') {
      const updated = await this.prisma.organizationSubscription.update({
        where: { id },
        data: {
          planId: target.planId,
          planPriceId: target.id,
          currency: target.currency,
          amount: target.amount,
          billingInterval: target.billingInterval,
          billingIntervalCount: target.billingIntervalCount,
        },
      });
      await this.writeHistory(subscription, updated, 'PLAN_CHANGED', {
        changedBy: user.id,
      });
      await this.notifyLifecycle(
        subscription.organizationId,
        'PLAN_CHANGED',
        updated,
      );
      await this.activities.record({
        category: ActivityCategory.SUBSCRIPTION,
        action: ActivityAction.PLAN_CHANGED,
        title: `Plan changed to ${target.plan.name}`,
        message: `Subscription plan changed to ${target.plan.name}`,
        organizationId: subscription.organizationId,
        actor: user,
        data: {
          subscriptionId: id,
          planId: target.planId,
          planName: target.plan.name,
        },
        entityType: 'subscription',
        entityId: id,
      });
      const refreshed = await this.loadSubscriptionWithPlan(id);
      return {
        ok: true,
        billingSource: 'MANUAL',
        subscription: toOrganizationSubscriptionResponse(refreshed),
      };
    }

    if (!target.providerPriceId) raise('SUBSCRIPTION_PRICE_NOT_SYNCED');
    const ctx = await this.resolveProviderContext(subscription.providerId);
    try {
      const result = await ctx.provider.updateSubscription(
        {
          subscriptionId: subscription.providerSubscriptionId as string,
          providerPriceId: target.providerPriceId,
        },
        ctx.configuration,
      );
      const changeType =
        target.amount > subscription.amount ? 'UPGRADE' : 'DOWNGRADE';
      await this.prisma.subscriptionScheduledChange.create({
        data: {
          subscriptionId: subscription.id,
          changeType,
          status: 'APPLIED',
          targetPlanId: target.planId,
          targetPlanPriceId: target.id,
          effectiveAt: new Date(),
          providerStatus: result.status,
          reason: `Plan changed by admin from ${subscription.planId} to ${target.planId}`,
        },
      });
      await this.reconcileSubscription(subscription);
      return { ok: true, status: result.status, billingSource: 'PROVIDER' };
    } catch (err) {
      this.logger.warn(
        `Provider plan change failed: sub=${subscription.id}`,
        err,
      );
      raise('SUBSCRIPTION_CHANGE_FAILED');
    }
  }

  /**
   * Renews/extends a MANUAL subscription's billing period. Provider-backed
   * subscriptions renew through the provider itself and are rejected here.
   */
  async renew(user: AuthenticatedUser, id: string, dto: RenewSubscriptionDto) {
    const subscription = await this.loadSubscription(id);
    if (subscription.billingSource !== 'MANUAL') {
      raise('SUBSCRIPTION_MANUAL_ONLY');
    }

    const now = new Date();
    const periodEnd = dto.periodEnd
      ? new Date(dto.periodEnd)
      : this.addInterval(
          subscription.currentPeriodEnd ?? now,
          subscription.billingInterval,
          subscription.billingIntervalCount,
        );
    if (Number.isNaN(periodEnd.getTime())) raise('SUBSCRIPTION_RENEW_FAILED');

    const updated = await this.prisma.organizationSubscription.update({
      where: { id },
      data: {
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        nextBilledAt: periodEnd,
        firstBilledAt: subscription.firstBilledAt ?? now,
        startedAt: subscription.startedAt ?? now,
        canceledAt: null,
        trialStart: null,
        trialEnd: null,
      },
    });
    await this.writeHistory(subscription, updated, 'RENEWED', {
      renewedBy: user.id,
      reason: dto.reason ?? null,
    });
    await this.notifyLifecycle(subscription.organizationId, 'RENEWED', updated);
    await this.activities.record({
      category: ActivityCategory.SUBSCRIPTION,
      action: ActivityAction.RENEWED,
      title: 'Subscription renewed',
      message: `Billing period renewed until ${periodEnd.toISOString()}`,
      organizationId: subscription.organizationId,
      actor: user,
      data: { subscriptionId: id, periodEnd: periodEnd.toISOString() },
      entityType: 'subscription',
      entityId: id,
    });
    this.logger.log(`Subscription renewed (manual): sub=${id} by=${user.id}`);
    return { ok: true, currentPeriodEnd: periodEnd };
  }

  // ── Usage reset ───────────────────────────────────────────────────────────

  /**
   * Resets usage counters for the subscription's COUNT-limit features: the
   * current live counts are recorded as baselines so effective usage restarts
   * from zero for the remainder of the period. Used when an org reaches its
   * limit and settles locally with the platform owner.
   */
  async resetUsage(
    user: AuthenticatedUser,
    id: string,
    dto: ResetSubscriptionUsageDto,
  ) {
    const subscription = await this.loadSubscription(id);

    const planFeatures = await this.prisma.planFeature.findMany({
      where: {
        planId: subscription.planId,
        limit: { not: null },
        feature: { supportsLimit: true },
      },
      select: { featureId: true, feature: { select: { key: true } } },
    });

    const rows: Prisma.SubscriptionUsageResetCreateManyInput[] = [];
    for (const planFeature of planFeatures) {
      const liveCount = await this.entitlements.getLiveCount(
        subscription.organizationId,
        planFeature.feature.key,
      );
      rows.push({
        subscriptionId: id,
        featureId: planFeature.featureId,
        baselineCount: liveCount,
        reason: dto.reason ?? null,
        resetById: user.id,
      });
    }

    if (rows.length > 0) {
      await this.prisma.subscriptionUsageReset.createMany({ data: rows });
    }

    this.logger.log(
      `Usage reset: sub=${id} features=${rows.length} by=${user.id}`,
    );
    return {
      ok: true,
      resetFeatures: rows.length,
      resetAt: new Date().toISOString(),
    };
  }

  // ── Reconciliation ────────────────────────────────────────────────────────

  /**
   * Reconciles a provider-backed subscription against the provider's current
   * state. Used when a webhook was lost (or an immediate mutation needs
   * confirmation). Builds a webhook-shaped event from the provider snapshot
   * and replays it through the shared event processor.
   */
  async reconcile(user: AuthenticatedUser, id: string) {
    const subscription = await this.loadSubscription(id);
    if (subscription.billingSource !== 'PROVIDER') {
      raise('SUBSCRIPTION_PROVIDER_ONLY');
    }
    await this.reconcileSubscription(subscription);
    const refreshed = await this.loadSubscriptionWithPlan(id);
    this.logger.log(`Subscription reconciled: sub=${id} by=${user.id}`);
    return {
      ok: true,
      subscription: toOrganizationSubscriptionResponse(refreshed),
    };
  }

  /** Resolves a stuck PENDING checkout intent against the provider. */
  async reconcileIntent(user: AuthenticatedUser, intentId: string) {
    const intent = await this.prisma.organizationSubscriptionIntent.findUnique({
      where: { id: intentId },
      include: {
        organization: { select: { name: true } },
        plan: { select: { name: true } },
      },
    });
    if (!intent) raise('INTENT_NOT_FOUND');
    if (intent.status !== 'PENDING') raise('INTENT_ALREADY_RESOLVED');

    const ctx = await this.resolveProviderContext(intent.providerId);
    if (!ctx.provider.listSubscriptions || !ctx.provider.fetchSubscription) {
      raise('PROVIDER_CAPABILITY_MISSING');
    }

    const customer = await this.customers.getCustomer(
      intent.organizationId,
      intent.providerId,
    );
    const references = await ctx.provider.listSubscriptions(
      customer.providerCustomerId,
      ctx.configuration,
    );

    for (const reference of references) {
      const snapshot = await ctx.provider.fetchSubscription(
        reference.subscriptionId,
        ctx.configuration,
      );
      if (!snapshot) continue;
      const event: ProviderWebhookEvent = {
        eventId: `reconcile-intent:${intent.id}:${Date.now()}:${snapshot.subscriptionId}`,
        eventType: 'subscription.updated',
        occurredAt: new Date(),
        data: snapshot.data,
      };
      const applied = await this.subscriptionEvents.process(
        event,
        intent.providerId,
      );
      if (applied) {
        this.logger.log(
          `Intent reconciled: intent=${intent.id} org=${intent.organizationId} sub=${snapshot.subscriptionId} by=${user.id}`,
        );
        const refreshed = await this.loadSubscriptionWithPlan(
          (
            await this.prisma.organizationSubscription.findFirst({
              where: { organizationId: intent.organizationId },
              orderBy: { createdAt: 'desc' },
              select: { id: true },
            })
          )?.id ?? '',
        );
        return {
          ok: true,
          subscription: toOrganizationSubscriptionResponse(refreshed),
        };
      }
    }

    raise('SUBSCRIPTION_RECONCILE_NO_MATCH');
  }

  /** Pending checkouts across all orgs, for the admin reconcile queue. */
  async listPendingIntents() {
    const intents = await this.prisma.organizationSubscriptionIntent.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
      include: {
        organization: { select: { name: true } },
        plan: { select: { name: true } },
        provider: { select: { name: true } },
      },
    });
    return intents.map(toAdminPendingIntentResponse);
  }

  // ── Internals ─────────────────────────────────────────────────────────────

  private async reconcileSubscription(
    subscription: NonNullable<
      Awaited<ReturnType<typeof this.loadSubscription>>
    >,
  ): Promise<void> {
    if (subscription.billingSource !== 'PROVIDER') {
      raise('SUBSCRIPTION_PROVIDER_ONLY');
    }
    const providerId = subscription.providerId;
    const providerSubscriptionId = subscription.providerSubscriptionId;
    if (!providerId || !providerSubscriptionId) {
      raise('SUBSCRIPTION_PROVIDER_ONLY');
    }
    const ctx = await this.resolveProviderContext(providerId);
    if (!ctx.provider.fetchSubscription) raise('PROVIDER_CAPABILITY_MISSING');

    const snapshot = await ctx.provider.fetchSubscription(
      providerSubscriptionId,
      ctx.configuration,
    );
    if (!snapshot) raise('SUBSCRIPTION_RECONCILE_FAILED');

    const event: ProviderWebhookEvent = {
      eventId: `reconcile:${subscription.id}:${Date.now()}`,
      eventType: 'subscription.updated',
      occurredAt: new Date(),
      data: snapshot.data,
    };
    const applied = await this.subscriptionEvents.process(event, providerId);
    if (!applied) raise('SUBSCRIPTION_RECONCILE_FAILED');
  }

  private async resolveProviderContext(providerId: string | null) {
    if (!providerId) raise('SUBSCRIPTION_PROVIDER_ONLY');
    const providerRow = await this.prisma.billingProvider.findUnique({
      where: { id: providerId },
    });
    if (!providerRow) raise('PROVIDER_NOT_FOUND');
    if (providerRow.status !== 'ACTIVE') raise('PROVIDER_INACTIVE');

    const provider = this.registry.resolve(providerRow.providerKey);
    if (!provider) raise('UNSUPPORTED_PROVIDER_KEY');

    const stored = (providerRow.configuration ?? {}) as Record<string, unknown>;
    const configuration: ProviderConfiguration = {
      ...stored,
      environment: providerRow.environment,
    };
    if (!provider.isConfigured(configuration)) raise('PROVIDER_NOT_CONFIGURED');
    return { providerRow, provider, configuration };
  }

  private async loadSubscription(id: string) {
    const subscription = await this.prisma.organizationSubscription.findUnique({
      where: { id },
    });
    if (!subscription) raise('SUBSCRIPTION_NOT_FOUND');
    return subscription;
  }

  private async loadSubscriptionWithPlan(id: string) {
    const subscription = await this.prisma.organizationSubscription.findUnique({
      where: { id },
      include: { plan: { select: { name: true } } },
    });
    if (!subscription) raise('SUBSCRIPTION_NOT_FOUND');
    return subscription;
  }

  private async writeHistory(
    prev: {
      id: string;
      status: SubscriptionStatus;
      planId: string;
      planPriceId: string;
      amount: number;
      currency: string;
    },
    next: {
      status: SubscriptionStatus;
      planId: string;
      planPriceId: string;
      amount: number;
      currency: string;
    },
    eventType:
      | 'SUBSCRIBED'
      | 'TRIAL_STARTED'
      | 'PLAN_CHANGED'
      | 'RENEWED'
      | 'CANCELED'
      | 'PAUSED'
      | 'RESUMED',
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.prisma.subscriptionHistory.create({
      data: {
        subscriptionId: prev.id,
        eventType,
        fromStatus: prev.status,
        toStatus: next.status,
        fromPlanId: prev.planId,
        toPlanId: next.planId,
        fromPlanPriceId: prev.planPriceId,
        toPlanPriceId: next.planPriceId,
        providerEventId: null,
        amount: next.amount,
        currency: next.currency,
        metadata: metadata as Prisma.InputJsonValue,
      },
    });
  }

  /** Notify the org admins of a MANUAL subscription transition (immediate). */
  private async notifyLifecycle(
    organizationId: string,
    historyType: SubscriptionHistoryEventType,
    sub: {
      id: string;
      planId: string;
      amount: number;
      currency: string;
      billingInterval: BillingInterval;
      billingIntervalCount: number;
      currentPeriodEnd: Date | null;
      trialEnd?: Date | null;
    },
  ): Promise<void> {
    await this.notifications.notifySubscriptionLifecycle(
      organizationId,
      historyType,
      {
        id: sub.id,
        planId: sub.planId,
        amount: sub.amount,
        currency: sub.currency,
        billingInterval: sub.billingInterval,
        billingIntervalCount: sub.billingIntervalCount,
        currentPeriodEnd: sub.currentPeriodEnd,
        trialEnd: sub.trialEnd,
      },
    );
  }

  private addInterval(from: Date, interval: string, count: number): Date {
    const date = new Date(from);
    const n = count || 1;
    switch (interval) {
      case 'day':
        date.setDate(date.getDate() + n);
        break;
      case 'week':
        date.setDate(date.getDate() + 7 * n);
        break;
      case 'year':
        date.setFullYear(date.getFullYear() + n);
        break;
      default:
        date.setMonth(date.getMonth() + n);
    }
    return date;
  }
}
