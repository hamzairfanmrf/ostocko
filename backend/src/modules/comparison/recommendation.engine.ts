/**
 * Quotation recommendation engine.
 *
 * Pure, deterministic and explainable: given the offers suppliers quoted for
 * one RFQ item, it scores every purchasable offer on a 0–100 scale, picks the
 * best one, and — when no single supplier can cover the quantity still needed —
 * proposes a split across suppliers.
 *
 * Design rules (pharmacists must be able to trust and verify the advice):
 * - Price dominates. Scores are ratios to the cheapest offer, so a 5% price
 *   gap is a small gap, not a 0→1 swing.
 * - Discounts and free units are already inside `effectiveUnitCost`, so they
 *   only act as small tie-breakers — never counted twice.
 * - Shelf life is judged in absolute months: stock that expires before the
 *   pharmacy can sell it is flagged, regardless of what the others quoted.
 * - Delivery is judged against the RFQ's required delivery date when there is
 *   one; late offers are penalised and flagged.
 * - Reasons and warnings are machine codes so the UI can translate them.
 */

import type {
  ComparisonPriorityFactor,
  ComparisonSupplierOffer,
} from './interfaces/comparison.types';

export type RecommendationReasonCode =
  | 'ONLY_SUPPLIER'
  | 'LOWEST_PRICE'
  | 'NEAR_LOWEST_PRICE'
  | 'FULL_STOCK'
  | 'LONGEST_EXPIRY'
  | 'ON_TIME'
  | 'FASTEST_DELIVERY'
  | 'SPLIT_REQUIRED';

export type RecommendationWarningCode =
  | 'PARTIAL_STOCK'
  | 'SHORT_EXPIRY'
  | 'LATE_DELIVERY'
  | 'MOQ_ABOVE_NEED'
  | 'NOT_FULLY_COVERED';

export interface RecommendationContext {
  now: Date;
  /** Delivery date the pharmacy asked for on the RFQ, if any. */
  requiredDeliveryDate: Date | null;
  /** Stock with less remaining shelf life than this is flagged. */
  minShelfLifeMonths: number;
}

export const DEFAULT_MIN_SHELF_LIFE_MONTHS = 6;
/** Shelf life at which the expiry score saturates. */
const FULL_SHELF_LIFE_MONTHS = 24;
/** Offers within this fraction of the lowest price count as "near lowest". */
const NEAR_LOWEST_PRICE_TOLERANCE = 0.03;
const DAY_MS = 86_400_000;
const MONTH_MS = 30.44 * DAY_MS;

type ScoredFactor =
  | 'price'
  | 'availability'
  | 'expiry'
  | 'delivery'
  | 'moq'
  | 'discount'
  | 'freeQty';

const BASE_WEIGHTS: Record<ScoredFactor, number> = {
  price: 0.45,
  availability: 0.25,
  expiry: 0.15,
  delivery: 0.1,
  moq: 0.05,
  // Already reflected in effectiveUnitCost — tie-breakers only.
  discount: 0.025,
  freeQty: 0.025,
};

export interface OfferEvaluation {
  supplierId: string;
  /** 0–100, rounded. */
  score: number;
  breakdown: Record<ScoredFactor, number>;
  warnings: RecommendationWarningCode[];
}

export interface SuggestedAllocation {
  supplierId: string;
  supplierName: string;
  quotationId: string;
  quotationItemId: string;
  quantity: number;
  effectiveUnitCost: number;
}

export interface ProductRecommendation {
  supplierId: string;
  /** Legacy display fields, kept for older clients. */
  badge: string;
  reason: string;
  score: number;
  reasonCodes: RecommendationReasonCode[];
  warnings: RecommendationWarningCode[];
  /** How much cheaper the suggested purchase is than the average quote. */
  savingsVsAveragePercent: number | null;
  /** Suggested purchase: one entry, or several when a split is needed. */
  allocations: SuggestedAllocation[];
  coveredQuantity: number;
  estimatedTotal: number;
}

export interface ProductInput {
  /** Quantity still to buy (requested − already awarded). */
  neededQuantity: number;
  offers: ComparisonSupplierOffer[];
}

