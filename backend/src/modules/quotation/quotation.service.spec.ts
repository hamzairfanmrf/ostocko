import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { QuotationService } from './quotation.service';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationService } from '@/modules/notification/notification.service';
import { ComparisonRebuildService } from '@/modules/comparison/comparison-rebuild.service';
import { ActivityService } from '@/modules/activity/activity.service';
import { BillingPaywallService } from '@/modules/billing/billing-paywall.service';
import {
  QuotationRepository,
  RfqRepository,
  SupplierInvitationRepository,
  AuditLogRepository,
} from '@/repositories';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';

const supplierUser = {
  id: 'u-supplier',
  organizationId: 'org-supplier',
  organization: { type: 'SUPPLIER' },
} as unknown as AuthenticatedUser;

const pharmacyUser = {
  id: 'u-pharma',
  organizationId: 'org-pharma',
  organization: { type: 'PHARMACY' },
} as unknown as AuthenticatedUser;

const openRfq = {
  id: 'rfq1',
  rfqNumber: 'RFQ-2026-00001',
  status: 'SENT',
  deadline: null,
  organizationId: 'org-supplier',
  items: [{ id: 'ri1' }, { id: 'ri2' }],
};

const submitDto = {
  rfqId: 'rfq1',
  notes: 'n',
  items: [{ rfqItemId: 'ri1', unitPrice: 10 }],
};

