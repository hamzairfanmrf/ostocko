import { Injectable } from '@nestjs/common';
import { Prisma, PurchaseOrderStatus } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import {
  buildDateRangeFilter,
  buildSearchFilter,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import type { Tx } from './types';

const PO_DATE_FIELDS = new Set(['createdAt', 'updatedAt']);

// ---------------------------------------------------------------------------
// Reusable include shape
// ---------------------------------------------------------------------------

const PO_INCLUDE = {
  supplierOrg: { select: { id: true, name: true, email: true } },
  externalSupplier: { select: { id: true, name: true, email: true } },
  rfq: { select: { id: true, rfqNumber: true, title: true, status: true } },
  createdBy: { select: { id: true, firstName: true, lastName: true } },
  items: {
    include: {
      rfqItem: {
        select: {
          id: true,
          productName: true,
          quantity: true,
          specifications: true,
        },
      },
      quotationItem: {
        select: {
          id: true,
          unitPrice: true,
          availableQuantity: true,
          discountPercent: true,
        },
      },
    },
  },
} as const;

// ---------------------------------------------------------------------------
// Input shapes
// ---------------------------------------------------------------------------

export interface CreatePoItemInput {
  rfqItemId: string;
  quotationItemId: string;
  quantity: number;
  unitPrice: number;
  currency?: string;
}

export interface CreatePoInput {
  poNumber: string;
  organizationId: string;
  supplierOrgId?: string;
  externalSupplierId?: string;
  rfqId: string;
  createdById: string;
  items: CreatePoItemInput[];
}

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

@Injectable()
export class PurchaseOrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- PO number generation -----------------------------------------

  /**
   * Generate a sequential PO number: PO-YYYY-NNNNN.
   * Must be called inside a transaction (pass `tx`) to prevent a race between
   * concurrent acceptQuotations calls for the same org producing the same count.
   */
  async generatePoNumber(
    tx: Tx | PrismaService,
    organizationId: string,
  ): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `PO-${year}-`;

    const count = await (tx as PrismaService).purchaseOrder.count({
      where: {
        organizationId,
        poNumber: { startsWith: prefix },
      },
    });

    const seq = String(count + 1).padStart(5, '0');
    return `${prefix}${seq}`;
  }

  // ---------- write operations ---------------------------------------------

  /** Create a PO with its line-items in one query, inside the provided transaction. */
  async createWithItems(
    tx: Tx,
    data: CreatePoInput,
  ): Promise<{ id: string; poNumber: string }> {
    return tx.purchaseOrder.create({
      data: {
        poNumber: data.poNumber,
        organizationId: data.organizationId,
        supplierOrgId: data.supplierOrgId,
        externalSupplierId: data.externalSupplierId,
        rfqId: data.rfqId,
        createdById: data.createdById,
        items: {
          create: data.items.map((item) => ({
            rfqItemId: item.rfqItemId,
            quotationItemId: item.quotationItemId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            currency: item.currency,
          })),
        },
      },
      select: { id: true, poNumber: true },
    });
  }

  // ---------- read operations ----------------------------------------------

  /** A page of POs for a pharmacy org with optional status/search/date filters. */
  async findOrgPage(
    organizationId: string,
    filters: {
      status?: PurchaseOrderStatus;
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
    const where: Prisma.PurchaseOrderWhereInput = {
      organizationId,
      deletedAt: null,
      ...(filters.status && { status: filters.status }),
      ...(buildDateRangeFilter(
        filters.dateFrom,
        filters.dateTo,
        resolveDateField(filters.dateField, PO_DATE_FIELDS),
      ) ?? {}),
    };

    const searchOr = buildSearchFilter(filters.search, [
      'poNumber',
      'rfq.rfqNumber',
      'rfq.title',
    ]);
    if (searchOr) {
      where.OR = [
        ...searchOr,
        {
          supplierOrg: {
            name: { contains: filters.search!, mode: 'insensitive' },
          },
        },
        {
          externalSupplier: {
            name: { contains: filters.search!, mode: 'insensitive' },
          },
        },
      ];
    }

    return Promise.all([
      this.prisma.purchaseOrder.findMany({
        where,
        include: PO_INCLUDE,
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
      }),
      this.prisma.purchaseOrder.count({ where }),
    ]);
  }

  /** All POs for a pharmacy org across all RFQs. */
  async listAll(organizationId: string) {
    return this.prisma.purchaseOrder.findMany({
      where: { organizationId, deletedAt: null },
      include: PO_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  /** All POs for a specific RFQ scoped to the pharmacy org. */
  async listForRfq(organizationId: string, rfqId: string) {
    return this.prisma.purchaseOrder.findMany({
      where: { organizationId, rfqId, deletedAt: null },
      include: PO_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Single PO by ID scoped to the pharmacy org. Returns null when not found. */
  async findById(organizationId: string, id: string) {
    return this.prisma.purchaseOrder.findFirst({
      where: { id, organizationId, deletedAt: null },
      include: PO_INCLUDE,
    });
  }
}
