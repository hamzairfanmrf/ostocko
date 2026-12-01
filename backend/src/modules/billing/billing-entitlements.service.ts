import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { RfqType } from '@db';
import { raise } from '@/common/errors/app-errors';
import { SubscriptionRequirementService } from '@/common/services/subscription-requirement.service';
import { ENTITLEMENT_STATUSES, FEATURE_KEYS } from './billing.constants';

export interface EntitlementCheck {
  /** Whether the feature is accessible at all (enabled in plan). */
  enabled: boolean;
  /** Whether the organization can use the feature (not over limit). */
  allowed: boolean;
  /** Type of limit applied to this feature. */
  limitType: string;
  /** Maximum allowed (null = unlimited, 0 = disabled). */
  limit: number | null;
  /** Current usage count (null for boolean features). */
  usage: number | null;
  /** Whether usage has reached/exceeded the limit. */
  limitReached: boolean;
  /** Reason for denial (when allowed=false). */
  reason: 'no_subscription' | 'feature_disabled' | 'limit_reached' | null;
  /** Human-readable message for the UI. */
  message: string;
}

/**
 * Entitlement Engine (Phase 4).
 *
 * Smart feature gating: queries the organization's subscription plan features,
 * compares against current usage, and returns a rich decision object for both
 * API gating (block action) and UI guidance (show upgrade prompt).
 *
 * UX Philosophy:
 * - List views are ALLOWED (pagination beyond limit is blocked)
 * - Detail views are ALLOWED (viewing existing data is not gated)
 * - CREATE actions are BLOCKED when at/over limit
 * - UPDATE/DELETE on existing resources are ALLOWED (managing what you have)
 *
 * The UI uses the entitlement check to:
 * - Show "locked" overlays on pagination beyond page 1
 * - Show upgrade modals on "Create" button click
 * - Display usage indicators (e.g., "3 / 10 RFQs created")
 */
@Injectable()
export class BillingEntitlementsService {
  private readonly logger = new Logger(BillingEntitlementsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptionRequirement: SubscriptionRequirementService,
  ) {}

  /**
   * Check entitlement for a single feature. Returns the full decision context
   * so the caller (API + UI) knows whether to allow/block and what to display.
   */
  async checkFeature(
    organizationId: string,
    featureKey: string,
  ): Promise<EntitlementCheck> {
    // 1. Get active subscription + plan features
    const subscription = await this.prisma.organizationSubscription.findFirst({
      where: {
        organizationId,
        status: { in: [...ENTITLEMENT_STATUSES] },
      },
      include: {
        plan: {
          include: {
            features: {
              where: {
                feature: { key: featureKey, status: 'ACTIVE' },
              },
              include: { feature: true },
            },
          },
        },
      },
    });

    // No subscription: a subscription is only a hard requirement when the
    // platform policy says so for the org's type (requireSubscriptionPharmacy /
    // requireSubscriptionSupplier). When the policy is off (or not yet in
    // effect) the feature stays usable on a usage basis with no plan cap —
    // it is not tied to signup. Only when the org is actually restricted do we
    // block with the upgrade prompt.
    if (!subscription) {
      const restriction =
        await this.subscriptionRequirement.getRestriction(organizationId);
      if (!restriction.restricted) {
        const usage = await this.getLiveCount(organizationId, featureKey);
        return {
          enabled: true,
          allowed: true,
          limitType: 'UNLIMITED',
          limit: null,
          usage,
          limitReached: false,
          reason: null,
          message: 'Unlimited access',
        };
      }
      return {
        enabled: false,
        allowed: false,
        limitType: 'BOOLEAN',
        limit: null,
        usage: null,
        limitReached: true,
        reason: 'no_subscription',
        message: `Subscribe to access ${featureKey}`,
      };
    }

    const planFeature = subscription.plan.features[0];

    // Feature not in plan = not included
    if (!planFeature) {
      return {
        enabled: false,
        allowed: false,
        limitType: 'BOOLEAN',
        limit: null,
        usage: null,
        limitReached: true,
        reason: 'feature_disabled',
        message: `Feature ${featureKey} is not included in your plan`,
      };
    }

    // Feature in plan — check if it supports a limit
    if (!planFeature.feature.supportsLimit || planFeature.limit === null) {
      // No limit: either supportsLimit=false (pure on/off) or limit=null (unlimited)
      const usage = planFeature.feature.supportsLimit
        ? await this.getCurrentUsage(
            organizationId,
            subscription.id,
            featureKey,
          )
        : null;
      return {
        enabled: true,
        allowed: true,
        limitType: planFeature.feature.supportsLimit ? 'UNLIMITED' : 'BOOLEAN',
        limit: null,
        usage,
        limitReached: false,
        reason: null,
        message: planFeature.feature.supportsLimit
          ? 'Unlimited access'
          : 'Feature is enabled',
      };
    }

    // COUNT: feature has a numeric limit. A limit of 0 means the feature is
    // disabled in the plan (not "0 of 0 used") — surface it as such.
    if (planFeature.limit <= 0) {
      return {
        enabled: false,
        allowed: false,
        limitType: 'COUNT',
        limit: planFeature.limit,
        usage: null,
        limitReached: true,
        reason: 'feature_disabled',
        message: `Feature ${featureKey} is not included in your plan`,
      };
    }

    // COUNT: feature has a numeric limit
    const limit = planFeature.limit;
    const usage = await this.getCurrentUsage(
      organizationId,
      subscription.id,
      featureKey,
    );
    const limitReached = usage >= limit;

    return {
      enabled: true,
      allowed: !limitReached,
      limitType: 'COUNT',
      limit,
      usage,
      limitReached,
      reason: limitReached ? 'limit_reached' : null,
      message: limitReached
        ? `Limit reached (${usage}/${limit}). Upgrade to create more.`
        : `${usage}/${limit} used`,
    };
  }

