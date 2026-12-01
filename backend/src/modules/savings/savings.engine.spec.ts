import { buildSavingsReport, type AwardedLine } from './savings.engine';

const line = (over: Partial<AwardedLine> = {}): AwardedLine => ({
  rfqItemId: 'item1',
  quotationItemId: 'q1',
  supplierName: 'Cheap Co',
  awardedQuantity: 10,
  awardedUnitPrice: 100,
  awardedAt: new Date('2026-10-15T10:00:00Z'),
  ...over,
});

describe('buildSavingsReport', () => {
  it('measures savings against the average and highest quote', () => {
    const report = buildSavingsReport(
      [line()],
      [
        { rfqItemId: 'item1', quotationItemId: 'q1', effectiveUnitCost: 100 },
        { rfqItemId: 'item1', quotationItemId: 'q2', effectiveUnitCost: 120 },
        { rfqItemId: 'item1', quotationItemId: 'q3', effectiveUnitCost: 140 },
      ],
    );
    expect(report.totals).toEqual({
      spend: 1000,
      savedVsAverage: 200,
      savedVsHighest: 400,
      awardedLines: 1,
      comparableLines: 1,
      comparableSpend: 1000,
      savedPercent: 16.7,
    });
    expect(report.byMonth).toEqual([
      {
        month: '2026-10',
        spend: 1000,
        savedVsAverage: 200,
        savedVsHighest: 400,
      },
    ]);
    expect(report.bySupplier[0]).toMatchObject({
      supplierName: 'Cheap Co',
      lines: 1,
      savedVsAverage: 200,
    });
  });

  it('claims no saving when there was only one quote', () => {
    const report = buildSavingsReport(
      [line()],
      [{ rfqItemId: 'item1', quotationItemId: 'q1', effectiveUnitCost: 100 }],
    );
    expect(report.totals.spend).toBe(1000);
    expect(report.totals.savedVsAverage).toBe(0);
    expect(report.totals.comparableLines).toBe(0);
    expect(report.totals.savedPercent).toBeNull();
  });

  it('shows a negative figure when a dearer supplier was chosen', () => {
    const report = buildSavingsReport(
      [line({ quotationItemId: 'q2' })],
      [
        { rfqItemId: 'item1', quotationItemId: 'q1', effectiveUnitCost: 100 },
        { rfqItemId: 'item1', quotationItemId: 'q2', effectiveUnitCost: 140 },
      ],
    );
    expect(report.totals.savedVsAverage).toBe(-200);
    expect(report.totals.savedVsHighest).toBe(0);
  });

  it('falls back to the locked award price when the snapshot is gone', () => {
    const report = buildSavingsReport([line()], []);
    expect(report.totals.spend).toBe(1000);
    expect(report.totals.savedVsAverage).toBe(0);
  });

  it('groups by month in order and by supplier by spend', () => {
    const report = buildSavingsReport(
      [
        line({ awardedAt: new Date('2026-11-02T00:00:00Z') }),
        line({
          rfqItemId: 'item2',
          quotationItemId: 'x1',
          supplierName: 'Big Co',
          awardedQuantity: 100,
          awardedAt: new Date('2026-09-20T00:00:00Z'),
        }),
      ],
      [],
    );
    expect(report.byMonth.map((m) => m.month)).toEqual(['2026-09', '2026-11']);
    expect(report.bySupplier.map((s) => s.supplierName)).toEqual([
      'Big Co',
      'Cheap Co',
    ]);
  });
});
