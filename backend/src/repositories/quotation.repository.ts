import { Injectable } from '@nestjs/common';
import { Prisma, QuotationStatus } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import {
  buildDateRangeFilter,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import type { Tx } from './types';

const QUOTATION_DATE_FIELDS = new Set([
  'createdAt',
  'updatedAt',
  'submittedAt',
]);

// ---------------------------------------------------------------------------
// Reusable select / include shapes
// ---------------------------------------------------------------------------

const ITEM_WHERE = {
  where: { deletedAt: null },
  include: {
    rfqItem: {
      select: {
        id: true,
        quantity: true,
        productName: true,
        specifications: true,
        notes: true,
      },
    },
  },
} as const;

const QUOTATION_DETAIL_INCLUDE = {
  items: ITEM_WHERE,
  organization: {
    select: { id: true, name: true, email: true, logoUrl: true },
  },
  externalSupplier: { select: { id: true, name: true, email: true } },
  createdBy: {
    select: { id: true, firstName: true, lastName: true, email: true },
  },
} as const;

// ---------------------------------------------------------------------------
// Input shapes
// ---------------------------------------------------------------------------

export interface CreateQuotationItemInput {
  rfqItemId: string;
  unitPrice: number;
  currency?: string;
  discountPercent?: number;
  freeQuantity?: number;
  availableQuantity?: number;
  expiryDate?: Date;
  promoQuantity?: number;
  manufacturer?: string;
  leadTimeDays?: number;
  moq?: number;
  notes?: string;
}

export interface CreateQuotationInput {
  rfqId: string;
  organizationId: string;
  createdById: string;
  version: number;
  status: QuotationStatus;
  notes?: string;
  deliveryDate?: Date;
  validUntil?: Date;
  submittedAt?: Date;
  items: CreateQuotationItemInput[];
}

@Injectable()
export class QuotationRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- versioning support -------------------------------------------

  /**
   * Highest quotation version a supplier has for an RFQ, or 0 when none exist.
   * Each (re)submission bumps the version on the unique (rfqId, org, version).
   * Pass organizationId (platform supplier) or externalSupplierId.
   */
  async latestVersionForSupplier(
    rfqId: string,
    organizationId: string,
    tx?: Tx,
  ): Promise<number> {
    const client = tx ?? this.prisma;
    const result = await client.quotation.findFirst({
      where: { rfqId, organizationId, deletedAt: null },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    return result?.version ?? 0;
  }

  /**
   * Highest quotation version an external supplier has for an RFQ, or 0 when none exist.
   */
  async latestVersionForExternalSupplier(
    rfqId: string,
    externalSupplierId: string,
    tx?: Tx,
  ): Promise<number> {
    const client = tx ?? this.prisma;
    const result = await client.quotation.findFirst({
      where: { rfqId, externalSupplierId, deletedAt: null },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    return result?.version ?? 0;
  }

  // ---------- write operations ---------------------------------------------

  async create(data: CreateQuotationInput, tx?: Tx) {
    const client = tx ?? this.prisma;
    return client.quotation.create({
      data: {
        rfqId: data.rfqId,
        organizationId: data.organizationId,
        createdById: data.createdById,
        version: data.version,
        status: data.status,
        notes: data.notes,
        deliveryDate: data.deliveryDate,
        validUntil: data.validUntil,
        submittedAt: data.submittedAt,
        items: {
          create: data.items.map((item) => ({
            rfqItemId: item.rfqItemId,
            unitPrice: item.unitPrice,
            currency: item.currency,
            discountPercent: item.discountPercent,
            freeQuantity: item.freeQuantity,
            availableQuantity: item.availableQuantity,
            expiryDate: item.expiryDate,
            promoQuantity: item.promoQuantity,
            manufacturer: item.manufacturer,
            leadTimeDays: item.leadTimeDays,
            moq: item.moq,
            notes: item.notes,
          })),
        },
      },
      include: QUOTATION_DETAIL_INCLUDE,
    });
  }

  /**
   * Flip isLatestVersion = false on the given quotation.
   * Called inside the revise transaction before creating the new version so
   * list queries always see only one row per supplier per RFQ.
   */
  async markSuperseded(id: string, tx?: Tx) {
    const client = tx ?? this.prisma;
    return client.quotation.update({
      where: { id },
      data: { isLatestVersion: false },
    });
  }

  /** Transition status and stamp optional related timestamps. */
  async setStatus(
    id: string,
    status: QuotationStatus,
    extra: {
      submittedAt?: Date;
      reviewedAt?: Date;
      approvedAt?: Date;
      rejectedAt?: Date;
      cancelledAt?: Date;
      closedAt?: Date;
    } = {},
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.quotation.update({
      where: { id },
      data: {
        status,
        ...(extra.submittedAt !== undefined && {
          submittedAt: extra.submittedAt,
        }),
        ...(extra.reviewedAt !== undefined && { reviewedAt: extra.reviewedAt }),
        ...(extra.approvedAt !== undefined && { approvedAt: extra.approvedAt }),
        ...(extra.rejectedAt !== undefined && { rejectedAt: extra.rejectedAt }),
        ...(extra.cancelledAt !== undefined && {
          cancelledAt: extra.cancelledAt,
        }),
        ...(extra.closedAt !== undefined && { closedAt: extra.closedAt }),
      },
      include: QUOTATION_DETAIL_INCLUDE,
    });
  }

  /** Update a draft quotation's items and metadata in-place. */
  async updateDraft(
    id: string,
    data: {
      notes?: string;
      deliveryDate?: Date;
      validUntil?: Date;
      items?: {
        rfqItemId: string;
        unitPrice: number;
        currency?: string;
        discountPercent?: number;
        freeQuantity?: number;
        availableQuantity?: number;
        expiryDate?: Date;
        promoQuantity?: number;
        manufacturer?: string;
        leadTimeDays?: number;
        moq?: number;
        notes?: string;
      }[];
    },
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.quotation.update({
      where: { id },
      data: {
        notes: data.notes,
        deliveryDate: data.deliveryDate,
        validUntil: data.validUntil,
        ...(data.items && {
          items: {
            deleteMany: {},
            create: data.items.map((item) => ({
              rfqItemId: item.rfqItemId,
              unitPrice: item.unitPrice,
              currency: item.currency,
              discountPercent: item.discountPercent,
              freeQuantity: item.freeQuantity,
              availableQuantity: item.availableQuantity,
              expiryDate: item.expiryDate,
              promoQuantity: item.promoQuantity,
              manufacturer: item.manufacturer,
              leadTimeDays: item.leadTimeDays,
              moq: item.moq,
              notes: item.notes,
            })),
          },
        }),
      },
      include: QUOTATION_DETAIL_INCLUDE,
    });
  }

  // ---------- single-record lookups ----------------------------------------

  /** Detail lookup scoped to the submitting (supplier) org. */
  async findByIdInOrg(id: string, organizationId: string) {
    return (
      (await this.prisma.quotation.findFirst({
        where: { id, organizationId, deletedAt: null },
        include: QUOTATION_DETAIL_INCLUDE,
      })) ?? null
    );
  }

  /**
   * Unscoped lookup that also projects the parent RFQ so callers (pharmacy
   * actions) can authorize against the RFQ's owning organization.
   */
  async findById(id: string) {
    return (
      (await this.prisma.quotation.findFirst({
        where: { id, deletedAt: null },
        include: {
          ...QUOTATION_DETAIL_INCLUDE,
          rfq: {
            select: {
              id: true,
              rfqNumber: true,
              organizationId: true,
              status: true,
              deadline: true,
            },
          },
        },
      })) ?? null
    );
  }

  /** Fetch quotation lines by id, scoped to an RFQ, projecting parent quotation for validation. */
  async findItemsByIds(ids: string[], rfqId: string) {
    return this.prisma.quotationItem.findMany({
      where: { id: { in: ids }, quotation: { rfqId } },
      select: {
        id: true,
        rfqItemId: true,
        unitPrice: true,
        currency: true,
        availableQuantity: true,
        discountPercent: true,
        promoQuantity: true,
        freeQuantity: true,
        quotation: {
          select: {
            id: true,
            rfqId: true,
            organizationId: true,
            externalSupplierId: true,
            version: true,
            status: true,
            deletedAt: true,
          },
        },
      },
    });
  }

  // ---------- paginated list queries ---------------------------------------

  /** A page of quotations filed against RFQs owned by a pharmacy org.
   * Returns only the latest version per supplier (no superseded revisions).
   */
  async findByRfqOrgPage(
    rfqOrganizationId: string,
    filters: {
      status?: QuotationStatus;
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
    const conditions: Prisma.QuotationWhereInput[] = [
      { deletedAt: null },
      { rfq: { organizationId: rfqOrganizationId } },
      // Drafts are private — only show submitted+ quotations to pharmacy.
      { status: { not: QuotationStatus.DRAFT } },
      // Only the latest revision per supplier — superseded versions are excluded.
      { isLatestVersion: true },
    ];
    if (filters.status) {
      conditions.push({ status: filters.status });
    }
    if (filters.search) {
      conditions.push({
        rfq: {
          OR: [
            { rfqNumber: { contains: filters.search, mode: 'insensitive' } },
            { title: { contains: filters.search, mode: 'insensitive' } },
          ],
        },
      });
    }
    const dateRange = buildDateRangeFilter(
      filters.dateFrom,
      filters.dateTo,
      resolveDateField(filters.dateField, QUOTATION_DATE_FIELDS),
    );
    if (dateRange) {
      conditions.push(dateRange);
    }

    const where: Prisma.QuotationWhereInput = { AND: conditions };

    return Promise.all([
      this.prisma.quotation.findMany({
        where,
        select: {
          id: true,
          status: true,
          version: true,
          notes: true,
          rfqId: true,
          organizationId: true,
          createdById: true,
          submittedAt: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { items: true } },
          rfq: { select: { id: true, rfqNumber: true, title: true } },
          organization: { select: { id: true, name: true, logoUrl: true } },
          externalSupplier: { select: { id: true, name: true } },
          createdBy: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
      }),
      this.prisma.quotation.count({ where }),
    ]);
  }

  /** A page of quotations submitted by a supplier org, with optional filters. */
  async findOrgQuotationsPage(
    organizationId: string,
    filters: {
      status?: QuotationStatus;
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
    const where: Prisma.QuotationWhereInput = {
      organizationId,
      deletedAt: null,
      // Only the latest revision per RFQ — superseded versions are excluded.
      isLatestVersion: true,
      ...(filters.status && { status: filters.status }),
      ...(filters.search && {
        rfq: {
          OR: [
            { rfqNumber: { contains: filters.search, mode: 'insensitive' } },
            { title: { contains: filters.search, mode: 'insensitive' } },
          ],
        },
      }),
      ...(buildDateRangeFilter(
        filters.dateFrom,
        filters.dateTo,
        resolveDateField(filters.dateField, QUOTATION_DATE_FIELDS),
      ) ?? {}),
    };

    return Promise.all([
      this.prisma.quotation.findMany({
        where,
        include: {
          _count: { select: { items: true } },
          rfq: { select: { id: true, rfqNumber: true, title: true } },
        },
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
      }),
      this.prisma.quotation.count({ where }),
    ]);
  }

  /** All quotations for one RFQ — the pharmacy comparison workspace. */
  async findForRfq(rfqId: string) {
    const all = await this.prisma.quotation.findMany({
      where: { rfqId, deletedAt: null, status: { not: QuotationStatus.DRAFT } },
      include: {
        items: ITEM_WHERE,
        organization: {
          select: { id: true, name: true, email: true, logoUrl: true },
        },
        externalSupplier: { select: { id: true, name: true, email: true } },
        createdBy: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
      orderBy: [{ organizationId: 'asc' }, { version: 'desc' }],
    });

    // Keep only the latest version per supplier (identified by orgId or externalSupplierId).
    const seen = new Set<string>();
    return all.filter((q) => {
      const key = q.organizationId ?? q.externalSupplierId;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  /**
   * Count distinct suppliers (platform orgs or external suppliers) with an
   * active non-DRAFT latest-version quotation on an RFQ — used to enforce the
   * URGENT maxQuotations cap. `exclude` lets a supplier revise/resubmit its
   * own quotation even after the cap is reached.
   */
  async countRespondingSuppliersForRfq(
    rfqId: string,
    exclude?: {
      organizationId?: string;
      externalSupplierId?: string;
    },
  ): Promise<number> {
    const rows = await this.prisma.quotation.findMany({
      where: {
        rfqId,
        deletedAt: null,
        isLatestVersion: true,
        status: {
          in: [
            QuotationStatus.SUBMITTED,
            QuotationStatus.IN_REVIEW,
            QuotationStatus.APPROVED,
          ],
        },
      },
      select: { organizationId: true, externalSupplierId: true },
      distinct: ['organizationId', 'externalSupplierId'],
    });
    const keys = new Set(
      rows
        .map((r) => r.organizationId ?? r.externalSupplierId)
        .filter(
          (id): id is string =>
            !!id &&
            id !== exclude?.organizationId &&
            id !== exclude?.externalSupplierId,
        ),
    );
    return keys.size;
  }

  /**
   * A page of latest-per-supplier quotations for one RFQ — the pharmacy
   * comparison workspace. Paginates on the denormalized `isLatestVersion`
   * flag (indexed) instead of loading every revision then deduping in JS.
   */
  async findForRfqPage(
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
    const where: Prisma.QuotationWhereInput = {
      rfqId,
      deletedAt: null,
      status: { not: QuotationStatus.DRAFT },
      isLatestVersion: true,
      ...(filters.search
        ? {
            OR: [
              {
                organization: {
                  name: { contains: filters.search, mode: 'insensitive' },
                },
              },
              {
                externalSupplier: {
                  name: { contains: filters.search, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
    };
    return Promise.all([
      this.prisma.quotation.findMany({
        where,
        include: {
          items: ITEM_WHERE,
          organization: {
            select: { id: true, name: true, email: true, logoUrl: true },
          },
          externalSupplier: { select: { id: true, name: true, email: true } },
          createdBy: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
        },
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
      }),
      this.prisma.quotation.count({ where }),
    ]);
  }

  /** All submitted versions (full history) for an RFQ — ordered by supplier then version. */
  async findAllVersionsForRfq(rfqId: string) {
    return this.prisma.quotation.findMany({
      where: { rfqId, deletedAt: null, status: { not: QuotationStatus.DRAFT } },
      include: {
        items: ITEM_WHERE,
        organization: {
          select: { id: true, name: true, email: true, logoUrl: true },
        },
        externalSupplier: { select: { id: true, name: true, email: true } },
        createdBy: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
      orderBy: [{ organizationId: 'asc' }, { version: 'asc' }],
    });
  }

  /** All submitted versions for a specific supplier in an RFQ — ordered by version. */
  async findVersionsForRfqBySupplier(
    rfqId: string,
    organizationId?: string | null,
    externalSupplierId?: string | null,
  ) {
    return this.prisma.quotation.findMany({
      where: {
        rfqId,
        deletedAt: null,
        status: { not: QuotationStatus.DRAFT },
        ...(organizationId ? { organizationId } : {}),
        ...(externalSupplierId ? { externalSupplierId } : {}),
      },
      include: {
        items: ITEM_WHERE,
        organization: {
          select: { id: true, name: true, email: true, logoUrl: true },
        },
        externalSupplier: { select: { id: true, name: true, email: true } },
        createdBy: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
      orderBy: { version: 'asc' },
    });
  }
}
