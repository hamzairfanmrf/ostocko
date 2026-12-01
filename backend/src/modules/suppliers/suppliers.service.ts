import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import {
  buildDateRangeFilter,
  buildPaginationParams,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import { raise } from '@/common/errors/app-errors';
import { Prisma } from '@db';
import {
  buildSupplierDiscoveryWhere,
  isSupplierDiscoverable,
  type OrgLocation,
} from '@/common/helpers/supplier-location.helper';
import { SupplierType } from './dto/list-suppliers-query.dto';
import type { ListSuppliersQueryDto } from './dto/list-suppliers-query.dto';
import type { SupplierResponseDto } from './dto/supplier-response.dto';
import type { PaginatedResult } from '@/common/types/paginated-response.type';

const ALLOWED_SORT = new Set([
  'name',
  'email',
  'city',
  'country',
  'createdAt',
  'updatedAt',
]);

const SUPPLIER_DATE_FIELDS = new Set(['createdAt']);

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async getById(pharmacyId: string, id: string): Promise<SupplierResponseDto> {
    const [pharmacy, platformSupplier, externalSupplier] = await Promise.all([
      this.getPharmacyLocation(pharmacyId),
      this.prisma.organization.findFirst({
        where: { id, type: 'SUPPLIER', status: 'ACTIVE', deletedAt: null },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          city: true,
          municipality: true,
          state: true,
          country: true,
          taxId: true,
          discoveryScope: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.externalSupplier.findFirst({
        where: { id, pharmacyId, deletedAt: null },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          address: true,
          city: true,
          municipality: true,
          state: true,
          country: true,
          taxId: true,
          website: true,
          contactPerson: true,
          contactEmail: true,
          contactPhone: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
    ]);

    if (platformSupplier) {
      // Platform suppliers are subject to the caller's location-based
      // discovery scope — treat out-of-scope suppliers as not found.
      if (!isSupplierDiscoverable(pharmacy, platformSupplier)) {
        raise('SUPPLIER_NOT_FOUND');
      }
      return {
        id: platformSupplier.id,
        name: platformSupplier.name,
        email: platformSupplier.email,
        phone: platformSupplier.phone ?? null,
        address: null,
        city: platformSupplier.city,
        municipality: platformSupplier.municipality,
        state: platformSupplier.state,
        country: platformSupplier.country,
        taxId: platformSupplier.taxId ?? null,
        website: null,
        contactPerson: null,
        contactEmail: null,
        contactPhone: null,
        type: 'PLATFORM' as const,
        createdAt: platformSupplier.createdAt,
      };
    }
    if (externalSupplier) {
      return {
        ...externalSupplier,
        phone: externalSupplier.phone ?? null,
        address: externalSupplier.address ?? null,
        taxId: externalSupplier.taxId ?? null,
        website: externalSupplier.website ?? null,
        contactPerson: externalSupplier.contactPerson ?? null,
        contactEmail: externalSupplier.contactEmail ?? null,
        contactPhone: externalSupplier.contactPhone ?? null,
        type: 'EXTERNAL' as const,
      };
    }
    raise('SUPPLIER_NOT_FOUND');
  }

  async list(
    pharmacyId: string,
    query: ListSuppliersQueryDto,
  ): Promise<PaginatedResult<SupplierResponseDto>> {
    const isExternal = query.type === SupplierType.EXTERNAL;
    const isPlatform = query.type === SupplierType.PLATFORM;

    const [platformSuppliers, externalSuppliers] = await Promise.all([
      isExternal
        ? Promise.resolve([])
        : this.fetchPlatformSuppliers(pharmacyId, query),
      isPlatform
        ? Promise.resolve([])
        : this.fetchExternalSuppliers(pharmacyId, query),
    ]);

    const all = this.mergeAndSort(platformSuppliers, externalSuppliers, query);

    const filtered = this.applyDateFilter(
      all,
      query.dateFrom,
      query.dateTo,
      query.dateField,
    );

    const { page, limit } = buildPaginationParams(query, ALLOWED_SORT);
    const total = filtered.length;
    const start = (page - 1) * limit;
    const data = filtered.slice(start, start + limit);

    return toPaginatedResult(data, total, page, limit);
  }

  /** In-memory date-range filter over the merged platform+external list. */
  private applyDateFilter(
    rows: SupplierResponseDto[],
    dateFrom?: string,
    dateTo?: string,
    dateField?: string,
  ): SupplierResponseDto[] {
    const range = buildDateRangeFilter(
      dateFrom,
      dateTo,
      resolveDateField(dateField, SUPPLIER_DATE_FIELDS),
    );
    if (!range) return rows;

    const bounds = range.createdAt;
    if (!bounds || (!bounds.gte && !bounds.lte)) return rows;

    return rows.filter((row) => {
      const ts = new Date(row.createdAt).getTime();
      if (bounds.gte && ts < bounds.gte.getTime()) return false;
      if (bounds.lte && ts > bounds.lte.getTime()) return false;
      return true;
    });
  }

  /** Location of the caller's organization — used to scope supplier discovery. */
  private async getPharmacyLocation(
    pharmacyId: string,
  ): Promise<OrgLocation | null> {
    const org = await this.prisma.organization.findFirst({
      where: { id: pharmacyId, deletedAt: null },
      select: { city: true, municipality: true, state: true, country: true },
    });
    return org ?? null;
  }

  /** AND conditions shared by both fetches: free-text search + location filters. */
  private buildFilterConditions(
    query: ListSuppliersQueryDto,
  ): Array<Record<string, unknown>> {
    const and: Array<Record<string, unknown>> = [];

    const search = query.search?.trim();
    if (search) {
      and.push({
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { city: { contains: search, mode: 'insensitive' } },
        ],
      });
    }

    and.push(...this.buildLocationConditions(query));
    return and;
  }

  /** Exact case-insensitive matches for each supplied location facet. */
  private buildLocationConditions(
    query: ListSuppliersQueryDto,
  ): Array<Record<string, unknown>> {
    const conditions: Array<Record<string, unknown>> = [];
    const equals = (value: string) => ({
      equals: value.trim(),
      mode: 'insensitive' as const,
    });

    if (query.city) conditions.push({ city: equals(query.city) });
    if (query.municipality)
      conditions.push({ municipality: equals(query.municipality) });
    if (query.state) conditions.push({ state: equals(query.state) });
    if (query.country) conditions.push({ country: equals(query.country) });

    return conditions;
  }

  private async fetchPlatformSuppliers(
    pharmacyId: string,
    query: ListSuppliersQueryDto,
  ): Promise<SupplierResponseDto[]> {
    const pharmacy = await this.getPharmacyLocation(pharmacyId);

    const where: Prisma.OrganizationWhereInput = {
      type: 'SUPPLIER',
      status: 'ACTIVE',
      deletedAt: null,
      // Discovery scope: only suppliers that serve this pharmacy's location,
      // or that explicitly opted into ANYWHERE discovery.
      OR: buildSupplierDiscoveryWhere(pharmacy),
    };

    const and = this.buildFilterConditions(query);
    if (and.length > 0) where.AND = and;

    const orgs = await this.prisma.organization.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        city: true,
        municipality: true,
        state: true,
        country: true,
        taxId: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return orgs.map((o) => ({
      ...o,
      phone: o.phone ?? null,
      address: null,
      taxId: o.taxId ?? null,
      website: null,
      contactPerson: null,
      contactEmail: null,
      contactPhone: null,
      type: 'PLATFORM' as const,
    }));
  }

  private async fetchExternalSuppliers(
    pharmacyId: string,
    query: ListSuppliersQueryDto,
  ): Promise<SupplierResponseDto[]> {
    const where: Record<string, unknown> = {
      pharmacyId,
      deletedAt: null,
      // Keep external suppliers consistent with platform ones — inactive
      // records stay hidden from the directory.
      status: 'ACTIVE',
    };

    const and = this.buildFilterConditions(query);
    if (and.length > 0) where.AND = and;

    const suppliers = await this.prisma.externalSupplier.findMany({
      where: where as never,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        address: true,
        city: true,
        municipality: true,
        state: true,
        country: true,
        taxId: true,
        website: true,
        contactPerson: true,
        contactEmail: true,
        contactPhone: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return suppliers.map((s) => ({
      ...s,
      phone: s.phone ?? null,
      address: s.address ?? null,
      taxId: s.taxId ?? null,
      contactPerson: s.contactPerson ?? null,
      contactEmail: s.contactEmail ?? null,
      contactPhone: s.contactPhone ?? null,
      type: 'EXTERNAL' as const,
    }));
  }

  /**
   * Suppliers that recently quoted on this pharmacy's RFQs — most recent
   * quotation submission first. Powers the "Recent suppliers" quick option on
   * the urgent-request sheet. Includes both platform and external suppliers.
   */
  async listRecent(
    pharmacyId: string,
    limit = 10,
  ): Promise<Array<SupplierResponseDto & { lastQuotedAt: Date }>> {
    const quotations = await this.prisma.quotation.findMany({
      where: {
        rfq: { organizationId: pharmacyId, deletedAt: null },
        deletedAt: null,
        status: { in: ['SUBMITTED', 'IN_REVIEW', 'APPROVED'] },
      },
      select: {
        submittedAt: true,
        organization: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            city: true,
            municipality: true,
            state: true,
            country: true,
            createdAt: true,
            status: true,
          },
        },
        externalSupplier: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            address: true,
            city: true,
            municipality: true,
            state: true,
            country: true,
            createdAt: true,
            status: true,
          },
        },
      },
      orderBy: { submittedAt: 'desc' },
      take: 200,
    });

    const bySupplier = new Map<
      string,
      SupplierResponseDto & { lastQuotedAt: Date }
    >();
    for (const q of quotations) {
      const org = q.organization;
      const ext = q.externalSupplier;
      const id = org?.id ?? ext?.id;
      if (!id || bySupplier.has(id)) continue;
      if (org && org.status === 'ACTIVE') {
        bySupplier.set(id, {
          ...org,
          phone: org.phone ?? null,
          address: null,
          taxId: null,
          website: null,
          contactPerson: null,
          contactEmail: null,
          contactPhone: null,
          type: 'PLATFORM' as const,
          createdAt: org.createdAt ?? q.submittedAt ?? new Date(),
          lastQuotedAt: q.submittedAt ?? new Date(0),
        });
      } else if (ext && ext.status === 'ACTIVE') {
        bySupplier.set(id, {
          ...ext,
          phone: ext.phone ?? null,
          address: ext.address ?? null,
          taxId: null,
          website: null,
          contactPerson: null,
          contactEmail: null,
          contactPhone: null,
          type: 'EXTERNAL' as const,
          createdAt: ext.createdAt ?? q.submittedAt ?? new Date(),
          lastQuotedAt: q.submittedAt ?? new Date(0),
        });
      }
      if (bySupplier.size >= Math.max(1, Math.min(limit, 50))) break;
    }

    return [...bySupplier.values()];
  }

  private mergeAndSort(
    platform: SupplierResponseDto[],
    external: SupplierResponseDto[],
    query: ListSuppliersQueryDto,
  ): SupplierResponseDto[] {
    const all = [...platform, ...external];
    const sortBy = ALLOWED_SORT.has(query.sortBy ?? '')
      ? query.sortBy!
      : 'name';
    const order = query.order ?? 'asc';

    all.sort((a, b) => {
      const aVal = stringifySortValue(
        (a as unknown as Record<string, unknown>)[sortBy],
      );
      const bVal = stringifySortValue(
        (b as unknown as Record<string, unknown>)[sortBy],
      );
      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return 1;
      if (bVal == null) return -1;
      const cmp = aVal.localeCompare(bVal);
      return order === 'asc' ? cmp : -cmp;
    });

    return all;
  }
}

function stringifySortValue(val: unknown): string | null {
  if (val == null) return null;
  if (val instanceof Date) return val.toISOString();
  return `${val as string | number | boolean}`;
}
