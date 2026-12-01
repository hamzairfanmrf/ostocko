import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import {
  ACTIVE_SUBSCRIPTION_STATUSES,
  FEATURE_KEYS,
} from './billing.constants';
import {
  BillingEntitlementsService,
  EntitlementCheck,
} from './billing-entitlements.service';

export type PaywallIntent = 'create' | 'list' | 'detail';
export type PaywallReason =
  | 'no_subscription'
  | 'subscription_expired'
  | 'feature_disabled'
  | 'limit_reached'
  | null;

export interface PaywallTeaser {
  id: string;
  count: number;
}

export interface PaywallContext {
  feature: string;
  intent: PaywallIntent;
  /** True when the requested action is blocked and the paywall modal must show. */
  blocked: boolean;
  reason: PaywallReason;
  subscription: {
    status: string | null;
    planName: string | null;
    planLabel: string | null;
    trialEnd: string | null;
    cancelAt: string | null;
  };
  check: EntitlementCheck;
  upsell: {
    /** Frontend maps this template id + params to localized copy. */
    template:
      | 'no_subscription'
      | 'subscription_expired'
      | 'feature_disabled'
      | 'limit_reached'
      | 'allowed';
    params: Record<string, number | string | null>;
    /** Real computed numbers the modal can render as compelling "teasers". */
    teasers: PaywallTeaser[];
  };
}

/**
 * Paywall Context (Phase 4.5).
 *
 * Computes everything a frontend paywall modal needs to render, with REAL
 * numbers pulled from the database — never stubs:
 *
 * - subscription / plan state (active, trialing, expired, canceled)
 * - feature entitlement (usage vs limit)
 * - teaser counts for the current screen (e.g. "15 quotations, 2 matching
 *   your exact requirements, 5 suppliers covering every product")
 * - a template id + params the UI turns into localized headline/message copy
 *
 * The endpoint is intentionally read-only and never throws on a blocked org:
 * it returns a full decision object so the UI can decide to render a modal,
 * disable a button, or proceed.
 */
@Injectable()
export class BillingPaywallService {
  private readonly logger = new Logger(BillingPaywallService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: BillingEntitlementsService,
  ) {}

  /**
   * Build the paywall context for a feature + screen intent.
   *
   * @param organizationId Org context.
   * @param featureKey     Billing feature key (FEATURE_KEYS).
   * @param intent         What screen the user is on.
   * @param resourceId     For intent=detail — the resource id (e.g. RFQ id)
   *                       whose sub-data is gated.
   */
  async getContext(
    organizationId: string,
    featureKey: string,
    intent: PaywallIntent,
    resourceId?: string,
  ): Promise<PaywallContext> {
    const check = await this.entitlements.checkFeature(
      organizationId,
      featureKey,
    );
    const subscription = await this.getSubscriptionSnapshot(organizationId);

    const reason = this.resolveReason(check, subscription);
    const blocked = !check.allowed || (intent === 'list' && check.limitReached);

    const teasers = await this.buildTeasers(
      organizationId,
      featureKey,
      intent,
      resourceId,
      check,
    );

    const upsell: PaywallContext['upsell'] = {
      template: blocked ? (reason ?? 'limit_reached') : 'allowed',
      params: {
        usage: check.usage,
        limit: check.limit,
        remaining:
          check.limit !== null && check.usage !== null
            ? Math.max(0, check.limit - check.usage)
            : null,
        planName: subscription.planName,
      },
      teasers,
    };

    return {
      feature: featureKey,
      intent,
      blocked,
      reason,
      subscription: {
        status: subscription.status,
        planName: subscription.planName,
        planLabel: subscription.planLabel,
        trialEnd: subscription.trialEnd?.toISOString() ?? null,
        cancelAt: subscription.cancelAt?.toISOString() ?? null,
      },
      check,
      upsell,
    };
  }

  /**
   * Assert a feature is allowed (for API guards). Delegates to the
   * entitlements service; throws a structured error when blocked.
   */
  async assertFeatureAllowed(
    organizationId: string,
    featureKey: string,
  ): Promise<void> {
    return this.entitlements.assertFeatureAllowed(organizationId, featureKey);
  }

