import {
  analyzeLines,
  buildSupplierPlan,
  effectiveUnitPrice,
  type CandidateProduct,
} from './price-check.engine';

const NOW = new Date('2026-11-30T00:00:00Z');

function product(over: Partial<CandidateProduct>): CandidateProduct {
  return {
    id: 'p1',
    productName: 'Doliprane 1000 mg comprimé boîte de 8',
    supplierId: 's1',
    supplierName: 'Supplier One',
    supplierMinOrderAmount: null,
    unitPrice: 200,
    discountPercent: null,
    promoQuantity: null,
    freeQuantity: null,
    isClearance: false,
    clearancePrice: null,
    expiryDate: null,
    ...over,
  };
}

const line = (name: string, quantity: number | null, price: number | null) => ({
  rowNumber: 2,
  name,
  quantity,
  currentPrice: price,
});

describe('effectiveUnitPrice', () => {
  it('applies the catalog discount', () => {
    expect(effectiveUnitPrice(product({ discountPercent: 10 }), 5)).toBe(180);
  });

  it('applies buy-X-get-Y only when the quantity reaches X', () => {
    const p = product({ unitPrice: 100, promoQuantity: 10, freeQuantity: 2 });
    expect(effectiveUnitPrice(p, 5)).toBe(100);
    expect(effectiveUnitPrice(p, 10)).toBe(80);
  });

  it('ignores a free quantity that has no buy-X threshold', () => {
    expect(
      effectiveUnitPrice(product({ unitPrice: 100, freeQuantity: 1 }), 1),
    ).toBe(100);
  });

  it('uses the clearance price as final', () => {
    expect(
      effectiveUnitPrice(
        product({
          isClearance: true,
          clearancePrice: 120,
          discountPercent: 50,
        }),
        1,
      ),
    ).toBe(120);
  });
});

describe('analyzeLines', () => {
  it('finds the cheapest supplier and computes the saving', () => {
    const { lines, totals } = analyzeLines(
      [line('DOLIPRANE 1G CP B/8', 10, 250)],
      [
        product({ id: 'a', supplierId: 's1', unitPrice: 220 }),
        product({
          id: 'b',
          supplierId: 's2',
          supplierName: 'Two',
          unitPrice: 200,
        }),
      ],
      NOW,
    );
    expect(lines[0].status).toBe('CHEAPER');
    expect(lines[0].offers.map((o) => o.supplierId)).toEqual(['s2', 's1']);
    expect(lines[0].bestUnitPrice).toBe(200);
    expect(lines[0].savings).toBe(500);
    expect(lines[0].savingsPercent).toBe(20);
    expect(totals).toEqual({
      lineCount: 1,
      matchedCount: 1,
      currentTotal: 2500,
      bestTotal: 2000,
      potentialSavings: 500,
    });
  });

  it('reports no saving when the pharmacy already pays less', () => {
    const { lines, totals } = analyzeLines(
      [line('Doliprane 1g cp B/8', 4, 150)],
      [product({})],
      NOW,
    );
    expect(lines[0].status).toBe('BEST_PRICE');
    expect(lines[0].savings).toBe(0);
    expect(totals.potentialSavings).toBe(0);
    expect(totals.bestTotal).toBe(600);
  });

  it('never matches a different strength, pack or an expired product', () => {
    const { lines, totals } = analyzeLines(
      [line('Doliprane 500mg cp B/16', 1, 100)],
      [
        product({ id: 'strength', productName: 'Doliprane 1000mg cp B/16' }),
        product({ id: 'pack', productName: 'Doliprane 500mg cp B/8' }),
        product({
          id: 'expired',
          productName: 'Doliprane 500mg cp B/16',
          expiryDate: '2026-01-01T00:00:00Z',
        }),
      ],
      NOW,
    );
    expect(lines[0].status).toBe('NO_MATCH');
    expect(lines[0].offers).toEqual([]);
    expect(totals.matchedCount).toBe(0);
  });

  it('excludes lines without a current price from the totals', () => {
    const { lines, totals } = analyzeLines(
      [line('Doliprane 1g cp B/8', 3, null)],
      [product({})],
      NOW,
    );
    expect(lines[0].status).toBe('NO_CURRENT_PRICE');
    expect(totals.currentTotal).toBe(0);
    expect(totals.potentialSavings).toBe(0);
    expect(totals.matchedCount).toBe(1);
  });

  it('defaults a missing quantity to 1', () => {
    const { lines } = analyzeLines(
      [line('Doliprane 1g cp B/8', null, 260)],
      [product({})],
      NOW,
    );
    expect(lines[0].quantity).toBe(1);
    expect(lines[0].savings).toBe(60);
  });

  it('keeps one offer per supplier (its cheapest match)', () => {
    const { lines } = analyzeLines(
      [line('Doliprane 1g cp B/8', 1, 300)],
      [
        product({ id: 'a', unitPrice: 240 }),
        product({ id: 'b', unitPrice: 210 }),
      ],
      NOW,
    );
    expect(lines[0].offers).toHaveLength(1);
    expect(lines[0].offers[0].productId).toBe('b');
  });

  it('matches through a one-letter typo in a long name', () => {
    const { lines } = analyzeLines(
      [line('Amoxiciline 500mg gel', 1, 400)],
      [product({ productName: 'Amoxicilline 500 mg gélule', unitPrice: 300 })],
      NOW,
    );
    expect(lines[0].status).toBe('CHEAPER');
  });
});

