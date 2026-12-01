import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { ComparisonRebuildService } from './comparison-rebuild.service';
import { deriveAvailability } from '@/common/helpers/availability.helpers';
import {
  COMPARISON_FACTORS,
  type ComparisonPriorityFactor,
  type ComparisonProduct,
  type ComparisonRecommendedSupplier,
  type ComparisonSupplierOffer,
  type ComparisonInsight,
  type ComparisonMeta,
} from './interfaces/comparison.types';

// ---------------------------------------------------------------------------
// Tag + recommendation algorithm
//
// TAGS — per product, per factor, from the actual quoted values. Every
// supplier tied at the optimal value gets the tag (never just the first):
//   price        → lowest effectiveUnitCost
//   availability → FULL > PARTIAL (UNAVAILABLE excluded)
//   expiry       → furthest-out expiry day (same calendar day is a tie;
//                  offers without one can't win)
//   discount     → highest discountPercent (> 0 tied)
//   freeQty      → highest freeUnits (> 0 tied)
//   moq          → no MOQ (null) beats any number; otherwise lowest MOQ
//
// Offers whose expiry is already in the past are not purchasable: they get
// no tags and can never be recommended, regardless of price (BUG-047).
//
// PRODUCT RECOMMENDATION — the purchasable supplier with the most (selected-
// factor) tags. Tie → lowest effectiveUnitCost → still a tie → lowest
// supplierId (deterministic, so identical quotes never flip).
//
// SUPPLIER RECOMMENDATION — the distinct set of per-product recommendations:
// 1 supplier when one wins every product, 2+ when products split between them.
// ---------------------------------------------------------------------------

interface TagsByFactor {
  price: Set<string>;
  availability: Set<string>;
  expiry: Set<string>;
  discount: Set<string>;
  freeQty: Set<string>;
  moq: Set<string>;
}

const FACTOR_LABELS: Record<ComparisonPriorityFactor, string> = {
  price: 'Best Price',
  availability: 'Best Availability',
  expiry: 'Best Expiry',
  discount: 'Best Discount',
  freeQty: 'Best Free Qty',
  moq: 'Lowest MOQ',
};

export function normalizePriorities(
  priorities?: string[],
): ComparisonPriorityFactor[] {
  if (!priorities || priorities.length === 0) return [...COMPARISON_FACTORS];
  const selected = COMPARISON_FACTORS.filter((f) => priorities.includes(f));
  return selected.length > 0 ? selected : [...COMPARISON_FACTORS];
}

function availabilityRank(a: ComparisonSupplierOffer): number {
  if (a.availability === 'FULL') return 2;
  if (a.availability === 'PARTIAL') return 1;
  return 0;
}

/**
 * Offers whose expiry is already in the past are not buyable — they can never
 * win a tag or be recommended, even if their price is the lowest. Yesterday's
 * expiry is the same as no stock: the comparison must not crown an expired
 * supplier "Best Match" (BUG-047). Compared at day granularity so an offer
 * expiring exactly today is still valid.
 */
function isExpiredOffer(o: ComparisonSupplierOffer): boolean {
  if (!o.expiryDate) return false;
  const day = o.expiryDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  return day < new Date().toISOString().slice(0, 10);
}

function purchasable(o: ComparisonSupplierOffer): boolean {
  return o.availability !== 'UNAVAILABLE' && !isExpiredOffer(o);
}

function computeTags(product: ComparisonProduct): void {
  const offers = product.suppliers;
  const available = offers.filter(purchasable);
  const empty = (): Set<string> => new Set<string>();

  const winners: TagsByFactor = {
    price: empty(),
    availability: empty(),
    expiry: empty(),
    discount: empty(),
    freeQty: empty(),
    moq: empty(),
  };

  if (available.length > 0) {
    const minCost = Math.min(...available.map((o) => o.effectiveUnitCost));
    winners.price = new Set(
      available
        .filter((o) => o.effectiveUnitCost === minCost)
        .map((o) => o.supplierId),
    );

    const maxAvail = Math.max(...available.map(availabilityRank));
    winners.availability = new Set(
      available
        .filter((o) => availabilityRank(o) === maxAvail)
        .map((o) => o.supplierId),
    );

    const withExpiry = available.filter((o) => o.expiryDate);
    if (withExpiry.length > 0) {
      // Compare at day granularity — suppliers quoting the same expiry day are
      // a genuine tie, even if their stored timestamps differ by milliseconds
      // or timezone offset.
      const dayStart = (o: ComparisonSupplierOffer) =>
        Date.parse(o.expiryDate!.slice(0, 10));
      const maxExp = Math.max(...withExpiry.map(dayStart));
      winners.expiry = new Set(
        withExpiry
          .filter((o) => dayStart(o) === maxExp)
          .map((o) => o.supplierId),
      );
    }

    const maxDiscount = Math.max(
      ...available.map((o) => o.discountPercent ?? 0),
    );
    if (maxDiscount > 0) {
      winners.discount = new Set(
        available
          .filter((o) => o.discountPercent === maxDiscount)
          .map((o) => o.supplierId),
      );
    }

    const maxFree = Math.max(...available.map((o) => o.freeUnits ?? 0));
    if (maxFree > 0) {
      winners.freeQty = new Set(
        available
          .filter((o) => o.freeUnits != null && o.freeUnits === maxFree)
          .map((o) => o.supplierId),
      );
    }

    const noMoq = available.filter((o) => o.moq == null);
    if (noMoq.length > 0) {
      winners.moq = new Set(noMoq.map((o) => o.supplierId));
    } else {
      const minMoq = Math.min(...available.map((o) => o.moq ?? 0));
      winners.moq = new Set(
        available.filter((o) => o.moq === minMoq).map((o) => o.supplierId),
      );
    }
  }

  for (const offer of offers) {
    offer.winners = COMPARISON_FACTORS.filter((f) =>
      winners[f].has(offer.supplierId),
    );
  }
}