  // -------------------------------------------------------------------------
  // Subscription / plan snapshot
  // -------------------------------------------------------------------------

  private async getSubscriptionSnapshot(organizationId: string): Promise<{
    status: string | null;
    planName: string | null;
    planLabel: string | null;
    trialEnd: Date | null;
    cancelAt: Date | null;
  }> {
    const sub = await this.prisma.organizationSubscription.findFirst({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        plan: { select: { name: true, label: true } },
      },
    });

    if (!sub) {
      return {
        status: null,
        planName: null,
        planLabel: null,
        trialEnd: null,
        cancelAt: null,
      };
    }

    return {
      status: sub.status,
      planName: sub.plan.name,
      planLabel: sub.plan.label ?? null,
      trialEnd: sub.trialEnd,
      cancelAt: sub.canceledAt,
    };
  }

  // -------------------------------------------------------------------------
  // Reason resolution
  // -------------------------------------------------------------------------

  private resolveReason(
    check: EntitlementCheck,
    subscription: { status: string | null },
  ): PaywallReason {
    if (check.allowed) return null;

    if (
      subscription.status &&
      !ACTIVE_SUBSCRIPTION_STATUSES.includes(subscription.status as never)
    ) {
      return 'subscription_expired';
    }

    return check.reason ?? 'no_subscription';
  }

  // -------------------------------------------------------------------------
  // List entitlement block
  // -------------------------------------------------------------------------

  /**
   * Entitlement metadata attached to paginated list responses so the UI knows
   * whether pagination beyond the returned page is locked and how many rows
   * are hidden behind the paywall (real numbers).
   */
  async getListEntitlement(
    organizationId: string,
    featureKey: string,
    total: number,
    take: number,
  ): Promise<{
    paginationLocked: boolean;
    feature: string | null;
    reason: PaywallReason;
    usage: number | null;
    limit: number | null;
    hiddenCount: number;
    planName: string | null;
  }> {
    const check = await this.entitlements.checkFeature(
      organizationId,
      featureKey,
    );
    const subscription = await this.getSubscriptionSnapshot(organizationId);
    const reason = this.resolveReason(check, subscription);

    const restricted = check.reason === 'no_subscription';
    const locked = restricted || check.limitReached;

    const hiddenCount = restricted
      ? Math.max(0, total - take)
      : check.limit !== null
        ? Math.max(0, total - check.limit)
        : 0;

    return {
      paginationLocked: locked && hiddenCount > 0,
      feature: featureKey,
      reason,
      usage: check.usage,
      limit: check.limit,
      hiddenCount,
      planName: subscription.planName,
    };
  }

  // -------------------------------------------------------------------------
  // Teaser computation (real numbers only)
  // -------------------------------------------------------------------------

  private async buildTeasers(
    organizationId: string,
    featureKey: string,
    intent: PaywallIntent,
    resourceId: string | undefined,
    check: EntitlementCheck,
  ): Promise<PaywallTeaser[]> {
    // Hidden-count for list screens: how many rows exist beyond what the plan
    // lets the org view. e.g. "Unlock to see 20 more RFQs".
    if (intent === 'list' && check.limit !== null && check.usage !== null) {
      return [
        { id: 'total', count: check.usage },
        { id: 'hidden', count: Math.max(0, check.usage - check.limit) },
      ];
    }

    // RFQ create — tease what's waiting on the procurement pipeline.
    if (featureKey === FEATURE_KEYS.RFQ && intent === 'create') {
      const [activeRfqs, awaitingQuotes] = await Promise.all([
        this.prisma.rfq.count({
          where: {
            organizationId,
            deletedAt: null,
            status: { in: ['SENT', 'IN_REVIEW'] },
          },
        }),
        this.prisma.quotation.count({
          where: {
            deletedAt: null,
            rfq: { organizationId, status: { in: ['SENT', 'IN_REVIEW'] } },
          },
        }),
      ]);
      return [
        { id: 'activeRfqs', count: activeRfqs },
        { id: 'awaitingQuotes', count: awaitingQuotes },
      ];
    }

    // RFQ detail — the flagship "unlock" teaser set. Applies whether the gating
    // feature is the RFQ itself, the quotation view, or the comparison surface.
    if (
      intent === 'detail' &&
      resourceId &&
      (featureKey === FEATURE_KEYS.RFQ || featureKey === FEATURE_KEYS.QUOTATION)
    ) {
      return this.buildRfqDetailTeasers(organizationId, resourceId);
    }

    // Quotation comparison detail — tease the comparison matrix.
    if (
      featureKey === FEATURE_KEYS.QUOTATION_COMPARISON &&
      intent === 'detail' &&
      resourceId
    ) {
      return this.buildComparisonTeasers(organizationId, resourceId);
    }

    // Supplier management — tease the supplier base.
    if (featureKey === FEATURE_KEYS.SUPPLIER_MANAGEMENT && intent === 'list') {
      const [total, active] = await Promise.all([
        this.prisma.externalSupplier.count({
          where: { pharmacyId: organizationId, deletedAt: null },
        }),
        this.prisma.externalSupplier.count({
          where: {
            pharmacyId: organizationId,
            deletedAt: null,
            status: 'ACTIVE',
          },
        }),
      ]);
      return [
        { id: 'totalSuppliers', count: total },
        { id: 'activeSuppliers', count: active },
      ];
    }

    return [];
  }

  private async buildRfqDetailTeasers(
    organizationId: string,
    rfqId: string,
  ): Promise<PaywallTeaser[]> {
    const rfq = await this.prisma.rfq.findFirst({
      where: { id: rfqId, organizationId, deletedAt: null },
      select: {
        id: true,
        items: { where: { deletedAt: null }, select: { id: true } },
      },
    });
    if (!rfq) return [];

    const itemIds = new Set(rfq.items.map((i) => i.id));

    const quotations = await this.prisma.quotation.findMany({
      where: { rfqId, deletedAt: null, isLatestVersion: true },
      select: {
        id: true,
        organizationId: true,
        externalSupplierId: true,
        items: { where: { deletedAt: null }, select: { rfqItemId: true } },
      },
    });

    // A quotation "matches your exact requirements" when it quotes every RFQ
    // item — full product coverage.
    const matching = quotations.filter((q) => {
      const quoted = new Set(q.items.map((i) => i.rfqItemId));
      return itemIds.size > 0 && [...itemIds].every((id) => quoted.has(id));
    });

    const fullCoverageSuppliers = new Set(
      matching.map((q) => q.externalSupplierId ?? q.organizationId),
    ).size;

    const snapshot = await this.prisma.comparisonSnapshot.findUnique({
      where: { rfqId },
      select: { totalSuppliers: true, totalProducts: true },
    });

    return [
      { id: 'quotations', count: quotations.length },
      { id: 'matching', count: matching.length },
      { id: 'fullCoverageSuppliers', count: fullCoverageSuppliers },
      {
        id: 'comparisonSuppliers',
        count: snapshot?.totalSuppliers ?? 0,
      },
      { id: 'comparisonProducts', count: snapshot?.totalProducts ?? 0 },
    ];
  }

  private async buildComparisonTeasers(
    organizationId: string,
    rfqId: string,
  ): Promise<PaywallTeaser[]> {
    const snapshot = await this.prisma.comparisonSnapshot.findFirst({
      where: { rfqId, organizationId },
      select: { totalSuppliers: true, totalProducts: true },
    });

    const [offers, insights] = await Promise.all([
      this.prisma.comparisonOffer.count({
        where: {
          product: {
            snapshot: { rfqId, organizationId },
          },
        },
      }),
      this.prisma.comparisonInsight.count({
        where: { snapshot: { rfqId, organizationId } },
      }),
    ]);

    return [
      { id: 'comparisonSuppliers', count: snapshot?.totalSuppliers ?? 0 },
      { id: 'comparisonProducts', count: snapshot?.totalProducts ?? 0 },
      { id: 'offers', count: offers },
      { id: 'insights', count: insights },
    ];
  }
}
