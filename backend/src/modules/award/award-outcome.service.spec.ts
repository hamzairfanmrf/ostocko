import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AwardOutcomeService } from './award-outcome.service';
import { PrismaService } from '@/prisma/prisma.service';
import { AwardAllocationRepository, AuditLogRepository } from '@/repositories';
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

describe('AwardOutcomeService', () => {
  let service: AwardOutcomeService;
  let awardRepo: {
    findByIdWithRfq: jest.Mock;
    recordOutcome: jest.Mock;
    lockById: jest.Mock;
  };
  let auditRepo: { record: jest.Mock };

  let prisma: { $transaction: jest.Mock };

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn((cb: (tx: unknown) => unknown) => cb({})),
    };
    awardRepo = {
      findByIdWithRfq: jest.fn(),
      recordOutcome: jest.fn(),
      lockById: jest.fn().mockResolvedValue(undefined),
    };
    auditRepo = { record: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AwardOutcomeService,
        { provide: PrismaService, useValue: prisma },
        { provide: AwardAllocationRepository, useValue: awardRepo },
        { provide: AuditLogRepository, useValue: auditRepo },
      ],
    }).compile();

    service = module.get(AwardOutcomeService);
  });

  describe('recordOutcome', () => {
    const baseAllocation = {
      id: 'a1',
      organizationId: 'org-pharma',
      awardedQuantity: 100,
      outcomeStatus: 'PENDING_DELIVERY',
      expectedDeliveryDate: null,
      actualDeliveryDate: null,
    };

    it('records a fully delivered outcome as DELIVERED', async () => {
      awardRepo.findByIdWithRfq.mockResolvedValue(baseAllocation);
      awardRepo.recordOutcome.mockResolvedValue({
        id: 'a1',
        outcomeStatus: 'DELIVERED',
      });

      const result = await service.recordOutcome(pharmacyUser, 'a1', {
        deliveredQuantity: 100,
      });

      expect(awardRepo.recordOutcome).toHaveBeenCalledWith(
        'a1',
        expect.objectContaining({
          outcomeStatus: 'DELIVERED',
          deliveredQuantity: 100,
        }),
        expect.anything(),
      );
      expect(auditRepo.record).toHaveBeenCalled();
      expect(result).toEqual({ id: 'a1', outcomeStatus: 'DELIVERED' });
    });

    it('records a partial delivery as PARTIALLY_DELIVERED', async () => {
      awardRepo.findByIdWithRfq.mockResolvedValue(baseAllocation);
      awardRepo.recordOutcome.mockResolvedValue({
        id: 'a1',
        outcomeStatus: 'PARTIALLY_DELIVERED',
      });

      await service.recordOutcome(pharmacyUser, 'a1', {
        deliveredQuantity: 40,
      });

      expect(awardRepo.recordOutcome).toHaveBeenCalledWith(
        'a1',
        expect.objectContaining({ outcomeStatus: 'PARTIALLY_DELIVERED' }),
        expect.anything(),
      );
    });

    it('rejects a delivered quantity greater than the awarded quantity', async () => {
      awardRepo.findByIdWithRfq.mockResolvedValue(baseAllocation);

      await expect(
        service.recordOutcome(pharmacyUser, 'a1', { deliveredQuantity: 150 }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(awardRepo.recordOutcome).not.toHaveBeenCalled();
    });

    it('rejects recording against an already-closed outcome', async () => {
      awardRepo.findByIdWithRfq.mockResolvedValue({
        ...baseAllocation,
        outcomeStatus: 'CLOSED',
      });

      await expect(
        service.recordOutcome(pharmacyUser, 'a1', { deliveredQuantity: 10 }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(awardRepo.recordOutcome).not.toHaveBeenCalled();
    });

    it('raises AWARD_NOT_FOUND when the allocation is missing', async () => {
      awardRepo.findByIdWithRfq.mockResolvedValue(null);

      await expect(
        service.recordOutcome(pharmacyUser, 'a1', { deliveredQuantity: 10 }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('raises AWARD_NOT_FOUND for an allocation owned by another org', async () => {
      awardRepo.findByIdWithRfq.mockResolvedValue({
        ...baseAllocation,
        organizationId: 'other-org',
      });

      await expect(
        service.recordOutcome(pharmacyUser, 'a1', { deliveredQuantity: 10 }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('forbids supplier users', async () => {
      await expect(
        service.recordOutcome(supplierUser, 'a1', { deliveredQuantity: 1 }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
