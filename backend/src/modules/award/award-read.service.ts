import { Injectable } from '@nestjs/common';
import { raise } from '@/common/errors/app-errors';
import { AwardAllocationRepository, RfqRepository } from '@/repositories';
import { buildPaginationParams } from '@/common/helpers/pagination.helpers';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import {
  requireOrgId,
  assertPharmacy,
  assertSupplier,
} from '@/common/helpers/org.helpers';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { ListAwardQueryDto } from './dto/list-award-query.dto';
import { AWARD_ALLOWED_SORT } from './award.constants';
import { isTerminal } from './award.helpers';

/**
 * Read-only award queries. Separated from AwardService to isolate stateless
 * analytical rollups (procurementSummary) and supplier-facing list queries
 * (listOwn) from the write path — addressing the reviewer's concern about
 * mixing award-creation and read concerns in a single service class.
 */
@Injectable()
export class AwardReadService {
  constructor(
    private readonly awardRepo: AwardAllocationRepository,
    private readonly rfqRepo: RfqRepository,
  ) {}

  /** Suppliers list the awards they have received (paginated). */
  async listOwn(user: AuthenticatedUser, query: ListAwardQueryDto) {
    assertSupplier(user);
    const orgId = requireOrgId(user);

    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      AWARD_ALLOWED_SORT,
    );

    const [rows, total] = await this.awardRepo.findSupplierAwardsPage(
      orgId,
      {
        status: query.status,
        search: query.search,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        dateField: query.dateField,
      },
      {
        orderBy,
        skip,
        take,
      },
    );

    return toPaginatedResult(rows, total, page, limit);
  }

  /** Per-item award + delivery rollup for one of the pharmacy's RFQs. */
  async procurementSummary(user: AuthenticatedUser, rfqId: string) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(rfqId, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');

    const allocations = await this.awardRepo.findForRfq(rfqId);

    const items = rfq.items.map((item) => {
      const itemAllocations = allocations.filter(
        (a) => a.rfqItemId === item.id,
      );

      const requestedQuantity = item.quantity;
      const awardedQuantity = itemAllocations.reduce(
        (sum, a) => sum + a.awardedQuantity,
        0,
      );
      const deliveredQuantity = itemAllocations.reduce(
        (sum, a) => sum + (a.deliveredQuantity ?? 0),
        0,
      );
      const remainingToAward = Math.max(0, requestedQuantity - awardedQuantity);
      const shortfall = itemAllocations
        .filter((a) => isTerminal(a.outcomeStatus))
        .reduce(
          (sum, a) =>
            sum + Math.max(0, a.awardedQuantity - (a.deliveredQuantity ?? 0)),
          0,
        );

      const awardState =
        awardedQuantity === 0
          ? 'UNAWARDED'
          : awardedQuantity < requestedQuantity
            ? 'PARTIALLY_AWARDED'
            : 'FULLY_AWARDED';

      const outcomeState =
        itemAllocations.length > 0 &&
        itemAllocations.every(
          (a) =>
            isTerminal(a.outcomeStatus) &&
            (a.deliveredQuantity ?? 0) >= a.awardedQuantity,
        )
          ? 'DELIVERED'
          : itemAllocations.some((a) => (a.deliveredQuantity ?? 0) > 0)
            ? 'PARTIALLY_DELIVERED'
            : 'PENDING';

      return {
        rfqItemId: item.id,
        productName: item.productName,
        requestedQuantity,
        awardedQuantity,
        deliveredQuantity,
        remainingToAward,
        shortfall,
        awardState,
        outcomeState,
        allocations: itemAllocations.map((a) => ({
          supplierName:
            a.supplierOrg?.name ?? a.externalSupplier?.name ?? 'Unknown',
          awardedQuantity: a.awardedQuantity,
          deliveredQuantity: a.deliveredQuantity ?? null,
          outcomeStatus: a.outcomeStatus,
          deliveredOnTime: a.deliveredOnTime ?? null,
        })),
      };
    });

    const rfqOutcomeState =
      allocations.length === 0
        ? 'NO_AWARDS'
        : allocations.every((a) => isTerminal(a.outcomeStatus))
          ? 'DELIVERED'
          : allocations.some((a) => (a.deliveredQuantity ?? 0) > 0)
            ? 'PARTIALLY_DELIVERED'
            : 'PENDING';

    return { rfqId, items, rfqOutcomeState };
  }
}