function dayOf(iso: string): number {
  return Date.parse(iso.slice(0, 10));
}

export function isExpiredOffer(
  offer: ComparisonSupplierOffer,
  now: Date,
): boolean {
  if (!offer.expiryDate) return false;
  return dayOf(offer.expiryDate) < dayOf(now.toISOString());
}

export function isPurchasable(
  offer: ComparisonSupplierOffer,
  now: Date,
): boolean {
  return offer.availability !== 'UNAVAILABLE' && !isExpiredOffer(offer, now);
}

/** Units this offer can actually supply, capped at what is needed. */
function suppliableQuantity(
  offer: ComparisonSupplierOffer,
  needed: number,
): number {
  if (offer.availableQuantity != null) {
    return Math.max(0, Math.min(offer.availableQuantity, needed));
  }
  // No explicit quantity: FULL means "covers the request".
  return offer.availability === 'FULL' ? needed : 0;
}

function activeWeights(
  selected: ComparisonPriorityFactor[],
): Record<ScoredFactor, number> {
  const chosen = new Set<string>(selected);
  const weights = { ...BASE_WEIGHTS };
  for (const f of [
    'price',
    'availability',
    'expiry',
    'moq',
    'discount',
    'freeQty',
  ] as const) {
    if (!chosen.has(f)) weights[f] = 0;
  }
  // Delivery is always considered — a late order is never "best".
  return weights;
}

function monthsUntil(iso: string, now: Date): number {
  return (dayOf(iso) - dayOf(now.toISOString())) / MONTH_MS;
}

export function evaluateOffers(
  input: ProductInput,
  ctx: RecommendationContext,
  selected: ComparisonPriorityFactor[],
): OfferEvaluation[] {
  const needed = Math.max(0, input.neededQuantity);
  const eligible = input.offers.filter((o) => isPurchasable(o, ctx.now));
  if (eligible.length === 0) return [];

  const weights = activeWeights(selected);
  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);

  const positiveCosts = eligible
    .map((o) => o.effectiveUnitCost)
    .filter((c) => c > 0);
  const minCost = positiveCosts.length ? Math.min(...positiveCosts) : 0;
  const leadTimes = eligible
    .map((o) => o.leadTimeDays)
    .filter((d): d is number => d != null);
  const minLead = leadTimes.length ? Math.min(...leadTimes) : null;
  const maxDiscount = Math.max(0, ...eligible.map((o) => o.discountPercent));
  const maxFree = Math.max(0, ...eligible.map((o) => o.freeUnits ?? 0));

  return eligible.map((offer) => {
    const warnings: RecommendationWarningCode[] = [];

    const price =
      offer.effectiveUnitCost <= 0 || minCost <= 0
        ? 1
        : minCost / offer.effectiveUnitCost;

    const supply = suppliableQuantity(offer, needed);
    const availability = needed > 0 ? supply / needed : 1;
    if (needed > 0 && supply < needed) warnings.push('PARTIAL_STOCK');

    let expiry = 0.5; // unknown expiry: neutral
    if (offer.expiryDate) {
      const months = monthsUntil(offer.expiryDate, ctx.now);
      if (months < ctx.minShelfLifeMonths) {
        expiry = 0.1;
        warnings.push('SHORT_EXPIRY');
      } else {
        const span = FULL_SHELF_LIFE_MONTHS - ctx.minShelfLifeMonths;
        expiry =
          span > 0
            ? Math.min(
                1,
                0.5 + 0.5 * ((months - ctx.minShelfLifeMonths) / span),
              )
            : 1;
      }
    }

    let delivery = 0.6; // unknown lead time: slightly below neutral
    if (offer.leadTimeDays != null) {
      if (ctx.requiredDeliveryDate) {
        const arrival = ctx.now.getTime() + offer.leadTimeDays * DAY_MS;
        const lateDays =
          (arrival - ctx.requiredDeliveryDate.getTime()) / DAY_MS;
        if (lateDays <= 0) {
          delivery = 1;
        } else {
          delivery = Math.max(0, 1 - lateDays / 14) * 0.5;
          warnings.push('LATE_DELIVERY');
        }
      } else if (minLead != null) {
        delivery =
          offer.leadTimeDays <= 0
            ? 1
            : Math.max(minLead, 1) / Math.max(offer.leadTimeDays, 1);
      }
    }

    let moq = 1;
    if (
      offer.moq != null &&
      offer.moq > 0 &&
      needed > 0 &&
      offer.moq > needed
    ) {
      moq = needed / offer.moq;
      warnings.push('MOQ_ABOVE_NEED');
    }

    const discount = maxDiscount > 0 ? offer.discountPercent / maxDiscount : 1;
    const freeQty = maxFree > 0 ? (offer.freeUnits ?? 0) / maxFree : 1;

    const breakdown: Record<ScoredFactor, number> = {
      price,
      availability,
      expiry,
      delivery,
      moq,
      discount,
      freeQty,
    };
    const weighted = (Object.keys(breakdown) as ScoredFactor[]).reduce(
      (acc, f) => acc + breakdown[f] * weights[f],
      0,
    );
    const score = totalWeight > 0 ? (weighted / totalWeight) * 100 : 0;

    return {
      supplierId: offer.supplierId,
      score: Math.round(score * 10) / 10,
      breakdown,
      warnings,
    };
  });
}