  /**
   * Batch check multiple features. Useful for dashboard/UI that needs to
   * decide which features to show as locked.
   */
  async checkFeatures(
    organizationId: string,
    featureKeys: string[],
  ): Promise<Record<string, EntitlementCheck>> {
    const results = await Promise.all(
      featureKeys.map(async (key) => ({
        key,
        check: await this.checkFeature(organizationId, key),
      })),
    );
    return Object.fromEntries(results.map((r) => [r.key, r.check]));
  }

  /**
   * Assert a feature is allowed (for API guards). Throws a structured error
   * with the entitlement context so the frontend can display the right prompt.
   */
  async assertFeatureAllowed(
    organizationId: string,
    featureKey: string,
  ): Promise<void> {
    const check = await this.checkFeature(organizationId, featureKey);
    if (!check.allowed) {
      raise('FEATURE_NOT_ALLOWED', {
        message: check.message,
        details: {
          feature: featureKey,
          enabled: check.enabled,
          limitType: check.limitType,
          limit: check.limit,
          usage: check.usage,
          limitReached: check.limitReached,
          reason: check.reason,
        },
      });
    }
  }

  /**
   * Get current usage for a countable feature. This queries the actual
   * resource counts from the database (e.g., count RFQs, quotations, etc.)
   * and subtracts the latest admin usage-reset baseline so a reset restarts
   * the counter from zero for the subscription's remaining period.
   *
   * For performance, consider:
   * - Caching usage counts (Redis with TTL)
   * - Separate usage tracking table (incremented on create/delete)
   * - Materialized view for aggregated counts
   */
  async getCurrentUsage(
    organizationId: string,
    subscriptionId: string,
    featureKey: string,
  ): Promise<number> {
    const liveCount = await this.getLiveCount(organizationId, featureKey);
    const baseline = await this.getUsageBaseline(subscriptionId, featureKey);
    return Math.max(0, liveCount - baseline);
  }

  /**
   * Most recent admin usage-reset baseline for a (subscription, feature), or 0
   * when the counter was never reset.
   */
  async getUsageBaseline(
    subscriptionId: string,
    featureKey: string,
  ): Promise<number> {
    const feature = await this.prisma.feature.findUnique({
      where: { key: featureKey },
      select: { id: true },
    });
    if (!feature) return 0;
    const latest = await this.prisma.subscriptionUsageReset.findFirst({
      where: { subscriptionId, featureId: feature.id },
      orderBy: { resetAt: 'desc' },
      select: { baselineCount: true },
    });
    return latest?.baselineCount ?? 0;
  }

