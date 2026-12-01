import { Injectable } from '@nestjs/common';
import { Prisma, RfqStatus } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import {
  buildDateRangeFilter,
  buildSearchFilter,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import type { Tx } from './types';

// ---------------------------------------------------------------------------
// Reusable select / include shapes
// ---------------------------------------------------------------------------

const RFQ_DATE_FIELDS = new Set(['createdAt', 'updatedAt', 'deadline']);

const ITEM_SELECT = {
  id: true,
  productName: true,
  quantity: true,
  specifications: true,
  notes: true,
  productImageUrl: true,
} as const;

const RFQ_DETAIL_INCLUDE = {
  items: { where: { deletedAt: null }, select: ITEM_SELECT },
  organization: {
    select: {
      id: true,
      name: true,
      email: true,
      type: true,
      currency: true,
      logoUrl: true,
    },
  },
  invitations: {
    include: {
      supplierOrg: {
        select: { id: true, name: true, email: true, type: true },
      },
    },
  },
  externalInvitations: {
    include: {
      externalSupplier: {
        select: {
          id: true,
          name: true,
          email: true,
          city: true,
          country: true,
        },
      },
      _count: { select: { catalogMappingItems: true } },
    },
  },
  createdBy: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
  _count: {
    select: {
      items: true,
      invitations: true,
      quotations: true,
      externalInvitations: true,
    },
  },
} as const;

const RFQ_LIST_INCLUDE = {
  _count: { select: { items: true, invitations: true, quotations: true } },
} as const;

// ---------------------------------------------------------------------------
// Input shapes
// ---------------------------------------------------------------------------

export interface CreateRfqItemInput {
  productName: string;
  quantity: number;
  specifications?: string;
  notes?: string;
  productImageUrl?: string;
}

export interface CreateRfqInput {
  rfqNumber: string;
  title: string;
  description?: string;
  deadline?: Date;
  requiredDeliveryDate?: Date;
  organizationId: string;
  createdById: string;
  // Selected supplier org IDs saved on the RFQ (draft selection). Materialized
  // into invitations when the RFQ is sent.
  targetSuppliers: string[];
  // RFQ kind (STANDARD default). URGENT enables emergency-order behaviour.
  type?: 'STANDARD' | 'URGENT';
  // URGENT only: cap on accepted quotations; null/undefined = unlimited.
  maxQuotations?: number;
  items: CreateRfqItemInput[];
}

@Injectable()
export class RfqRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- rfq number support -------------------------------------------

  /**
   * Count RFQs already issued by an org within a given year. Used to derive the
   * next sequential rfqNumber. Counts soft-deleted rows too so numbers are
   * never reused.
   */
  async countForOrgInYear(
    organizationId: string,
    year: number,
    tx?: Tx,
  ): Promise<number> {
    const client = tx ?? this.prisma;
    return client.rfq.count({
      where: { organizationId, rfqNumber: { startsWith: `RFQ-${year}-` } },
    });
  }

  /**
   * Take a row-level lock on an RFQ inside a transaction so concurrent awards
   * serialize on its allocations — the per-item over-allocation sum can't be a
   * DB constraint, so the read-validate-insert must run under this lock.
   */
  async lockById(id: string, tx: Tx): Promise<void> {
    await tx.$queryRaw`SELECT id FROM rfqs WHERE id = ${id} FOR UPDATE`;
  }

  // ---------- write operations ---------------------------------------------

  async create(data: CreateRfqInput, tx?: Tx) {
    const client = tx ?? this.prisma;
    return client.rfq.create({
      data: {
        rfqNumber: data.rfqNumber,
        title: data.title,
        description: data.description,
        deadline: data.deadline,
        requiredDeliveryDate: data.requiredDeliveryDate,
        organizationId: data.organizationId,
        createdById: data.createdById,
        targetSuppliers: data.targetSuppliers,
        type: data.type ?? 'STANDARD',
        maxQuotations: data.maxQuotations ?? null,
        items: { create: data.items },
      },
      include: RFQ_DETAIL_INCLUDE,
    });
  }

  /** Replace draft scalar fields, selected suppliers, and the item set. */
  async updateDraft(
    id: string,
    data: {
      title?: string;
      description?: string;
      deadline?: Date | null;
      requiredDeliveryDate?: Date | null;
      targetSuppliers?: string[];
      items?: CreateRfqItemInput[];
    },
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.rfq.update({
      where: { id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.description !== undefined && {
          description: data.description,
        }),
        ...(data.deadline !== undefined && { deadline: data.deadline }),
        ...(data.requiredDeliveryDate !== undefined && {
          requiredDeliveryDate: data.requiredDeliveryDate,
        }),
        ...(data.targetSuppliers !== undefined && {
          targetSuppliers: data.targetSuppliers,
        }),
        ...(data.items !== undefined && {
          items: { deleteMany: {}, create: data.items },
        }),
      },
      include: RFQ_DETAIL_INCLUDE,
    });
  }

  /** Transition status and stamp optional related fields. */
  async setStatus(
    id: string,
    status: RfqStatus,
    extra: {
      sentAt?: Date;
      targetSuppliers?: string[];
    } = {},
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.rfq.update({
      where: { id },
      data: {
        status,
        ...(extra.sentAt !== undefined && { sentAt: extra.sentAt }),
        ...(extra.targetSuppliers !== undefined && {
          targetSuppliers: extra.targetSuppliers,
        }),
      },
      include: RFQ_DETAIL_INCLUDE,
    });
  }

  // ---------- single-record lookups ----------------------------------------

  /** Detail lookup scoped to the owning (pharmacy) org. */
  async findByIdInOrg(id: string, organizationId: string) {
    return (
      (await this.prisma.rfq.findFirst({
        where: { id, organizationId, deletedAt: null },
        include: RFQ_DETAIL_INCLUDE,
      })) ?? null
    );
  }

  /**
   * Supplier-facing lookup (caller enforces the invitation check). Projects only
   * fields a supplier may see: never `targetSuppliers`, `optimizationData`, or
   * competitor invitations — those would leak who else was invited.
   */
  async findByIdForSupplier(id: string) {
    return (
      (await this.prisma.rfq.findFirst({
        where: { id, deletedAt: null },
        select: {
          id: true,
          rfqNumber: true,
          title: true,
          description: true,
          status: true,
          deadline: true,
          requiredDeliveryDate: true,
          type: true,
          maxQuotations: true,
          sentAt: true,
          createdAt: true,
          updatedAt: true,
          organizationId: true,
          organization: {
            select: { id: true, name: true, currency: true, logoUrl: true },
          },
          items: { where: { deletedAt: null }, select: ITEM_SELECT },
        },
      })) ?? null
    );
  }

  /**
   * SENT RFQs whose response deadline falls between now and `before`. Includes
   * the pharmacy name and each invitation so the expiring-RFQ scan (Phase 2.3)
   * can notify the still-open invited suppliers.
   */
  async findExpiringWithInvitations(now: Date, before: Date) {
    return this.prisma.rfq.findMany({
      where: {
        status: RfqStatus.SENT,
        deletedAt: null,
        deadline: { gt: now, lte: before },
      },
      select: {
        id: true,
        rfqNumber: true,
        title: true,
        deadline: true,
        organization: { select: { id: true, name: true, logoUrl: true } },
        invitations: {
          select: { supplierOrgId: true, status: true },
        },
      },
    });
  }

  // ---------- RFQ detail paginated sub-resources ---------------------------

  /**
   * A page of line items for an RFQ. The display table on the detail page
   * paginates here instead of receiving every item in the detail payload.
   */
  async findItemsPage(
    rfqId: string,
    filters: {
      search?: string;
    },
    opts: {
      orderBy: Record<string, 'asc' | 'desc'>;
      skip: number;
      take: number;
    },
  ): Promise<[unknown[], number]> {
    const where: Prisma.RfqItemWhereInput = {
      rfqId,
      deletedAt: null,
      ...(filters.search
        ? { productName: { contains: filters.search, mode: 'insensitive' } }
        : {}),
    };
    return Promise.all([
      this.prisma.rfqItem.findMany({
        where,
        select: { ...ITEM_SELECT, createdAt: true },
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
      }),
      this.prisma.rfqItem.count({ where }),
    ]);
  }

  /**
   * Platform supplier invitations for an RFQ (pharmacy view). Used by the
   * paginated suppliers endpoint; the two invitation tables are merged and
   * sliced in the service layer because Prisma cannot UNION them in one query.
   */
  async findInvitationsForRfq(rfqId: string) {
    return this.prisma.supplierInvitation.findMany({
      where: { rfqId },
      include: {
        supplierOrg: {
          select: { id: true, name: true, email: true, type: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** External supplier invitations for an RFQ, with mapping counts. */
  async findExternalInvitationsForRfq(rfqId: string) {
    return this.prisma.externalSupplierInvitation.findMany({
      where: { rfqId },
      include: {
        externalSupplier: {
          select: {
            id: true,
            name: true,
            email: true,
            contactPerson: true,
            city: true,
            country: true,
          },
        },
        _count: { select: { catalogMappingItems: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  // ---------- paginated list queries ---------------------------------------

  /** A page of RFQs owned by a pharmacy org, with optional status/search/date. */
  async findOrgRfqsPage(
    organizationId: string,
    filters: {
      status?: RfqStatus;
      type?: 'STANDARD' | 'URGENT';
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
    const where: Prisma.RfqWhereInput = {
      organizationId,
      deletedAt: null,
      ...(filters.status && { status: filters.status }),
      ...(filters.type && { type: filters.type }),
      ...(buildDateRangeFilter(
        filters.dateFrom,
        filters.dateTo,
        resolveDateField(filters.dateField, RFQ_DATE_FIELDS),
      ) ?? {}),
    };

    const searchOr = buildSearchFilter(filters.search, ['title', 'rfqNumber']);
    if (searchOr) {
      where.OR = searchOr;
    }

    return Promise.all([
      this.prisma.rfq.findMany({
        where,
        include: RFQ_LIST_INCLUDE,
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
      }),
      this.prisma.rfq.count({ where }),
    ]);
  }

  /**
   * Unscoped lookup used by platform admins. Includes the owning organization
   * so the cross-org detail view shows which org the RFQ belongs to.
   */
  async findById(id: string) {
    return (
      (await this.prisma.rfq.findFirst({
        where: { id, deletedAt: null },
        include: {
          ...RFQ_DETAIL_INCLUDE,
          organization: {
            select: { id: true, name: true, type: true, logoUrl: true },
          },
        },
      })) ?? null
    );
  }

  /** Cross-org paginated list for platform admins. */
  async findAllRfqsPage(
    filters: {
      status?: RfqStatus;
      search?: string;
      organizationId?: string;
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
    const where: Prisma.RfqWhereInput = {
      deletedAt: null,
      ...(buildDateRangeFilter(
        filters.dateFrom,
        filters.dateTo,
        filters.dateField,
      ) ?? {}),
      ...(filters.organizationId && {
        organizationId: filters.organizationId,
      }),
      ...(filters.status && { status: filters.status }),
      ...(filters.search && {
        OR: [
          { title: { contains: filters.search, mode: 'insensitive' } },
          { rfqNumber: { contains: filters.search, mode: 'insensitive' } },
        ],
      }),
    };

    return Promise.all([
      this.prisma.rfq.findMany({
        where,
        include: {
          ...RFQ_LIST_INCLUDE,
          organization: {
            select: { id: true, name: true, type: true, logoUrl: true },
          },
        },
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
      }),
      this.prisma.rfq.count({ where }),
    ]);
  }

  /**
   * A page of RFQs a supplier org has been invited to. Only RFQs that have
   * actually been sent out are visible to suppliers. Supports optional
   * status / text-search / date-range filtering.
   */
  async findSupplierInvitedPage(
    supplierOrgId: string,
    filters: {
      status?: RfqStatus;
      type?: 'STANDARD' | 'URGENT';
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
  ): Promise<
    [
      Prisma.RfqGetPayload<{
        include: {
          _count: { select: { items: true } };
          invitations: { where: { supplierOrgId: string } };
          organization: { select: { id: true; name: true } };
          quotations: {
            where: { organizationId: string; deletedAt: null };
            orderBy: { version: 'desc' };
            take: 1;
            select: {
              id: true;
              status: true;
              version: true;
              submittedAt: true;
            };
          };
        };
      }>[],
      number,
    ]
  > {
    const where: Prisma.RfqWhereInput = {
      deletedAt: null,
      status: filters.status ?? { in: [RfqStatus.SENT, RfqStatus.IN_REVIEW] },
      ...(filters.type && { type: filters.type }),
      invitations: { some: { supplierOrgId } },
      ...(buildDateRangeFilter(
        filters.dateFrom,
        filters.dateTo,
        resolveDateField(filters.dateField, RFQ_DATE_FIELDS),
      ) ?? {}),
    };

    const searchOr = buildSearchFilter(filters.search, ['title', 'rfqNumber']);
    if (searchOr) {
      where.OR = [
        ...searchOr,
        {
          organization: {
            name: { contains: filters.search!, mode: 'insensitive' },
          },
        },
      ];
    }

    return Promise.all([
      this.prisma.rfq.findMany({
        where,
        include: {
          _count: { select: { items: true } },
          invitations: { where: { supplierOrgId } },
          organization: { select: { id: true, name: true, logoUrl: true } },
          quotations: {
            where: { organizationId: supplierOrgId, deletedAt: null },
            orderBy: { version: 'desc' },
            take: 1,
            select: {
              id: true,
              status: true,
              version: true,
              submittedAt: true,
            },
          },
        },
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
      }),
      this.prisma.rfq.count({ where }),
    ]);
  }
}