function tagCount(offer: ComparisonSupplierOffer): number {
  return offer.winners?.length ?? 0;
}

function keepSelectedFactors(
  offer: ComparisonSupplierOffer,
  factors: ComparisonPriorityFactor[],
): void {
  if (!offer.winners || offer.winners.length === 0) return;
  const keep = new Set(factors);
  offer.winners = offer.winners.filter((f) => keep.has(f));
}

function buildRecommendation(
  product: ComparisonProduct,
): ComparisonProduct['recommendation'] {
  const available = product.suppliers.filter(purchasable);
  if (available.length === 0) return null;

  if (available.length === 1) {
    const single = available[0];
    return {
      supplierId: single.supplierId,
      badge: 'Only supplier',
      reason: 'Only supplier quoted',
    };
  }

  let best = available[0];
  let bestCount = tagCount(best);
  for (let i = 1; i < available.length; i++) {
    const offer = available[i];
    const count = tagCount(offer);
    if (count > bestCount) {
      best = offer;
      bestCount = count;
      continue;
    }
    if (
      count === bestCount &&
      offer.effectiveUnitCost < best.effectiveUnitCost
    ) {
      best = offer;
      // bestCount unchanged
      continue;
    }
    // Full tie (equal tags, equal effective cost): pick deterministically by
    // supplierId instead of whichever row happened to sort first, so the
    // recommendation never flips between identical offers.
    if (
      count === bestCount &&
      offer.effectiveUnitCost === best.effectiveUnitCost &&
      offer.supplierId < best.supplierId
    ) {
      best = offer;
    }
  }

  const reason =
    bestCount > 0
      ? best.winners.map((f) => FACTOR_LABELS[f]).join(' · ')
      : 'Lowest effective price';
  return {
    supplierId: best.supplierId,
    badge: 'Best Match',
    reason,
  };
}

function buildRecommendedSuppliers(
  products: ComparisonProduct[],
): ComparisonRecommendedSupplier[] {
  const bySupplier = new Map<string, ComparisonRecommendedSupplier>();
  for (const p of products) {
    if (!p.recommendation) continue;
    const entry = bySupplier.get(p.recommendation.supplierId) ?? {
      supplierId: p.recommendation.supplierId,
      supplierName:
        p.suppliers.find((o) => o.supplierId === p.recommendation!.supplierId)
          ?.supplierName ?? 'Unknown',
      productCount: 0,
      totalTags: 0,
      products: [],
    };
    entry.productCount++;
    entry.totalTags +=
      p.suppliers.find((o) => o.supplierId === entry.supplierId)?.winners
        ?.length ?? 0;
    entry.products.push({ rfqItemId: p.rfqItemId, productName: p.productName });
    bySupplier.set(entry.supplierId, entry);
  }
  return [...bySupplier.values()].sort(
    (a, b) =>
      b.productCount - a.productCount ||
      b.totalTags - a.totalTags ||
      a.supplierName.localeCompare(b.supplierName),
  );
}

@Injectable()
export class ComparisonQueryService {
  private readonly logger = new Logger(ComparisonQueryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rebuildService: ComparisonRebuildService,
  ) {}

