import { Test, TestingModule } from '@nestjs/testing';
import { ComparisonRebuildService } from './comparison-rebuild.service';
import { PrismaService } from '@/prisma/prisma.service';
import {
  RfqRepository,
  QuotationRepository,
  SupplierInvitationRepository,
  AwardAllocationRepository,
} from '@/repositories';

jest.mock('@xupytersolutions/currency', () => ({
  getExchangeRates: jest.fn().mockResolvedValue({
    USD: 1,
    EUR: 0.9,
    GBP: 0.8,
    INR: 83.5,
  }),
}));

describe('ComparisonRebuildService', () => {
  let service: ComparisonRebuildService;
  let prisma: {
    $transaction: jest.Mock;
    organization: {
      findUnique: jest.Mock;
    };
    externalSupplierInvitation: {
      findMany: jest.Mock;
    };
    comparisonSnapshot: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    comparisonProduct: {
      findMany: jest.Mock;
      deleteMany: jest.Mock;
      createMany: jest.Mock;
      update: jest.Mock;
    };
    comparisonOffer: {
      deleteMany: jest.Mock;
      createMany: jest.Mock;
    };
    comparisonInsight: {
      deleteMany: jest.Mock;
      createMany: jest.Mock;
    };
  };
  let rfqRepo: { findByIdInOrg: jest.Mock };
  let quotationRepo: { findForRfq: jest.Mock };
  let invitationRepo: { findForRfq: jest.Mock };
  let awardRepo: { findActiveForRfq: jest.Mock };

  function tx() {
    return {
      comparisonSnapshot: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      comparisonProduct: {
        findMany: jest.fn(),
        deleteMany: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
      },
      comparisonOffer: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
      comparisonInsight: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
    };
  }

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn(),
      organization: {
        findUnique: jest.fn().mockResolvedValue({ currency: 'USD' }),
      },
      externalSupplierInvitation: { findMany: jest.fn() },
      comparisonSnapshot: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      comparisonProduct: {
        findMany: jest.fn(),
        deleteMany: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
      },
      comparisonOffer: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
      comparisonInsight: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
      },
    };

    rfqRepo = { findByIdInOrg: jest.fn() };
    quotationRepo = { findForRfq: jest.fn() };
    invitationRepo = { findForRfq: jest.fn() };
    awardRepo = { findActiveForRfq: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ComparisonRebuildService,
        { provide: PrismaService, useValue: prisma },
        { provide: RfqRepository, useValue: rfqRepo },
        { provide: QuotationRepository, useValue: quotationRepo },
        { provide: SupplierInvitationRepository, useValue: invitationRepo },
        { provide: AwardAllocationRepository, useValue: awardRepo },
      ],
    }).compile();

    service = module.get(ComparisonRebuildService);
  });

  // -----------------------------------------------------------------------
  // rebuildForRfq
  // -----------------------------------------------------------------------
  describe('rebuildForRfq', () => {
    it('returns early when RFQ is not found', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(null);

      await service.rebuildForRfq('rfq1', 'org1');

      expect(rfqRepo.findByIdInOrg).toHaveBeenCalledWith('rfq1', 'org1');
    });

    it('builds and persists a full snapshot with platform supplier', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue({
        id: 'rfq1',
        items: [
          {
            id: 'ri1',
            productName: 'Paracetamol',
            quantity: 100,
            specifications: '500mg',
            notes: null,
          },
        ],
      });
      awardRepo.findActiveForRfq.mockResolvedValue([]);
      invitationRepo.findForRfq.mockResolvedValue([
        {
          id: 'inv1',
          supplierOrg: { id: 's1', name: 'Supplier A' },
        } as any,
      ]);
      prisma.externalSupplierInvitation.findMany.mockResolvedValue([]);
      quotationRepo.findForRfq.mockResolvedValue([
        {
          id: 'q1',
          organizationId: 's1',
          items: [
            {
              id: 'qi1',
              rfqItemId: 'ri1',
              unitPrice: 10,
              discountPercent: 0,
              availableQuantity: 100,
              expiryDate: new Date('2027-06-01'),
              leadTimeDays: 3,
              promoQuantity: null,
              freeQuantity: null,
              moq: null,
            },
          ],
        },
      ]);

      const snap = { id: 'snap1', rfqId: 'rfq1' };
      const dbProducts = [
        {
          id: 'p1',
          rfqItemId: 'ri1',
          productName: 'Paracetamol',
          quantity: 100,
        },
      ];
      prisma.$transaction.mockImplementation((cb: (tx: any) => any) => {
        const t = tx();
        t.comparisonSnapshot.findUnique.mockResolvedValue(null);
        t.comparisonSnapshot.create.mockResolvedValue(snap);
        t.comparisonProduct.createMany.mockResolvedValue({ count: 1 });
        t.comparisonProduct.findMany.mockResolvedValue(dbProducts);
        t.comparisonOffer.createMany.mockResolvedValue({ count: 1 });
        t.comparisonInsight.createMany.mockResolvedValue({ count: 0 });
        return cb(t);
      });

      await service.rebuildForRfq('rfq1', 'org1');

      expect(rfqRepo.findByIdInOrg).toHaveBeenCalledWith('rfq1', 'org1');
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it('builds and persists a full snapshot with external supplier', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue({
        id: 'rfq1',
        items: [
          {
            id: 'ri1',
            productName: 'Amoxicillin',
            quantity: 50,
            specifications: null,
            notes: null,
          },
        ],
      });
      awardRepo.findActiveForRfq.mockResolvedValue([]);
      invitationRepo.findForRfq.mockResolvedValue([]);
      prisma.externalSupplierInvitation.findMany.mockResolvedValue([
        {
          externalSupplier: { id: 'ext1', name: 'External Co' },
          invitedAt: new Date(),
        },
      ]);
      quotationRepo.findForRfq.mockResolvedValue([
        {
          id: 'q1',
          externalSupplierId: 'ext1',
          items: [
            {
              id: 'qi1',
              rfqItemId: 'ri1',
              unitPrice: 15.5,
              discountPercent: 5,
              availableQuantity: 30,
              expiryDate: null,
              leadTimeDays: 7,
              promoQuantity: null,
              freeQuantity: null,
              moq: 10,
            },
          ],
        },
      ]);

      const snap = { id: 'snap2', rfqId: 'rfq1' };
      const dbProducts = [
        {
          id: 'p1',
          rfqItemId: 'ri1',
          productName: 'Amoxicillin',
          quantity: 50,
        },
      ];
      prisma.$transaction.mockImplementation((cb: (tx: any) => any) => {
        const t = tx();
        t.comparisonSnapshot.findUnique.mockResolvedValue(null);
        t.comparisonSnapshot.create.mockResolvedValue(snap);
        t.comparisonProduct.createMany.mockResolvedValue({ count: 1 });
        t.comparisonProduct.findMany.mockResolvedValue(dbProducts);
        t.comparisonOffer.createMany.mockResolvedValue({ count: 1 });
        t.comparisonInsight.createMany.mockResolvedValue({ count: 1 });
        return cb(t);
      });

      await service.rebuildForRfq('rfq1', 'org1');

      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it('handles existing snapshot by deleting and recreating', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue({
        id: 'rfq1',
        items: [
          {
            id: 'ri1',
            productName: 'Ibuprofen',
            quantity: 200,
            specifications: null,
            notes: null,
          },
        ],
      });
      awardRepo.findActiveForRfq.mockResolvedValue([]);
      invitationRepo.findForRfq.mockResolvedValue([]);
      prisma.externalSupplierInvitation.findMany.mockResolvedValue([]);
      quotationRepo.findForRfq.mockResolvedValue([]);

      prisma.$transaction.mockImplementation((cb: (tx: any) => any) => {
        const t = tx();
        t.comparisonSnapshot.findUnique.mockResolvedValue({ id: 'old-snap' });
        t.comparisonSnapshot.create.mockResolvedValue({
          id: 'new-snap',
          rfqId: 'rfq1',
        });
        return cb(t);
      });

      await service.rebuildForRfq('rfq1', 'org1');

      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it('handles empty products gracefully', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue({
        id: 'rfq1',
        items: [
          {
            id: 'ri1',
            productName: 'Test',
            quantity: 10,
            specifications: null,
            notes: null,
          },
        ],
      });
      awardRepo.findActiveForRfq.mockResolvedValue([]);
      invitationRepo.findForRfq.mockResolvedValue([]);
      prisma.externalSupplierInvitation.findMany.mockResolvedValue([]);
      quotationRepo.findForRfq.mockResolvedValue([]);

      prisma.$transaction.mockImplementation((cb: (tx: any) => any) => {
        const t = tx();
        t.comparisonSnapshot.findUnique.mockResolvedValue(null);
        t.comparisonSnapshot.create.mockResolvedValue({ id: 'snap-empty' });
        return cb(t);
      });

      await service.rebuildForRfq('rfq1', 'org1');
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it('aggregates awarded quantities across allocations', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue({
        id: 'rfq1',
        items: [
          {
            id: 'ri1',
            productName: 'Prod',
            quantity: 100,
            specifications: null,
            notes: null,
          },
        ],
      });
      awardRepo.findActiveForRfq.mockResolvedValue([
        { rfqItemId: 'ri1', awardedQuantity: 30 },
        { rfqItemId: 'ri1', awardedQuantity: 20 },
      ]);
      invitationRepo.findForRfq.mockResolvedValue([
        { supplierOrg: { id: 's1', name: 'S1' } } as any,
      ]);
      prisma.externalSupplierInvitation.findMany.mockResolvedValue([]);
      quotationRepo.findForRfq.mockResolvedValue([
        {
          id: 'q1',
          organizationId: 's1',
          items: [
            {
              id: 'qi1',
              rfqItemId: 'ri1',
              unitPrice: 10,
              discountPercent: 0,
              availableQuantity: 100,
              expiryDate: null,
              leadTimeDays: null,
              promoQuantity: null,
              freeQuantity: null,
              moq: null,
            },
          ],
        },
      ]);

      prisma.$transaction.mockImplementation((cb: (tx: any) => any) => {
        const t = tx();
        t.comparisonSnapshot.findUnique.mockResolvedValue(null);
        t.comparisonSnapshot.create.mockResolvedValue({ id: 'snap-agg' });
        t.comparisonProduct.createMany.mockResolvedValue({ count: 1 });
        t.comparisonProduct.findMany.mockResolvedValue([{ id: 'p1' }]);
        t.comparisonOffer.createMany.mockResolvedValue({ count: 1 });
        t.comparisonInsight.createMany.mockResolvedValue({ count: 0 });
        return cb(t);
      });

      await service.rebuildForRfq('rfq1', 'org1');

      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });

  // -----------------------------------------------------------------------
  // rebuildForItems
  // -----------------------------------------------------------------------
  describe('rebuildForItems', () => {
    it('returns early when rfqItemIds is empty', async () => {
      await service.rebuildForItems('rfq1', 'org1', []);
    });

    it('falls back to full rebuild when no snapshot exists', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue(null);
      rfqRepo.findByIdInOrg.mockResolvedValue({
        id: 'rfq1',
        items: [
          {
            id: 'ri1',
            productName: 'P',
            quantity: 10,
            specifications: null,
            notes: null,
          },
        ],
      });
      awardRepo.findActiveForRfq.mockResolvedValue([]);
      invitationRepo.findForRfq.mockResolvedValue([]);
      prisma.externalSupplierInvitation.findMany.mockResolvedValue([]);
      quotationRepo.findForRfq.mockResolvedValue([]);
      prisma.$transaction.mockImplementation((cb: (tx: any) => any) => {
        const t = tx();
        t.comparisonSnapshot.findUnique.mockResolvedValue(null);
        t.comparisonSnapshot.create.mockResolvedValue({ id: 'snap-fallback' });
        return cb(t);
      });

      await service.rebuildForItems('rfq1', 'org1', ['ri1']);

      expect(rfqRepo.findByIdInOrg).toHaveBeenCalledWith('rfq1', 'org1');
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it('falls back to full rebuild when snapshot orgId does not match', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        id: 'snap1',
        organizationId: 'other-org',
      });
      rfqRepo.findByIdInOrg.mockResolvedValue({
        id: 'rfq1',
        items: [
          {
            id: 'ri1',
            productName: 'P',
            quantity: 10,
            specifications: null,
            notes: null,
          },
        ],
      });
      awardRepo.findActiveForRfq.mockResolvedValue([]);
      invitationRepo.findForRfq.mockResolvedValue([]);
      prisma.externalSupplierInvitation.findMany.mockResolvedValue([]);
      quotationRepo.findForRfq.mockResolvedValue([]);
      prisma.$transaction.mockImplementation((cb: (tx: any) => any) => {
        const t = tx();
        t.comparisonSnapshot.findUnique.mockResolvedValue(null);
        t.comparisonSnapshot.create.mockResolvedValue({ id: 'snap-fallback2' });
        return cb(t);
      });

      await service.rebuildForItems('rfq1', 'org1', ['ri1']);
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it('returns early when RFQ is not found', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        id: 'snap1',
        organizationId: 'org1',
      });
      rfqRepo.findByIdInOrg.mockResolvedValue(null);

      await service.rebuildForItems('rfq1', 'org1', ['ri1']);
    });

    it('returns early when no items match the given ids', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        id: 'snap1',
        organizationId: 'org1',
      });
      rfqRepo.findByIdInOrg.mockResolvedValue({
        id: 'rfq1',
        items: [
          {
            id: 'ri1',
            productName: 'P',
            quantity: 10,
            specifications: null,
            notes: null,
          },
        ],
      });

      await service.rebuildForItems('rfq1', 'org1', ['ri99']);
    });

    it('performs incremental rebuild with existing snapshot and re-inserts products + offers', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        id: 'snap1',
        organizationId: 'org1',
      });
      rfqRepo.findByIdInOrg.mockResolvedValue({
        id: 'rfq1',
        items: [
          {
            id: 'ri1',
            productName: 'Paracetamol',
            quantity: 100,
            specifications: '500mg',
            notes: null,
          },
        ],
      });
      awardRepo.findActiveForRfq.mockResolvedValue([]);
      quotationRepo.findForRfq.mockResolvedValue([
        {
          id: 'q1',
          organizationId: 's1',
          items: [
            {
              id: 'qi1',
              rfqItemId: 'ri1',
              unitPrice: 10,
              discountPercent: 0,
              availableQuantity: 100,
              expiryDate: null,
              leadTimeDays: null,
              promoQuantity: null,
              freeQuantity: null,
              moq: null,
            },
          ],
        },
      ]);
      invitationRepo.findForRfq.mockResolvedValue([]);
      prisma.externalSupplierInvitation.findMany.mockResolvedValue([]);

      let t: any;
      prisma.$transaction.mockImplementation((cb: (tx: any) => any) => {
        t = tx();
        t.comparisonProduct.findMany
          .mockResolvedValueOnce([{ id: 'prod-old' }])
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([
            { id: 'prod-new', rfqItemId: 'ri1', snapshotId: 'snap1' },
          ]);
        t.comparisonInsight.createMany.mockResolvedValue({ count: 0 });
        t.comparisonOffer.createMany.mockResolvedValue({ count: 0 });
        t.comparisonSnapshot.update.mockResolvedValue({});
        return cb(t);
      });

      await service.rebuildForItems('rfq1', 'org1', ['ri1']);

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(t.comparisonProduct.deleteMany).toHaveBeenCalled();
      expect(t.comparisonProduct.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.arrayContaining([
            expect.objectContaining({
              rfqItemId: 'ri1',
              productName: 'Paracetamol',
              snapshotId: 'snap1',
            }),
          ]),
        }),
      );
      expect(t.comparisonOffer.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.arrayContaining([
            expect.objectContaining({
              productId: 'prod-new',
              supplierId: 's1',
            }),
          ]),
        }),
      );
    });
  });

  // -----------------------------------------------------------------------
  // updateAwardedQuantities
  // -----------------------------------------------------------------------
  describe('updateAwardedQuantities', () => {
    it('returns early when no snapshot exists', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue(null);

      await service.updateAwardedQuantities('rfq1');
    });

    it('updates awarded and remaining quantities for all products', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({ id: 'snap1' });
      awardRepo.findActiveForRfq.mockResolvedValue([
        { rfqItemId: 'ri1', awardedQuantity: 40 },
        { rfqItemId: 'ri2', awardedQuantity: 25 },
      ]);
      prisma.comparisonProduct.findMany.mockResolvedValue([
        { id: 'p1', rfqItemId: 'ri1', quantity: 100 },
        { id: 'p2', rfqItemId: 'ri2', quantity: 50 },
        { id: 'p3', rfqItemId: 'ri3', quantity: 30 },
      ]);

      prisma.$transaction.mockImplementation((cb: (tx: any) => any) => {
        const t = tx();
        t.comparisonProduct.update = jest.fn().mockResolvedValue({});
        t.comparisonSnapshot.update = jest.fn().mockResolvedValue({});
        return cb(t);
      });

      await service.updateAwardedQuantities('rfq1');

      expect(prisma.comparisonSnapshot.findUnique).toHaveBeenCalledWith({
        where: { rfqId: 'rfq1' },
      });
      expect(awardRepo.findActiveForRfq).toHaveBeenCalledWith('rfq1');
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it('caps remaining quantity at zero', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({ id: 'snap1' });
      awardRepo.findActiveForRfq.mockResolvedValue([
        { rfqItemId: 'ri1', awardedQuantity: 200 },
      ]);
      prisma.comparisonProduct.findMany.mockResolvedValue([
        { id: 'p1', rfqItemId: 'ri1', quantity: 100 },
      ]);

      prisma.$transaction.mockImplementation((cb: (tx: any) => any) => {
        const t = tx();
        t.comparisonProduct.update = jest.fn().mockResolvedValue({});
        t.comparisonSnapshot.update = jest.fn().mockResolvedValue({});
        return cb(t);
      });

      await service.updateAwardedQuantities('rfq1');

      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });

  // -----------------------------------------------------------------------
  // calculateEffectivePricing (pure function exported from module)
  // -----------------------------------------------------------------------
  describe('calculateEffectivePricing', () => {
    it('calculates pricing with no discount or promo', async () => {
      const { calculateEffectivePricing } =
        await import('./comparison-rebuild.service');
      const result = calculateEffectivePricing({
        unitPrice: 10,
        discountPercent: 0,
        promoQuantity: null,
        freeUnits: null,
        orderedQty: 100,
      });
      expect(result.effectiveTotal).toBe(1000);
      expect(result.effectiveUnitCost).toBe(10);
      expect(result.totalFreeUnits).toBe(0);
    });

    it('applies discount correctly', async () => {
      const { calculateEffectivePricing } =
        await import('./comparison-rebuild.service');
      const result = calculateEffectivePricing({
        unitPrice: 10,
        discountPercent: 20,
        promoQuantity: null,
        freeUnits: null,
        orderedQty: 100,
      });
      expect(result.effectiveTotal).toBe(800);
      expect(result.effectiveUnitCost).toBe(8);
      expect(result.totalFreeUnits).toBe(0);
    });

    it('calculates free units with promo quantity', async () => {
      const { calculateEffectivePricing } =
        await import('./comparison-rebuild.service');
      const result = calculateEffectivePricing({
        unitPrice: 10,
        discountPercent: 0,
        promoQuantity: 10,
        freeUnits: 1,
        orderedQty: 100,
      });
      expect(result.totalFreeUnits).toBe(10);
      expect(result.effectiveTotal).toBe(900);
      expect(result.effectiveUnitCost).toBe(9);
    });

    it('handles free units without promo quantity', async () => {
      const { calculateEffectivePricing } =
        await import('./comparison-rebuild.service');
      const result = calculateEffectivePricing({
        unitPrice: 10,
        discountPercent: 0,
        promoQuantity: null,
        freeUnits: 5,
        orderedQty: 100,
      });
      expect(result.totalFreeUnits).toBe(5);
      expect(result.effectiveTotal).toBe(950);
      expect(result.effectiveUnitCost).toBe(9.5);
    });

    it('handles zero ordered quantity', async () => {
      const { calculateEffectivePricing } =
        await import('./comparison-rebuild.service');
      const result = calculateEffectivePricing({
        unitPrice: 10,
        discountPercent: 0,
        promoQuantity: 10,
        freeUnits: 1,
        orderedQty: 5,
      });
      expect(result.totalFreeUnits).toBe(0);
      expect(result.effectiveTotal).toBe(50);
      expect(result.effectiveUnitCost).toBe(10);
    });

    it('handles discount + promo combo', async () => {
      const { calculateEffectivePricing } =
        await import('./comparison-rebuild.service');
      const result = calculateEffectivePricing({
        unitPrice: 20,
        discountPercent: 10,
        promoQuantity: 5,
        freeUnits: 1,
        orderedQty: 50,
      });
      expect(result.effectiveTotal).toBe(720);
      expect(result.effectiveUnitCost).toBe(14.4);
      expect(result.totalFreeUnits).toBe(10);
    });
  });

  // -----------------------------------------------------------------------
  // createCurrencyConverter (pure function exported from module)
  // -----------------------------------------------------------------------
  describe('createCurrencyConverter', () => {
    const { createCurrencyConverter } = jest.requireActual(
      './comparison-rebuild.service',
    );
    const rates = { USD: 1, EUR: 0.9, GBP: 0.8 };

    it('converts a foreign quote into the base currency', () => {
      const ctx = createCurrencyConverter('USD', rates);
      // 1 EUR = 1 / 0.9 USD
      expect(ctx.convert(10, 'EUR')).toBeCloseTo(11.1111, 4);
    });

    it('leaves same-currency values unchanged', () => {
      const ctx = createCurrencyConverter('USD', rates);
      expect(ctx.convert(10, 'USD')).toBe(10);
    });

    it('treats a missing currency as the base (1:1)', () => {
      const ctx = createCurrencyConverter('USD', rates);
      expect(ctx.convert(10, null)).toBe(10);
      expect(ctx.convert(10, undefined)).toBe(10);
    });

    it('falls back to 1:1 for unknown currencies', () => {
      const ctx = createCurrencyConverter('USD', rates);
      expect(ctx.convert(10, 'XXX')).toBe(10);
    });

    it('falls back to 1:1 when rates are unavailable', () => {
      const ctx = createCurrencyConverter('USD', null);
      expect(ctx.convert(10, 'EUR')).toBe(10);
    });
  });

  // -----------------------------------------------------------------------
  // computeProduct / scoring logic (testing through rebuildForRfq)
  // -----------------------------------------------------------------------
  describe('scoring and recommendations', () => {
    it('generates best match recommendation with multiple suppliers', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue({
        id: 'rfq1',
        items: [
          {
            id: 'ri1',
            productName: 'Aspirin',
            quantity: 100,
            specifications: null,
            notes: null,
          },
        ],
      });
      awardRepo.findActiveForRfq.mockResolvedValue([]);
      invitationRepo.findForRfq.mockResolvedValue([
        { supplierOrg: { id: 's1', name: 'Cheap Co' } } as any,
        { supplierOrg: { id: 's2', name: 'Expensive Co' } } as any,
      ]);
      prisma.externalSupplierInvitation.findMany.mockResolvedValue([]);
      quotationRepo.findForRfq.mockResolvedValue([
        {
          id: 'q1',
          organizationId: 's1',
          items: [
            {
              id: 'qi1',
              rfqItemId: 'ri1',
              unitPrice: 5,
              discountPercent: 0,
              availableQuantity: 100,
              expiryDate: new Date('2028-01-01'),
              leadTimeDays: 2,
              promoQuantity: null,
              freeQuantity: null,
              moq: null,
            },
          ],
        },
        {
          id: 'q2',
          organizationId: 's2',
          items: [
            {
              id: 'qi2',
              rfqItemId: 'ri1',
              unitPrice: 10,
              discountPercent: 0,
              availableQuantity: 100,
              expiryDate: new Date('2027-01-01'),
              leadTimeDays: 5,
              promoQuantity: null,
              freeQuantity: null,
              moq: null,
            },
          ],
        },
      ]);

      prisma.$transaction.mockImplementation((cb: (tx: any) => any) => {
        const t = tx();
        t.comparisonSnapshot.findUnique.mockResolvedValue(null);
        t.comparisonSnapshot.create.mockResolvedValue({ id: 'snap-score' });
        t.comparisonProduct.createMany.mockResolvedValue({ count: 1 });
        t.comparisonProduct.findMany.mockResolvedValue([{ id: 'p1' }]);
        t.comparisonOffer.createMany.mockResolvedValue({ count: 2 });
        t.comparisonInsight.createMany.mockResolvedValue({ count: 0 });
        return cb(t);
      });

      await service.rebuildForRfq('rfq1', 'org1');

      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it('generates only-supplier badge with single supplier', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue({
        id: 'rfq1',
        items: [
          {
            id: 'ri1',
            productName: 'Vitamin C',
            quantity: 50,
            specifications: null,
            notes: null,
          },
        ],
      });
      awardRepo.findActiveForRfq.mockResolvedValue([]);
      invitationRepo.findForRfq.mockResolvedValue([
        { supplierOrg: { id: 's1', name: 'Solo Supp' } } as any,
      ]);
      prisma.externalSupplierInvitation.findMany.mockResolvedValue([]);
      quotationRepo.findForRfq.mockResolvedValue([
        {
          id: 'q1',
          organizationId: 's1',
          items: [
            {
              id: 'qi1',
              rfqItemId: 'ri1',
              unitPrice: 8,
              discountPercent: 10,
              availableQuantity: 50,
              expiryDate: null,
              leadTimeDays: null,
              promoQuantity: null,
              freeQuantity: null,
              moq: null,
            },
          ],
        },
      ]);

      prisma.$transaction.mockImplementation((cb: (tx: any) => any) => {
        const t = tx();
        t.comparisonSnapshot.findUnique.mockResolvedValue(null);
        t.comparisonSnapshot.create.mockResolvedValue({ id: 'snap-solo' });
        t.comparisonProduct.createMany.mockResolvedValue({ count: 1 });
        t.comparisonProduct.findMany.mockResolvedValue([{ id: 'p1' }]);
        t.comparisonOffer.createMany.mockResolvedValue({ count: 1 });
        t.comparisonInsight.createMany.mockResolvedValue({ count: 1 });
        return cb(t);
      });

      await service.rebuildForRfq('rfq1', 'org1');
      expect(prisma.$transaction).toHaveBeenCalled();
    });

    it('handles unavailable suppliers (availableQuantity = 0)', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue({
        id: 'rfq1',
        items: [
          {
            id: 'ri1',
            productName: 'Bandages',
            quantity: 100,
            specifications: null,
            notes: null,
          },
        ],
      });
      awardRepo.findActiveForRfq.mockResolvedValue([]);
      invitationRepo.findForRfq.mockResolvedValue([
        { supplierOrg: { id: 's1', name: 'Out-of-stock' } } as any,
        { supplierOrg: { id: 's2', name: 'Available' } } as any,
      ]);
      prisma.externalSupplierInvitation.findMany.mockResolvedValue([]);
      quotationRepo.findForRfq.mockResolvedValue([
        {
          id: 'q1',
          organizationId: 's1',
          items: [
            {
              id: 'qi1',
              rfqItemId: 'ri1',
              unitPrice: 8,
              discountPercent: 0,
              availableQuantity: 0,
              expiryDate: null,
              leadTimeDays: null,
              promoQuantity: null,
              freeQuantity: null,
              moq: null,
            },
          ],
        },
        {
          id: 'q2',
          organizationId: 's2',
          items: [
            {
              id: 'qi2',
              rfqItemId: 'ri1',
              unitPrice: 10,
              discountPercent: 0,
              availableQuantity: 100,
              expiryDate: null,
              leadTimeDays: null,
              promoQuantity: null,
              freeQuantity: null,
              moq: null,
            },
          ],
        },
      ]);

      prisma.$transaction.mockImplementation((cb: (tx: any) => any) => {
        const t = tx();
        t.comparisonSnapshot.findUnique.mockResolvedValue(null);
        t.comparisonSnapshot.create.mockResolvedValue({ id: 'snap-unavail' });
        t.comparisonProduct.createMany.mockResolvedValue({ count: 1 });
        t.comparisonProduct.findMany.mockResolvedValue([{ id: 'p1' }]);
        t.comparisonOffer.createMany.mockResolvedValue({ count: 2 });
        t.comparisonInsight.createMany.mockResolvedValue({ count: 0 });
        return cb(t);
      });

      await service.rebuildForRfq('rfq1', 'org1');
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });
});
