import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { raise } from '@/common/errors/app-errors';
import { requireOrgId } from '@/common/helpers/org.helpers';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { SubscriptionScheduledChangeType, Prisma } from '@db';
import type { PaginationParams } from '@/common/helpers/pagination.helpers';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import type { ProviderConfiguration } from './providers/billing-provider.abstract';
import { ProviderRegistryService } from './providers/provider-registry.service';
import {
  isProviderSyncException,
  raiseProviderError,
} from './providers/provider.errors';
import { BillingCustomersService } from './billing-customers.service';
import { SubscriptionRequirementService } from '@/common/services/subscription-requirement.service';
import { ACTIVE_SUBSCRIPTION_STATUSES } from './billing.constants';
import {
  toOrganizationSubscriptionResponse,
  toSubscriptionHistoryResponse,
  toSubscriptionScheduledChangeResponse,
  toPendingCheckoutResponse,
} from './billing.serializers';
import type { CreateCheckoutDto } from './dto/create-checkout.dto';
import type { PreviewSubscriptionChangeDto } from './dto/preview-subscription-change.dto';
import type { ChangePlanDto } from './dto/change-plan.dto';
import type { CancelSubscriptionDto } from './dto/cancel-subscription.dto';
import type { ResumeSubscriptionDto } from './dto/resume-subscription.dto';

const APP_URL = process.env.APP_URL ?? 'http://localhost:3000';

/** How long an in-flight checkout claim stays valid before it can be retried. */
const CHECKOUT_INTENT_TTL_MS = 2 * 60 * 60 * 1000;

const HISTORY_EVENT_TYPES = [
  'SUBSCRIBED',
  'TRIAL_STARTED',
  'TRIAL_ENDED',
  'PLAN_CHANGED',
  'RENEWED',
  'CANCELED',
  'PAUSED',
  'RESUMED',
  'PAST_DUE',
  'RECOVERED',
  'EXPIRED',
] as const;

/**
 * Organization subscription lifecycle (Phase 3.1).
 *
 * The org-facing API only creates checkouts and reads the current
 * subscription. The local subscription row is written by the webhook event
 * processor (provider state is authoritative), so nothing here mutates
 * subscription state — checkout creation is the only provider side effect.
 */
@Injectable()
export class BillingSubscriptionsService {
  private readonly logger = new Logger(BillingSubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ProviderRegistryService,
    private readonly settingsCache: SettingsCacheService,
    private readonly customers: BillingCustomersService,
    private readonly requirements: SubscriptionRequirementService,
  ) {}

  /**
   * Combined billing status for the org UI: the current subscription (if any),
   * the pending (in-flight) checkout intent (if any), plus whether the
   * subscription requirement is enforced for the org type.
   */
  async getBillingStatus(organizationId: string) {
    const [subscription, restriction, pendingCheckout] = await Promise.all([
      this.getCurrentSubscription(organizationId),
      this.requirements.getRestriction(organizationId),
      this.getPendingCheckout(organizationId),
    ]);
    return { subscription, restriction, pendingCheckout };
  }

