import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import {
  requireOrgId,
  assertPharmacy,
  assertSupplier,
} from '@/common/helpers/org.helpers';
import { QuotationStatus, RfqStatus, SupplierInvitationStatus } from '@db';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';

const CURRENCY = 'EUR';
const CURRENCY_SYMBOL = '€';
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_HOUR = 60 * 60 * 1000;
const TOP_ACTIVITIES = 5;
const TOP_PRODUCTS = 5;
const TOP_SUPPLIERS = 5;
const TOP_QUOTATION_REQUESTS = 8;
const REVENUE_TREND_MONTHS = 12;

const SUBMITTED_QUOTATION_STATUSES: QuotationStatus[] = [
  QuotationStatus.SUBMITTED,
  QuotationStatus.IN_REVIEW,
  QuotationStatus.APPROVED,
];

const LOST_QUOTATION_STATUSES: QuotationStatus[] = [
  QuotationStatus.REJECTED,
  QuotationStatus.CANCELLED,
];

const ACTIVE_RFQ_STATUSES: RfqStatus[] = [RfqStatus.SENT, RfqStatus.IN_REVIEW];

const ACTIVE_INVITATION_STATUSES: SupplierInvitationStatus[] = [
  SupplierInvitationStatus.INVITED,
  SupplierInvitationStatus.VIEWED,
  SupplierInvitationStatus.STARTED,
];

const LOST_INVITATION_STATUSES: SupplierInvitationStatus[] = [
  SupplierInvitationStatus.DECLINED,
  SupplierInvitationStatus.EXPIRED,
];

const ACTIVITY_TONES: Record<string, string> = {
  AWARDED: 'success',
  SUBMITTED: 'success',
  RECEIVED: 'success',
  APPROVED: 'success',
  VERIFIED: 'success',
  ACTIVATED: 'success',
  SENT: 'info',
  CREATED: 'info',
  UPDATED: 'info',
  REVISED: 'info',
  FINALIZED: 'info',
  CLOSED: 'info',
  CONFIRMED: 'info',
  PROCESSED: 'info',
  IMPORTED: 'info',
  INVITED: 'info',
  DECLINED: 'warning',
  EXPIRED: 'warning',
  EXPIRING: 'warning',
  CANCELED: 'warning',
  FAILED: 'warning',
  PAST_DUE: 'warning',
  SUSPENDED: 'warning',
  ACTION_REQUIRED: 'warning',
  REQUEST_CHANGES: 'warning',
};

interface RollingMonth {
  key: string;
  label: string;
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getPharmacyStats(user: AuthenticatedUser) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const rfqWhere = { organizationId: orgId, deletedAt: null };
    const submittedQuotationWhere = {
      deletedAt: null,
      status: { in: SUBMITTED_QUOTATION_STATUSES },
      rfq: { organizationId: orgId, deletedAt: null },
    };