function rank(
  offers: ComparisonSupplierOffer[],
  evaluations: OfferEvaluation[],
): Array<{ offer: ComparisonSupplierOffer; evaluation: OfferEvaluation }> {
  const byId = new Map(evaluations.map((e) => [e.supplierId, e]));
  return offers
    .filter((o) => byId.has(o.supplierId))
    .map((offer) => ({ offer, evaluation: byId.get(offer.supplierId)! }))
    .sort(
      (a, b) =>
        b.evaluation.score - a.evaluation.score ||
        a.offer.effectiveUnitCost - b.offer.effectiveUnitCost ||
        a.offer.supplierId.localeCompare(b.offer.supplierId),
    );
}

/**
 * Greedy split: take suppliers in score order until the need is covered,
 * never exceeding a supplier's quoted quantity and skipping offers whose MOQ
 * would force buying more than is still needed.
 */
export function suggestAllocations(
  needed: number,
  ranked: Array<{ offer: ComparisonSupplierOffer }>,
): SuggestedAllocation[] {
  const allocations: SuggestedAllocation[] = [];
  let remaining = needed;
  for (const { offer } of ranked) {
    if (remaining <= 0) break;
    const qty = suppliableQuantity(offer, remaining);
    if (qty <= 0) continue;
    if (offer.moq != null && offer.moq > 0 && qty < offer.moq) continue;
    allocations.push({
      supplierId: offer.supplierId,
      supplierName: offer.supplierName,
      quotationId: offer.quotationId,
      quotationItemId: offer.quotationItemId,
      quantity: qty,
      effectiveUnitCost: offer.effectiveUnitCost,
    });
    remaining -= qty;
  }
  return allocations;
}

const REASON_TEXT: Record<RecommendationReasonCode, string> = {
  ONLY_SUPPLIER: 'Only supplier quoted',
  LOWEST_PRICE: 'Lowest price',
  NEAR_LOWEST_PRICE: 'Near-lowest price',
  FULL_STOCK: 'Full quantity in stock',
  LONGEST_EXPIRY: 'Longest shelf life',
  ON_TIME: 'Delivers on time',
  FASTEST_DELIVERY: 'Fastest delivery',
  SPLIT_REQUIRED: 'Split across suppliers to cover quantity',
};