describe('QuotationService', () => {
  let service: QuotationService;
  let prisma: {
    $transaction: jest.Mock;
    organization: { findUnique: jest.Mock };
    quotation: { findFirst: jest.Mock };
  };
  let quotationRepo: {
    latestVersionForSupplier: jest.Mock;
    create: jest.Mock;
    updateDraft: jest.Mock;
    findByIdInOrg: jest.Mock;
    findById: jest.Mock;
    setStatus: jest.Mock;
    findOrgQuotationsPage: jest.Mock;
    findForRfq: jest.Mock;
    findVersionsForRfqBySupplier: jest.Mock;
  };
  let rfqRepo: {
    findByIdForSupplier: jest.Mock;
    findByIdInOrg: jest.Mock;
  };
  let invitationRepo: {
    findForRfqAndSupplier: jest.Mock;
    markSubmitted: jest.Mock;
  };
  let auditRepo: { record: jest.Mock };
  let notifications: {
    notifyQuotationReceived: jest.Mock;
    notifyQuotationUpdated: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn((cb: (tx: unknown) => unknown) =>
        cb({
          rfq: { update: jest.fn() },
          quotation: { update: jest.fn() },
        }),
      ),
      organization: {
        findUnique: jest.fn().mockResolvedValue({ currency: 'USD' }),
      },
      quotation: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };
    quotationRepo = {
      latestVersionForSupplier: jest.fn(),
      create: jest.fn(),
      updateDraft: jest.fn(),
      findByIdInOrg: jest.fn(),
      findById: jest.fn(),
      setStatus: jest.fn(),
      findOrgQuotationsPage: jest.fn(),
      findForRfq: jest.fn(),
      findVersionsForRfqBySupplier: jest.fn(),
    };
    rfqRepo = {
      findByIdForSupplier: jest.fn(),
      findByIdInOrg: jest.fn(),
    };
    invitationRepo = {
      findForRfqAndSupplier: jest.fn(),
      markSubmitted: jest.fn(),
    };
    auditRepo = { record: jest.fn() };

    notifications = {
      notifyQuotationReceived: jest.fn().mockResolvedValue(undefined),
      notifyQuotationUpdated: jest.fn().mockResolvedValue(undefined),
    };

    const comparisonRebuild = {
      updateAwardedQuantities: jest.fn().mockResolvedValue(undefined),
      rebuildForRfq: jest.fn().mockResolvedValue(undefined),
      rebuildForItems: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuotationService,
        { provide: PrismaService, useValue: prisma },
        { provide: QuotationRepository, useValue: quotationRepo },
        { provide: RfqRepository, useValue: rfqRepo },
        { provide: SupplierInvitationRepository, useValue: invitationRepo },
        { provide: AuditLogRepository, useValue: auditRepo },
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
        {
          provide: BillingPaywallService,
          useValue: {
            assertFeatureAllowed: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = module.get(QuotationService);
  });

  describe('saveDraft', () => {
    it('creates a DRAFT quotation as version N+1', async () => {
      rfqRepo.findByIdForSupplier.mockResolvedValue(openRfq);
      invitationRepo.findForRfqAndSupplier.mockResolvedValue({
        id: 'inv1',
        status: 'VIEWED',
      });
      quotationRepo.latestVersionForSupplier.mockResolvedValue(0);
      quotationRepo.create.mockResolvedValue({
        id: 'q1',
        status: 'DRAFT',
        version: 1,
      });

      const result = (await service.saveDraft(supplierUser, submitDto)) as {
        status: string;
      };

      const calls = quotationRepo.create.mock.calls as Array<
        [{ version: number; status: string }]
      >;
      expect(calls[0][0].version).toBe(1);
      expect(calls[0][0].status).toBe('DRAFT');
      expect(result.status).toBe('DRAFT');
    });

    it('forbids non-supplier organizations', async () => {
      await expect(
        service.saveDraft(pharmacyUser, submitDto),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('send', () => {
    it('moves DRAFT -> SUBMITTED and marks invitation', async () => {
      quotationRepo.findByIdInOrg.mockResolvedValue({
        id: 'q1',
        rfqId: 'rfq1',
        status: 'DRAFT',
        version: 1,
        items: [{ rfqItemId: 'ri1' }, { rfqItemId: 'ri2' }],
      });
      rfqRepo.findByIdForSupplier.mockResolvedValue(openRfq);
      invitationRepo.findForRfqAndSupplier.mockResolvedValue({
        id: 'inv1',
        status: 'VIEWED',
      });
      quotationRepo.setStatus.mockResolvedValue({
        id: 'q1',
        status: 'SUBMITTED',
      });

      const result = (await service.send(supplierUser, 'q1')) as {
        status: string;
      };

      expect(quotationRepo.setStatus).toHaveBeenCalledWith(
        'q1',
        'SUBMITTED',
        expect.objectContaining({ submittedAt: expect.any(Date) }),
        expect.anything(),
      );
      expect(invitationRepo.markSubmitted).toHaveBeenCalledWith(
        'inv1',
        expect.anything(),
      );
      expect(result.status).toBe('SUBMITTED');
    });

    it('rejects sending a non-DRAFT quotation', async () => {
      quotationRepo.findByIdInOrg.mockResolvedValue({
        id: 'q1',
        rfqId: 'rfq1',
        status: 'SUBMITTED',
      });
      await expect(service.send(supplierUser, 'q1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('sends QUOTATION_UPDATED when a revision is submitted', async () => {
      quotationRepo.findByIdInOrg.mockResolvedValue({
        id: 'q1',
        rfqId: 'rfq1',
        organizationId: 'org-supplier',
        externalSupplierId: 'sup1',
        status: 'DRAFT',
        version: 2,
        items: [{ rfqItemId: 'ri1' }],
      });
      quotationRepo.findVersionsForRfqBySupplier.mockResolvedValue([
        {
          rfqId: 'rfq1',
          organizationId: 'org-supplier',
          externalSupplierId: 'sup1',
          version: 1,
          items: [{ rfqItemId: 'ri1', unitPrice: 8 }],
        },
      ]);
      rfqRepo.findByIdForSupplier.mockResolvedValue(openRfq);
      invitationRepo.findForRfqAndSupplier.mockResolvedValue({
        id: 'inv1',
        status: 'VIEWED',
      });
      quotationRepo.setStatus.mockResolvedValue({
        id: 'q1',
        status: 'SUBMITTED',
      });

      await service.send(supplierUser, 'q1');

      expect(notifications.notifyQuotationReceived).not.toHaveBeenCalled();
      expect(notifications.notifyQuotationUpdated).toHaveBeenCalledWith(
        openRfq.organizationId,
        expect.objectContaining({ rfqId: 'rfq1', rfqNumber: 'RFQ-2026-00001' }),
      );
    });
  });

  describe('getById', () => {
    it('supplier sees only their own quotation', async () => {
      quotationRepo.findByIdInOrg.mockResolvedValue({ id: 'q1', items: [] });

      const result = (await service.getById(supplierUser, 'q1')) as {
        id: string;
        items: unknown[];
      };

      expect(result).toEqual({ id: 'q1', items: [] });
      expect(quotationRepo.findById).not.toHaveBeenCalled();
    });

    it('supplier gets NotFound when missing', async () => {
      quotationRepo.findByIdInOrg.mockResolvedValue(null);
      await expect(service.getById(supplierUser, 'q1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('pharmacy can only read quotations on its own RFQs', async () => {
      quotationRepo.findById.mockResolvedValue({
        id: 'q1',
        rfq: { organizationId: 'other-org' },
      });
      await expect(service.getById(pharmacyUser, 'q1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