    const [
      totalRfqs,
      rfqsThisMonth,
      rfqsLastMonth,
      pendingPos,
      posCreatedThisMonth,
      quotations,
      quotationsThisMonth,
      quotationsLastMonth,
      nonDraftRfqs,
      activeRfqs,
      closedRfqs,
      finalizedRfqs,
      rfqTimeline,
      awards,
      referencePrices,
      recentActivities,
    ] = await Promise.all([
      this.prisma.rfq.count({ where: rfqWhere }),
      this.prisma.rfq.count({
        where: { ...rfqWhere, createdAt: { gte: monthStart } },
      }),
      this.prisma.rfq.count({
        where: {
          ...rfqWhere,
          createdAt: { gte: lastMonthStart, lt: monthStart },
        },
      }),
      this.prisma.purchaseOrder.count({
        where: { organizationId: orgId, status: 'PENDING', deletedAt: null },
      }),
      this.prisma.purchaseOrder.count({
        where: {
          organizationId: orgId,
          deletedAt: null,
          createdAt: { gte: monthStart },
        },
      }),
      this.prisma.quotation.count({ where: submittedQuotationWhere }),
      this.prisma.quotation.count({
        where: {
          ...submittedQuotationWhere,
          submittedAt: { gte: monthStart },
        },
      }),
      this.prisma.quotation.count({
        where: {
          ...submittedQuotationWhere,
          submittedAt: { gte: lastMonthStart, lt: monthStart },
        },
      }),
      this.prisma.rfq.count({
        where: { ...rfqWhere, status: { not: RfqStatus.DRAFT } },
      }),
      this.prisma.rfq.count({
        where: { ...rfqWhere, status: { in: ACTIVE_RFQ_STATUSES } },
      }),
      this.prisma.rfq.count({
        where: { ...rfqWhere, status: RfqStatus.CLOSED },
      }),
      this.prisma.rfq.findMany({
        where: { ...rfqWhere, finalizedAt: { not: null } },
        select: { sentAt: true, finalizedAt: true, createdAt: true },
      }),
      this.prisma.rfq.findMany({
        where: rfqWhere,
        select: { createdAt: true },
      }),
      this.prisma.awardAllocation.findMany({
        where: { organizationId: orgId, deletedAt: null },
        select: {
          rfqId: true,
          rfqItemId: true,
          awardedQuantity: true,
          awardedUnitPrice: true,
          createdAt: true,
          deliveredOnTime: true,
          supplierOrgId: true,
          externalSupplierId: true,
        },
      }),
      this.prisma.quotationItem.groupBy({
        by: ['rfqItemId'],
        where: {
          deletedAt: null,
          quotation: {
            deletedAt: null,
            status: { in: SUBMITTED_QUOTATION_STATUSES },
            rfq: { organizationId: orgId, deletedAt: null },
          },
        },
        _avg: { unitPrice: true },
      }),
      this.prisma.activity.findMany({
        where: { organizationId: orgId },
        orderBy: { createdAt: 'desc' },
        take: TOP_ACTIVITIES,
        select: {
          id: true,
          title: true,
          message: true,
          action: true,
          createdAt: true,
        },
      }),
    ]);

    const referencePriceByItem = new Map(
      referencePrices.map((row) => [
        row.rfqItemId,
        Number(row._avg?.unitPrice ?? 0),
      ]),
    );

    const savingsOf = (award: (typeof awards)[number]): number => {
      const reference = referencePriceByItem.get(award.rfqItemId) ?? 0;
      const awarded = Number(award.awardedUnitPrice);
      if (reference <= 0 || awarded >= reference) return 0;
      return (reference - awarded) * award.awardedQuantity;
    };

    const totalSavings = Math.round(
      awards.reduce((sum, award) => sum + savingsOf(award), 0),
    );

    const rollingMonths = buildRollingMonths(now);
    const monthlySavings = new Map(
      rollingMonths.map((month) => [month.key, 0]),
    );
    for (const award of awards) {
      const key = monthKey(award.createdAt);
      if (monthlySavings.has(key)) {
        monthlySavings.set(
          key,
          (monthlySavings.get(key) ?? 0) + savingsOf(award),
        );
      }
    }

    const costSavingsTrend = rollingMonths.map((month) => ({
      month: month.label,
      savings: Math.round(monthlySavings.get(month.key) ?? 0),
    }));

    const monthlyRfqs = new Map(rollingMonths.map((month) => [month.key, 0]));
    for (const rfq of rfqTimeline) {
      const key = monthKey(rfq.createdAt);
      if (monthlyRfqs.has(key)) {
        monthlyRfqs.set(key, (monthlyRfqs.get(key) ?? 0) + 1);
      }
    }

    const monthlySpend = new Map(rollingMonths.map((month) => [month.key, 0]));
    for (const award of awards) {
      const key = monthKey(award.createdAt);
      if (monthlySpend.has(key)) {
        monthlySpend.set(
          key,
          (monthlySpend.get(key) ?? 0) +
            Number(award.awardedUnitPrice) * award.awardedQuantity,
        );
      }
    }