  /** Raw resource count for a feature, ignoring usage resets. */
  async getLiveCount(
    organizationId: string,
    featureKey: string,
  ): Promise<number> {
    switch (featureKey) {
      case FEATURE_KEYS.RFQ:
        return this.prisma.rfq.count({
          where: { organizationId, deletedAt: null },
        });

      case FEATURE_KEYS.QUOTATION:
        return this.prisma.quotation.count({
          where: {
            deletedAt: null,
            OR: [
              // Quotations on RFQs this org owns (pharmacy side).
              { rfq: { organizationId, deletedAt: null } },
              // Quotations this org submitted itself (supplier side).
              { organizationId },
            ],
          },
        });

      case FEATURE_KEYS.URGENT_ORDER:
        return this.prisma.rfq.count({
          where: { organizationId, deletedAt: null, type: RfqType.URGENT },
        });

      case FEATURE_KEYS.URGENT_ORDER_QUOTATION:
        return this.prisma.quotation.count({
          where: {
            deletedAt: null,
            rfq: { type: RfqType.URGENT, deletedAt: null },
            OR: [
              // Quotations on urgent RFQs this org owns (pharmacy side).
              { rfq: { organizationId } },
              // Quotations this org submitted itself (supplier side).
              { organizationId },
            ],
          },
        });

      case FEATURE_KEYS.PURCHASE_ORDERS:
        return this.prisma.purchaseOrder.count({ where: { organizationId } });

      case FEATURE_KEYS.CATALOG_IMPORT: {
        const [pharmacyCount, supplierCount] = await Promise.all([
          this.prisma.catalog.count({
            where: { pharmacyId: organizationId, status: 'COMPLETED' },
          }),
          this.prisma.supplierCatalog.count({
            where: {
              organizationId,
              status: 'COMPLETED',
              deletedAt: null,
            },
          } as never),
        ]);
        return pharmacyCount + supplierCount;
      }

      case FEATURE_KEYS.SUPPLIER_PRODUCTS:
        return this.prisma.supplierProduct.count({
          where: { organizationId, deletedAt: null, isActive: true },
        });

      case FEATURE_KEYS.SUPPLIER_MANAGEMENT:
        return this.prisma.externalSupplier.count({
          where: { pharmacyId: organizationId, deletedAt: null },
        });

      // Features that don't track usage (like reports, comparison)
      case FEATURE_KEYS.QUOTATION_COMPARISON:
        return 0;

      default:
        this.logger.warn(`Unknown feature key for usage: ${featureKey}`);
        return 0;
    }
  }

  /**
   * Increment usage for a feature (called after successful resource creation).
   * In a real implementation, this would update a dedicated usage tracking
   * table or cache. Here it's a no-op since we count resources directly.
   */
  async incrementUsage(
    _organizationId: string,
    _featureKey: string,
  ): Promise<void> {
    // No-op: usage is computed from resource counts
    // In production, you might:
    // - Increment a Redis counter
    // - Write to a usage_events table
    // - Update a materialized view
  }

  /**
   * Decrement usage for a feature (called after resource deletion).
   */
  async decrementUsage(
    _organizationId: string,
    _featureKey: string,
  ): Promise<void> {
    // No-op: usage is computed from resource counts
  }

  /**
   * Get usage summary for all trackable features in the organization's plan.
   * Used by the billing dashboard to show a usage overview.
   */
  async getUsageSummary(organizationId: string) {
    const subscription = await this.prisma.organizationSubscription.findFirst({
      where: {
        organizationId,
        status: { in: [...ENTITLEMENT_STATUSES] },
      },
      include: {
        plan: {
          include: {
            features: {
              include: { feature: true },
            },
          },
        },
      },
    });

    if (!subscription) {
      return { features: [], planName: null };
    }

    const features = await Promise.all(
      subscription.plan.features.map(async (pf) => {
        const usage = pf.feature.supportsLimit
          ? await this.getCurrentUsage(
              organizationId,
              subscription.id,
              pf.feature.key,
            )
          : null;

        return {
          key: pf.feature.key,
          name: pf.feature.name,
          limitType:
            pf.limit !== null
              ? 'COUNT'
              : pf.feature.supportsLimit
                ? 'UNLIMITED'
                : 'BOOLEAN',
          limit: pf.limit,
          usage,
          limitReached:
            pf.limit !== null && usage !== null ? usage >= pf.limit : false,
        };
      }),
    );

    return {
      planName: subscription.plan.name,
      features,
    };
  }
}
