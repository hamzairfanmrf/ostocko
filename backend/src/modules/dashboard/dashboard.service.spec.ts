import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  let service: DashboardService;
  let prisma: {
    rfq: { count: jest.Mock; findMany: jest.Mock };
    purchaseOrder: { count: jest.Mock };
    quotation: { count: jest.Mock; findMany: jest.Mock };
    quotationItem: { groupBy: jest.Mock };
    awardAllocation: { findMany: jest.Mock; groupBy: jest.Mock };
    activity: { findMany: jest.Mock };
    rfqItem: { findMany: jest.Mock };
    organization: { findMany: jest.Mock };
    externalSupplier: { findMany: jest.Mock };
    supplierStats: { findUnique: jest.Mock };
    supplierInvitation: { findMany: jest.Mock };
  };

  const pharmacyUser = {
    id: 'u1',
    organizationId: 'org1',
    organization: { type: 'PHARMACY' },
  } as never;

  beforeEach(() => {
    prisma = {
      rfq: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      purchaseOrder: { count: jest.fn().mockResolvedValue(0) },
      quotation: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      quotationItem: { groupBy: jest.fn().mockResolvedValue([]) },
      awardAllocation: {
        findMany: jest.fn().mockResolvedValue([]),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      activity: { findMany: jest.fn().mockResolvedValue([]) },
      rfqItem: { findMany: jest.fn().mockResolvedValue([]) },
      organization: { findMany: jest.fn().mockResolvedValue([]) },
      externalSupplier: { findMany: jest.fn().mockResolvedValue([]) },
      supplierStats: { findUnique: jest.fn().mockResolvedValue(null) },
      supplierInvitation: { findMany: jest.fn().mockResolvedValue([]) },
    };
    service = new DashboardService(prisma as never);
  });

  describe('guards', () => {
    it('rejects non-pharmacy callers', async () => {
      const supplierUser = {
        id: 'u2',
        organizationId: 'sup-org',
        organization: { type: 'SUPPLIER' },
      } as never;
      await expect(service.getPharmacyStats(supplierUser)).rejects.toThrow();
      expect(prisma.rfq.count).not.toHaveBeenCalled();
    });

    it('rejects users without an organization', async () => {
      const noOrg = { id: 'u1', organization: { type: 'PHARMACY' } } as never;
      await expect(service.getPharmacyStats(noOrg)).rejects.toThrow();
    });

    it('rejects non-supplier callers from the supplier dashboard', async () => {
      await expect(service.getSupplierStats(pharmacyUser)).rejects.toThrow();
      expect(prisma.supplierStats.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('with data', () => {
    const now = new Date();
    const thisMonth = new Date(now.getFullYear(), now.getMonth(), 5);
    const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 5);
    const finalizedAt = new Date(now.getFullYear(), now.getMonth(), 10);
    const sentAt = new Date(finalizedAt.getTime() - 3 * 24 * 60 * 60 * 1000);

    beforeEach(() => {
      prisma.rfq.count
        .mockResolvedValueOnce(12) // total
        .mockResolvedValueOnce(3) // this month
        .mockResolvedValueOnce(2) // last month
        .mockResolvedValueOnce(10) // non-draft
        .mockResolvedValueOnce(4) // active
        .mockResolvedValueOnce(6); // closed
      prisma.purchaseOrder.count
        .mockResolvedValueOnce(5) // pending
        .mockResolvedValueOnce(4) // created this month
        .mockResolvedValueOnce(6); // created last month
      prisma.quotation.count
        .mockResolvedValueOnce(8) // total
        .mockResolvedValueOnce(2) // this month
        .mockResolvedValueOnce(1); // last month
      prisma.rfq.findMany.mockResolvedValueOnce([
        { sentAt, finalizedAt, createdAt: sentAt },
      ]);
      prisma.rfq.findMany.mockResolvedValueOnce([
        { createdAt: thisMonth },
        { createdAt: lastMonth },
        { createdAt: lastMonth },
      ]);
      prisma.awardAllocation.findMany.mockResolvedValueOnce([
        {
          rfqId: 'rfq1',
          rfqItemId: 'item1',
          awardedQuantity: 10,
          awardedUnitPrice: 8,
          createdAt: thisMonth,
          deliveredOnTime: true,
          supplierOrgId: 'sup1',
          externalSupplierId: null,
        },
        {
          rfqId: 'rfq1',
          rfqItemId: 'item2',
          awardedQuantity: 5,
          awardedUnitPrice: 12,
          createdAt: lastMonth,
          deliveredOnTime: false,
          supplierOrgId: 'sup2',
          externalSupplierId: null,
        },
      ]);
      prisma.quotationItem.groupBy.mockResolvedValueOnce([
        { rfqItemId: 'item1', _avg: { unitPrice: 10 } },
        { rfqItemId: 'item2', _avg: { unitPrice: 10 } },
      ]);
      prisma.activity.findMany.mockResolvedValueOnce([
        {
          id: 'a1',
          title: 'Award placed',
          message: 'Awarded 10 units to MedSupply Co.',
          action: 'AWARDED',
          createdAt: new Date(),
        },
      ]);
      prisma.awardAllocation.groupBy
        .mockResolvedValueOnce([
          { rfqItemId: 'item1', _sum: { awardedQuantity: 10 } },
        ])
        .mockResolvedValueOnce([
          {
            supplierOrgId: 'sup1',
            externalSupplierId: null,
            _count: { _all: 1 },
          },
          {
            supplierOrgId: 'sup2',
            externalSupplierId: null,
            _count: { _all: 1 },
          },
        ]);
      prisma.rfqItem.findMany.mockResolvedValueOnce([
        { id: 'item1', productName: 'Paracetamol 500mg' },
      ]);
      prisma.organization.findMany.mockResolvedValueOnce([
        { id: 'sup1', name: 'MedSupply Co.' },
        { id: 'sup2', name: 'Pharmatec Ltd.' },
      ]);
    });

    it('computes KPIs and month-over-month change strings', async () => {
      const result = await service.getPharmacyStats(pharmacyUser);

      expect(result.currency).toBe('EUR');
      expect(result.kpis.totalRfqs).toBe(12);
      expect(result.kpis.totalRfqsChange).toBe('↑ 50.0% vs last month');
      expect(result.kpis.pendingPos).toBe(5);
      expect(result.kpis.pendingPosChange).toBe('4 created this month');
      expect(result.kpis.quotations).toBe(8);
      expect(result.kpis.quotationsChange).toBe('↑ 100.0% vs last month');
    });

    it('derives savings from the market-average reference price', async () => {
      const result = await service.getPharmacyStats(pharmacyUser);

      // item1: reference 10 vs awarded 8 x 10 units = 20
      // item2: reference 10 vs awarded 12 -> clamped to 0
      expect(result.kpis.totalSavings).toBe(20);
      expect(result.kpis.totalSavingsChange).toBe('New');
      expect(result.kpis.savingsThisMonth).toBe(20);
      expect(result.kpis.savingsThisMonthChange).toBe('New');
    });

    it('builds a zero-filled 12-month savings trend', async () => {
      const result = await service.getPharmacyStats(pharmacyUser);

      expect(result.costSavingsTrend).toHaveLength(12);
      const currentLabel = now.toLocaleString('en-US', { month: 'short' });
      const currentEntry = result.costSavingsTrend.find(
        (entry) => entry.month === currentLabel,
      );
      expect(currentEntry?.savings).toBe(20);
      for (const entry of result.costSavingsTrend) {
        if (entry.month !== currentLabel) {
          expect(entry.savings).toBe(0);
        }
      }
    });

    it('builds a zero-filled 12-month spending trend of rfqs and spend', async () => {
      const result = await service.getPharmacyStats(pharmacyUser);

      expect(result.spendingTrend).toHaveLength(12);
      const currentLabel = now.toLocaleString('en-US', { month: 'short' });
      const lastLabel = new Date(
        now.getFullYear(),
        now.getMonth() - 1,
        1,
      ).toLocaleString('en-US', { month: 'short' });
      const currentEntry = result.spendingTrend.find(
        (entry) => entry.month === currentLabel,
      );
      const lastEntry = result.spendingTrend.find(
        (entry) => entry.month === lastLabel,
      );
      expect(currentEntry).toEqual({
        month: currentLabel,
        rfqs: 1,
        spent: 80,
      });
      expect(lastEntry).toEqual({
        month: lastLabel,
        rfqs: 2,
        spent: 60,
      });
      for (const entry of result.spendingTrend) {
        if (entry.month !== currentLabel && entry.month !== lastLabel) {
          expect(entry.rfqs).toBe(0);
          expect(entry.spent).toBe(0);
        }
      }
    });

    it('ranks top products by awarded quantity', async () => {
      const result = await service.getPharmacyStats(pharmacyUser);

      expect(result.topProducts).toEqual([
        { name: 'Paracetamol 500mg', count: 10 },
      ]);
    });

    it('ranks top suppliers with a weighted on-time / price score', async () => {
      const result = await service.getPharmacyStats(pharmacyUser);

      // sup1: on-time 100%, price delta 20% -> round(0.6*100 + 0.4*20) = 68
      // sup2: on-time 0%, price delta 0%  -> 0
      expect(result.topSuppliers).toEqual([
        { name: 'MedSupply Co.', orders: 1, score: 68 },
        { name: 'Pharmatec Ltd.', orders: 1, score: 0 },
      ]);
    });

    it('maps activity feed entries to a tone by action', async () => {
      const result = await service.getPharmacyStats(pharmacyUser);

      expect(result.activities).toEqual([
        {
          id: 'a1',
          title: 'Award placed',
          description: 'Awarded 10 units to MedSupply Co.',
          timestamp: expect.any(String),
          type: 'success',
        },
      ]);
    });

    it('includes a procurement summary', async () => {
      const result = await service.getPharmacyStats(pharmacyUser);

      expect(result.procurement).toEqual({
        completionRate: 60,
        avgCycleDays: 3,
        activeRfqs: 4,
        awardedRfqs: 1,
      });
    });
  });

  describe('supplier stats', () => {
    const now = new Date();
    const thisMonth = new Date(now.getFullYear(), now.getMonth(), 5);
    const supplierUser = {
      id: 'u2',
      organizationId: 'sup-org',
      organization: { type: 'SUPPLIER' },
    } as never;

    beforeEach(() => {
      prisma.supplierStats.findUnique.mockResolvedValueOnce({
        fulfillmentSuccessRate: 95,
        overallScore: 88,
        avgResponseTimeHours: 18.5,
      });
      prisma.quotation.count
        .mockResolvedValueOnce(10) // total
        .mockResolvedValueOnce(3) // this month
        .mockResolvedValueOnce(2); // last month
      prisma.quotation.findMany.mockResolvedValueOnce([
        {
          rfqId: 'rfqA',
          status: 'SUBMITTED',
          submittedAt: thisMonth,
          items: [{ rfqItemId: 'i1', unitPrice: 10 }],
        },
        {
          rfqId: 'rfqB',
          status: 'REJECTED',
          submittedAt: null,
          items: [],
        },
        {
          rfqId: 'rfqC',
          status: 'SUBMITTED',
          submittedAt: thisMonth,
          items: [{ rfqItemId: 'i2', unitPrice: 5 }],
        },
      ]);
      prisma.awardAllocation.findMany.mockResolvedValueOnce([
        {
          rfqId: 'rfqA',
          awardedQuantity: 10,
          awardedUnitPrice: 8,
          createdAt: thisMonth,
          deliveredOnTime: true,
        },
      ]);
      prisma.supplierInvitation.findMany.mockResolvedValueOnce([
        {
          id: 'inv1',
          status: 'SUBMITTED',
          invitedAt: new Date(thisMonth.getTime() - 10 * 60 * 60 * 1000),
          submittedAt: new Date(thisMonth.getTime() - 8 * 60 * 60 * 1000),
          rfq: {
            id: 'rfqA',
            rfqNumber: 'RFQ-2026-A',
            deadline: new Date(thisMonth.getTime() + 3 * 24 * 60 * 60 * 1000),
            status: 'SENT',
            organization: { name: 'HealthCare Pharmacy' },
            items: [{ id: 'i1', quantity: 10 }],
          },
        },
        {
          id: 'inv2',
          status: 'DECLINED',
          invitedAt: null,
          submittedAt: null,
          rfq: {
            id: 'rfqB',
            rfqNumber: 'RFQ-2026-B',
            deadline: new Date(thisMonth.getTime() - 3 * 24 * 60 * 60 * 1000),
            status: 'CLOSED',
            organization: { name: 'City Medical Center' },
            items: [],
          },
        },
        {
          id: 'inv3',
          status: 'SUBMITTED',
          invitedAt: new Date(thisMonth.getTime() - 20 * 60 * 60 * 1000),
          submittedAt: new Date(thisMonth.getTime() - 15 * 60 * 60 * 1000),
          rfq: {
            id: 'rfqC',
            rfqNumber: 'RFQ-2026-C',
            deadline: new Date(thisMonth.getTime() + 7 * 24 * 60 * 60 * 1000),
            status: 'SENT',
            organization: { name: 'Wellness Pharmacy' },
            items: [{ id: 'i2', quantity: 5 }],
          },
        },
      ]);
      prisma.activity.findMany.mockResolvedValueOnce([
        {
          id: 'a1',
          title: "You've been awarded",
          message: 'HealthCare Pharmacy awarded you RFQ-2026-A',
          action: 'AWARDED',
          createdAt: new Date(),
        },
      ]);
      prisma.rfq.findMany.mockResolvedValueOnce([
        { id: 'rfqA', organization: { name: 'HealthCare Pharmacy' } },
        { id: 'rfqC', organization: { name: 'Wellness Pharmacy' } },
      ]);
    });

    it('computes supplier KPIs from real activity', async () => {
      const result = await service.getSupplierStats(supplierUser);

      expect(result.kpis.totalQuotations).toBe(10);
      expect(result.kpis.totalQuotationsChange).toBe('↑ 50.0% vs last month');
      // 1 of 2 quoted RFQs awarded
      expect(result.kpis.winRate).toBe(50);
      // (2h + 5h) / 2 from invitation timestamps
      expect(result.kpis.avgResponseTime).toBe(3.5);
      expect(result.kpis.monthlyRevenue).toBe(80);
      expect(result.kpis.monthlyRevenueChange).toBe('New');
    });

    it('builds a 6-month revenue trend', async () => {
      const result = await service.getSupplierStats(supplierUser);

      expect(result.revenueTrend).toHaveLength(12);
      const currentLabel = now.toLocaleString('en-US', { month: 'short' });
      const currentEntry = result.revenueTrend.find(
        (entry) => entry.month === currentLabel,
      );
      expect(currentEntry?.revenue).toBe(80);
    });

    it('tracks monthly submitted vs won quotations', async () => {
      const result = await service.getSupplierStats(supplierUser);

      expect(result.quotationActivity).toHaveLength(12);
      const currentLabel = now.toLocaleString('en-US', { month: 'short' });
      const currentEntry = result.quotationActivity.find(
        (entry) => entry.month === currentLabel,
      );
      expect(currentEntry).toEqual({
        month: currentLabel,
        submitted: 2,
        won: 1,
      });
    });

    it('ranks most sold products by awarded quantity', async () => {
      prisma.awardAllocation.groupBy.mockResolvedValueOnce([
        { rfqItemId: 'i1', _sum: { awardedQuantity: 25 } },
        { rfqItemId: 'i2', _sum: { awardedQuantity: 10 } },
      ]);
      prisma.rfqItem.findMany.mockResolvedValueOnce([
        { id: 'i1', productName: 'Paracetamol 500mg' },
        { id: 'i2', productName: 'Amoxicillin 250mg' },
      ]);

      const result = await service.getSupplierStats(supplierUser);

      expect(result.topSoldProducts).toEqual([
        { name: 'Paracetamol 500mg', count: 25 },
        { name: 'Amoxicillin 250mg', count: 10 },
      ]);
    });

    it('classifies quotation requests by outcome', async () => {
      const result = await service.getSupplierStats(supplierUser);

      expect(result.quotationRequests).toEqual([
        {
          id: 'RFQ-2026-C',
          rfqId: 'rfqC',
          pharmacy: 'Wellness Pharmacy',
          items: 1,
          status: 'submitted',
          deadline: expect.any(String),
          potentialRevenue: 25,
        },
        {
          id: 'RFQ-2026-A',
          rfqId: 'rfqA',
          pharmacy: 'HealthCare Pharmacy',
          items: 1,
          status: 'won',
          deadline: expect.any(String),
          potentialRevenue: 100,
        },
        {
          id: 'RFQ-2026-B',
          rfqId: 'rfqB',
          pharmacy: 'City Medical Center',
          items: 0,
          status: 'lost',
          deadline: expect.any(String),
          potentialRevenue: null,
        },
      ]);
    });

    it('reports quotation status distribution and performance', async () => {
      const result = await service.getSupplierStats(supplierUser);

      expect(result.quotationStatus).toEqual([
        { status: 'Won', count: 1 },
        { status: 'Pending', count: 0 },
        { status: 'Lost', count: 1 },
        { status: 'Expired', count: 0 },
      ]);
      expect(result.topPharmacies).toEqual([
        { pharmacy: 'HealthCare Pharmacy', orders: 1 },
      ]);
      expect(result.performance).toEqual({
        fulfillmentRate: 95,
        avgRating: 4.4,
        performanceScore: 88,
        pendingRfqs: 0,
      });
    });

    it('maps activities to a tone by action', async () => {
      const result = await service.getSupplierStats(supplierUser);

      expect(result.activities).toEqual([
        {
          id: 'a1',
          title: "You've been awarded",
          description: 'HealthCare Pharmacy awarded you RFQ-2026-A',
          timestamp: expect.any(String),
          type: 'success',
        },
      ]);
    });
  });

  describe('with an empty database', () => {
    it('returns zeroed stats instead of mock fallbacks', async () => {
      const result = await service.getPharmacyStats(pharmacyUser);

      expect(result.kpis.totalRfqs).toBe(0);
      expect(result.kpis.totalSavings).toBe(0);
      expect(result.kpis.pendingPos).toBe(0);
      expect(result.kpis.quotations).toBe(0);
      expect(result.kpis.totalRfqsChange).toBe('No change');
      expect(result.costSavingsTrend).toHaveLength(12);
      expect(
        result.costSavingsTrend.every((entry) => entry.savings === 0),
      ).toBe(true);
      expect(result.topProducts).toEqual([]);
      expect(result.topSuppliers).toEqual([]);
      expect(result.activities).toEqual([]);
      expect(result.procurement).toEqual({
        completionRate: 0,
        avgCycleDays: 0,
        activeRfqs: 0,
        awardedRfqs: 0,
      });
    });

    it('returns zeroed supplier stats', async () => {
      const supplierUser = {
        id: 'u2',
        organizationId: 'sup-org',
        organization: { type: 'SUPPLIER' },
      } as never;
      const result = await service.getSupplierStats(supplierUser);

      expect(result.kpis).toEqual({
        totalQuotations: 0,
        totalQuotationsChange: 'No change',
        winRate: 0,
        winRateChange: 'No change',
        avgResponseTime: 0,
        avgResponseTimeChange: 'No change',
        monthlyRevenue: 0,
        monthlyRevenueChange: 'No change',
      });
      expect(result.revenueTrend).toHaveLength(12);
      expect(result.quotationActivity).toHaveLength(12);
      expect(
        result.quotationActivity.every(
          (entry) => entry.submitted === 0 && entry.won === 0,
        ),
      ).toBe(true);
      expect(result.quotationStatus).toEqual([
        { status: 'Won', count: 0 },
        { status: 'Pending', count: 0 },
        { status: 'Lost', count: 0 },
        { status: 'Expired', count: 0 },
      ]);
      expect(result.quotationRequests).toEqual([]);
      expect(result.topPharmacies).toEqual([]);
      expect(result.activities).toEqual([]);
      expect(result.performance).toEqual({
        fulfillmentRate: 0,
        avgRating: 0,
        performanceScore: 0,
        pendingRfqs: 0,
      });
    });
  });
});
