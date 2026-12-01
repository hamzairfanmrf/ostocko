import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { assertPharmacy, requireOrgId } from '@/common/helpers/org.helpers';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { buildSavingsReport } from './savings.engine';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

@Injectable()
export class SavingsService {
  constructor(private readonly prisma: PrismaService) {}

  async report(user: AuthenticatedUser, from?: string, to?: string) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const end =
      to && DATE_ONLY.test(to) ? new Date(`${to}T23:59:59.999Z`) : new Date();
    const start =
      from && DATE_ONLY.test(from)
        ? new Date(`${from}T00:00:00.000Z`)
        : new Date(
            Date.UTC(
              end.getUTCFullYear() - 1,
              end.getUTCMonth(),
              end.getUTCDate(),
            ),
          );

    const [org, allocations, priceChecks] = await Promise.all([
      this.prisma.organization.findFirst({
        where: { id: orgId },
        select: { currency: true },
      }),
      this.prisma.awardAllocation.findMany({
        where: {
          organizationId: orgId,
          deletedAt: null,
          awardedAt: { gte: start, lte: end },
        },
        select: {
          rfqItemId: true,
          quotationItemId: true,
          awardedQuantity: true,
          awardedUnitPrice: true,
          awardedAt: true,
          supplierOrg: { select: { name: true } },
          externalSupplier: { select: { name: true } },
        },
      }),
      this.prisma.priceCheck.aggregate({
        where: {
          organizationId: orgId,
          deletedAt: null,
          createdAt: { gte: start, lte: end },
        },
        _count: { _all: true },
        _sum: { potentialSavings: true, currentTotal: true },
      }),
    ]);

    const rfqItemIds = [...new Set(allocations.map((a) => a.rfqItemId))];
    const offers = rfqItemIds.length
      ? await this.prisma.comparisonOffer.findMany({
          where: {
            product: {
              rfqItemId: { in: rfqItemIds },
              // Tenant scope: only this pharmacy's comparison snapshots.
              snapshot: { organizationId: orgId },
            },
          },
          select: {
            quotationItemId: true,
            effectiveUnitCost: true,
            product: { select: { rfqItemId: true } },
          },
        })
      : [];

    const report = buildSavingsReport(
      allocations.map((a) => ({
        rfqItemId: a.rfqItemId,
        quotationItemId: a.quotationItemId,
        supplierName:
          a.supplierOrg?.name ?? a.externalSupplier?.name ?? 'Unknown',
        awardedQuantity: a.awardedQuantity,
        awardedUnitPrice: Number(a.awardedUnitPrice),
        awardedAt: a.awardedAt,
      })),
      offers.map((o) => ({
        rfqItemId: o.product.rfqItemId,
        quotationItemId: o.quotationItemId,
        effectiveUnitCost: Number(o.effectiveUnitCost),
      })),
    );

    return {
      currency: org?.currency ?? 'USD',
      from: start.toISOString(),
      to: end.toISOString(),
      ...report,
      priceChecks: {
        count: priceChecks._count._all,
        checkedSpend: Number(priceChecks._sum.currentTotal ?? 0),
        potentialSavings: Number(priceChecks._sum.potentialSavings ?? 0),
      },
    };
  }
}
