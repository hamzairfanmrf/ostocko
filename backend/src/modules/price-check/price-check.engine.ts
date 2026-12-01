/**
 * Price-check analysis: pairs each line of a pharmacy's order with the
 * supplier offers for the same product and works out what the order would
 * cost at the best available prices.
 *
 * Pure functions — no database access — so the money maths is unit-tested.
 */
import { calculateEffectivePricing } from '@/modules/comparison/comparison-rebuild.service';
import {
  confidenceOf,
  matchScore,
  signature,
  type MatchConfidence,
  type ProductSignature,
} from './product-matcher';

export const MAX_OFFERS_PER_LINE = 5;

export interface PriceCheckInputLine {
  rowNumber: number;
  name: string;
  quantity: number | null;
  /** What the pharmacy currently pays per unit, when the file states it. */
  currentPrice: number | null;
}

/** A supplier catalog product the pharmacy is allowed to see. */
export interface CandidateProduct {
  id: string;
  productName: string;
  supplierId: string;
  supplierName: string;
  supplierMinOrderAmount: number | null;
  unitPrice: number;
  discountPercent: number | null;
  promoQuantity: number | null;
  freeQuantity: number | null;
  isClearance: boolean;
  clearancePrice: number | null;
  expiryDate: string | null;
}

export interface PriceCheckOffer {
  productId: string;
  productName: string;
  supplierId: string;
  supplierName: string;
  supplierMinOrderAmount: number | null;
  /** Catalog list price. */
  unitPrice: number;
  /** Price per unit after discount / free units / clearance at this quantity. */
  effectiveUnitPrice: number;
  isClearance: boolean;
  expiryDate: string | null;
  confidence: MatchConfidence;
  score: number;
}

export type PriceCheckLineStatus =
  /** A supplier is cheaper than what the pharmacy pays now. */
  | 'CHEAPER'
  /** Matched, but the pharmacy already pays the best price (or less). */
  | 'BEST_PRICE'
  /** Matched, but the file had no current price to compare against. */
  | 'NO_CURRENT_PRICE'
  /** No supplier lists this product. */
  | 'NO_MATCH';

export interface PriceCheckLine {
  rowNumber: number;
  name: string;
  quantity: number;
  currentPrice: number | null;
  status: PriceCheckLineStatus;
  offers: PriceCheckOffer[];
  bestUnitPrice: number | null;
  /** (currentPrice − bestUnitPrice) × quantity, never negative. */
  savings: number;
  savingsPercent: number | null;
}

export interface PriceCheckTotals {
  lineCount: number;
  matchedCount: number;
  /** Cost of the lines that have a current price, at current prices. */
  currentTotal: number;
  /** Cost of those same lines buying each at its best available price. */
  bestTotal: number;
  potentialSavings: number;
}

export interface SupplierPlanEntry {
  supplierId: string;
  supplierName: string;
  lineCount: number;
  subtotal: number;
  minOrderAmount: number | null;
  /** Amount still missing to reach the supplier's minimum; 0 when met. */
  shortfall: number;
  /**
   * When the basket is below the minimum: other lines of the order this
   * supplier also sells, cheapest extra cost first, that would close the gap.
   */
  topUps: SupplierTopUp[];
  /** True when the suggested top-ups are enough to reach the minimum. */
  topUpsReachMinimum: boolean;
}

