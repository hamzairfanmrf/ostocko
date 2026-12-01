import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { AwardAllocationRepository } from './award-allocation.repository';

describe('AwardAllocationRepository', () => {
  let repo: AwardAllocationRepository;
  let prisma: {
    awardAllocation: {
      createMany: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      update: jest.Mock;
    };
    $queryRaw: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      awardAllocation: {
        createMany: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
      },
      $queryRaw: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AwardAllocationRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repo = module.get(AwardAllocationRepository);
  });

  describe('createMany', () => {
    it('bulk-inserts allocations', async () => {
      const rows = [
        {
          organizationId: 'org1',
          rfqId: 'rfq1',
          rfqItemId: 'ri1',
          quotationId: 'q1',
          quotationItemId: 'qi1',
          awardedById: 'u1',
          awardedQuantity: 10,
          awardedUnitPrice: 5,
        },
      ];
      await repo.createMany(rows);
      expect(prisma.awardAllocation.createMany).toHaveBeenCalledWith({
        data: rows,
      });
    });
  });

  describe('findByIdWithRfq', () => {
    it('returns null for soft-deleted records', async () => {
      prisma.awardAllocation.findUnique.mockResolvedValue({
        id: 'a1',
        deletedAt: new Date(),
      });
      await expect(repo.findByIdWithRfq('a1')).resolves.toBeNull();
    });

    it('returns allocation with RFQ', async () => {
      const alloc = { id: 'a1', deletedAt: null, rfq: {} };
      prisma.awardAllocation.findUnique.mockResolvedValue(alloc);
      await expect(repo.findByIdWithRfq('a1')).resolves.toEqual(alloc);
    });
  });

  describe('lockById', () => {
    it('acquires row-level lock', async () => {
      await repo.lockById('a1', prisma as any);
      expect(prisma.$queryRaw).toHaveBeenCalled();
    });
  });

  describe('recordOutcome', () => {
    it('persists outcome data', async () => {
      prisma.awardAllocation.update.mockResolvedValue({ id: 'a1' });
      const data = {
        deliveredQuantity: 10,
        expectedDeliveryDate: null,
        actualDeliveryDate: null,
        deliveredOnTime: true,
        outcomeStatus: 'DELIVERED' as any,
        outcomeNotes: 'Good',
        outcomeRecordedAt: new Date(),
      };
      await repo.recordOutcome('a1', data);
      expect(prisma.awardAllocation.update).toHaveBeenCalledWith({
        where: { id: 'a1' },
        data: expect.objectContaining({
          deliveredQuantity: 10,
          outcomeStatus: 'DELIVERED',
          outcomeNotes: 'Good',
        }),
        include: expect.any(Object),
      });
    });
  });

  describe('countNonTerminalForRfq', () => {
    it('counts allocations not in terminal state', async () => {
      prisma.awardAllocation.count.mockResolvedValue(3);
      await expect(repo.countNonTerminalForRfq('rfq1')).resolves.toBe(3);
    });
  });

  describe('findForRfq', () => {
    it('returns allocations for an RFQ', async () => {
      prisma.awardAllocation.findMany.mockResolvedValue([{ id: 'a1' }]);
      await expect(repo.findForRfq('rfq1')).resolves.toEqual([{ id: 'a1' }]);
    });
  });

  describe('findActiveForRfq', () => {
    it('returns lightweight active allocations', async () => {
      prisma.awardAllocation.findMany.mockResolvedValue([{ id: 'a1' }]);
      await expect(repo.findActiveForRfq('rfq1')).resolves.toEqual([
        { id: 'a1' },
      ]);
    });
  });

  describe('findSupplierAwardsPage', () => {
    it('returns paginated awards for supplier', async () => {
      prisma.awardAllocation.findMany.mockResolvedValue([{ id: 'a1' }]);
      prisma.awardAllocation.count.mockResolvedValue(1);
      const [rows, total] = await repo.findSupplierAwardsPage(
        's1',
        {},
        { orderBy: { awardedAt: 'desc' }, skip: 0, take: 10 },
      );
      expect(rows).toEqual([{ id: 'a1' }]);
      expect(total).toBe(1);
    });
  });
});
