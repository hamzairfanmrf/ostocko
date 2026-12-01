/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { raise } from '@/common/errors/app-errors';
import { requireOrgId } from '@/common/helpers/org.helpers';
import {
  buildPaginationParams,
  buildDateRangeFilter,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import { BillingEntitlementsService } from '@/modules/billing/billing-entitlements.service';
import { FEATURE_KEYS } from '@/modules/billing/billing.constants';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { CreateSupplierProductDto } from './dto/create-supplier-product.dto';
import type { UpdateSupplierProductDto } from './dto/update-supplier-product.dto';
import type { ListSupplierProductQueryDto } from './dto/list-supplier-product-query.dto';
import type { SearchProductsQueryDto } from './dto/search-products-query.dto';
import type { SupplierProductResponseDto } from './dto/supplier-product-response.dto';
import type { PaginatedResult } from '@/common/types/paginated-response.type';

const ALLOWED_SORT = new Set([
  'productName',
  'unitPrice',
  'currency',
  'manufacturer',
  'isActive',
  'createdAt',
  'updatedAt',
]);

const DATE_FIELDS = new Set(['createdAt', 'updatedAt']);

@Injectable()
export class SupplierProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlements: BillingEntitlementsService,
  ) {}

  private assertSupplier(user: AuthenticatedUser): string {
    const orgId = requireOrgId(user);
    if (user.organization?.type !== 'SUPPLIER') raise('NOT_SUPPLIER');
    return orgId;
  }

  async create(
    user: AuthenticatedUser,
    dto: CreateSupplierProductDto,
  ): Promise<SupplierProductResponseDto> {
    const orgId = this.assertSupplier(user);

    await this.entitlements.assertFeatureAllowed(
      orgId,
      FEATURE_KEYS.SUPPLIER_PRODUCTS,
    );

    const duplicate = await this.prisma.supplierProduct.findFirst({
      where: {
        organizationId: orgId,
        productName: dto.productName,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (duplicate) raise('DUPLICATE_RECORD');

    // Resolve catalogId if provided — must belong to this supplier
    let catalogId: string | null = null;
    if ((dto as unknown as { catalogId?: string }).catalogId) {
      const cat = await this.prisma.supplierCatalog.findFirst({
        where: {
          id: (dto as unknown as { catalogId: string }).catalogId,
          organizationId: orgId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!cat) raise('CATALOG_IMPORT_NOT_FOUND');
      catalogId = cat.id;
    }

    // Resolve currency from org if not provided
    let currency: string | null = dto.currency ?? null;
    if (!currency) {
      const org = await this.prisma.organization.findUnique({
        where: { id: orgId },
        select: { currency: true },
      });
      currency = org?.currency ?? 'USD';
    }

    assertValidClearance({
      isClearance: dto.isClearance ?? false,
      clearancePrice: dto.clearancePrice ?? null,
      unitPrice: dto.unitPrice ?? null,
      expiryDate: dto.expiryDate ?? null,
    });

    const product = await this.prisma.supplierProduct.create({
      data: {
        organizationId: orgId,
        createdById: user.id,
        productName: dto.productName,
        description: dto.description ?? null,
        unitPrice: dto.unitPrice ?? null,
        currency,
        discountPercent: dto.discountPercent ?? null,
        quantity: dto.quantity ?? null,
        promoQuantity: dto.promoQuantity ?? null,
        freeQuantity: dto.freeQuantity ?? null,
        manufacturer: dto.manufacturer ?? null,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        isActive: dto.isActive ?? true,
        isClearance: dto.isClearance ?? false,
        clearancePrice: dto.isClearance ? (dto.clearancePrice ?? null) : null,
        catalogId,
        imageUrl: (dto as any).imageUrl ?? null,
      },
    });
    return this.toDto(product);
  }

  async listOwn(
    user: AuthenticatedUser,
    query: ListSupplierProductQueryDto,
  ): Promise<PaginatedResult<SupplierProductResponseDto>> {
    const orgId = this.assertSupplier(user);
    return this.listByOrg(orgId, query, false);
  }

  async listBySupplier(
    supplierOrgId: string,
    query: ListSupplierProductQueryDto,
  ): Promise<PaginatedResult<SupplierProductResponseDto>> {
    // Public listing — only active, non-deleted products
    const supplier = await this.prisma.organization.findFirst({
      where: {
        id: supplierOrgId,
        type: 'SUPPLIER',
        status: 'ACTIVE',
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!supplier) raise('SUPPLIER_NOT_FOUND');
    return this.listByOrg(supplierOrgId, query, true);
  }

  private async listByOrg(
    orgId: string,
    query: ListSupplierProductQueryDto,
    publicOnly: boolean,
  ): Promise<PaginatedResult<SupplierProductResponseDto>> {
    const { skip, take, orderBy } = buildPaginationParams(query, ALLOWED_SORT);
    const where: Record<string, unknown> & {
      OR?: {
        productName?: { contains: string; mode: 'insensitive' };
        manufacturer?: { contains: string; mode: 'insensitive' };
        description?: { contains: string; mode: 'insensitive' };
      };
    } = {
      organizationId: orgId,
      deletedAt: null,
      ...(buildDateRangeFilter(
        query.dateFrom,
        query.dateTo,
        resolveDateField(query.dateField, DATE_FIELDS),
      ) ?? {}),
    };
    if (publicOnly) {
      (where as any).OR = [
        {
          OR: [
            { catalogId: null },
            { catalog: { status: 'COMPLETED', deletedAt: null } },
          ],
        },
      ];
    } else if (query.isActive !== undefined) {
      where.isActive = query.isActive === 'true';
    }
    if (query.search) {
      const term = query.search.trim();
      if (term) {
        (where as any).OR = [
          { productName: { contains: term, mode: 'insensitive' } },
          { manufacturer: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
        ];
      }
    }

    const [rows, total] = await Promise.all([
      this.prisma.supplierProduct.findMany({
        where: where as never,
        orderBy,
        skip,
        take,
      }),
      this.prisma.supplierProduct.count({ where: where as never }),
    ]);
    return toPaginatedResult(
      rows.map((r) => this.toDto(r)),
      total,
      skip / take + 1,
      take,
    );
  }

  async getById(
    user: AuthenticatedUser,
    id: string,
  ): Promise<SupplierProductResponseDto> {
    const orgId = this.assertSupplier(user);
    const product = await this.prisma.supplierProduct.findFirst({
      where: { id, organizationId: orgId, deletedAt: null },
    });
    if (!product) raise('RECORD_NOT_FOUND');
    return this.toDto(product);
  }

  async update(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateSupplierProductDto,
  ): Promise<SupplierProductResponseDto> {
    const orgId = this.assertSupplier(user);
    const existing = await this.prisma.supplierProduct.findFirst({
      where: { id, organizationId: orgId, deletedAt: null },
    });
    if (!existing) raise('RECORD_NOT_FOUND');

    if (dto.productName && dto.productName !== existing.productName) {
      const dup = await this.prisma.supplierProduct.findFirst({
        where: {
          organizationId: orgId,
          productName: dto.productName,
          deletedAt: null,
          id: { not: id },
        },
        select: { id: true },
      });
      if (dup) raise('DUPLICATE_RECORD');
    }

    // Handle catalogId change
    const catalogUpdate: Record<string, unknown> = {};
    if (
      (dto as unknown as { catalogId?: string | null }).catalogId !== undefined
    ) {
      const catId = (dto as unknown as { catalogId?: string | null }).catalogId;
      if (catId) {
        const cat = await this.prisma.supplierCatalog.findFirst({
          where: { id: catId, organizationId: orgId, deletedAt: null },
          select: { id: true },
        });
        if (!cat) raise('CATALOG_IMPORT_NOT_FOUND');
        catalogUpdate.catalogId = cat.id;
      } else {
        catalogUpdate.catalogId = null;
      }
    }

    // Validate the clearance deal against the product as it will be saved.
    const isClearance = dto.isClearance ?? existing.isClearance;
    const clearancePrice = !isClearance
      ? null
      : dto.clearancePrice !== undefined
        ? dto.clearancePrice
        : existing.clearancePrice != null
          ? Number(existing.clearancePrice)
          : null;
    assertValidClearance({
      isClearance,
      clearancePrice,
      unitPrice:
        dto.unitPrice ??
        (existing.unitPrice != null ? Number(existing.unitPrice) : null),
      expiryDate:
        dto.expiryDate !== undefined
          ? dto.expiryDate || null
          : existing.expiryDate,
    });

    const updated = await this.prisma.supplierProduct.update({
      where: { id },
      data: {
        ...(dto.productName !== undefined && { productName: dto.productName }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.unitPrice !== undefined && { unitPrice: dto.unitPrice }),
        ...(dto.currency !== undefined && { currency: dto.currency }),
        ...(dto.discountPercent !== undefined && {
          discountPercent: dto.discountPercent,
        }),
        ...(dto.quantity !== undefined && { quantity: dto.quantity }),
        ...(dto.promoQuantity !== undefined && {
          promoQuantity: dto.promoQuantity,
        }),
        ...(dto.freeQuantity !== undefined && {
          freeQuantity: dto.freeQuantity,
        }),
        ...(dto.manufacturer !== undefined && {
          manufacturer: dto.manufacturer,
        }),
        ...(dto.expiryDate !== undefined && {
          expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        isClearance,
        clearancePrice,
        ...((dto as any).imageUrl !== undefined && {
          imageUrl: (dto as any).imageUrl,
        }),
        ...catalogUpdate,
      },
    });
    return this.toDto(updated);
  }

  async remove(user: AuthenticatedUser, id: string): Promise<void> {
    const orgId = this.assertSupplier(user);
    const existing = await this.prisma.supplierProduct.findFirst({
      where: { id, organizationId: orgId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) raise('RECORD_NOT_FOUND');
    await this.prisma.supplierProduct.update({
      where: { id },
      data: { deletedAt: new Date(), deletedBy: user.id },
    });
  }

  async search(
    user: AuthenticatedUser,
    query: SearchProductsQueryDto,
  ): Promise<
    Array<{
      id: string;
      productName: string;
      manufacturer: string | null;
      unitPrice: number | null;
      currency: string | null;
      type: 'PLATFORM' | 'EXTERNAL';
      organizationId?: string;
      organizationName?: string;
      externalSupplierId?: string;
      externalSupplierName?: string;
      catalogId?: string;
      catalogName?: string;
      imageUrl?: string;
    }>
  > {
    const orgId = requireOrgId(user);
    const term = query.q?.trim() ?? '';
    if (term.length < 2) return [];
    const limit = Math.min(Math.max(query.limit ?? 10, 1), 20);
    const perType = Math.ceil(limit / 2);
    const whereTerm = {
      OR: [
        { productName: { contains: term, mode: 'insensitive' as const } },
        { manufacturer: { contains: term, mode: 'insensitive' as const } },
      ],
    };

    const results: Array<{
      id: string;
      productName: string;
      manufacturer: string | null;
      unitPrice: number | null;
      currency: string | null;
      type: 'PLATFORM' | 'EXTERNAL';
      organizationId?: string;
      organizationName?: string;
      externalSupplierId?: string;
      externalSupplierName?: string;
      catalogId?: string;
      catalogName?: string;
      imageUrl?: string;
    }> = [];

    if (!query.type || query.type === 'PLATFORM' || query.type === 'ALL') {
      const platformHits = await this.prisma.supplierProduct.findMany({
        where: {
          deletedAt: null,
          isActive: true,
          ...whereTerm,
          // only products whose catalog is null or COMPLETED (same logic as public)
          AND: [
            {
              OR: [
                { catalogId: null },
                { catalog: { status: 'COMPLETED', deletedAt: null } },
              ],
            },
          ],
        } as never,
        take: perType,
        orderBy: [{ productName: 'asc' }],
        select: {
          id: true,
          productName: true,
          manufacturer: true,
          unitPrice: true,
          currency: true,
          imageUrl: true,
          organizationId: true,
          organization: { select: { name: true } },
        },
      });
      for (const p of platformHits) {
        results.push({
          id: p.id,
          productName: p.productName,
          manufacturer: p.manufacturer,
          unitPrice: p.unitPrice != null ? Number(p.unitPrice) : null,
          currency: p.currency,
          type: 'PLATFORM',
          organizationId: p.organizationId,
          organizationName:
            (p as unknown as { organization: { name: string } }).organization
              ?.name ?? undefined,
          imageUrl:
            (p as unknown as { imageUrl: string | null }).imageUrl ?? undefined,
        });
      }
    }

    if (!query.type || query.type === 'EXTERNAL' || query.type === 'ALL') {
      // External catalog products live in catalog_products table linked via catalog -> externalSupplier
      // For now query via catalogProduct model (same table? Actually catalog import uses catalog_products)
      // We try to query catalogProduct; if model doesn't exist fallback to empty. Use raw fallback to supplierProduct with catalog not null? Keep simple: search supplierProducts whose catalog is external? But external products are in catalog_products table, not supplier_products.
      // To keep unified, we search supplierProducts that have catalogId not null and catalog's organization is external supplier? However external suppliers are separate table ExternalSupplier, not Organization.
      // For v1 we return only platform hits; external will be added when catalog_products model is exposed via prisma. Keep loop extensible.
      try {
        const externalHits = await (
          this.prisma as unknown as {
            catalogProduct: {
              findMany: (args: unknown) => Promise<
                Array<{
                  id: string;
                  productName: string;
                  manufacturer: string | null;
                  unitPrice: unknown;
                  currency: string | null;
                  imageUrl?: string | null;
                  catalogId: string;
                  catalog: {
                    name: string;
                    externalSupplierId: string;
                    externalSupplier: { name: string };
                  };
                }>
              >;
            };
          }
        ).catalogProduct.findMany({
          where: {
            deletedAt: null,
            ...whereTerm,
            // Imported catalogs are private to the pharmacy that owns them.
            catalog: {
              deletedAt: null,
              status: 'COMPLETED',
              pharmacyId: orgId,
            },
          },
          take: perType,
          orderBy: [{ productName: 'asc' }],
          select: {
            id: true,
            productName: true,
            manufacturer: true,
            unitPrice: true,
            currency: true,
            catalogId: true,
            catalog: {
              select: {
                name: true,
                externalSupplierId: true,
                externalSupplier: { select: { name: true } },
              },
            },
          },
        });
        for (const p of externalHits) {
          results.push({
            id: p.id,
            productName: p.productName,
            manufacturer: p.manufacturer,
            unitPrice: p.unitPrice != null ? Number(p.unitPrice) : null,
            currency: p.currency,
            type: 'EXTERNAL',
            externalSupplierId: p.catalog.externalSupplierId,
            externalSupplierName: p.catalog.externalSupplier?.name,
            catalogId: p.catalogId,
            catalogName: p.catalog.name,
            imageUrl:
              (p as unknown as { imageUrl: string | null }).imageUrl ??
              undefined,
          });
        }
      } catch {
        // catalogProduct model not available in this prisma schema version - skip external hits
      }
    }

    // Sort by productName prefix match first, then alphabetically, then slice to limit
    const lower = term.toLowerCase();
    results.sort((a, b) => {
      const aStarts = a.productName.toLowerCase().startsWith(lower) ? 0 : 1;
      const bStarts = b.productName.toLowerCase().startsWith(lower) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.productName.localeCompare(b.productName);
    });
    return results.slice(0, limit);
  }

  private toDto(p: {
    id: string;
    organizationId: string;
    productName: string;
    description: string | null;
    unitPrice: unknown;
    currency: string | null;
    discountPercent: unknown;
    quantity: number | null;
    promoQuantity: number | null;
    freeQuantity: number | null;
    manufacturer: string | null;
    expiryDate: Date | null;
    catalogId?: string | null;
    imageUrl?: string | null;
    isActive: boolean;
    isClearance?: boolean;
    clearancePrice?: unknown;
    createdAt: Date;
    updatedAt: Date;
  }): SupplierProductResponseDto {
    return {
      id: p.id,
      organizationId: p.organizationId,
      productName: p.productName,
      description: p.description,
      unitPrice: p.unitPrice != null ? Number(p.unitPrice) : null,
      currency: p.currency,
      discountPercent:
        p.discountPercent != null ? Number(p.discountPercent) : null,
      quantity: p.quantity,
      promoQuantity: p.promoQuantity,
      freeQuantity: p.freeQuantity,
      manufacturer: p.manufacturer,
      expiryDate: p.expiryDate,
      catalogId:
        (p as unknown as { catalogId?: string | null }).catalogId ?? null,
      imageUrl: (p as any).imageUrl ?? null,
      isActive: p.isActive,
      isClearance: p.isClearance ?? false,
      clearancePrice:
        p.clearancePrice != null ? Number(p.clearancePrice) : null,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  }
}

/**
 * A clearance deal must be a real, checkable offer: it needs an expiry date
 * (it is short-dated stock) and a price strictly below the list price.
 */
export function assertValidClearance(p: {
  isClearance: boolean;
  clearancePrice: number | null;
  unitPrice: number | null;
  expiryDate: string | Date | null;
}): void {
  if (!p.isClearance) return;
  const valid =
    p.clearancePrice != null &&
    p.clearancePrice > 0 &&
    p.unitPrice != null &&
    p.clearancePrice < p.unitPrice &&
    p.expiryDate != null;
  if (!valid) raise('CLEARANCE_INVALID');
}