export interface SupplierTopUp {
  rowNumber: number;
  name: string;
  quantity: number;
  unitPrice: number;
  /** Value this line adds to the supplier's basket. */
  lineTotal: number;
  /** What moving the line here costs versus its cheapest option (≥ 0). */
  extraCost: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round4 = (n: number) => Math.round(n * 10000) / 10000;

/** Per-unit price of a catalog product when buying `quantity` units. */
export function effectiveUnitPrice(
  product: Pick<
    CandidateProduct,
    | 'unitPrice'
    | 'discountPercent'
    | 'promoQuantity'
    | 'freeQuantity'
    | 'isClearance'
    | 'clearancePrice'
  >,
  quantity: number,
): number {
  // A clearance price is final: catalog discounts and promos don't stack.
  if (product.isClearance && product.clearancePrice != null) {
    return round4(product.clearancePrice);
  }
  const hasPromo =
    (product.promoQuantity ?? 0) > 0 && (product.freeQuantity ?? 0) > 0;
  return calculateEffectivePricing({
    unitPrice: product.unitPrice,
    discountPercent: product.discountPercent ?? 0,
    promoQuantity: hasPromo ? product.promoQuantity : null,
    freeUnits: hasPromo ? product.freeQuantity : null,
    orderedQty: Math.max(1, quantity),
  }).effectiveUnitCost;
}

export function isExpired(expiryDate: string | null, now: Date): boolean {
  return expiryDate != null && new Date(expiryDate).getTime() <= now.getTime();
}

interface IndexedCandidate {
  product: CandidateProduct;
  sig: ProductSignature;
}

export function analyzeLines(
  input: PriceCheckInputLine[],
  candidates: CandidateProduct[],
  now: Date = new Date(),
): { lines: PriceCheckLine[]; totals: PriceCheckTotals } {
  // Index candidates by leading word so each line only scores plausible ones.
  const byFirstToken = new Map<string, IndexedCandidate[]>();
  const all: IndexedCandidate[] = [];
  for (const product of candidates) {
    if (!(product.unitPrice > 0) || isExpired(product.expiryDate, now)) {
      continue;
    }
    const entry = { product, sig: signature(product.productName) };
    if (entry.sig.tokens.length === 0) continue;
    all.push(entry);
    const key = entry.sig.tokens[0];
    const bucket = byFirstToken.get(key);
    if (bucket) bucket.push(entry);
    else byFirstToken.set(key, [entry]);
  }

  const lines = input.map((line): PriceCheckLine => {
    const quantity = line.quantity && line.quantity > 0 ? line.quantity : 1;
    const sig = signature(line.name);
    const first = sig.tokens[0];
    // Exact bucket first; fall back to a full scan only for long leading
    // words, where a one-letter typo is tolerated by the matcher.
    const pool = !first
      ? []
      : (byFirstToken.get(first) ?? (first.length >= 6 ? all : []));

    // Keep each supplier's cheapest matching product.
    const bestPerSupplier = new Map<string, PriceCheckOffer>();
    for (const { product, sig: candidateSig } of pool) {
      const score = matchScore(sig, candidateSig);
      const confidence = confidenceOf(score);
      if (!confidence) continue;
      const offer: PriceCheckOffer = {
        productId: product.id,
        productName: product.productName,
        supplierId: product.supplierId,
        supplierName: product.supplierName,
        supplierMinOrderAmount: product.supplierMinOrderAmount,
        unitPrice: product.unitPrice,
        effectiveUnitPrice: effectiveUnitPrice(product, quantity),
        isClearance: product.isClearance && product.clearancePrice != null,
        expiryDate: product.expiryDate,
        confidence,
        score,
      };
      const existing = bestPerSupplier.get(product.supplierId);
      if (
        !existing ||
        betterOffer(offer, existing) // prefer confident, then cheap
      ) {
        bestPerSupplier.set(product.supplierId, offer);
      }
    }

    const offers = [...bestPerSupplier.values()]
      .sort(
        (a, b) =>
          a.effectiveUnitPrice - b.effectiveUnitPrice || b.score - a.score,
      )
      .slice(0, MAX_OFFERS_PER_LINE);

    const best = offers[0] ?? null;
    const bestUnitPrice = best?.effectiveUnitPrice ?? null;
    let status: PriceCheckLineStatus;
    let savings = 0;
    let savingsPercent: number | null = null;
    if (bestUnitPrice == null) status = 'NO_MATCH';
    else if (line.currentPrice == null) status = 'NO_CURRENT_PRICE';
    else if (bestUnitPrice < line.currentPrice) {
      status = 'CHEAPER';
      savings = round2((line.currentPrice - bestUnitPrice) * quantity);
      savingsPercent =
        Math.round(
          ((line.currentPrice - bestUnitPrice) / line.currentPrice) * 1000,
        ) / 10;
    } else status = 'BEST_PRICE';

    return {
      rowNumber: line.rowNumber,
      name: line.name,
      quantity,
      currentPrice: line.currentPrice,
      status,
      offers,
      bestUnitPrice,
      savings,
      savingsPercent,
    };
  });

  let currentTotal = 0;
  let bestTotal = 0;
  let matchedCount = 0;
  for (const line of lines) {
    if (line.offers.length > 0) matchedCount++;
    if (line.currentPrice == null) continue;
    const current = line.currentPrice * line.quantity;
    currentTotal += current;
    bestTotal += current - line.savings;
  }

  return {
    lines,
    totals: {
      lineCount: lines.length,
      matchedCount,
      currentTotal: round2(currentTotal),
      bestTotal: round2(bestTotal),
      potentialSavings: round2(currentTotal - bestTotal),
    },
  };
}

function betterOffer(a: PriceCheckOffer, b: PriceCheckOffer): boolean {
  if (a.confidence !== b.confidence) return a.confidence === 'HIGH';
  return a.effectiveUnitPrice < b.effectiveUnitPrice;
}

/**
 * Groups the lines worth switching (cheaper, or with no current price) by
 * their best supplier and compares each basket with that supplier's minimum
 * order amount, so the pharmacy sees which orders are actually placeable.
 *
 * For a basket below the minimum it also suggests top-ups: other lines of
 * the same order that this supplier sells too. Moving a line costs the
 * difference with that line's cheapest option, so suggestions are ordered by
 * the smallest extra cost per unit of basket value gained.
 */
export function buildSupplierPlan(
  lines: PriceCheckLine[],
): SupplierPlanEntry[] {
  const plan = new Map<string, SupplierPlanEntry & { rows: Set<number> }>();
  for (const line of lines) {
    if (line.status !== 'CHEAPER' && line.status !== 'NO_CURRENT_PRICE') {
      continue;
    }
    const best = line.offers[0];
    if (!best) continue;
    const entry = plan.get(best.supplierId) ?? {
      supplierId: best.supplierId,
      supplierName: best.supplierName,
      lineCount: 0,
      subtotal: 0,
      minOrderAmount: best.supplierMinOrderAmount,
      shortfall: 0,
      topUps: [],
      topUpsReachMinimum: false,
      rows: new Set<number>(),
    };
    entry.lineCount++;
    entry.subtotal += best.effectiveUnitPrice * line.quantity;
    entry.rows.add(line.rowNumber);
    plan.set(best.supplierId, entry);
  }

  return [...plan.values()]
    .map(({ rows, ...e }) => {
      const subtotal = round2(e.subtotal);
      const shortfall =
        e.minOrderAmount != null
          ? round2(Math.max(0, e.minOrderAmount - e.subtotal))
          : 0;
      const { topUps, reached } =
        shortfall > 0
          ? suggestTopUps(lines, e.supplierId, rows, shortfall)
          : { topUps: [], reached: false };
      return { ...e, subtotal, shortfall, topUps, topUpsReachMinimum: reached };
    })
    .sort((a, b) => b.subtotal - a.subtotal);
}

function suggestTopUps(
  lines: PriceCheckLine[],
  supplierId: string,
  alreadyInBasket: Set<number>,
  shortfall: number,
): { topUps: SupplierTopUp[]; reached: boolean } {
  const candidates: SupplierTopUp[] = [];
  for (const line of lines) {
    if (alreadyInBasket.has(line.rowNumber)) continue;
    const offer = line.offers.find((o) => o.supplierId === supplierId);
    if (!offer) continue;
    // Cheapest way to buy this line today: the best offer, or the price the
    // pharmacy already pays when that is lower.
    const cheapest = Math.min(
      line.offers[0].effectiveUnitPrice,
      line.currentPrice ?? Infinity,
    );
    candidates.push({
      rowNumber: line.rowNumber,
      name: line.name,
      quantity: line.quantity,
      unitPrice: offer.effectiveUnitPrice,
      lineTotal: round2(offer.effectiveUnitPrice * line.quantity),
      extraCost: round2(
        Math.max(0, offer.effectiveUnitPrice - cheapest) * line.quantity,
      ),
    });
  }
  candidates.sort(
    (a, b) =>
      a.extraCost / (a.lineTotal || 1) - b.extraCost / (b.lineTotal || 1) ||
      b.lineTotal - a.lineTotal,
  );

  const topUps: SupplierTopUp[] = [];
  let remaining = shortfall;
  for (const c of candidates) {
    if (remaining <= 0) break;
    topUps.push(c);
    remaining -= c.lineTotal;
  }
  return { topUps, reached: remaining <= 0 };
}