    const spendingTrend = rollingMonths.map((month) => ({
      month: month.label,
      rfqs: monthlyRfqs.get(month.key) ?? 0,
      spent: Math.round(monthlySpend.get(month.key) ?? 0),
    }));

    const savingsThisMonth = monthlySavings.get(monthKey(now)) ?? 0;
    const savingsLastMonth =
      monthlySavings.get(
        monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      ) ?? 0;

    const topProducts = await this.getTopProducts(orgId);

    const topSuppliers = await this.getTopSuppliers(
      orgId,
      awards,
      referencePriceByItem,
    );

    const activities = recentActivities.map((activity) => ({
      id: activity.id,
      title: activity.title,
      description: activity.message,
      timestamp: activity.createdAt.toISOString(),
      type: ACTIVITY_TONES[activity.action] ?? 'info',
    }));

    const awardedRfqs = new Set(awards.map((award) => award.rfqId)).size;
    const completionRate =
      nonDraftRfqs > 0 ? Math.round((closedRfqs / nonDraftRfqs) * 100) : 0;

    const cycleSum = finalizedRfqs.reduce((sum, rfq) => {
      if (!rfq.finalizedAt) return sum;
      const from = rfq.sentAt ?? rfq.createdAt;
      const elapsed = rfq.finalizedAt.getTime() - from.getTime();
      return sum + Math.max(0, elapsed) / MS_PER_DAY;
    }, 0);
    const avgCycleDays =
      finalizedRfqs.length > 0
        ? Math.round((cycleSum / finalizedRfqs.length) * 10) / 10
        : 0;

