import {
  DEFAULT_MIN_SHELF_LIFE_MONTHS,
  evaluateOffers,
  recommendProduct,
  type RecommendationContext,
} from './recommendation.engine';
import {
  COMPARISON_FACTORS,
  type ComparisonSupplierOffer,
} from './interfaces/comparison.types';

const NOW = new Date('2026-12-01T10:00:00.000Z');
const ctx = (
  over: Partial<RecommendationContext> = {},
): RecommendationContext => ({
  now: NOW,
  requiredDeliveryDate: null,
  minShelfLifeMonths: DEFAULT_MIN_SHELF_LIFE_MONTHS,
  ...over,
});
const ALL = [...COMPARISON_FACTORS];

function offer(
  id: string,
  over: Partial<ComparisonSupplierOffer> = {},
): ComparisonSupplierOffer {
  return {
    supplierId: id,
    supplierName: `Supplier ${id}`,
    isExternal: false,
    quotationId: `q-${id}`,
    quotationItemId: `qi-${id}`,
    unitPrice: 100,
    currency: 'DZD',
    discountPercent: 0,
    promoQuantity: null,
    freeUnits: null,
    effectiveUnitCost: 100,
    effectiveTotal: 100_000,
    availability: 'FULL',
    availableQuantity: 1000,
    expiryDate: '2028-06-30T00:00:00.000Z',
    leadTimeDays: 3,
    moq: null,
    scores: {
      price: 0,
      availability: 0,
      expiry: 0,
      discount: 0,
      freeQty: 0,
      moq: 0,
    },
    winners: [],
    ...over,
  };
}