export function recommendProduct(
  input: ProductInput,
  ctx: RecommendationContext,
  selected: ComparisonPriorityFactor[],
): ProductRecommendation | null {
  const needed = Math.max(0, input.neededQuantity);
  if (needed === 0) return null;

  const evaluations = evaluateOffers(input, ctx, selected);
  if (evaluations.length === 0) return null;

  const ranked = rank(input.offers, evaluations);
  const best = ranked[0];
  const eligible = ranked.map((r) => r.offer);

  let allocations = suggestAllocations(needed, ranked);
  if (allocations.length === 0) {
    // Nothing satisfies MOQ/quantity constraints cleanly — still point at the
    // best offer so the pharmacy can decide.
    allocations = [
      {
        supplierId: best.offer.supplierId,
        supplierName: best.offer.supplierName,
        quotationId: best.offer.quotationId,
        quotationItemId: best.offer.quotationItemId,
        quantity: Math.max(1, suppliableQuantity(best.offer, needed)),
        effectiveUnitCost: best.offer.effectiveUnitCost,
      },
    ];
  }
  // The headline supplier is the one carrying the largest share.
  const lead = [...allocations].sort((a, b) => b.quantity - a.quantity)[0];
  const leadRanked = ranked.find(
    (r) => r.offer.supplierId === lead.supplierId,
  )!;

  const coveredQuantity = allocations.reduce((a, x) => a + x.quantity, 0);
  const estimatedTotal = allocations.reduce(
    (a, x) => a + x.quantity * x.effectiveUnitCost,
    0,
  );

  const reasonCodes: RecommendationReasonCode[] = [];
  const warnings = new Set<RecommendationWarningCode>(
    leadRanked.evaluation.warnings,
  );
  if (eligible.length === 1) reasonCodes.push('ONLY_SUPPLIER');

  const costs = eligible.map((o) => o.effectiveUnitCost);
  const minCost = Math.min(...costs);
  const leadCost = leadRanked.offer.effectiveUnitCost;
  if (eligible.length > 1) {
    if (leadCost <= minCost) reasonCodes.push('LOWEST_PRICE');
    else if (
      minCost > 0 &&
      (leadCost - minCost) / minCost <= NEAR_LOWEST_PRICE_TOLERANCE
    )
      reasonCodes.push('NEAR_LOWEST_PRICE');
  }
  if (leadRanked.evaluation.breakdown.availability >= 1)
    reasonCodes.push('FULL_STOCK');
  if (
    eligible.length > 1 &&
    leadRanked.offer.expiryDate &&
    !warnings.has('SHORT_EXPIRY')
  ) {
    const maxExp = Math.max(
      ...eligible.filter((o) => o.expiryDate).map((o) => dayOf(o.expiryDate!)),
    );
    if (dayOf(leadRanked.offer.expiryDate) === maxExp)
      reasonCodes.push('LONGEST_EXPIRY');
  }
  if (leadRanked.offer.leadTimeDays != null) {
    if (ctx.requiredDeliveryDate && !warnings.has('LATE_DELIVERY')) {
      reasonCodes.push('ON_TIME');
    } else if (!ctx.requiredDeliveryDate && eligible.length > 1) {
      const minLead = Math.min(
        ...eligible
          .filter((o) => o.leadTimeDays != null)
          .map((o) => o.leadTimeDays!),
      );
      if (leadRanked.offer.leadTimeDays === minLead)
        reasonCodes.push('FASTEST_DELIVERY');
    }
  }
  if (allocations.length > 1) {
    reasonCodes.push('SPLIT_REQUIRED');
    // Splitting resolves the lead supplier's own stock shortfall.
    warnings.delete('PARTIAL_STOCK');
  }
  if (coveredQuantity < needed) warnings.add('NOT_FULLY_COVERED');

  let savingsVsAveragePercent: number | null = null;
  if (eligible.length > 1 && coveredQuantity > 0) {
    const avg = costs.reduce((a, b) => a + b, 0) / costs.length;
    const chosenAvg = estimatedTotal / coveredQuantity;
    if (avg > 0) {
      savingsVsAveragePercent =
        Math.round(((avg - chosenAvg) / avg) * 1000) / 10;
    }
  }

  return {
    supplierId: lead.supplierId,
    badge: eligible.length === 1 ? 'Only supplier' : 'Best Match',
    reason:
      reasonCodes.map((c) => REASON_TEXT[c]).join(' · ') ||
      'Best overall score',
    score: leadRanked.evaluation.score,
    reasonCodes,
    warnings: [...warnings],
    savingsVsAveragePercent,
    allocations,
    coveredQuantity,
    estimatedTotal: Math.round(estimatedTotal * 100) / 100,
  };
}
