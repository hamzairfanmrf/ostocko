import { Injectable } from '@nestjs/common';
import { OrganizationStatus, OrganizationType, Prisma } from '@db';
import type { DiscoveryScope } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { buildDateRangeFilter } from '@/common/helpers/pagination.helpers';
import { buildSupplierDiscoveryWhere } from '@/common/helpers/supplier-location.helper';
import type { Tx } from './types';

// ---------------------------------------------------------------------------
// Reusable select / include shapes
// ---------------------------------------------------------------------------

const OWNER_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
} as const;

const ORG_WITH_OWNER_INCLUDE = {
  owner: { select: OWNER_SELECT },
} as const;

const ORG_ADMIN_INCLUDE = {
  _count: { select: { members: true } },
  owner: { select: OWNER_SELECT },
  contactUser: { select: OWNER_SELECT },
  verification: { select: { status: true } },
  members: {
    where: { deletedAt: null },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      userType: true,
      isActive: true,
      role: { select: { id: true, name: true } },
    },
  },
} as const;

const ORG_LIST_INCLUDE = {
  _count: { select: { members: true } },
  owner: { select: OWNER_SELECT },
  contactUser: { select: OWNER_SELECT },
  verification: { select: { status: true } },
} as const;

// ---------------------------------------------------------------------------
// Return type helpers
// ---------------------------------------------------------------------------

export type OrgItem = {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType;
  status: OrganizationStatus;
  email: string;
  website: string | null;
  logoUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  ownerId: string | null;
  _count: { members: number };
  owner: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
};

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

@Injectable()
export class OrganizationRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- single-record lookups -----------------------------------------

  /**
   * Find an active org by id with owner projection.
   * Returns null when not found or soft-deleted.
   */
  async findById(id: string) {
    return (
      (await this.prisma.organization.findUnique({
        where: { id, deletedAt: null },
        include: ORG_WITH_OWNER_INCLUDE,
      })) ?? null
    );
  }

  /**
   * Find an active org by id for admin use. Includes member count, owner,
   * and active members list.
   */
  async findByIdForAdmin(id: string) {
    return (
      (await this.prisma.organization.findUnique({
        where: { id, deletedAt: null },
        include: ORG_ADMIN_INCLUDE,
      })) ?? null
    );
  }

  /** Find any org by id with no deletedAt filter. Used by admin write operations. */
  async findAnyById(id: string) {
    return (
      (await this.prisma.organization.findUnique({ where: { id } })) ?? null
    );
  }

  /**
   * Find an org by its unique contact email with no deletedAt filter.
   * Used to guard organization invitations against an already-registered
   * organization's contact address.
   */
  async findByEmail(email: string) {
    return (
      (await this.prisma.organization.findUnique({ where: { email } })) ?? null
    );
  }

  async findBySlug(slug: string) {
    return (
      (await this.prisma.organization.findUnique({ where: { slug } })) ?? null
    );
  }

  /**
   * Return all ACTIVE SUPPLIER organizations.
   * Used by the pharmacy RFQ creation flow to let users select target suppliers.
   */
  async findActiveSuppliers() {
    return this.prisma.organization.findMany({
      where: { type: 'SUPPLIER', status: 'ACTIVE', deletedAt: null },
      select: {
        id: true,
        name: true,
        email: true,
        city: true,
        country: true,
        logoUrl: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Return all ACTIVE SUPPLIER organizations a pharmacy may discover, scoped
   * by the pharmacy's own location against each supplier's discovery scope.
   */
  async findActiveSuppliersInScope(pharmacyId: string) {
    const pharmacy = await this.prisma.organization.findFirst({
      where: { id: pharmacyId, deletedAt: null },
      select: { city: true, municipality: true, state: true, country: true },
    });
    return this.prisma.organization.findMany({
      where: {
        type: 'SUPPLIER',
        status: 'ACTIVE',
        deletedAt: null,
        OR: buildSupplierDiscoveryWhere(pharmacy),
      },
      select: {
        id: true,
        name: true,
        email: true,
        city: true,
        country: true,
        logoUrl: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Given a set of org IDs, return the subset that are ACTIVE SUPPLIER orgs.
   * Used to validate RFQ invitation targets.
   */
  async findActiveSupplierIds(ids: string[]): Promise<string[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.organization.findMany({
      where: {
        id: { in: ids },
        type: 'SUPPLIER',
        status: 'ACTIVE',
        deletedAt: null,
      },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  /**
   * Return only the ownerId for an org.
   * Returns null when the org does not exist.
   */
  async getOwnerId(orgId: string): Promise<string | null> {
    const row = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { ownerId: true },
    });
    return row?.ownerId ?? null;
  }

  // ---------- paginated list queries ----------------------------------------

  /**
   * Return a page of organizations together with the total count.
   * Supports optional search, type, and status filters.
   * findMany and count run in parallel.
   */
  async findOrgsPage(
    filters: {
      search?: string;
      type?: string;
      status?: string;
      dateFrom?: string;
      dateTo?: string;
      dateField?: string;
    },
    opts: {
      orderBy:
        | Prisma.OrganizationOrderByWithRelationInput
        | Prisma.OrganizationOrderByWithRelationInput[];
      skip: number;
      take: number;
    },
  ): Promise<[OrgItem[], number]> {
    const where: Prisma.OrganizationWhereInput = {
      deletedAt: null,
      ...(buildDateRangeFilter(
        filters.dateFrom,
        filters.dateTo,
        filters.dateField,
      ) ?? {}),
      ...(filters.type && { type: filters.type as OrganizationType }),
      ...(filters.status && { status: filters.status as OrganizationStatus }),
      ...(filters.search && {
        OR: [
          { name: { contains: filters.search, mode: 'insensitive' } },
          { email: { contains: filters.search, mode: 'insensitive' } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      this.prisma.organization.findMany({
        where,
        include: ORG_LIST_INCLUDE,
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
      }),
      this.prisma.organization.count({ where }),
    ]);

    return [rows, total];
  }

  // ---------- write operations ----------------------------------------------

  /**
   * Create a new organization. Delegates to a transaction client when provided.
   */
  async create(
    data: {
      name: string;
      slug: string;
      type: OrganizationType;
      email: string;
      status: OrganizationStatus;
      website?: string;
      phone?: string;
      address?: string;
      city?: string;
      municipality?: string;
      state?: string;
      country?: string;
      pinCode?: string;
      taxId?: string;
      logoUrl?: string;
      currency?: string;
      discoveryScope?: DiscoveryScope;
      contactPerson?: string;
      contactEmail?: string;
      contactPhone?: string;
      contactUserId?: string;
    },
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.organization.create({ data });
  }

  /**
   * Update organization fields. Delegates to a transaction client when provided.
   */
  async update(
    id: string,
    data: {
      name?: string;
      email?: string;
      type?: OrganizationType;
      status?: OrganizationStatus;
      website?: string;
      phone?: string;
      address?: string;
      city?: string;
      municipality?: string;
      state?: string;
      country?: string;
      pinCode?: string;
      taxId?: string;
      logoUrl?: string;
      currency?: string;
      discoveryScope?: DiscoveryScope;
      minOrderAmount?: number | null;
      contactPerson?: string;
      contactEmail?: string;
      contactPhone?: string;
      contactUserId?: string | null;
    },
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.organization.update({ where: { id }, data });
  }

  /**
   * Set the ownerId on an org after the owner user has been created.
   * Used during signup where the org is created before the user.
   * Delegates to a transaction client when provided.
   */
  async updateOwner(id: string, ownerId: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.organization.update({ where: { id }, data: { ownerId } });
  }
}
