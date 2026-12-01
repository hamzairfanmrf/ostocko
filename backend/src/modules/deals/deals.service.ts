import { Injectable } from '@nestjs/common';
import { Prisma } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { assertPharmacy, requireOrgId } from '@/common/helpers/org.helpers';
import { buildSupplierDiscoveryWhere } from '@/common/helpers/supplier-location.helper';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { ListDealsQueryDto } from './dto/list-deals-query.dto';

const DAY_MS = 86_400_000;

export interface DealDto {
  id: string;
  productName: string;
  manufacturer: string | null;
  imageUrl: string | null;
  supplierId: string;
  supplierName: string;
  supplierMinOrderAmount: number | null;
  currency: string | null;
  unitPrice: number;
  clearancePrice: number;
  discountPercent: number;
  expiryDate: string;
  daysToExpiry: number;
  quantity: number | null;
}

/**
 * Short-dated / clearance deals: stock suppliers want to move before it
 * expires, visible to the pharmacies allowed to discover that supplier.
 */
@Injectable()
export class DealsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthenticatedUser, query: ListDealsQueryDto) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);
    const page = query.page ?? 1;
    const limit = query.limit ?? 24;
    const now = new Date();

    const pharmacy = await this.prisma.organization.findFirst({
      where: { id: orgId, deletedAt: null },
      select: { city: true, municipality: true, state: true, country: true },
    });

    const search = query.search?.trim();
    const where: Prisma.SupplierProductWhereInput = {
      deletedAt: null,
      isActive: true,
      isClearance: true,
      clearancePrice: { gt: 0 },
      unitPrice: { gt: 0 },
      // Expired stock is never a deal.
      expiryDate: { gt: now },
      organization: {
        type: 'SUPPLIER',
        status: 'ACTIVE',
        deletedAt: null,
        OR: buildSupplierDiscoveryWhere(pharmacy),
      },
      AND: [
        {
          OR: [
            { catalogId: null },
            { catalog: { status: 'COMPLETED', deletedAt: null } },
          ],
        },
        ...(search
          ? [
              {
                OR: [
                  {
                    productName: {
                      contains: search,
                      mode: 'insensitive' as const,
                    },
                  },
                  {
                    manufacturer: {
                      contains: search,
                      mode: 'insensitive' as const,
                    },
                  },
                ],
              },
            ]
          : []),
      ],
    };

    const orderBy: Prisma.SupplierProductOrderByWithRelationInput[] =
      query.sort === 'price'
        ? [{ clearancePrice: 'asc' }]
        : query.sort === 'newest'
          ? [{ updatedAt: 'desc' }]
          : [{ expiryDate: 'asc' }];

    const [rows, total] = await Promise.all([
      this.prisma.supplierProduct.findMany({
        where,
        orderBy: [...orderBy, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          productName: true,
          manufacturer: true,
          imageUrl: true,
          currency: true,
          unitPrice: true,
          clearancePrice: true,
          expiryDate: true,
          quantity: true,
          organizationId: true,
          organization: { select: { name: true, minOrderAmount: true } },
        },
      }),
      this.prisma.supplierProduct.count({ where }),
    ]);

    const data: DealDto[] = rows.map((r) => {
      const unitPrice = Number(r.unitPrice);
      const clearancePrice = Number(r.clearancePrice);
      const expiry = r.expiryDate as Date;
      return {
        id: r.id,
        productName: r.productName,
        manufacturer: r.manufacturer,
        imageUrl: r.imageUrl,
        supplierId: r.organizationId,
        supplierName: r.organization.name,
        supplierMinOrderAmount:
          r.organization.minOrderAmount != null
            ? Number(r.organization.minOrderAmount)
            : null,
        currency: r.currency,
        unitPrice,
        clearancePrice,
        discountPercent:
          Math.round(((unitPrice - clearancePrice) / unitPrice) * 1000) / 10,
        expiryDate: expiry.toISOString(),
        daysToExpiry: Math.max(
          0,
          Math.ceil((expiry.getTime() - now.getTime()) / DAY_MS),
        ),
        quantity: r.quantity,
      };
    });
    return toPaginatedResult(data, total, page, limit);
  }
}