describe('recommendProduct', () => {
  it('prefers a much cheaper supplier over one that merely collects discount/free-unit tags', () => {
    // Old algorithm: B wins discount + freeQty tags and was "Best Match"
    // despite costing 40% more per effective unit.
    const cheap = offer('A', { effectiveUnitCost: 60, unitPrice: 60 });
    const tagCollector = offer('B', {
      unitPrice: 105,
      discountPercent: 5,
      freeUnits: 10,
      effectiveUnitCost: 100,
    });
    const rec = recommendProduct(
      { neededQuantity: 1000, offers: [tagCollector, cheap] },
      ctx(),
      ALL,
    )!;
    expect(rec.supplierId).toBe('A');
    expect(rec.reasonCodes).toContain('LOWEST_PRICE');
    expect(rec.savingsVsAveragePercent).toBeCloseTo(25, 0);
  });

  it('flags and avoids stock that expires before the minimum shelf life', () => {
    const shortDated = offer('A', {
      effectiveUnitCost: 95,
      expiryDate: '2027-02-15T00:00:00.000Z', // ~2.5 months
    });
    const fresh = offer('B', { effectiveUnitCost: 100 });
    const evals = evaluateOffers(
      { neededQuantity: 500, offers: [shortDated, fresh] },
      ctx(),
      ALL,
    );
    expect(evals.find((e) => e.supplierId === 'A')!.warnings).toContain(
      'SHORT_EXPIRY',
    );
    const rec = recommendProduct(
      { neededQuantity: 500, offers: [shortDated, fresh] },
      ctx(),
      ALL,
    )!;
    expect(rec.supplierId).toBe('B');
  });

  it('penalises offers that cannot arrive by the required delivery date', () => {
    const late = offer('A', { effectiveUnitCost: 97, leadTimeDays: 20 });
    const onTime = offer('B', { effectiveUnitCost: 100, leadTimeDays: 2 });
    const rec = recommendProduct(
      { neededQuantity: 100, offers: [late, onTime] },
      ctx({ requiredDeliveryDate: new Date('2026-12-08T00:00:00.000Z') }),
      ALL,
    )!;
    expect(rec.supplierId).toBe('B');
    expect(rec.reasonCodes).toContain('ON_TIME');
  });

  it('suggests a split when no single supplier can cover the quantity', () => {
    const a = offer('A', {
      effectiveUnitCost: 90,
      availability: 'PARTIAL',
      availableQuantity: 600,
    });
    const b = offer('B', {
      effectiveUnitCost: 100,
      availability: 'PARTIAL',
      availableQuantity: 700,
    });
    const rec = recommendProduct(
      { neededQuantity: 1000, offers: [a, b] },
      ctx(),
      ALL,
    )!;
    expect(rec.allocations.map((x) => [x.supplierId, x.quantity])).toEqual([
      ['A', 600],
      ['B', 400],
    ]);
    expect(rec.coveredQuantity).toBe(1000);
    expect(rec.reasonCodes).toContain('SPLIT_REQUIRED');
    expect(rec.warnings).not.toContain('NOT_FULLY_COVERED');
    expect(rec.estimatedTotal).toBe(600 * 90 + 400 * 100);
  });

  it('reports when even a split cannot cover the need', () => {
    const a = offer('A', { availability: 'PARTIAL', availableQuantity: 300 });
    const rec = recommendProduct(
      { neededQuantity: 1000, offers: [a] },
      ctx(),
      ALL,
    )!;
    expect(rec.reasonCodes).toContain('ONLY_SUPPLIER');
    expect(rec.warnings).toContain('NOT_FULLY_COVERED');
    expect(rec.coveredQuantity).toBe(300);
  });

  it('never recommends expired or unavailable offers', () => {
    const expired = offer('A', {
      effectiveUnitCost: 10,
      expiryDate: '2026-11-01T00:00:00.000Z',
    });
    const unavailable = offer('B', {
      effectiveUnitCost: 10,
      availability: 'UNAVAILABLE',
      availableQuantity: 0,
    });
    const ok = offer('C', { effectiveUnitCost: 100 });
    const rec = recommendProduct(
      { neededQuantity: 100, offers: [expired, unavailable, ok] },
      ctx(),
      ALL,
    )!;
    expect(rec.supplierId).toBe('C');
    expect(rec.reasonCodes).toContain('ONLY_SUPPLIER');
  });

  it('skips a split partner whose MOQ exceeds the leftover quantity', () => {
    const a = offer('A', {
      effectiveUnitCost: 90,
      availability: 'PARTIAL',
      availableQuantity: 900,
    });
    const bigMoq = offer('B', {
      effectiveUnitCost: 95,
      availability: 'PARTIAL',
      availableQuantity: 800,
      moq: 500,
    });
    const smallMoq = offer('C', { effectiveUnitCost: 110 });
    const rec = recommendProduct(
      { neededQuantity: 1000, offers: [a, bigMoq, smallMoq] },
      ctx(),
      ALL,
    )!;
    // B ranks above C, but buying 100 from B would violate its MOQ of 500.
    const ids = rec.allocations.map((x) => x.supplierId);
    expect(ids).not.toContain('B');
    expect(rec.coveredQuantity).toBe(1000);
  });

  it('returns null when nothing is left to buy or nobody can sell', () => {
    expect(
      recommendProduct({ neededQuantity: 0, offers: [offer('A')] }, ctx(), ALL),
    ).toBeNull();
    expect(
      recommendProduct(
        {
          neededQuantity: 10,
          offers: [
            offer('A', { availability: 'UNAVAILABLE', availableQuantity: 0 }),
          ],
        },
        ctx(),
        ALL,
      ),
    ).toBeNull();
  });

  it('is deterministic for identical offers', () => {
    const r1 = recommendProduct(
      { neededQuantity: 10, offers: [offer('B'), offer('A')] },
      ctx(),
      ALL,
    )!;
    const r2 = recommendProduct(
      { neededQuantity: 10, offers: [offer('A'), offer('B')] },
      ctx(),
      ALL,
    )!;
    expect(r1.supplierId).toBe('A');
    expect(r2.supplierId).toBe('A');
  });

  it('respects the factors the user selected', () => {
    // Cheaper but short-dated vs pricier and fresh: with only "price"
    // selected, the cheaper one wins.
    const cheapShort = offer('A', {
      effectiveUnitCost: 70,
      expiryDate: '2027-03-01T00:00:00.000Z',
    });
    const fresh = offer('B', { effectiveUnitCost: 100 });
    const rec = recommendProduct(
      { neededQuantity: 100, offers: [cheapShort, fresh] },
      ctx(),
      ['price'],
    )!;
    expect(rec.supplierId).toBe('A');
    expect(rec.warnings).toContain('SHORT_EXPIRY');
  });
});