    return {
      currency: CURRENCY,
      currencySymbol: CURRENCY_SYMBOL,
      kpis: {
        totalRfqs,
        totalRfqsChange: formatChange(rfqsThisMonth, rfqsLastMonth),
        totalSavings,
        totalSavingsChange: formatChange(savingsThisMonth, savingsLastMonth),
        savingsThisMonth,
        savingsThisMonthChange: formatChange(
          savingsThisMonth,
          savingsLastMonth,
        ),
        pendingPos,
        pendingPosChange: `${posCreatedThisMonth} created this month`,
        quotations,
        quotationsChange: formatChange(
          quotationsThisMonth,
          quotationsLastMonth,
        ),
      },
      costSavingsTrend,
      spendingTrend,
      topProducts,
      topSuppliers,
      activities,
      procurement: {
        completionRate,
        avgCycleDays,
        activeRfqs,
        awardedRfqs,
      },
    };
  }

  async getSupplierStats(user: AuthenticatedUser) {
    assertSupplier(user);
    const orgId = requireOrgId(user);

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const quotationWhere = {
      organizationId: orgId,
      deletedAt: null,
      status: { in: SUBMITTED_QUOTATION_STATUSES },
    };

    const [
      stats,
      totalQuotations,
      quotationsThisMonth,
      quotationsLastMonth,
      quotations,
      awards,
      invitations,
      recentActivities,
    ] = await Promise.all([
      this.prisma.supplierStats.findUnique({
        where: { organizationId: orgId },
      }),
      this.prisma.quotation.count({ where: quotationWhere }),
      this.prisma.quotation.count({
        where: { ...quotationWhere, submittedAt: { gte: monthStart } },
      }),
      this.prisma.quotation.count({
        where: {
          ...quotationWhere,
          submittedAt: { gte: lastMonthStart, lt: monthStart },
        },
      }),
      this.prisma.quotation.findMany({
        where: { organizationId: orgId, deletedAt: null },
        select: {
          rfqId: true,
          status: true,
          submittedAt: true,
          items: { select: { rfqItemId: true, unitPrice: true } },
        },
      }),
      this.prisma.awardAllocation.findMany({
        where: { supplierOrgId: orgId, deletedAt: null },
        select: {
          rfqId: true,
          awardedQuantity: true,
          awardedUnitPrice: true,
          createdAt: true,
          deliveredOnTime: true,
        },
      }),
      this.prisma.supplierInvitation.findMany({
        where: { supplierOrgId: orgId },
        select: {
          id: true,
          status: true,
          invitedAt: true,
          submittedAt: true,
          rfq: {
            select: {
              id: true,
              rfqNumber: true,
              deadline: true,
              status: true,
              organization: { select: { name: true } },
              items: { select: { id: true, quantity: true } },
            },
          },
        },
      }),
      this.prisma.activity.findMany({
        where: { organizationId: orgId },
        orderBy: { createdAt: 'desc' },
        take: TOP_ACTIVITIES,
        select: {
          id: true,
          title: true,
          message: true,
          action: true,
          createdAt: true,
        },
      }),
    ]);

    const revenueOf = (award: (typeof awards)[number]): number =>
      Number(award.awardedUnitPrice) * award.awardedQuantity;

    const totalRevenue = Math.round(
      awards.reduce((sum, award) => sum + revenueOf(award), 0),
    );
    const revenueThisMonth = Math.round(
      awards
        .filter((award) => award.createdAt >= monthStart)
        .reduce((sum, award) => sum + revenueOf(award), 0),
    );
    const revenueLastMonth = Math.round(
      awards
        .filter(
          (award) =>
            award.createdAt >= lastMonthStart && award.createdAt < monthStart,
        )
        .reduce((sum, award) => sum + revenueOf(award), 0),
    );

    const revenueTrend = buildRollingMonths(now, REVENUE_TREND_MONTHS).map(
      (month) => ({
        month: month.label,
        revenue: Math.round(
          awards
            .filter((award) => monthKey(award.createdAt) === month.key)
            .reduce((sum, award) => sum + revenueOf(award), 0),
        ),
      }),
    );

    const quotationActivity = buildRollingMonths(now, REVENUE_TREND_MONTHS).map(
      (month) => {
        const wonRfqIdsThisMonth = new Set(
          awards
            .filter((award) => monthKey(award.createdAt) === month.key)
            .map((award) => award.rfqId),
        );
        return {
          month: month.label,
          submitted: quotations.filter(
            (q) => q.submittedAt && monthKey(q.submittedAt) === month.key,
          ).length,
          won: wonRfqIdsThisMonth.size,
        };
      },
    );

    const awardedRfqIds = new Set(awards.map((award) => award.rfqId));
    const submittedRfqIds = new Set(
      quotations
        .filter((q) => SUBMITTED_QUOTATION_STATUSES.includes(q.status))
        .map((q) => q.rfqId),
    );
    const quotedRfqIds = new Set(quotations.map((q) => q.rfqId));

    const winRate =
      submittedRfqIds.size > 0
        ? Math.round((awardedRfqIds.size / submittedRfqIds.size) * 100)
        : 0;
    const awardedThisMonth = awards.filter(
      (award) => award.createdAt >= monthStart,
    ).length;
    const awardedLastMonth = awards.filter(
      (award) =>
        award.createdAt >= lastMonthStart && award.createdAt < monthStart,
    ).length;

    const hoursBetween = (
      invitation: (typeof invitations)[number],
    ): number | null => {
      if (!invitation.submittedAt || !invitation.invitedAt) return null;
      return Math.max(
        0,
        (invitation.submittedAt.getTime() - invitation.invitedAt.getTime()) /
          MS_PER_HOUR,
      );
    };
    const avgOf = (values: number[]) =>
      values.length > 0
        ? values.reduce((sum, value) => sum + value, 0) / values.length
        : 0;
    const responseHours = invitations
      .map(hoursBetween)
      .filter((hours): hours is number => hours !== null);
    const avgResponseTime =
      responseHours.length > 0
        ? Math.round(avgOf(responseHours) * 10) / 10
        : stats?.avgResponseTimeHours
          ? Math.round(Number(stats.avgResponseTimeHours) * 10) / 10
          : 0;
    const responseThisMonth = invitations
      .filter(
        (invitation) =>
          invitation.submittedAt && invitation.submittedAt >= monthStart,
      )
      .map(hoursBetween)
      .filter((hours): hours is number => hours !== null);
    const responseLastMonth = invitations
      .filter(
        (invitation) =>
          invitation.submittedAt &&
          invitation.submittedAt >= lastMonthStart &&
          invitation.submittedAt < monthStart,
      )
      .map(hoursBetween)
      .filter((hours): hours is number => hours !== null);

    const quotationByRfq = new Map(quotations.map((q) => [q.rfqId, q]));
    const quotationRequests = invitations
      .map((invitation) => {
        const rfq = invitation.rfq;
        const quotation = quotationByRfq.get(rfq.id);
        const hasAward = awardedRfqIds.has(rfq.id);

        let status: 'pending' | 'submitted' | 'won' | 'lost';
        if (hasAward) status = 'won';
        else if (
          quotation &&
          SUBMITTED_QUOTATION_STATUSES.includes(quotation.status)
        ) {
          status = 'submitted';
        } else if (
          (quotation && LOST_QUOTATION_STATUSES.includes(quotation.status)) ||
          LOST_INVITATION_STATUSES.includes(invitation.status) ||
          rfq.status === RfqStatus.CLOSED
        ) {
          status = 'lost';
        } else {
          status = 'pending';
        }

        const quantityById = new Map(
          rfq.items.map((item) => [item.id, item.quantity]),
        );
        const potentialRevenue =
          quotation && SUBMITTED_QUOTATION_STATUSES.includes(quotation.status)
            ? Math.round(
                quotation.items.reduce(
                  (sum, item) =>
                    sum +
                    Number(item.unitPrice) *
                      (quantityById.get(item.rfqItemId) ?? 0),
                  0,
                ),
              )
            : null;

        return {
          id: rfq.rfqNumber,
          rfqId: rfq.id,
          pharmacy: rfq.organization.name,
          items: rfq.items.length,
          status,
          deadline: rfq.deadline ? rfq.deadline.toISOString() : null,
          potentialRevenue,
        };
      })
      .sort((a, b) => {
        const order = { pending: 0, submitted: 1, won: 2, lost: 3 };
        if (order[a.status] !== order[b.status]) {
          return order[a.status] - order[b.status];
        }
        if (a.deadline && b.deadline) {
          return a.deadline.localeCompare(b.deadline);
        }
        return a.deadline ? -1 : b.deadline ? 1 : 0;
      })
      .slice(0, TOP_QUOTATION_REQUESTS);

    const wonCount = quotedRfqIds.size > 0 ? awardedRfqIds.size : 0;
    const pendingQuotationStatusCount = invitations.filter((invitation) =>
      ACTIVE_INVITATION_STATUSES.includes(invitation.status),
    ).length;
    const lostRfqIds = new Set(
      invitations
        .filter((invitation) => {
          if (LOST_INVITATION_STATUSES.includes(invitation.status)) {
            return true;
          }
          const quotation = quotationByRfq.get(invitation.rfq.id);
          return (
            quotation !== undefined &&
            LOST_QUOTATION_STATUSES.includes(quotation.status)
          );
        })
        .map((invitation) => invitation.rfq.id),
    );
    const expiredRfqIds = new Set(
      invitations
        .filter(
          (invitation) =>
            invitation.status === SupplierInvitationStatus.EXPIRED,
        )
        .map((invitation) => invitation.rfq.id),
    );
    const quotationStatus = [
      { status: 'Won', count: wonCount },
      { status: 'Pending', count: pendingQuotationStatusCount },
      { status: 'Lost', count: lostRfqIds.size },
      { status: 'Expired', count: expiredRfqIds.size },
    ];

    const topPharmacies = await this.getTopPharmacies(orgId, awards);
    const topSoldProducts = await this.getTopSoldProducts(orgId);

    const activities = recentActivities.map((activity) => ({
      id: activity.id,
      title: activity.title,
      description: activity.message,
      timestamp: activity.createdAt.toISOString(),
      type: ACTIVITY_TONES[activity.action] ?? 'info',
    }));

    const fulfillmentRate =
      stats?.fulfillmentSuccessRate != null
        ? Math.round(Number(stats.fulfillmentSuccessRate))
        : 0;
    const performanceScore =
      stats?.overallScore != null ? Math.round(Number(stats.overallScore)) : 0;
    const avgRating =
      performanceScore > 0 ? Math.round((performanceScore / 20) * 10) / 10 : 0;
    const pendingRfqs = invitations.filter((invitation) =>
      ACTIVE_INVITATION_STATUSES.includes(invitation.status),
    ).length;

    return {
      currency: CURRENCY,
      currencySymbol: CURRENCY_SYMBOL,
      kpis: {
        totalQuotations,
        totalQuotationsChange: formatChange(
          quotationsThisMonth,
          quotationsLastMonth,
        ),
        winRate,
        winRateChange: formatChange(awardedThisMonth, awardedLastMonth),
        avgResponseTime,
        avgResponseTimeChange: formatChange(
          avgOf(responseThisMonth),
          avgOf(responseLastMonth),
        ),
        monthlyRevenue: revenueThisMonth,
        monthlyRevenueChange: formatChange(revenueThisMonth, revenueLastMonth),
      },
      revenueTrend,
      quotationActivity,
      quotationStatus,
      topPharmacies,
      topSoldProducts,
      activities,
      quotationRequests,
      performance: {
        fulfillmentRate,
        avgRating,
        performanceScore,
        pendingRfqs,
      },
      totalRevenue,
    };
  }

  private async getTopPharmacies(orgId: string, awards: { rfqId: string }[]) {
    const rfqIds = [...new Set(awards.map((award) => award.rfqId))];
    const rfqs =
      rfqIds.length > 0
        ? await this.prisma.rfq.findMany({
            where: { id: { in: rfqIds } },
            select: {
              id: true,
              organization: { select: { name: true } },
            },
          })
        : [];
    const pharmacyByRfq = new Map(
      rfqs.map((rfq) => [rfq.id, rfq.organization.name]),
    );

    const counts = new Map<string, number>();
    for (const award of awards) {
      const pharmacy = pharmacyByRfq.get(award.rfqId);
      if (!pharmacy) continue;
      counts.set(pharmacy, (counts.get(pharmacy) ?? 0) + 1);
    }

    return [...counts.entries()]
      .map(([pharmacy, orders]) => ({ pharmacy, orders }))
      .sort((a, b) => b.orders - a.orders)
      .slice(0, 5);
  }

  private async getTopProducts(orgId: string) {
    const grouped = await this.prisma.awardAllocation.groupBy({
      by: ['rfqItemId'],
      where: { organizationId: orgId, deletedAt: null },
      _sum: { awardedQuantity: true },
      orderBy: { _sum: { awardedQuantity: 'desc' } },
      take: TOP_PRODUCTS,
    });

    const itemIds = grouped.map((row) => row.rfqItemId);
    const items =
      itemIds.length > 0
        ? await this.prisma.rfqItem.findMany({
            where: { id: { in: itemIds } },
            select: { id: true, productName: true },
          })
        : [];
    const nameById = new Map(items.map((item) => [item.id, item.productName]));

    return grouped.map((row) => ({
      name: nameById.get(row.rfqItemId) ?? 'Unknown product',
      count: row._sum.awardedQuantity ?? 0,
    }));
  }

  private async getTopSoldProducts(orgId: string) {
    const grouped = await this.prisma.awardAllocation.groupBy({
      by: ['rfqItemId'],
      where: { supplierOrgId: orgId, deletedAt: null },
      _sum: { awardedQuantity: true },
      orderBy: { _sum: { awardedQuantity: 'desc' } },
      take: TOP_PRODUCTS,
    });

    const itemIds = grouped.map((row) => row.rfqItemId);
    const items =
      itemIds.length > 0
        ? await this.prisma.rfqItem.findMany({
            where: { id: { in: itemIds } },
            select: { id: true, productName: true },
          })
        : [];
    const nameById = new Map(items.map((item) => [item.id, item.productName]));

    return grouped.map((row) => ({
      name: nameById.get(row.rfqItemId) ?? 'Unknown product',
      count: row._sum.awardedQuantity ?? 0,
    }));
  }

  private async getTopSuppliers(
    orgId: string,
    awards: {
      rfqItemId: string;
      awardedQuantity: number;
      awardedUnitPrice: unknown;
      deliveredOnTime: boolean | null;
      supplierOrgId: string | null;
      externalSupplierId: string | null;
    }[],
    referencePriceByItem: Map<string, number>,
  ) {
    const grouped = await this.prisma.awardAllocation.groupBy({
      by: ['supplierOrgId', 'externalSupplierId'],
      where: { organizationId: orgId, deletedAt: null },
      _count: { _all: true },
    });

    const orgIds = grouped
      .map((row) => row.supplierOrgId)
      .filter((id): id is string => id !== null);
    const externalIds = grouped
      .map((row) => row.externalSupplierId)
      .filter((id): id is string => id !== null);

    const [organizations, externalSuppliers] = await Promise.all([
      this.prisma.organization.findMany({
        where: { id: { in: orgIds } },
        select: { id: true, name: true },
      }),
      this.prisma.externalSupplier.findMany({
        where: { id: { in: externalIds } },
        select: { id: true, name: true },
      }),
    ]);

    const nameById = new Map([
      ...organizations.map((org) => [org.id, org.name] as const),
      ...externalSuppliers.map(
        (supplier) => [supplier.id, supplier.name] as const,
      ),
    ]);

    const totals = new Map<
      string,
      {
        name: string;
        orders: number;
        onTimeHits: number;
        onTimeSamples: number;
        priceDeltaSum: number;
        priceSamples: number;
      }
    >();

    for (const award of awards) {
      const supplierKey = award.supplierOrgId ?? award.externalSupplierId;
      if (!supplierKey) continue;

      let total = totals.get(supplierKey);
      if (!total) {
        total = {
          name: nameById.get(supplierKey) ?? 'Unknown supplier',
          orders: 0,
          onTimeHits: 0,
          onTimeSamples: 0,
          priceDeltaSum: 0,
          priceSamples: 0,
        };
        totals.set(supplierKey, total);
      }

      total.orders += 1;
      if (award.deliveredOnTime != null) {
        total.onTimeSamples += 1;
        if (award.deliveredOnTime) total.onTimeHits += 1;
      }

      const reference = referencePriceByItem.get(award.rfqItemId) ?? 0;
      if (reference > 0) {
        const awarded = Number(award.awardedUnitPrice);
        const deltaPct = ((reference - awarded) / reference) * 100;
        total.priceDeltaSum += Math.max(0, Math.min(100, deltaPct));
        total.priceSamples += 1;
      }
    }

    return [...totals.entries()]
      .map(([, total]) => {
        const priceScore =
          total.priceSamples > 0 ? total.priceDeltaSum / total.priceSamples : 0;
        const onTimeScore =
          total.onTimeSamples > 0
            ? (total.onTimeHits / total.onTimeSamples) * 100
            : null;
        const score =
          onTimeScore != null
            ? Math.round(0.6 * onTimeScore + 0.4 * priceScore)
            : Math.round(priceScore);
        return {
          name: total.name,
          orders: total.orders,
          score,
        };
      })
      .sort((a, b) => b.orders - a.orders)
      .slice(0, TOP_SUPPLIERS);
  }
}

function buildRollingMonths(now: Date, count = 12): RollingMonth[] {
  const months: RollingMonth[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: monthKey(date),
      label: date.toLocaleString('en-US', { month: 'short' }),
    });
  }
  return months;
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}`;
}

function formatChange(current: number, previous: number): string {
  if (previous <= 0 && current <= 0) return 'No change';
  if (previous <= 0) return 'New';
  const pct = ((current - previous) / previous) * 100;
  const sign = pct >= 0 ? '↑' : '↓';
  return `${sign} ${Math.abs(pct).toFixed(1)}% vs last month`;
}
