import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { AwardReadService } from './award-read.service';
import { AwardAllocationRepository, RfqRepository } from '@/repositories';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';

const pharmacyUser = {
  id: 'u-pharma',
  organizationId: 'org-pharma',
  organization: { type: 'PHARMACY' },
} as unknown as AuthenticatedUser;

const supplierUser = {
  id: 'u-supplier',
  organizationId: 'org-supplier',
  organization: { type: 'SUPPLIER' },
} as unknown as AuthenticatedUser;

const rfqWith2Items = {
  id: 'rfq1',
  status: 'CLOSED',
  items: [
    { id: 'ri1', productName: 'Product A', quantity: 100 },
    { id: 'ri2', productName: 'Product B', quantity: 50 },
  ],
};

function makeAlloc(overrides: Record<string, unknown>) {
  return {
    id: 'a1',
    rfqItemId: 'ri1',
    supplierOrgId: 'org-s1',
    supplierOrg: { name: 'Supplier One' },
    awardedQuantity: 100,
    deliveredQuantity: null,
    outcomeStatus: 'PENDING_DELIVERY',
    deliveredOnTime: null,
    ...overrides,
  };
}

describe('AwardReadService', () => {
  let service: AwardReadService;
  let awardRepo: {
    findForRfq: jest.Mock;
    findSupplierAwardsPage: jest.Mock;
  };
  let rfqRepo: { findByIdInOrg: jest.Mock };

  beforeEach(async () => {
    awardRepo = {
      findForRfq: jest.fn(),
      findSupplierAwardsPage: jest.fn(),
    };
    rfqRepo = { findByIdInOrg: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AwardReadService,
        { provide: AwardAllocationRepository, useValue: awardRepo },
        { provide: RfqRepository, useValue: rfqRepo },
      ],
    }).compile();

    service = module.get(AwardReadService);
  });

  describe('listOwn', () => {
    it('returns a paginated page of supplier-received awards', async () => {
      awardRepo.findSupplierAwardsPage.mockResolvedValue([[{ id: 'a1' }], 1]);

      const result = (await service.listOwn(supplierUser, {})) as {
        data: unknown[];
      };

      expect(result.data).toEqual([{ id: 'a1' }]);
    });

    it('forbids pharmacy users', async () => {
      await expect(service.listOwn(pharmacyUser, {})).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('procurementSummary', () => {
    it('1. No allocations → rfqOutcomeState=NO_AWARDS, all items UNAWARDED', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(rfqWith2Items);
      awardRepo.findForRfq.mockResolvedValue([]);

      const result = await service.procurementSummary(pharmacyUser, 'rfq1');

      expect(result.rfqOutcomeState).toBe('NO_AWARDS');
      expect(result.items[0].awardState).toBe('UNAWARDED');
      expect(result.items[0].remainingToAward).toBe(100);
      expect(result.items[1].awardState).toBe('UNAWARDED');
    });

    it('2. Partially awarded item → awardState=PARTIALLY_AWARDED, remainingToAward correct', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(rfqWith2Items);
      awardRepo.findForRfq.mockResolvedValue([
        makeAlloc({ rfqItemId: 'ri1', awardedQuantity: 60 }),
      ]);

      const result = await service.procurementSummary(pharmacyUser, 'rfq1');

      expect(result.items[0].awardState).toBe('PARTIALLY_AWARDED');
      expect(result.items[0].remainingToAward).toBe(40);
      expect(result.rfqOutcomeState).toBe('PENDING');
    });

    it('3. Fully awarded, no delivery → awardState=FULLY_AWARDED, outcomeState=PENDING', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(rfqWith2Items);
      awardRepo.findForRfq.mockResolvedValue([
        makeAlloc({ rfqItemId: 'ri1', awardedQuantity: 100 }),
      ]);

      const result = await service.procurementSummary(pharmacyUser, 'rfq1');

      expect(result.items[0].awardState).toBe('FULLY_AWARDED');
      expect(result.items[0].outcomeState).toBe('PENDING');
    });

    it('4. Partial delivery on one allocation → outcomeState=PARTIALLY_DELIVERED', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(rfqWith2Items);
      awardRepo.findForRfq.mockResolvedValue([
        makeAlloc({
          rfqItemId: 'ri1',
          awardedQuantity: 100,
          deliveredQuantity: 40,
          outcomeStatus: 'PARTIALLY_DELIVERED',
        }),
      ]);

      const result = await service.procurementSummary(pharmacyUser, 'rfq1');

      expect(result.items[0].outcomeState).toBe('PARTIALLY_DELIVERED');
      expect(result.items[0].deliveredQuantity).toBe(40);
      expect(result.rfqOutcomeState).toBe('PARTIALLY_DELIVERED');
    });

    it('5. All allocations terminal + full delivery → rfqOutcomeState=DELIVERED, shortfall=0', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(rfqWith2Items);
      awardRepo.findForRfq.mockResolvedValue([
        makeAlloc({
          rfqItemId: 'ri1',
          awardedQuantity: 100,
          deliveredQuantity: 100,
          outcomeStatus: 'DELIVERED',
        }),
        makeAlloc({
          id: 'a2',
          rfqItemId: 'ri2',
          awardedQuantity: 50,
          deliveredQuantity: 50,
          outcomeStatus: 'DELIVERED',
        }),
      ]);

      const result = await service.procurementSummary(pharmacyUser, 'rfq1');

      expect(result.rfqOutcomeState).toBe('DELIVERED');
      expect(result.items[0].shortfall).toBe(0);
      expect(result.items[0].outcomeState).toBe('DELIVERED');
    });

    it('6. Over-awarded item → awardedQuantity > requestedQuantity, shortfall calculated correctly', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(rfqWith2Items);
      // 120 awarded against a 100-unit request; only 90 delivered.
      awardRepo.findForRfq.mockResolvedValue([
        makeAlloc({
          rfqItemId: 'ri1',
          awardedQuantity: 120,
          deliveredQuantity: 90,
          outcomeStatus: 'DELIVERED',
        }),
      ]);

      const result = await service.procurementSummary(pharmacyUser, 'rfq1');

      expect(result.items[0].awardedQuantity).toBe(120);
      expect(result.items[0].remainingToAward).toBe(0); // max(0, 100-120)
      expect(result.items[0].shortfall).toBe(30); // 120 - 90
    });

    it('7. Mixed suppliers — one DELIVERED, one PENDING → rfqOutcomeState=PARTIALLY_DELIVERED', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(rfqWith2Items);
      awardRepo.findForRfq.mockResolvedValue([
        makeAlloc({
          id: 'a1',
          rfqItemId: 'ri1',
          awardedQuantity: 60,
          deliveredQuantity: 60,
          outcomeStatus: 'DELIVERED',
        }),
        makeAlloc({
          id: 'a2',
          rfqItemId: 'ri1',
          supplierOrgId: 'org-s2',
          awardedQuantity: 40,
          deliveredQuantity: null,
          outcomeStatus: 'PENDING_DELIVERY',
        }),
      ]);

      const result = await service.procurementSummary(pharmacyUser, 'rfq1');

      // Not all allocations are terminal, so overall is PARTIALLY_DELIVERED.
      expect(result.rfqOutcomeState).toBe('PARTIALLY_DELIVERED');
      // Per-item: one has delivery, one doesn't → PARTIALLY_DELIVERED.
      expect(result.items[0].outcomeState).toBe('PARTIALLY_DELIVERED');
    });
  });
});
