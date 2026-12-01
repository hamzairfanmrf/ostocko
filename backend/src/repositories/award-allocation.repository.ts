import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { AwardOutcomeStatus, Prisma } from '@db';
import {
  buildDateRangeFilter,
  buildSearchFilter,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import type { Tx } from './types';

const AWARD_DATE_FIELDS = new Set(['createdAt', 'awardedAt', 'updatedAt']);

// ---------------------------------------------------------------------------
// Reusable select / include shapes
// ---------------------------------------------------------------------------

const ALLOCATION_DETAIL_INCLUDE = {
  supplierOrg: { select: { id: true, name: true, type: true } },
  externalSupplier: { select: { id: true, name: true, email: true } },
  rfqItem: {
    select: { id: true, productName: true, quantity: true },
  },
  quotationItem: {
    select: {
      id: true,
      unitPrice: true,
      currency: true,
      availableQuantity: true,
    },
  },
  quotation: { select: { id: true, version: true, organizationId: true } },
} as const;

// ---------------------------------------------------------------------------
// Input shapes
// ---------------------------------------------------------------------------

export interface AllocationCreateInput {
  organizationId: string;
  rfqId: string;
  rfqItemId: string;
  quotationId: string;
  quotationItemId: string;
  supplierOrgId?: string;
  externalSupplierId?: string;
  awardedById: string;
  awardedQuantity: number;
  awardedUnitPrice: number;
  overAwardReason?: string;
  expectedDeliveryDate?: Date;
}

@Injectable()
export class AwardAllocationRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- write operations ---------------------------------------------

  /** Bulk-insert award allocations for an RFQ. */
  async createMany(rows: AllocationCreateInput[], tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.awardAllocation.createMany({ data: rows });
  }

  /** Allocation detail + its RFQ (for pharmacy auth + outcome compute). */
  async findByIdWithRfq(id: string) {
    const allocation = await this.prisma.awardAllocation.findUnique({
      where: { id },
      include: {
        ...ALLOCATION_DETAIL_INCLUDE,
        rfq: { select: { id: true, organizationId: true, status: true } },
      },
    });
    // Treat soft-deleted records as not found.
    if (allocation?.deletedAt) return null;
    return allocation;
  }

  /** Take a row-level lock on an allocation inside a transaction to prevent concurrent outcome updates. */
  async lockById(id: string, tx: Tx): Promise<void> {
    await tx.$queryRaw`SELECT id FROM award_allocations WHERE id = ${id} FOR UPDATE`;
  }

  /** Persist the recorded procurement outcome for one allocation. */
  async recordOutcome(
    id: string,
    data: {
      deliveredQuantity: number;
      actualDeliveryDate?: Date | null;
      expectedDeliveryDate?: Date | null;
      deliveredOnTime: boolean | null;
      outcomeStatus: AwardOutcomeStatus;
      outcomeNotes?: string;
      outcomeRecordedAt: Date;
    },
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.awardAllocation.update({
      where: { id },
      data: {
        deliveredQuantity: data.deliveredQuantity,
        ...(data.actualDeliveryDate !== undefined && {
          actualDeliveryDate: data.actualDeliveryDate,
        }),
        ...(data.expectedDeliveryDate !== undefined && {
          expectedDeliveryDate: data.expectedDeliveryDate,
        }),
        deliveredOnTime: data.deliveredOnTime,
        outcomeStatus: data.outcomeStatus,
        ...(data.outcomeNotes !== undefined && {
          outcomeNotes: data.outcomeNotes,
        }),
        outcomeRecordedAt: data.outcomeRecordedAt,
      },
      include: ALLOCATION_DETAIL_INCLUDE,
    });
  }

  /** Count allocations for an RFQ not yet in a terminal outcome state. */
  async countNonTerminalForRfq(rfqId: string, tx?: Tx): Promise<number> {
    const client = tx ?? this.prisma;
    return client.awardAllocation.count({
      where: {
        rfqId,
        deletedAt: null,
        outcomeStatus: {
          notIn: [AwardOutcomeStatus.DELIVERED, AwardOutcomeStatus.CLOSED],
        },
      },
    });
  }

  // ---------- lookups -------------------------------------------------------

  /** Full allocation detail for one RFQ — the pharmacy award workspace. */
  async findForRfq(rfqId: string) {
    return this.prisma.awardAllocation.findMany({
      where: { rfqId, deletedAt: null },
      include: ALLOCATION_DETAIL_INCLUDE,
      orderBy: [{ rfqItemId: 'asc' }, { awardedAt: 'asc' }],
    });
  }

  /** Lightweight active allocations for an RFQ — used by award validation. */
  async findActiveForRfq(rfqId: string, tx?: Tx) {
    const client = tx ?? this.prisma;
    return client.awardAllocation.findMany({
      where: { rfqId, deletedAt: null },
      select: {
        id: true,
        rfqItemId: true,
        supplierOrgId: true,
        externalSupplierId: true,
        awardedQuantity: true,
      },
    });
  }

  // ---------- paginated list queries ---------------------------------------

  /** A page of awards received by a supplier org, with optional status/search/date. */
  async findSupplierAwardsPage(
    supplierOrgId: string,
    filters: {
      status?: AwardOutcomeStatus;
      search?: string;
      dateFrom?: string;
      dateTo?: string;
      dateField?: string;
    },
    opts: {
      orderBy: Record<string, 'asc' | 'desc'>;
      skip: number;
      take: number;
    },
  ): Promise<[unknown[], number]> {
    const where: Prisma.AwardAllocationWhereInput = {
      supplierOrgId,
      deletedAt: null,
      ...(filters.status && { outcomeStatus: filters.status }),
      ...(buildDateRangeFilter(
        filters.dateFrom,
        filters.dateTo,
        resolveDateField(filters.dateField, AWARD_DATE_FIELDS),
      ) ?? {}),
    };

    const searchOr = buildSearchFilter(filters.search, [
      'rfq.rfqNumber',
      'rfq.title',
      'rfqItem.productName',
    ]);
    if (searchOr) {
      where.OR = searchOr;
    }

    return Promise.all([
      this.prisma.awardAllocation.findMany({
        where,
        include: {
          rfq: { select: { id: true, rfqNumber: true, title: true } },
          rfqItem: { select: { id: true, productName: true } },
        },
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
      }),
      this.prisma.awardAllocation.count({ where }),
    ]);
  }
}