  /**
   * In-flight checkout for the organization, if any. Surfaced so the UI can
   * show a "subscription activating" state between payment and webhook
   * confirmation and block a second purchase while a checkout is pending.
   * Expired claims are ignored (the createCheckout path re-expires them).
   */
  async getPendingCheckout(organizationId: string) {
    const intent = await this.prisma.organizationSubscriptionIntent.findFirst({
      where: {
        organizationId,
        status: 'PENDING',
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
      include: { plan: { select: { name: true } } },
    });
    return intent ? toPendingCheckoutResponse(intent) : null;
  }

  /**
   * Abandons the org's in-flight checkout claim so the org is unblocked without
   * waiting for the intent TTL. This is the "cancel activation" action on the
   * billing UI — used when a user leaves a hosted checkout without paying.
   * Safe and idempotent: no provider subscription exists yet, so there is
   * nothing to cancel on the provider; the claim is simply released. If a
   * webhook later confirms a real subscription it still lands regardless.
   */
  async abandonCheckout(organizationId: string) {
    const result = await this.prisma.organizationSubscriptionIntent.updateMany({
      where: { organizationId, status: 'PENDING' },
      data: { status: 'EXPIRED' },
    });
    this.logger.log(
      `Checkout claim abandoned: org=${organizationId} expired=${result.count}`,
    );
    return { ok: true, expired: result.count };
  }

  /** Current (active/trialing) subscription for the organization, if any. */
  async getCurrentSubscription(organizationId: string) {
    const subscription = await this.prisma.organizationSubscription.findFirst({
      where: {
        organizationId,
        status: { in: [...ACTIVE_SUBSCRIPTION_STATUSES] },
      },
      orderBy: { createdAt: 'desc' },
      include: { plan: { select: { name: true } } },
    });
    return subscription
      ? toOrganizationSubscriptionResponse(subscription)
      : null;
  }

  /**
   * Latest subscription for the organization, regardless of status. Used by the
   * org-facing subscription page so a cancelled/paused subscription still
   * renders its plan info and history instead of falling back to the empty
   * state. Never used for access gating (that stays active-only).
   */
  async getLatestSubscription(organizationId: string) {
    const subscription = await this.prisma.organizationSubscription.findFirst({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: { plan: { select: { name: true } } },
    });
    return subscription
      ? toOrganizationSubscriptionResponse(subscription)
      : null;
  }

  /**
   * Creates a Paddle-hosted checkout for the selected plan price. Validates
   * plan availability for the org type, enforces the one-active-subscription
   * rule, resolves (or creates) the provider customer, and delegates checkout
   * creation to the provider.
   */
  async createCheckout(user: AuthenticatedUser, dto: CreateCheckoutDto) {
    const settings = await this.settingsCache.getSettings();
    if (!settings.billingEnabled) raise('BILLING_DISABLED');

    const organizationId = requireOrgId(user);
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { type: true, name: true },
    });
    if (!org) raise('ORG_NOT_FOUND');

    const plan = await this.prisma.plan.findFirst({
      where: {
        id: dto.planId,
        organizationType: org.type,
        status: 'ACTIVE',
      },
    });
    if (!plan) raise('PLAN_NOT_AVAILABLE');

    const price = await this.prisma.planPrice.findFirst({
      where: { id: dto.priceId, planId: plan.id, status: 'ACTIVE' },
      include: { provider: true },
    });
    if (!price) raise('PRICE_NOT_FOUND');
    if (!price.providerPriceId || !price.providerId) {
      raise('SUBSCRIPTION_PRICE_NOT_SYNCED');
    }
    const providerRow = price.provider;
    if (!providerRow) raise('PROVIDER_NOT_FOUND');
    if (providerRow.status !== 'ACTIVE') raise('PROVIDER_INACTIVE');
    if (providerRow.environment !== settings.billingMode) {
      raise('PROVIDER_ENVIRONMENT_MISMATCH');
    }

    const provider = this.registry.resolve(providerRow.providerKey);
    if (!provider) raise('UNSUPPORTED_PROVIDER_KEY');
    const stored = (providerRow.configuration ?? {}) as Record<string, unknown>;
    const configuration: ProviderConfiguration = {
      ...stored,
      environment: providerRow.environment,
    };
    if (!provider.isConfigured(configuration)) raise('PROVIDER_NOT_CONFIGURED');

    const existingActive = await this.prisma.organizationSubscription.findFirst(
      {
        where: {
          organizationId,
          status: { in: [...ACTIVE_SUBSCRIPTION_STATUSES] },
        },
      },
    );
    if (existingActive) raise('SUBSCRIPTION_ACTIVE_EXISTS');

    // Expire stale claims so an abandoned checkout never blocks the org, then
    // atomically claim the org for this checkout. The partial unique index on
    // (organizationId) WHERE status = 'PENDING' makes concurrent requests from
    // the same org fail here — the race where two admins both start a
    // subscription is closed at the database level, not just with a check.
    await this.prisma.organizationSubscriptionIntent.updateMany({
      where: {
        organizationId,
        status: 'PENDING',
        expiresAt: { lt: new Date() },
      },
      data: { status: 'EXPIRED' },
    });

    let intentId: string;
    try {
      const intent = await this.prisma.organizationSubscriptionIntent.create({
        data: {
          organizationId,
          providerId: providerRow.id,
          planId: plan.id,
          planPriceId: price.id,
          expiresAt: new Date(Date.now() + CHECKOUT_INTENT_TTL_MS),
        },
        select: { id: true },
      });
      intentId = intent.id;
    } catch (err) {
      if ((err as Record<string, unknown>).code === 'P2002') {
        raise('SUBSCRIPTION_CHECKOUT_IN_PROGRESS');
      }
      throw err;
    }

    const mapping = await this.prisma.planProvider.findFirst({
      where: { planId: plan.id, providerId: providerRow.id },
    });
    if (!mapping?.providerProductId) raise('SUBSCRIPTION_PRICE_NOT_SYNCED');