describe('buildSupplierPlan', () => {
  it('flags baskets below the supplier minimum order', () => {
    const { lines } = analyzeLines(
      [
        line('Doliprane 1g cp B/8', 10, 250),
        line('Amoxicilline 500mg gel', 5, 500),
      ],
      [
        product({ supplierMinOrderAmount: 5000 }),
        product({
          id: 'x',
          productName: 'Amoxicilline 500 mg gélule',
          supplierId: 's2',
          supplierName: 'Two',
          unitPrice: 400,
          supplierMinOrderAmount: 1000,
        }),
      ],
      NOW,
    );
    const plan = buildSupplierPlan(lines);
    expect(plan).toEqual([
      {
        supplierId: 's1',
        supplierName: 'Supplier One',
        lineCount: 1,
        subtotal: 2000,
        minOrderAmount: 5000,
        shortfall: 3000,
        topUps: [],
        topUpsReachMinimum: false,
      },
      {
        supplierId: 's2',
        supplierName: 'Two',
        lineCount: 1,
        subtotal: 2000,
        minOrderAmount: 1000,
        shortfall: 0,
        topUps: [],
        topUpsReachMinimum: false,
      },
    ]);
  });

  it('suggests top-ups from other lines to reach the minimum', () => {
    const { lines } = analyzeLines(
      [
        { ...line('Doliprane 1g cp B/8', 10, 250), rowNumber: 2 },
        { ...line('Amoxicilline 500mg gel', 5, 500), rowNumber: 3 },
        { ...line('Spasfon 80mg cp B/30', 10, 300), rowNumber: 4 },
      ],
      [
        // s1: best on Doliprane (2000), minimum 3500 → 1500 short.
        product({ supplierMinOrderAmount: 3500 }),
        // s1 also sells Amoxicilline, 20 dearer per unit than s2.
        product({
          id: 'a1',
          productName: 'Amoxicilline 500 mg gélule',
          unitPrice: 420,
          supplierMinOrderAmount: 3500,
        }),
        product({
          id: 'a2',
          productName: 'Amoxicilline 500 mg gélule',
          supplierId: 's2',
          supplierName: 'Two',
          unitPrice: 400,
        }),
        // s1 sells Spasfon dearer than the pharmacy pays now.
        product({
          id: 'sp',
          productName: 'Spasfon 80 mg comprimé B/30',
          unitPrice: 330,
          supplierMinOrderAmount: 3500,
        }),
      ],
      NOW,
    );
    const s1 = buildSupplierPlan(lines).find((p) => p.supplierId === 's1')!;
    expect(s1.shortfall).toBe(1500);
    // Amoxicilline first: 100 extra for 2100 of basket value, which is
    // enough on its own — Spasfon (300 extra for 3300) is not needed.
    expect(s1.topUps).toEqual([
      {
        rowNumber: 3,
        name: 'Amoxicilline 500mg gel',
        quantity: 5,
        unitPrice: 420,
        lineTotal: 2100,
        extraCost: 100,
      },
    ]);
    expect(s1.topUpsReachMinimum).toBe(true);
  });

  it('leaves out lines where the pharmacy already has the best price', () => {
    const { lines } = analyzeLines(
      [line('Doliprane 1g cp B/8', 1, 100)],
      [product({})],
      NOW,
    );
    expect(buildSupplierPlan(lines)).toEqual([]);
  });
});