  async getComparison(
    rfqId: string,
    organizationId: string,
    offset = 0,
    limit = 100,
    all = false,
    priorities?: string[],
  ): Promise<{
    products: ComparisonProduct[];
    insights: ComparisonInsight[];
    meta: ComparisonMeta;
    recommendedSuppliers: ComparisonRecommendedSupplier[];
  }> {
    const selectedFactors = normalizePriorities(priorities);

    // Ensure snapshot exists and is fresh
    let snapshot = await this.ensureSnapshot(rfqId, organizationId);
    if (!snapshot) {
      return {
        products: [],
        insights: [],
        meta: {
          totalProducts: 0,
          totalSuppliers: 0,
          bestPriceCount: 0,
          bestAvailabilityCount: 0,
          bestExpiryCount: 0,
          bestDiscountCount: 0,
          bestFreeQtyCount: 0,
        },
        recommendedSuppliers: [],
      };
    }

    // Load products from read-model with pagination
    let dbProducts = await this.prisma.comparisonProduct.findMany({
      where: { snapshotId: snapshot.id },
      include: {
        offers: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { sortOrder: 'asc' },
      ...(all ? {} : { skip: offset, take: limit }),
    });

    // Self-heal a corrupted snapshot: the incremental rebuild used to delete
    // affected products without re-inserting them, leaving the snapshot with
    // totalProducts > 0 but no product rows (compare page showed no quotes).
    // Rebuild once and re-read instead of returning stale/empty data.
    if (dbProducts.length === 0 && snapshot.totalProducts > 0) {
      await this.rebuildService.rebuildForRfq(rfqId, organizationId);
      snapshot =
        (await this.prisma.comparisonSnapshot.findUnique({
          where: { rfqId },
        })) ?? snapshot;
      dbProducts = await this.prisma.comparisonProduct.findMany({
        where: { snapshotId: snapshot.id },
        include: {
          offers: { orderBy: { sortOrder: 'asc' } },
        },
        orderBy: { sortOrder: 'asc' },
        ...(all ? {} : { skip: offset, take: limit }),
      });
    }

    const dbInsights = await this.prisma.comparisonInsight.findMany({
      where: { snapshotId: snapshot.id },
      orderBy: { sortOrder: 'asc' },
    });

    const products: ComparisonProduct[] = dbProducts.map((p) => {
      const offers: ComparisonSupplierOffer[] = p.offers.map((o) => ({
        supplierId: o.supplierId,
        supplierName: o.supplierName,
        isExternal: o.isExternal,
        quotationId: o.quotationId,
        quotationItemId: o.quotationItemId,
        unitPrice: Number(o.unitPrice),
        currency: snapshot.currency ?? 'USD',
        discountPercent: Number(o.discountPercent),
        promoQuantity: o.promoQuantity,
        freeUnits: o.freeUnits,
        effectiveUnitCost: Number(o.effectiveUnitCost),
        effectiveTotal: Number(o.effectiveTotal),
        availability: deriveAvailability(o.availableQuantity, p.quantity),
        availableQuantity: o.availableQuantity,
        expiryDate: o.expiryDate?.toISOString() ?? null,
        leadTimeDays: o.leadTimeDays,
        moq: o.moq,
        scores: {
          price: Number(o.scorePrice),
          availability: Number(o.scoreAvailability),
          expiry: Number(o.scoreExpiry),
          discount: Number(o.scoreDiscount),
          freeQty: Number(o.scoreFreeQty),
          moq: Number(o.scoreMoq),
        },
        winners: [],
      }));

      return {
        rfqItemId: p.rfqItemId,
        productName: p.productName,
        quantity: p.quantity,
        awardedQuantity: p.awardedQuantity,
        remainingQuantity: p.remainingQuantity,
        specifications: p.specifications,
        recommendation: p.recommendationSupplierId
          ? {
              supplierId: p.recommendationSupplierId,
              badge: p.recommendationBadge ?? 'Best Match',
              reason: p.recommendationReason ?? '',
            }
          : null,
        suppliers: offers,
      };
    });

    // Tags and recommendation are computed on read from the actual quote
    // values in the snapshot — never derived client-side. Recommendations
    // reflect only the factors the user selected.
    for (const product of products) {
      computeTags(product);
      for (const offer of product.suppliers) {
        keepSelectedFactors(offer, selectedFactors);
      }
      // Nothing to recommend once an item is fully awarded (order already
      // placed) — tags still reflect the quote values, but a "best supplier"
      // badge would mislead when there's no quantity left to order. Same for
      // products nobody quoted: recommendation stays null.
      product.recommendation =
        (product.remainingQuantity ?? product.quantity) > 0
          ? buildRecommendation(product)
          : null;
    }

    const count = (f: ComparisonPriorityFactor) =>
      products.reduce(
        (acc, product) =>
          acc + (product.suppliers.some((o) => o.winners.includes(f)) ? 1 : 0),
        0,
      );

    const insights: ComparisonInsight[] = dbInsights.map((i) => ({
      type: i.type as ComparisonInsight['type'],
      supplierId: i.supplierId,
      supplierName: i.supplierName,
      metric: i.metric,
      reason: i.reason,
    }));

    return {
      products,
      insights,
      meta: {
        totalProducts: snapshot.totalProducts,
        totalSuppliers: snapshot.totalSuppliers,
        bestPriceCount: count('price'),
        bestAvailabilityCount: count('availability'),
        bestExpiryCount: count('expiry'),
        bestDiscountCount: count('discount'),
        bestFreeQtyCount: count('freeQty'),
      },
      recommendedSuppliers: buildRecommendedSuppliers(products),
    };
  }

  private async ensureSnapshot(rfqId: string, organizationId: string) {
    // Lazily rebuild when the snapshot is missing, owned by another org, or was
    // built under a stale base currency (e.g. the org changed its preferred
    // currency). Rebuilding here — on the request — avoids recomputing every
    // comparison the moment a currency changes.
    if (
      await this.rebuildService.isSnapshotCurrencyStale(rfqId, organizationId)
    ) {
      await this.rebuildService.rebuildForRfq(rfqId, organizationId);
    }
    return this.prisma.comparisonSnapshot.findUnique({ where: { rfqId } });
  }
}
