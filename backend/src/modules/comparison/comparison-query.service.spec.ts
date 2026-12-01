import { Test, TestingModule } from '@nestjs/testing';
import { ComparisonQueryService } from './comparison-query.service';
import { ComparisonRebuildService } from './comparison-rebuild.service';
import { PrismaService } from '@/prisma/prisma.service';

describe('ComparisonQueryService', () => {
  let service: ComparisonQueryService;
  let prisma: {
    comparisonSnapshot: { findUnique: jest.Mock };
    comparisonProduct: { findMany: jest.Mock };
    comparisonInsight: { findMany: jest.Mock };
    rfq: { findFirst: jest.Mock };
  };
  let rebuildService: {
    rebuildForRfq: jest.Mock;
    isSnapshotCurrencyStale: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      comparisonSnapshot: { findUnique: jest.fn() },
      comparisonProduct: { findMany: jest.fn() },
      comparisonInsight: { findMany: jest.fn() },
      rfq: {
        findFirst: jest.fn().mockResolvedValue({ requiredDeliveryDate: null }),
      },
    };
    rebuildService = {
      rebuildForRfq: jest.fn().mockResolvedValue(undefined),
      isSnapshotCurrencyStale: jest
        .fn()
        .mockImplementation(async (rfqId: string) => {
          const snap = await prisma.comparisonSnapshot.findUnique({
            where: { rfqId },
          });
          return !snap;
        }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ComparisonQueryService,
        { provide: PrismaService, useValue: prisma },
        { provide: ComparisonRebuildService, useValue: rebuildService },
      ],
    }).compile();

    service = module.get(ComparisonQueryService);
  });

  describe('getComparison', () => {
    const snap = {
      id: 'snap1',
      organizationId: 'org1',
      totalProducts: 5,
      totalSuppliers: 2,
    };

    it('rejects an RFQ owned by another organization (no cross-tenant reads)', async () => {
      prisma.rfq.findFirst.mockResolvedValue(null);
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        ...snap,
        organizationId: 'victim-org',
      });
      await expect(
        service.getComparison('rfq1', 'attacker-org'),
      ).rejects.toThrow('RFQ not found');
      expect(prisma.comparisonProduct.findMany).not.toHaveBeenCalled();
    });

    it('never serves a snapshot built for a different organization', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        ...snap,
        organizationId: 'someone-else',
      });
      const result = await service.getComparison('rfq1', 'org1');
      expect(result.products).toEqual([]);
      expect(prisma.comparisonProduct.findMany).not.toHaveBeenCalled();
    });

    it('returns empty data when no snapshot exists and rebuild returns null', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue(null);
      rebuildService.rebuildForRfq.mockResolvedValue(undefined);
      prisma.comparisonSnapshot.findUnique.mockResolvedValue(null);

      const result = await service.getComparison('rfq1', 'org1');

      expect(result.products).toEqual([]);
      expect(result.insights).toEqual([]);
      expect(result.meta).toEqual({
        totalProducts: 0,
        totalSuppliers: 0,
        bestPriceCount: 0,
        bestAvailabilityCount: 0,
        bestExpiryCount: 0,
        bestDiscountCount: 0,
        bestFreeQtyCount: 0,
      });
      expect(result.recommendedSuppliers).toEqual([]);
    });

    it('returns products and insights from existing snapshot', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue(snap);
      prisma.comparisonProduct.findMany.mockResolvedValue([
        {
          id: 'p1',
          rfqItemId: 'ri1',
          productName: 'Paracetamol',
          quantity: 100,
          awardedQuantity: 30,
          remainingQuantity: 70,
          specifications: '500mg',
          recommendationSupplierId: 's1',
          recommendationBadge: 'Best Match',
          recommendationReason: 'best price',
          offers: [
            {
              supplierId: 's1',
              supplierName: 'Supplier A',
              isExternal: false,
              quotationId: 'q1',
              quotationItemId: 'qi1',
              unitPrice: 10,
              discountPercent: 0,
              promoQuantity: null,
              freeUnits: null,
              effectiveUnitCost: 10,
              effectiveTotal: 1000,
              availableQuantity: 100,
              expiryDate: new Date('2027-06-01'),
              leadTimeDays: 3,
              moq: null,
              scorePrice: 1,
              scoreAvailability: 1,
              scoreExpiry: 0.5,
              scoreDiscount: 0,
              scoreFreeQty: 0,
              scoreMoq: 1,
            },
          ],
        },
      ]);
      prisma.comparisonInsight.findMany.mockResolvedValue([
        {
          type: 'price',
          supplierId: 's1',
          supplierName: 'Supplier A',
          metric: '$10.00 avg/unit',
          reason: 'Lowest average cost',
        },
      ]);

      const result = await service.getComparison('rfq1', 'org1');

      expect(result.meta).toEqual({
        totalProducts: 5,
        totalSuppliers: 2,
        bestPriceCount: 1,
        bestAvailabilityCount: 1,
        bestExpiryCount: 1,
        bestDiscountCount: 0,
        bestFreeQtyCount: 0,
      });
      expect(result.products).toHaveLength(1);
      expect(result.products[0].productName).toBe('Paracetamol');
      expect(result.products[0].recommendation).toMatchObject({
        supplierId: 's1',
        badge: 'Only supplier',
      });
      expect(result.products[0].recommendation?.reasonCodes).toContain(
        'ONLY_SUPPLIER',
      );
      expect(result.products[0].suppliers).toHaveLength(1);
      expect(result.products[0].suppliers[0].winners).toEqual([
        'price',
        'availability',
        'expiry',
        'moq',
      ]);
      expect(result.insights).toHaveLength(1);
      expect(result.insights[0].type).toBe('price');
      expect(result.recommendedSuppliers).toEqual([
        {
          supplierId: 's1',
          supplierName: 'Supplier A',
          productCount: 1,
          totalTags: 4,
          products: [{ rfqItemId: 'ri1', productName: 'Paracetamol' }],
        },
      ]);
    });

    it('handles product with no recommendation', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue(snap);
      prisma.comparisonProduct.findMany.mockResolvedValue([
        {
          id: 'p2',
          rfqItemId: 'ri2',
          productName: 'Ibuprofen',
          quantity: 50,
          awardedQuantity: 0,
          remainingQuantity: 50,
          specifications: null,
          recommendationSupplierId: null,
          recommendationBadge: null,
          recommendationReason: null,
          offers: [],
        },
      ]);
      prisma.comparisonInsight.findMany.mockResolvedValue([]);

      const result = await service.getComparison('rfq1', 'org1');

      expect(result.products[0].recommendation).toBeNull();
      expect(result.products[0].suppliers).toEqual([]);
    });

    it('applies pagination when all=false', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue(snap);
      prisma.comparisonProduct.findMany.mockResolvedValue([]);
      prisma.comparisonInsight.findMany.mockResolvedValue([]);

      await service.getComparison('rfq1', 'org1', 10, 20, false);

      expect(prisma.comparisonProduct.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 10, take: 20 }),
      );
    });

    it('rebuilds and re-reads when snapshot is corrupted (no products but totalProducts > 0)', async () => {
      prisma.comparisonSnapshot.findUnique
        .mockResolvedValueOnce(snap)
        .mockResolvedValueOnce(snap);
      prisma.comparisonProduct.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            id: 'p1',
            rfqItemId: 'ri1',
            productName: 'Paracetamol',
            quantity: 100,
            awardedQuantity: 30,
            remainingQuantity: 70,
            specifications: null,
            recommendationSupplierId: 's1',
            recommendationBadge: 'Best Match',
            recommendationReason: 'best price',
            offers: [],
          },
        ]);
      prisma.comparisonInsight.findMany.mockResolvedValue([]);

      const result = await service.getComparison('rfq1', 'org1');

      expect(rebuildService.rebuildForRfq).toHaveBeenCalledWith('rfq1', 'org1');
      expect(result.products).toHaveLength(1);
      expect(result.products[0].productName).toBe('Paracetamol');
    });

    it('does not rebuild when snapshot has zero products AND zero totalProducts', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        id: 'snap-empty',
        organizationId: 'org1',
        totalProducts: 0,
        totalSuppliers: 0,
      });
      prisma.comparisonProduct.findMany.mockResolvedValue([]);
      prisma.comparisonInsight.findMany.mockResolvedValue([]);

      await service.getComparison('rfq1', 'org1');

      expect(rebuildService.rebuildForRfq).not.toHaveBeenCalled();
    });

    it('skips pagination when all=true', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue(snap);
      prisma.comparisonProduct.findMany.mockResolvedValue([]);
      prisma.comparisonInsight.findMany.mockResolvedValue([]);

      await service.getComparison('rfq1', 'org1', 0, 100, true);

      expect(prisma.comparisonProduct.findMany).toHaveBeenCalledWith(
        expect.not.objectContaining({ skip: expect.anything() }),
      );
    });

    it('rebuilds on the read path when the snapshot was built under a stale currency', async () => {
      rebuildService.isSnapshotCurrencyStale.mockResolvedValue(true);
      prisma.comparisonSnapshot.findUnique.mockResolvedValue(snap);
      prisma.comparisonProduct.findMany.mockResolvedValue([]);
      prisma.comparisonInsight.findMany.mockResolvedValue([]);

      await service.getComparison('rfq1', 'org1');

      expect(rebuildService.rebuildForRfq).toHaveBeenCalledWith('rfq1', 'org1');
    });

    it('does not rebuild when the snapshot currency is fresh', async () => {
      rebuildService.isSnapshotCurrencyStale.mockResolvedValue(false);
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        id: 'snap-empty',
        organizationId: 'org1',
        totalProducts: 0,
        totalSuppliers: 0,
      });
      prisma.comparisonProduct.findMany.mockResolvedValue([]);
      prisma.comparisonInsight.findMany.mockResolvedValue([]);

      await service.getComparison('rfq1', 'org1');

      expect(rebuildService.rebuildForRfq).not.toHaveBeenCalled();
    });

    it('awards a tag to every tied supplier and recommends the first on identical quotes', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        id: 'snap1',
        organizationId: 'org1',
        totalProducts: 1,
        totalSuppliers: 2,
        currency: 'CAD',
      });
      const offer = (sid: string, name: string) => ({
        supplierId: sid,
        supplierName: name,
        isExternal: false,
        quotationId: 'q',
        quotationItemId: 'qi',
        unitPrice: 2.75,
        discountPercent: 4,
        promoQuantity: null,
        freeUnits: null,
        effectiveUnitCost: 2.64,
        effectiveTotal: 1320,
        availableQuantity: 500,
        expiryDate: new Date('2028-03-15T00:00:00.000Z'),
        leadTimeDays: 3,
        moq: null,
        scorePrice: 1,
        scoreAvailability: 1,
        scoreExpiry: 1,
        scoreDiscount: 0.04,
        scoreFreeQty: 0,
        scoreMoq: 1,
      });
      prisma.comparisonProduct.findMany.mockResolvedValue([
        {
          id: 'p1',
          rfqItemId: 'ri1',
          productName: 'Paracetamol IV',
          quantity: 500,
          awardedQuantity: 0,
          remainingQuantity: 500,
          specifications: null,
          recommendationSupplierId: null,
          recommendationBadge: null,
          recommendationReason: null,
          offers: [offer('s1', 'MedSupply'), offer('s2', 'PharmaDist')],
        },
      ]);
      prisma.comparisonInsight.findMany.mockResolvedValue([]);

      const result = await service.getComparison('rfq1', 'org1');

      const [s1, s2] = result.products[0].suppliers;
      expect(s1.winners).toEqual([
        'price',
        'availability',
        'expiry',
        'discount',
        'moq',
      ]);
      expect(s2.winners).toEqual([
        'price',
        'availability',
        'expiry',
        'discount',
        'moq',
      ]);
      expect(result.meta.bestPriceCount).toBe(1);
      expect(result.products[0].recommendation).toMatchObject({
        supplierId: 's1',
        badge: 'Best Match',
      });
      expect(result.products[0].recommendation?.reasonCodes).toEqual(
        expect.arrayContaining(['LOWEST_PRICE', 'FULL_STOCK']),
      );
      expect(result.recommendedSuppliers).toHaveLength(1);
      expect(result.recommendedSuppliers[0].supplierId).toBe('s1');
    });

    it('treats same expiry day — even at different times — as a tie', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        id: 'snap1',
        organizationId: 'org1',
        totalProducts: 1,
        totalSuppliers: 2,
        currency: 'CAD',
      });
      const offer = (sid: string, name: string, expiry: Date) => ({
        supplierId: sid,
        supplierName: name,
        isExternal: false,
        quotationId: 'q',
        quotationItemId: 'qi',
        unitPrice: 2.75,
        discountPercent: 4,
        promoQuantity: null,
        freeUnits: null,
        effectiveUnitCost: 2.64,
        effectiveTotal: 1320,
        availableQuantity: 500,
        expiryDate: expiry,
        leadTimeDays: 3,
        moq: null,
        scorePrice: 1,
        scoreAvailability: 1,
        scoreExpiry: 1,
        scoreDiscount: 0.04,
        scoreFreeQty: 0,
        scoreMoq: 1,
      });
      prisma.comparisonProduct.findMany.mockResolvedValue([
        {
          id: 'p1',
          rfqItemId: 'ri1',
          productName: 'Paracetamol IV',
          quantity: 500,
          awardedQuantity: 0,
          remainingQuantity: 500,
          specifications: null,
          recommendationSupplierId: null,
          recommendationBadge: null,
          recommendationReason: null,
          offers: [
            offer('s1', 'MedSupply', new Date('2028-03-15T02:29:37.733Z')),
            offer('s2', 'PharmaDist', new Date('2028-03-15T02:29:37.739Z')),
          ],
        },
      ]);
      prisma.comparisonInsight.findMany.mockResolvedValue([]);

      const result = await service.getComparison('rfq1', 'org1');

      const [s1, s2] = result.products[0].suppliers;
      expect(s1.winners).toContain('expiry');
      expect(s2.winners).toContain('expiry');
      expect(result.meta.bestExpiryCount).toBe(1);
    });

    it('returns no recommendation when the item is fully awarded', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        id: 'snap1',
        organizationId: 'org1',
        totalProducts: 1,
        totalSuppliers: 2,
        currency: 'CAD',
      });
      const offer = (sid: string, name: string) => ({
        supplierId: sid,
        supplierName: name,
        isExternal: false,
        quotationId: 'q',
        quotationItemId: 'qi',
        unitPrice: 2.75,
        discountPercent: 4,
        promoQuantity: null,
        freeUnits: null,
        effectiveUnitCost: 2.64,
        effectiveTotal: 1320,
        availableQuantity: 500,
        expiryDate: new Date('2028-03-15T00:00:00.000Z'),
        leadTimeDays: 3,
        moq: null,
        scorePrice: 1,
        scoreAvailability: 1,
        scoreExpiry: 1,
        scoreDiscount: 0.04,
        scoreFreeQty: 0,
        scoreMoq: 1,
      });
      prisma.comparisonProduct.findMany.mockResolvedValue([
        {
          id: 'p1',
          rfqItemId: 'ri1',
          productName: 'Sterile Gauze',
          quantity: 3000,
          awardedQuantity: 3000,
          remainingQuantity: 0,
          specifications: null,
          recommendationSupplierId: null,
          recommendationBadge: null,
          recommendationReason: null,
          offers: [offer('s1', 'MedSupply'), offer('s2', 'PharmaDist')],
        },
      ]);
      prisma.comparisonInsight.findMany.mockResolvedValue([]);

      const result = await service.getComparison('rfq1', 'org1');

      expect(result.products[0].recommendation).toBeNull();
      expect(result.products[0].suppliers[0].winners).toContain('price');
      expect(result.recommendedSuppliers).toEqual([]);
    });

    it('only keeps tags for the selected priorities', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        id: 'snap1',
        organizationId: 'org1',
        totalProducts: 1,
        totalSuppliers: 2,
        currency: 'CAD',
      });
      const offer = (
        sid: string,
        name: string,
        price: number,
        expiry: Date,
      ) => ({
        supplierId: sid,
        supplierName: name,
        isExternal: false,
        quotationId: 'q',
        quotationItemId: 'qi',
        unitPrice: price,
        discountPercent: 0,
        promoQuantity: null,
        freeUnits: null,
        effectiveUnitCost: price,
        effectiveTotal: price * 100,
        availableQuantity: 100,
        expiryDate: expiry,
        leadTimeDays: 1,
        moq: 10,
        scorePrice: 1,
        scoreAvailability: 1,
        scoreExpiry: 0.5,
        scoreDiscount: 0,
        scoreFreeQty: 0,
        scoreMoq: 1,
      });
      prisma.comparisonProduct.findMany.mockResolvedValue([
        {
          id: 'p1',
          rfqItemId: 'ri1',
          productName: 'Ibuprofen',
          quantity: 100,
          awardedQuantity: 0,
          remainingQuantity: 100,
          specifications: null,
          recommendationSupplierId: null,
          recommendationBadge: null,
          recommendationReason: null,
          offers: [
            offer('s1', 'Supplier A', 1.5, new Date('2027-01-01')),
            offer('s2', 'Supplier B', 1.8, new Date('2029-01-01')),
          ],
        },
      ]);
      prisma.comparisonInsight.findMany.mockResolvedValue([]);

      const result = await service.getComparison(
        'rfq1',
        'org1',
        0,
        100,
        false,
        ['price'],
      );

      const [s1, s2] = result.products[0].suppliers;
      // expiry belongs to s2 but is filtered out — only price tags survive
      expect(s1.winners).toEqual(['price']);
      expect(s2.winners).toEqual([]);
      expect(result.products[0].recommendation).toMatchObject({
        supplierId: 's1',
        badge: 'Best Match',
      });
      expect(result.products[0].recommendation?.reasonCodes).toContain(
        'LOWEST_PRICE',
      );
    });

    it('never tags or recommends an already-expired offer', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        id: 'snap1',
        organizationId: 'org1',
        totalProducts: 1,
        totalSuppliers: 3,
        currency: 'CAD',
      });
      const offer = (sid: string, price: number, expiry: Date | null) => ({
        supplierId: sid,
        supplierName: sid,
        isExternal: false,
        quotationId: 'q',
        quotationItemId: 'qi',
        unitPrice: price,
        discountPercent: 0,
        promoQuantity: null,
        freeUnits: null,
        effectiveUnitCost: price,
        effectiveTotal: price * 100,
        availableQuantity: 100,
        expiryDate: expiry,
        leadTimeDays: 3,
        moq: null,
      });
      prisma.comparisonProduct.findMany.mockResolvedValue([
        {
          id: 'p1',
          rfqItemId: 'ri1',
          productName: 'Paracetamol',
          quantity: 100,
          awardedQuantity: 0,
          remainingQuantity: 100,
          specifications: null,
          recommendationSupplierId: null,
          recommendationBadge: null,
          recommendationReason: null,
          offers: [
            offer('s1-expired', 1.0, new Date('2010-01-01')),
            offer('s2-valid', 2.0, new Date('2028-01-01')),
            offer('s3-valid', 2.5, new Date('2029-01-01')),
          ],
        },
      ]);
      prisma.comparisonInsight.findMany.mockResolvedValue([]);

      const result = await service.getComparison('rfq1', 'org1');

      // The cheapest offer (s1-expired, price 1.0) is already expired: it gets
      // no tags and never wins the price tag or the recommendation.
      const byId = new Map(
        result.products[0].suppliers.map((s) => [s.supplierId, s.winners]),
      );
      expect(byId.get('s1-expired')).toEqual([]);
      expect(byId.get('s2-valid')).toEqual(['price', 'availability', 'moq']);
      expect(byId.get('s3-valid')).toEqual(['availability', 'expiry', 'moq']);
      expect(result.products[0].recommendation).toMatchObject({
        supplierId: 's2-valid',
        badge: 'Best Match',
      });
      expect(result.products[0].recommendation?.reasonCodes).toContain(
        'LOWEST_PRICE',
      );
    });

    it('picks the lowest supplierId deterministically on identical offers', async () => {
      prisma.comparisonSnapshot.findUnique.mockResolvedValue({
        id: 'snap1',
        organizationId: 'org1',
        totalProducts: 1,
        totalSuppliers: 2,
        currency: 'CAD',
      });
      const offer = (sid: string, name: string) => ({
        supplierId: sid,
        supplierName: name,
        isExternal: false,
        quotationId: 'q',
        quotationItemId: 'qi',
        unitPrice: 3,
        discountPercent: 0,
        promoQuantity: null,
        freeUnits: null,
        effectiveUnitCost: 3,
        effectiveTotal: 300,
        availableQuantity: 100,
        expiryDate: new Date('2028-01-01'),
        leadTimeDays: 1,
        moq: null,
      });
      prisma.comparisonProduct.findMany.mockResolvedValue([
        {
          id: 'p1',
          rfqItemId: 'ri1',
          productName: 'Sterile Gauze',
          quantity: 100,
          awardedQuantity: 0,
          remainingQuantity: 100,
          specifications: null,
          recommendationSupplierId: null,
          recommendationBadge: null,
          recommendationReason: null,
          offers: [offer('s2', 'PharmaDist'), offer('s1', 'MedSupply')],
        },
      ]);
      prisma.comparisonInsight.findMany.mockResolvedValue([]);

      const result = await service.getComparison('rfq1', 'org1');

      expect(result.products[0].recommendation?.supplierId).toBe('s1');
      const byId = new Map(
        result.products[0].suppliers.map((s) => [s.supplierId, s.winners]),
      );
      expect(byId.get('s1')).toEqual(byId.get('s2'));
    });
  });
});
