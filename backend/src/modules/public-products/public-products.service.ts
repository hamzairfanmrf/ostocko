import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';

export interface TopProductDto {
  id: string;
  productName: string;
  manufacturer: string | null;
  unitPrice: number | null;
  currency: string | null;
  imageUrl: string | null;
  organizationId: string | null;
  organizationName: string | null;
  salesCount?: number;
  totalQuantity?: number;
}

@Injectable()
export class PublicProductsService {
  private readonly logger = new Logger(PublicProductsService.name);
  private cache: { data: TopProductDto[]; expiresAt: number } | null = null;
  private readonly TTL_MS = 5 * 60 * 1000; // 5 minutes

  constructor(private readonly prisma: PrismaService) {}

  async getTopProducts(limit = 10): Promise<TopProductDto[]> {
    const now = Date.now();
    if (this.cache && this.cache.expiresAt > now) {
      return this.cache.data.slice(0, limit);
    }

    const safeLimit = Math.min(Math.max(limit, 1), 20);
    let result: TopProductDto[] = [];

    try {
      // Try to compute top-selling by purchase order items grouped by productName
      type SalesRow = {
        productName: string;
        salesCount: number;
        totalQuantity: number;
      };
      const salesRows = await this.prisma.$queryRawUnsafe<SalesRow[]>(
        `
        SELECT ri."productName" as "productName",
               COUNT(poi.id)::int as "salesCount",
               COALESCE(SUM(poi.quantity), 0)::int as "totalQuantity"
        FROM purchase_order_items poi
        JOIN rfq_items ri ON poi."rfqItemId" = ri.id
        JOIN purchase_orders po ON poi."poId" = po.id
        WHERE po."deletedAt" IS NULL AND ri."deletedAt" IS NULL
        GROUP BY ri."productName"
        ORDER BY "totalQuantity" DESC, "salesCount" DESC
        LIMIT $1
        `,
        safeLimit,
      );

      if (salesRows.length > 0) {
        // For each productName, fetch a representative supplier product (with image/price/org)
        for (const row of salesRows) {
          const sample = await this.prisma.supplierProduct.findFirst({
            where: {
              productName: row.productName,
              deletedAt: null,
              isActive: true,
            },
            orderBy: { createdAt: 'desc' },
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

          if (sample) {
            result.push({
              id: sample.id,
              productName: sample.productName,
              manufacturer: sample.manufacturer,
              unitPrice:
                sample.unitPrice != null ? Number(sample.unitPrice) : null,
              currency: sample.currency,
              imageUrl: sample.imageUrl ?? null,
              organizationId: sample.organizationId,
              organizationName: sample.organization?.name ?? null,
              salesCount: row.salesCount,
              totalQuantity: row.totalQuantity,
            });
          } else {
            // No supplier product matches — return synthetic entry with sales data
            result.push({
              id: `sales-${row.productName.toLowerCase().replace(/\s+/g, '-')}`,
              productName: row.productName,
              manufacturer: null,
              unitPrice: null,
              currency: null,
              imageUrl: null,
              organizationId: null,
              organizationName: null,
              salesCount: row.salesCount,
              totalQuantity: row.totalQuantity,
            });
          }
        }
      }
    } catch (e) {
      this.logger.warn(
        `Top products sales aggregation failed, falling back: ${String(e)}`,
      );
    }

    // Fallback: no sales yet or not enough distinct products — fill with latest active supplier products
    if (result.length < safeLimit) {
      const needed = safeLimit - result.length;
      const existingNames = new Set(
        result.map((r) => r.productName.toLowerCase()),
      );

      const fallbackProducts = await this.prisma.supplierProduct.findMany({
        where: { deletedAt: null, isActive: true },
        orderBy: { createdAt: 'desc' },
        take: needed * 2 + 10, // over-fetch to dedupe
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

      for (const p of fallbackProducts) {
        if (result.length >= safeLimit) break;
        if (existingNames.has(p.productName.toLowerCase())) continue;
        existingNames.add(p.productName.toLowerCase());
        result.push({
          id: p.id,
          productName: p.productName,
          manufacturer: p.manufacturer,
          unitPrice: p.unitPrice != null ? Number(p.unitPrice) : null,
          currency: p.currency,
          imageUrl: p.imageUrl ?? null,
          organizationId: p.organizationId,
          organizationName: p.organization?.name ?? null,
        });
      }
    }

    // Still empty? e.g. no supplier products at all
    if (result.length === 0) {
      const any = await this.prisma.supplierProduct.findMany({
        where: { deletedAt: null },
        take: safeLimit,
        orderBy: { createdAt: 'desc' },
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
      result = any.map((p) => ({
        id: p.id,
        productName: p.productName,
        manufacturer: p.manufacturer,
        unitPrice: p.unitPrice != null ? Number(p.unitPrice) : null,
        currency: p.currency,
        imageUrl: p.imageUrl ?? null,
        organizationId: p.organizationId,
        organizationName: p.organization?.name ?? null,
      }));
    }

    this.cache = { data: result, expiresAt: now + this.TTL_MS };
    return result.slice(0, safeLimit);
  }

  clearCache() {
    this.cache = null;
  }
}
