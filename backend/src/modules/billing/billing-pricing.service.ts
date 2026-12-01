import { Injectable } from '@nestjs/common';
import { OrganizationType } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { raise } from '@/common/errors/app-errors';
import { toOrgPricingPlanResponse } from './billing.serializers';

const ORG_PRICING_INCLUDE = {
  prices: {
    where: {
      status: 'ACTIVE',
      providerPriceId: { not: null }, // Only show prices that are synced with the provider
    },
    orderBy: { amount: 'asc' as const },
  },
  features: {
    include: { feature: true },
    orderBy: { feature: { key: 'asc' as const } },
  },
} as const;

/**
 * A plan is only purchasable once it has been synced to the billing provider:
 * it needs at least one SYNCED provider mapping (a live provider product) and
 * at least one active, provider-synced price.
 */
const SYNCED_PLAN_FILTER = {
  providerMappings: {
    some: {
      syncStatus: 'SYNCED',
      providerProductId: { not: null },
    },
  },
  prices: {
    some: {
      status: 'ACTIVE',
      providerPriceId: { not: null },
    },
  },
} as const;

/**
 * Org-facing plan selection (Phase 3.1). Exposes only the plans that apply to
 * the caller's organization type, with their active, provider-synced prices.
 */
@Injectable()
export class BillingPricingService {
  constructor(private readonly prisma: PrismaService) {}

  /** Active plans for the caller's organization type. */
  async listAvailablePlansForOrg(organizationId: string) {
    const organizationType = await this.orgType(organizationId);
    const plans = await this.prisma.plan.findMany({
      where: { organizationType, status: 'ACTIVE', ...SYNCED_PLAN_FILTER },
      orderBy: { displayOrder: 'asc' },
      include: ORG_PRICING_INCLUDE,
    });
    return plans.map(toOrgPricingPlanResponse);
  }

  /** Active plan for the caller's org type, or PLAN_NOT_AVAILABLE. */
  async getAvailablePlan(planId: string, organizationId: string) {
    const organizationType = await this.orgType(organizationId);
    const plan = await this.prisma.plan.findFirst({
      where: {
        id: planId,
        organizationType,
        status: 'ACTIVE',
        ...SYNCED_PLAN_FILTER,
      },
      include: ORG_PRICING_INCLUDE,
    });
    if (!plan) raise('PLAN_NOT_AVAILABLE');
    return toOrgPricingPlanResponse(plan);
  }

  /** Public pricing for marketing — no auth, optional type filter. */
  async listPublicPlans(organizationType?: string) {
    const normalizedType = organizationType?.toUpperCase().trim();
    const allowedTypes = new Set([
      'PHARMACY',
      'SUPPLIER',
      'DISTRIBUTOR',
      'BUYER',
    ]);
    const where: Record<string, unknown> = {
      status: 'ACTIVE',
      ...SYNCED_PLAN_FILTER,
    };
    if (normalizedType && allowedTypes.has(normalizedType)) {
      where['organizationType'] = normalizedType;
    }
    const plans = await this.prisma.plan.findMany({
      where: where as never,
      orderBy: { displayOrder: 'asc' },
      include: ORG_PRICING_INCLUDE,
    });
    return plans.map(toOrgPricingPlanResponse);
  }

  private async orgType(organizationId: string): Promise<OrganizationType> {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { type: true },
    });
    if (!org) raise('ORG_NOT_FOUND');
    return org.type;
  }
}
