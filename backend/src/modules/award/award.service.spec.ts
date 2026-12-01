import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AwardService } from './award.service';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationService } from '@/modules/notification/notification.service';
import { ComparisonRebuildService } from '@/modules/comparison/comparison-rebuild.service';
import { ActivityService } from '@/modules/activity/activity.service';
import {
  AwardAllocationRepository,
  RfqRepository,
  QuotationRepository,
  AuditLogRepository,
  PurchaseOrderRepository,
} from '@/repositories';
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

// One SENT RFQ with a single 100-unit item.
const sentRfq = {
  id: 'rfq1',
  status: 'SENT',
  items: [{ id: 'ri1', quantity: 100 }],
};

// A live, latest (v2) quotation line for ri1 at 10/unit, fully available.
const quotationItem = {
  id: 'qi1',
  rfqItemId: 'ri1',
  unitPrice: 10,
  availableQuantity: 100,
  quotation: {
    id: 'q1',
    rfqId: 'rfq1',
    organizationId: 'org-supplier',
    version: 2,
    status: 'SUBMITTED',
    deletedAt: null,
  },
};

describe('AwardService', () => {
  let service: AwardService;
  let prisma: { $transaction: jest.Mock };
  let awardRepo: {
    createMany: jest.Mock;
    findForRfq: jest.Mock;
    findActiveForRfq: jest.Mock;
    findSupplierAwardsPage: jest.Mock;
    findByIdWithRfq: jest.Mock;
    recordOutcome: jest.Mock;
    countNonTerminalForRfq: jest.Mock;
    lockById: jest.Mock;
  };
  let rfqRepo: {
    findByIdInOrg: jest.Mock;
    setStatus: jest.Mock;
    lockById: jest.Mock;
  };
  let quotationRepo: {
    findItemsByIds: jest.Mock;
    latestVersionForSupplier: jest.Mock;
    setStatus: jest.Mock;
  };
  let auditRepo: { record: jest.Mock };
  let poRepo: {
    generatePoNumber: jest.Mock;
    createWithItems: jest.Mock;
    listAll: jest.Mock;
    listForRfq: jest.Mock;
    findById: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn((cb: (tx: unknown) => unknown) => cb({})),
    };
    awardRepo = {
      createMany: jest.fn(),
      findForRfq: jest.fn(),
      findActiveForRfq: jest.fn(),
      findSupplierAwardsPage: jest.fn(),
      findByIdWithRfq: jest.fn(),
      recordOutcome: jest.fn(),
      countNonTerminalForRfq: jest.fn(),
      lockById: jest.fn().mockResolvedValue(undefined),
    };
    rfqRepo = {
      findByIdInOrg: jest.fn(),
      setStatus: jest.fn(),
      lockById: jest.fn().mockResolvedValue(undefined),
    };
    quotationRepo = {
      findItemsByIds: jest.fn(),
      latestVersionForSupplier: jest.fn(),
      setStatus: jest.fn(),
    };
    auditRepo = { record: jest.fn() };
    poRepo = {
      generatePoNumber: jest.fn().mockResolvedValue('PO-2026-00001'),
      createWithItems: jest
        .fn()
        .mockResolvedValue({ id: 'po1', poNumber: 'PO-2026-00001' }),
      listAll: jest.fn(),
      listForRfq: jest.fn(),
      findById: jest.fn(),
    };

    const notifications = {
      notifySupplierAwarded: jest.fn().mockResolvedValue(undefined),
    };

    const comparisonRebuild = {
      updateAwardedQuantities: jest.fn().mockResolvedValue(undefined),
      rebuildForRfq: jest.fn().mockResolvedValue(undefined),
      rebuildForItems: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AwardService,
        { provide: PrismaService, useValue: prisma },
        { provide: AwardAllocationRepository, useValue: awardRepo },
        { provide: RfqRepository, useValue: rfqRepo },
        { provide: QuotationRepository, useValue: quotationRepo },
        { provide: AuditLogRepository, useValue: auditRepo },
        { provide: PurchaseOrderRepository, useValue: poRepo },
        {
          provide: NotificationService,
          useValue: notifications,
        },
        {
          provide: ComparisonRebuildService,
          useValue: comparisonRebuild,
        },
        {
          provide: ActivityService,
          useValue: { record: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    service = module.get(AwardService);
  });

  describe('award', () => {
    it('happy path creates a single allocation, accepts the quotation, and moves SENT RFQ to IN_REVIEW', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(sentRfq);
      quotationRepo.findItemsByIds.mockResolvedValue([quotationItem]);
      quotationRepo.latestVersionForSupplier.mockResolvedValue(2);
      awardRepo.findActiveForRfq.mockResolvedValue([]);
      awardRepo.findForRfq.mockResolvedValue([{ id: 'a1' }]);

      const result = await service.award(pharmacyUser, 'rfq1', {
        allocations: [{ quotationItemId: 'qi1', awardedQuantity: 50 }],
      });

      expect(awardRepo.createMany).toHaveBeenCalled();
      expect(quotationRepo.setStatus).toHaveBeenCalledWith(
        'q1',
        'APPROVED',
        expect.objectContaining({ approvedAt: expect.any(Date) }),
        expect.anything(),
      );
      expect(rfqRepo.setStatus).toHaveBeenCalledWith(
        'rfq1',
        'IN_REVIEW',
        {},
        expect.anything(),
      );
      expect(result).toEqual([{ id: 'a1' }]);
    });

    it('rejects when awarded quantity exceeds the supplier available quantity', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(sentRfq);
      quotationRepo.findItemsByIds.mockResolvedValue([quotationItem]);
      quotationRepo.latestVersionForSupplier.mockResolvedValue(2);
      awardRepo.findActiveForRfq.mockResolvedValue([]);

      await expect(
        service.award(pharmacyUser, 'rfq1', {
          allocations: [{ quotationItemId: 'qi1', awardedQuantity: 200 }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(awardRepo.createMany).not.toHaveBeenCalled();
    });

    it('rejects over-allocation without an over-award reason', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(sentRfq);
      quotationRepo.findItemsByIds.mockResolvedValue([quotationItem]);
      quotationRepo.latestVersionForSupplier.mockResolvedValue(2);
      // A different supplier already holds 60 units on ri1.
      awardRepo.findActiveForRfq.mockResolvedValue([
        {
          id: 'x',
          rfqItemId: 'ri1',
          supplierOrgId: 'other-supplier',
          awardedQuantity: 60,
        },
      ]);

      await expect(
        service.award(pharmacyUser, 'rfq1', {
          allocations: [{ quotationItemId: 'qi1', awardedQuantity: 100 }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(awardRepo.createMany).not.toHaveBeenCalled();
    });

    it('allows re-awarding the same supplier for the same item (incremental award)', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(sentRfq);
      quotationRepo.findItemsByIds.mockResolvedValue([quotationItem]);
      quotationRepo.latestVersionForSupplier.mockResolvedValue(2);
      // Supplier already has an active allocation of 30 units on ri1.
      awardRepo.findActiveForRfq.mockResolvedValue([
        {
          id: 'x',
          rfqItemId: 'ri1',
          supplierOrgId: 'org-supplier',
          awardedQuantity: 30,
        },
      ]);
      awardRepo.findForRfq.mockResolvedValue([{ id: 'a1' }, { id: 'a2' }]);

      const result = await service.award(pharmacyUser, 'rfq1', {
        allocations: [{ quotationItemId: 'qi1', awardedQuantity: 30 }],
      });

      expect(awardRepo.createMany).toHaveBeenCalled();
      expect(result).toEqual([{ id: 'a1' }, { id: 'a2' }]);
    });

    it('allows filling remaining qty via incremental award without over-award reason', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(sentRfq);
      quotationRepo.findItemsByIds.mockResolvedValue([quotationItem]);
      quotationRepo.latestVersionForSupplier.mockResolvedValue(2);
      // Supplier already holds 70 of 100 requested — awarding 30 more fills exactly.
      awardRepo.findActiveForRfq.mockResolvedValue([
        {
          id: 'x',
          rfqItemId: 'ri1',
          supplierOrgId: 'org-supplier',
          awardedQuantity: 70,
        },
      ]);
      awardRepo.findForRfq.mockResolvedValue([{ id: 'a1' }, { id: 'a2' }]);

      const result = await service.award(pharmacyUser, 'rfq1', {
        allocations: [{ quotationItemId: 'qi1', awardedQuantity: 30 }],
      });

      expect(awardRepo.createMany).toHaveBeenCalled();
      expect(result).toEqual([{ id: 'a1' }, { id: 'a2' }]);
    });

    it('rejects over-allocation on re-award without over-award reason', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(sentRfq);
      quotationRepo.findItemsByIds.mockResolvedValue([quotationItem]);
      quotationRepo.latestVersionForSupplier.mockResolvedValue(2);
      // Supplier already holds 80 of 100 — awarding 30 more would total 110.
      awardRepo.findActiveForRfq.mockResolvedValue([
        {
          id: 'x',
          rfqItemId: 'ri1',
          supplierOrgId: 'org-supplier',
          awardedQuantity: 80,
        },
      ]);

      await expect(
        service.award(pharmacyUser, 'rfq1', {
          allocations: [{ quotationItemId: 'qi1', awardedQuantity: 30 }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(awardRepo.createMany).not.toHaveBeenCalled();
    });

    it('allows over-allocation on re-award when over-award reason is provided', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(sentRfq);
      quotationRepo.findItemsByIds.mockResolvedValue([quotationItem]);
      quotationRepo.latestVersionForSupplier.mockResolvedValue(2);
      // Supplier already holds 80 of 100 — awarding 30 more with reason = OK.
      awardRepo.findActiveForRfq.mockResolvedValue([
        {
          id: 'x',
          rfqItemId: 'ri1',
          supplierOrgId: 'org-supplier',
          awardedQuantity: 80,
        },
      ]);
      awardRepo.findForRfq.mockResolvedValue([{ id: 'a1' }, { id: 'a2' }]);

      const result = await service.award(pharmacyUser, 'rfq1', {
        allocations: [
          {
            quotationItemId: 'qi1',
            awardedQuantity: 30,
            overAwardReason: 'Supplier confirmed extra stock available',
          },
        ],
      });

      expect(awardRepo.createMany).toHaveBeenCalled();
      expect(result).toEqual([{ id: 'a1' }, { id: 'a2' }]);
    });

    it('rejects awarding against a non-awardable RFQ', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue({
        id: 'rfq1',
        status: 'CLOSED',
        items: [{ id: 'ri1', quantity: 100 }],
      });

      await expect(
        service.award(pharmacyUser, 'rfq1', {
          allocations: [{ quotationItemId: 'qi1', awardedQuantity: 10 }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('forbids supplier users', async () => {
      await expect(
        service.award(supplierUser, 'rfq1', {
          allocations: [{ quotationItemId: 'qi1', awardedQuantity: 10 }],
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
