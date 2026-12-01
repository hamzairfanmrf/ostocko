/**
 * Savings report maths — pure functions, unit-tested.
 *
 * "Saved" is measured against the quotes the pharmacy actually received:
 * for every awarded line, what it paid versus the average of all quotes for
 * that same line. A line with a single quote has nothing to compare with and
 * contributes spend but no saving. Choosing a dearer supplier shows up as a
 * negative figure — the report does not hide it.
 */

export interface AwardedLine {
  rfqItemId: string;
  quotationItemId: string;
  supplierName: string;
  awardedQuantity: number;
  /** Fallback price when the comparison snapshot no longer has the offer. */
  awardedUnitPrice: number;
  awardedAt: Date;
}

export interface QuoteOffer {
  rfqItemId: string;
  quotationItemId: string;
  effectiveUnitCost: number;
}

export interface SavingsBucket {
  spend: number;
  savedVsAverage: number;
  savedVsHighest: number;
}

export interface SavingsReport {
  totals: SavingsBucket & {
    awardedLines: number;
    /** Awarded lines that had at least two quotes to compare. */
    comparableLines: number;
    /** Spend on the comparable lines only — the base for `savedPercent`. */
    comparableSpend: number;
    /** savedVsAverage as a share of what the average quote would have cost. */
    savedPercent: number | null;
  };
  byMonth: Array<SavingsBucket & { month: string }>;
  bySupplier: Array<SavingsBucket & { supplierName: string; lines: number }>;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function buildSavingsReport(
  awarded: AwardedLine[],
  offers: QuoteOffer[],
): SavingsReport {
  const offersByItem = new Map<string, QuoteOffer[]>();
  for (const o of offers) {
    const list = offersByItem.get(o.rfqItemId);
    if (list) list.push(o);
    else offersByItem.set(o.rfqItemId, [o]);
  }

  const totals = { spend: 0, savedVsAverage: 0, savedVsHighest: 0 };
  let comparableLines = 0;
  let comparableSpend = 0;
  let averageCostOfComparable = 0;
  const months = new Map<string, SavingsBucket>();
  const suppliers = new Map<string, SavingsBucket & { lines: number }>();

  for (const line of awarded) {
    const itemOffers = offersByItem.get(line.rfqItemId) ?? [];
    // Prefer the snapshot's cost for the awarded quote: it is on the same
    // currency basis as the competing offers.
    const own = itemOffers.find(
      (o) => o.quotationItemId === line.quotationItemId,
    );
    const paidUnit = own?.effectiveUnitCost ?? line.awardedUnitPrice;
    const spend = paidUnit * line.awardedQuantity;

    let savedVsAverage = 0;
    let savedVsHighest = 0;
    if (own && itemOffers.length >= 2) {
      const costs = itemOffers.map((o) => o.effectiveUnitCost);
      const average = costs.reduce((a, b) => a + b, 0) / costs.length;
      const highest = Math.max(...costs);
      savedVsAverage = (average - paidUnit) * line.awardedQuantity;
      savedVsHighest = (highest - paidUnit) * line.awardedQuantity;
      comparableLines++;
      comparableSpend += spend;
      averageCostOfComparable += average * line.awardedQuantity;
    }

    totals.spend += spend;
    totals.savedVsAverage += savedVsAverage;
    totals.savedVsHighest += savedVsHighest;

    const month = line.awardedAt.toISOString().slice(0, 7);
    const m = months.get(month) ?? {
      spend: 0,
      savedVsAverage: 0,
      savedVsHighest: 0,
    };
    m.spend += spend;
    m.savedVsAverage += savedVsAverage;
    m.savedVsHighest += savedVsHighest;
    months.set(month, m);

    const s = suppliers.get(line.supplierName) ?? {
      spend: 0,
      savedVsAverage: 0,
      savedVsHighest: 0,
      lines: 0,
    };
    s.spend += spend;
    s.savedVsAverage += savedVsAverage;
    s.savedVsHighest += savedVsHighest;
    s.lines++;
    suppliers.set(line.supplierName, s);
  }

  const roundBucket = <T extends SavingsBucket>(b: T): T => ({
    ...b,
    spend: round2(b.spend),
    savedVsAverage: round2(b.savedVsAverage),
    savedVsHighest: round2(b.savedVsHighest),
  });

  return {
    totals: {
      ...roundBucket(totals),
      awardedLines: awarded.length,
      comparableLines,
      comparableSpend: round2(comparableSpend),
      savedPercent:
        averageCostOfComparable > 0
          ? Math.round(
              (totals.savedVsAverage / averageCostOfComparable) * 1000,
            ) / 10
          : null,
    },
    byMonth: [...months.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, b]) => ({ month, ...roundBucket(b) })),
    bySupplier: [...suppliers.entries()]
      .map(([supplierName, b]) => ({ supplierName, ...roundBucket(b) }))
      .sort((a, b) => b.spend - a.spend),
  };
}