    const customer = await this.customers.getOrCreateCustomer(
      organizationId,
      providerRow.id,
    );

    const trial =
      dto.applyTrial && plan.allowTrial && plan.trialDuration
        ? {
            duration: plan.trialDuration,
            durationUnit: plan.trialDurationUnit ?? 'day',
          }
        : undefined;

    const successUrl = dto.successUrl ?? `${APP_URL}/billing/checkout/success`;
    const cancelUrl = dto.cancelUrl ?? `${APP_URL}/billing/checkout/cancel`;

    try {
      const checkout = await provider.createCheckout(
        {
          planId: plan.id,
          providerProductId: mapping.providerProductId,
          providerPriceId: price.providerPriceId,
          customerId: customer.providerCustomerId,
          successUrl,
          cancelUrl,
          appOrganizationId: organizationId,
          appPlanId: plan.id,
          appPriceId: price.id,
          currency: price.currency,
          amount: price.amount,
          billingInterval: price.billingInterval,
          billingIntervalCount: price.billingIntervalCount,
          trial,
        },
        configuration,
      );

      // Record the provider checkout id on the claim. The intent stays PENDING
      // until the webhook confirms the subscription; only then is it completed.
      await this.prisma.organizationSubscriptionIntent.update({
        where: { id: intentId },
        data: { checkoutId: checkout.checkoutId ?? null },
      });

      this.logger.log(
        `Checkout created: org=${organizationId} plan=${plan.id} price=${price.id} provider=${providerRow.providerKey}`,
      );
      return checkout;
    } catch (err) {
      // Release the claim so a failed checkout never blocks a retry.
      await this.prisma.organizationSubscriptionIntent.updateMany({
        where: { id: intentId, status: 'PENDING' },
        data: { status: 'EXPIRED' },
      });
      if (
        isProviderSyncException(err) &&
        err.kind !== 'sync_failed' &&
        err.kind !== 'not_found'
      ) {
        raiseProviderError(err.kind);
      }
      this.logger.warn(
        `Checkout creation failed: org=${organizationId} plan=${plan.id}`,
        err,
      );
      raise('CHECKOUT_CREATION_FAILED');
    }
  }

  // ── Subscription management (Phase 3.2) ──────────────────────────────────

  /**
   * Previews a plan change on the current subscription without applying it.
   * Returns the prorated charge/credit due immediately plus the target plan
   * so the UI can confirm the change before committing.
   */
  async previewChange(
    user: AuthenticatedUser,
    dto: PreviewSubscriptionChangeDto,
  ) {
    const organizationId = requireOrgId(user);
    const ctx = await this.resolveLifecycleContext(organizationId);
    this.requireActive(ctx.subscription.status);

    const target = await this.resolveTargetPrice(
      ctx.subscription.providerId,
      dto.priceId,
    );

    try {
      const preview = await ctx.provider.previewSubscriptionChange(
        {
          subscriptionId: ctx.subscription.providerSubscriptionId,
          providerPriceId: target.providerPriceId as string,
        },
        ctx.configuration,
      );
      return {
        current: toOrganizationSubscriptionResponse(ctx.subscription),
        targetPlan: {
          id: target.planId,
          name: target.plan.name,
        },
        targetPrice: {
          id: target.id,
          currency: target.currency,
          amount: target.amount,
          billingInterval: target.billingInterval,
          billingIntervalCount: target.billingIntervalCount,
        },
        preview,
      };
    } catch (err) {
      if (
        isProviderSyncException(err) &&
        err.kind !== 'sync_failed' &&
        err.kind !== 'not_found'
      ) {
        raiseProviderError(err.kind);
      }
      this.logger.warn(
        `Subscription change preview failed: org=${organizationId} sub=${ctx.subscription.id}`,
        err,
      );
      raise('SUBSCRIPTION_PREVIEW_FAILED');
    }
  }

  /**
   * Changes the current subscription to a new plan price. Paddle applies the
   * change immediately (with proration) and emits a `subscription.updated`
   * webhook that syncs the local row and writes the PLAN_CHANGED history
   * entry. This service only records the scheduled-change audit row for the
   * action taken.
   */
  async changePlan(user: AuthenticatedUser, dto: ChangePlanDto) {
    const organizationId = requireOrgId(user);
    const ctx = await this.resolveLifecycleContext(organizationId);
    this.requireActive(ctx.subscription.status);

    const target = await this.resolveTargetPrice(
      ctx.subscription.providerId,
      dto.priceId,
    );
    if (target.id === ctx.subscription.planPriceId) {
      raise('SUBSCRIPTION_SAME_PLAN');
    }

    // Log the context before attempting change
    this.logger.log(
      `[changePlan] Attempting plan change for org=${organizationId}`,
      {
        currentSubscription: {
          id: ctx.subscription.id,
          providerSubscriptionId: ctx.subscription.providerSubscriptionId,
          planId: ctx.subscription.planId,
          planPriceId: ctx.subscription.planPriceId,
          providerId: ctx.subscription.providerId,
        },
        targetPrice: {
          id: target.id,
          providerPriceId: target.providerPriceId,
          planId: target.planId,
          amount: target.amount,
          currency: target.currency,
        },
        requestedPriceId: dto.priceId,
      },
    );

    try {
      const result = await ctx.provider.updateSubscription(
        {
          subscriptionId: ctx.subscription.providerSubscriptionId,
          providerPriceId: target.providerPriceId as string,
        },
        ctx.configuration,
      );

      const changeType: SubscriptionScheduledChangeType =
        target.amount > ctx.subscription.amount ? 'UPGRADE' : 'DOWNGRADE';
      const scheduledChange =
        await this.prisma.subscriptionScheduledChange.create({
          data: {
            subscriptionId: ctx.subscription.id,
            changeType,
            status: 'APPLIED',
            targetPlanId: target.planId,
            targetPlanPriceId: target.id,
            effectiveAt: new Date(),
            providerStatus: result.status,
            reason: `Plan changed from ${ctx.subscription.planId} to ${target.planId}`,
          },
        });

      this.logger.log(
        `Subscription plan changed: org=${organizationId} sub=${ctx.subscription.providerSubscriptionId} to=${target.id}`,
      );
      return {
        ok: true,
        status: result.status,
        scheduledChange: toSubscriptionScheduledChangeResponse(scheduledChange),
      };
    } catch (err) {
      if (
        isProviderSyncException(err) &&
        err.kind !== 'sync_failed' &&
        err.kind !== 'not_found'
      ) {
        // Log detailed error before re-throwing
        console.error(
          `[BillingService] ProviderSyncException caught in changePlan:`,
          {
            organizationId,
            subscriptionId: ctx.subscription.id,
            kind: err.kind,
            message: err.message,
            providerErrorCode: err.providerErrorCode,
            retryable: err.retryable,
            cause: err.cause,
            target: {
              priceId: dto.priceId,
              providerPriceId: target.providerPriceId,
              planId: target.planId,
            },
            current: {
              subscriptionId: ctx.subscription.providerSubscriptionId,
              planId: ctx.subscription.planId,
              planPriceId: ctx.subscription.planPriceId,
            },
          },
        );
        this.logger.error(
          `Subscription plan change failed: org=${organizationId} sub=${ctx.subscription.id} kind=${err.kind}`,
          {
            kind: err.kind,
            message: err.message,
            providerErrorCode: err.providerErrorCode,
            cause: err.cause,
            target: {
              priceId: dto.priceId,
              providerPriceId: target.providerPriceId,
              planId: target.planId,
            },
            current: {
              subscriptionId: ctx.subscription.providerSubscriptionId,
              planId: ctx.subscription.planId,
              planPriceId: ctx.subscription.planPriceId,
            },
          },
        );
        raiseProviderError(err.kind);
      }
      console.error(`[BillingService] General error in changePlan:`, {
        organizationId,
        subscriptionId: ctx.subscription.id,
        error: err instanceof Error ? err.message : String(err),
      });
      this.logger.warn(
        `Subscription plan change failed: org=${organizationId} sub=${ctx.subscription.id}`,
        err,
      );
      raise('SUBSCRIPTION_CHANGE_FAILED');
    }
  }

  /**
   * Cancels the current subscription. With `effectiveFrom` =
   * `next_billing_period` Paddle schedules the cancellation (status stays
   * active until period end) and the scheduled-change row stays PENDING until
   * the provider webhook confirms; with `immediately` the cancel is applied
   * right away and the row is marked APPLIED.
   */
  async cancelSubscription(
    user: AuthenticatedUser,
    dto: CancelSubscriptionDto,
  ) {
    const organizationId = requireOrgId(user);
    const ctx = await this.resolveLifecycleContext(organizationId);
    this.requireActive(ctx.subscription.status);

    try {
      const result = await ctx.provider.cancelSubscription(
        {
          subscriptionId: ctx.subscription.providerSubscriptionId,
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

      const scheduledChange =
        await this.prisma.subscriptionScheduledChange.create({
          data: {
            subscriptionId: ctx.subscription.id,
            changeType: 'CANCEL',
            status: immediate ? 'APPLIED' : 'PENDING',
            effectiveAt,
            providerStatus: result.status,
            reason: dto.reason ?? null,
          },
        });

      this.logger.log(
        `Subscription canceled: org=${organizationId} sub=${ctx.subscription.providerSubscriptionId} immediate=${immediate}`,
      );
      return {
        ok: true,
        status: result.status,
        effectiveAt,
        scheduledChange: toSubscriptionScheduledChangeResponse(scheduledChange),
      };
    } catch (err) {
      if (
        isProviderSyncException(err) &&
        err.kind !== 'sync_failed' &&
        err.kind !== 'not_found'
      ) {
        raiseProviderError(err.kind);
      }
      this.logger.warn(
        `Subscription cancellation failed: org=${organizationId} sub=${ctx.subscription.id}`,
        err,
      );
      raise('SUBSCRIPTION_CANCEL_FAILED');
    }
  }

  /**
   * Resumes a paused subscription (or one with a pending scheduled
   * cancellation). The scheduled-change row is recorded as APPLIED; the
   * `subscription.updated` webhook syncs the local status and writes history.
   */
  async resumeSubscription(
    user: AuthenticatedUser,
    dto: ResumeSubscriptionDto,
  ) {
    const organizationId = requireOrgId(user);
    const ctx = await this.resolveLifecycleContext(organizationId);

    const pendingCancel =
      await this.prisma.subscriptionScheduledChange.findFirst({
        where: {
          subscriptionId: ctx.subscription.id,
          changeType: 'CANCEL',
          status: 'PENDING',
        },
      });
    if (ctx.subscription.status !== 'PAUSED' && !pendingCancel) {
      raise('SUBSCRIPTION_NOT_RESUMABLE');
    }

    try {
      const result = await ctx.provider.resumeSubscription(
        {
          subscriptionId: ctx.subscription.providerSubscriptionId,
          effectiveFrom: dto.effectiveFrom ?? 'immediately',
        },
        ctx.configuration,
      );

      const scheduledChange =
        await this.prisma.subscriptionScheduledChange.create({
          data: {
            subscriptionId: ctx.subscription.id,
            changeType: 'RESUME',
            status: 'APPLIED',
            effectiveAt: new Date(),
            providerStatus: result.status,
          },
        });

      await this.prisma.subscriptionScheduledChange.updateMany({
        where: {
          subscriptionId: ctx.subscription.id,
          changeType: 'CANCEL',
          status: 'PENDING',
        },
        data: { status: 'CANCELED', providerStatus: 'resumed' },
      });

      this.logger.log(
        `Subscription resumed: org=${organizationId} sub=${ctx.subscription.providerSubscriptionId}`,
      );
      return {
        ok: true,
        status: result.status,
        scheduledChange: toSubscriptionScheduledChangeResponse(scheduledChange),
      };
    } catch (err) {
      if (
        isProviderSyncException(err) &&
        err.kind !== 'sync_failed' &&
        err.kind !== 'not_found'
      ) {
        raiseProviderError(err.kind);
      }
      this.logger.warn(
        `Subscription resume failed: org=${organizationId} sub=${ctx.subscription.id}`,
        err,
      );
      raise('SUBSCRIPTION_RESUME_FAILED');
    }
  }

  /** Recent lifecycle history for the organization's latest subscription. */
  async getSubscriptionHistory(
    organizationId: string,
    params: PaginationParams,
    search?: string,
  ) {
    const subscription = await this.prisma.organizationSubscription.findFirst({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (!subscription) {
      return toPaginatedResult([], 0, params.page, params.limit);
    }

    const where = await this.buildHistoryWhere(subscription.id, search);
    const [history, total] = await Promise.all([
      this.prisma.subscriptionHistory.findMany({
        where,
        orderBy: params.orderBy,
        skip: params.skip,
        take: params.take,
      }),
      this.prisma.subscriptionHistory.count({ where }),
    ]);

    const planNames = await this.resolveHistoryPlanNames(history);

    return toPaginatedResult(
      history.map((entry) => toSubscriptionHistoryResponse(entry, planNames)),
      total,
      params.page,
      params.limit,
    );
  }

  /** Resolves names for every plan referenced by a history page. */
  private async resolveHistoryPlanNames(
    history: { fromPlanId: string | null; toPlanId: string | null }[],
  ): Promise<Map<string, string>> {
    const planIds = Array.from(
      new Set(
        history.flatMap((entry) =>
          entry.fromPlanId || entry.toPlanId
            ? [entry.fromPlanId, entry.toPlanId].filter(
                (id): id is string => id !== null,
              )
            : [],
        ),
      ),
    );
    if (planIds.length === 0) return new Map();
    const plans = await this.prisma.plan.findMany({
      where: { id: { in: planIds } },
      select: { id: true, name: true },
    });
    return new Map(plans.map((plan) => [plan.id, plan.name]));
  }

  /**
   * Search matches the event type, the provider event id, and plan names of
   * the affected plans (from/to) so a query like "standard" surfaces every
   * entry that moved onto/off the Standard plan.
   */
  private async buildHistoryWhere(
    subscriptionId: string,
    search?: string,
  ): Promise<Prisma.SubscriptionHistoryWhereInput> {
    const term = search?.trim();
    if (!term) return { subscriptionId };

    const planIds = (
      await this.prisma.plan.findMany({
        where: { name: { contains: term, mode: 'insensitive' } },
        select: { id: true },
      })
    ).map((plan) => plan.id);

    const eventTypes = HISTORY_EVENT_TYPES.filter((eventType) =>
      eventType.includes(term.toUpperCase()),
    );

    const or: Prisma.SubscriptionHistoryWhereInput['OR'] = [];
    if (eventTypes.length > 0) {
      or.push({ eventType: { in: eventTypes } });
    }
    or.push({ providerEventId: { contains: term, mode: 'insensitive' } });
    if (planIds.length > 0) {
      or.push({ fromPlanId: { in: planIds } }, { toPlanId: { in: planIds } });
    }

    return { subscriptionId, OR: or };
  }

  /** Pending scheduled changes for the organization's latest subscription. */
  async getScheduledChanges(organizationId: string) {
    const subscription = await this.prisma.organizationSubscription.findFirst({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (!subscription) return [];
    const changes = await this.prisma.subscriptionScheduledChange.findMany({
      where: { subscriptionId: subscription.id, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });
    return changes.map(toSubscriptionScheduledChangeResponse);
  }

  // ── Internals (Phase 3.2) ────────────────────────────────────────────────

  private async resolveLifecycleContext(organizationId: string) {
    const subscription = await this.prisma.organizationSubscription.findFirst({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        plan: { select: { id: true, name: true } },
        planPrice: { include: { provider: true } },
      },
    });
    if (!subscription) raise('SUBSCRIPTION_NOT_FOUND');
    // Org-facing lifecycle operations are only meaningful for provider-backed
    // subscriptions; a MANUAL grant has no provider row to act on.
    const providerId = subscription.providerId;
    const providerSubscriptionId = subscription.providerSubscriptionId;
    if (!providerId || !providerSubscriptionId) {
      raise('SUBSCRIPTION_PROVIDER_ONLY');
    }

    const providerRow = subscription.planPrice?.provider;
    if (!providerRow) raise('PROVIDER_NOT_FOUND');

    const provider = this.registry.resolve(providerRow.providerKey);
    if (!provider) raise('UNSUPPORTED_PROVIDER_KEY');

    const stored = (providerRow.configuration ?? {}) as Record<string, unknown>;
    const configuration: ProviderConfiguration = {
      ...stored,
      environment: providerRow.environment,
    };
    if (!provider.isConfigured(configuration)) raise('PROVIDER_NOT_CONFIGURED');

    return {
      subscription: { ...subscription, providerId, providerSubscriptionId },
      provider,
      configuration,
    };
  }

  private async resolveTargetPrice(providerId: string, priceId: string) {
    const price = await this.prisma.planPrice.findFirst({
      where: { id: priceId, providerId, status: 'ACTIVE' },
      include: { plan: { select: { id: true, name: true } } },
    });
    if (!price) raise('PRICE_NOT_FOUND');
    if (!price.providerPriceId) raise('SUBSCRIPTION_PRICE_NOT_SYNCED');
    return price;
  }

  private requireActive(
    status: string,
  ): asserts status is (typeof ACTIVE_SUBSCRIPTION_STATUSES)[number] {
    if (!ACTIVE_SUBSCRIPTION_STATUSES.includes(status as never)) {
      raise('SUBSCRIPTION_NOT_ACTIVE');
    }
  }
}
