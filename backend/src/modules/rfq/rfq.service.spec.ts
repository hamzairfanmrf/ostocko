import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { RfqService } from './rfq.service';
import { PrismaService } from '@/prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { NotificationService } from '@/modules/notification/notification.service';
import {
  RfqRepository,
  SupplierInvitationRepository,
  OrganizationRepository,
  AuditLogRepository,
  AwardAllocationRepository,
} from '@/repositories';
import { SubscriptionRequirementService } from '@/common/services/subscription-requirement.service';
import { BillingPaywallService } from '@/modules/billing/billing-paywall.service';
import { ActivityService } from '@/modules/activity/activity.service';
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

describe('RfqService', () => {
  let service: RfqService;
  let prisma: any;
  let rfqRepo: {
    countForOrgInYear: jest.Mock;
    create: jest.Mock;
    findByIdInOrg: jest.Mock;
    findByIdForSupplier: jest.Mock;
    setStatus: jest.Mock;
    updateDraft: jest.Mock;
    findOrgRfqsPage: jest.Mock;
    findSupplierInvitedPage: jest.Mock;
  };
  let invitationRepo: {
    createForRfq: jest.Mock;
    findForRfq: jest.Mock;
    findForRfqAndSupplier: jest.Mock;
    markViewed: jest.Mock;
    markDeclined: jest.Mock;
  };
  let orgRepo: { findActiveSupplierIds: jest.Mock };
  let auditRepo: { record: jest.Mock };
  let awardRepo: {
    countNonTerminalForRfq: jest.Mock;
    findActiveForRfq: jest.Mock;
  };
  let notifications: {
    notifyRfqInvitation: jest.Mock;
    notifySupplierDeclined: jest.Mock;
    notifyProcurementClosed: jest.Mock;
    notifyRfqFinalized: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      externalSupplier: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      quotation: { findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn((cb: (tx: unknown) => unknown) =>
        cb({
          rfq: { update: jest.fn() },
          quotation: { findFirst: jest.fn().mockResolvedValue(null) },
          externalSupplier: { findMany: jest.fn().mockResolvedValue([]) },
        }),
      ),
    };
    rfqRepo = {
      countForOrgInYear: jest.fn(),
      create: jest.fn(),
      findByIdInOrg: jest.fn(),
      findByIdForSupplier: jest.fn(),
      setStatus: jest.fn(),
      updateDraft: jest.fn(),
      findOrgRfqsPage: jest.fn(),
      findSupplierInvitedPage: jest.fn(),
    };
    invitationRepo = {
      createForRfq: jest.fn(),
      findForRfq: jest.fn().mockResolvedValue([]),
      findForRfqAndSupplier: jest.fn(),
      markViewed: jest.fn(),
      markDeclined: jest.fn(),
    };
    orgRepo = { findActiveSupplierIds: jest.fn() };
    auditRepo = { record: jest.fn() };
    awardRepo = {
      countNonTerminalForRfq: jest.fn(),
      findActiveForRfq: jest.fn().mockResolvedValue([]),
    };

    notifications = {
      notifyRfqInvitation: jest.fn().mockResolvedValue(undefined),
      notifySupplierDeclined: jest.fn().mockResolvedValue(undefined),
      notifyProcurementClosed: jest.fn().mockResolvedValue(undefined),
      notifyRfqFinalized: jest.fn().mockResolvedValue(undefined),
    };

    const requirements = {
      assertCanWrite: jest.fn().mockResolvedValue(undefined),
      isRestricted: jest.fn().mockResolvedValue(false),
      getRestriction: jest.fn().mockResolvedValue({
        required: false,
        effectiveAt: null,
        restricted: false,
      }),
    };

    const paywall = {
      assertFeatureAllowed: jest.fn().mockResolvedValue(undefined),
      getListEntitlement: jest.fn().mockResolvedValue({
        paginationLocked: false,
        feature: null,
        reason: null,
        usage: null,
        limit: null,
        hiddenCount: 0,
        planName: null,
      }),
      getContext: jest.fn().mockResolvedValue({
        feature: 'rfq',
        intent: 'detail',
        blocked: false,
        reason: null,
        subscription: {
          status: null,
          planName: null,
          planLabel: null,
          trialEnd: null,
          cancelAt: null,
        },
        check: {
          enabled: true,
          allowed: true,
          limitType: 'BOOLEAN',
          limit: null,
          usage: null,
          limitReached: false,
          reason: null,
          message: 'Feature is enabled',
        },
        upsell: { template: 'allowed', params: {}, teasers: [] },
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RfqService,
        { provide: PrismaService, useValue: prisma },
        { provide: RfqRepository, useValue: rfqRepo },
        { provide: SupplierInvitationRepository, useValue: invitationRepo },
        { provide: OrganizationRepository, useValue: orgRepo },
        { provide: AuditLogRepository, useValue: auditRepo },
        { provide: AwardAllocationRepository, useValue: awardRepo },
        {
          provide: NotificationService,
          useValue: notifications,
        },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue(24) },
        },
        {
          provide: SubscriptionRequirementService,
          useValue: requirements,
        },
        {
          provide: BillingPaywallService,
          useValue: paywall,
        },
        {
          provide: ActivityService,
          useValue: { record: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    service = module.get(RfqService);
  });

  describe('create', () => {
    it('saves a DRAFT by default (no send) even when suppliers are selected', async () => {
      rfqRepo.countForOrgInYear.mockResolvedValue(0);
      rfqRepo.create.mockResolvedValue({
        id: 'rfq1',
        rfqNumber: 'x',
        status: 'DRAFT',
      });
      orgRepo.findActiveSupplierIds.mockResolvedValue(['s1']);

      const result = (await service.create(pharmacyUser, {
        title: 'Restock',
        items: [{ productName: 'Paracetamol', quantity: 10 }],
        supplierIds: ['s1'],
      })) as { status: string };

      expect(result.status).toBe('DRAFT');
      expect(invitationRepo.createForRfq).not.toHaveBeenCalled();
      const calls = rfqRepo.create.mock.calls as Array<
        [{ rfqNumber: string; targetSuppliers: string[] }]
      >;
      expect(calls[0][0].rfqNumber).toMatch(/^RFQ-\d{4}-00001$/);
      expect(calls[0][0].targetSuppliers).toEqual(['s1']);
    });

    it('status=SENT sends to suppliers and moves to SENT', async () => {
      rfqRepo.countForOrgInYear.mockResolvedValue(2);
      rfqRepo.create.mockResolvedValue({ id: 'rfq1' });
      orgRepo.findActiveSupplierIds.mockResolvedValue(['s1', 's2']);
      rfqRepo.setStatus.mockResolvedValue({
        id: 'rfq1',
        rfqNumber: 'x',
        status: 'SENT',
      });

      const result = (await service.create(pharmacyUser, {
        title: 'Restock',
        items: [{ productName: 'P', quantity: 1 }],
        supplierIds: ['s1', 's2', 's1'],
        status: 'SENT',
      })) as { status: string };

      expect(invitationRepo.createForRfq).toHaveBeenCalledWith(
        'rfq1',
        ['s1', 's2'],
        expect.anything(),
      );
      expect(result.status).toBe('SENT');
    });

    it('status=SENT without suppliers is rejected', async () => {
      await expect(
        service.create(pharmacyUser, {
          title: 'x',
          items: [{ productName: 'a', quantity: 1 }],
          status: 'SENT',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects invalid suppliers before creating', async () => {
      orgRepo.findActiveSupplierIds.mockResolvedValue(['s1']); // one invalid
      await expect(
        service.create(pharmacyUser, {
          title: 'x',
          items: [{ productName: 'a', quantity: 1 }],
          supplierIds: ['s1', 's2'],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(rfqRepo.create).not.toHaveBeenCalled();
    });

    it('forbids non-pharmacy organizations', async () => {
      await expect(
        service.create(supplierUser, {
          title: 'x',
          items: [{ productName: 'a', quantity: 1 }],
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('send', () => {
    const draft = {
      id: 'rfq1',
      rfqNumber: 'RFQ-2026-00001',
      status: 'DRAFT',
      items: [{ id: 'i1' }],
      targetSuppliers: ['s1', 's2'],
    };

    it('uses the draft saved suppliers when none are provided', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(draft);
      orgRepo.findActiveSupplierIds.mockResolvedValue(['s1', 's2']);
      rfqRepo.setStatus.mockResolvedValue({ ...draft, status: 'SENT' });

      await service.send(pharmacyUser, 'rfq1', {});

      expect(invitationRepo.createForRfq).toHaveBeenCalledWith(
        'rfq1',
        ['s1', 's2'],
        expect.anything(),
      );
    });

    it('rejects sending a draft with no suppliers selected', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue({
        ...draft,
        targetSuppliers: [],
      });
      await expect(
        service.send(pharmacyUser, 'rfq1', {}),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects invalid status transition (already SENT)', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue({ ...draft, status: 'SENT' });
      await expect(
        service.send(pharmacyUser, 'rfq1', { supplierIds: ['s1'] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('decline', () => {
    it('requires an existing invitation', async () => {
      invitationRepo.findForRfqAndSupplier.mockResolvedValue(null);
      await expect(
        service.decline(supplierUser, 'rfq1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects re-declining an already-responded invitation', async () => {
      invitationRepo.findForRfqAndSupplier.mockResolvedValue({
        id: 'inv1',
        status: 'DECLINED',
      });
      await expect(
        service.decline(supplierUser, 'rfq1'),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('rejects declining an RFQ that is no longer open', async () => {
      invitationRepo.findForRfqAndSupplier.mockResolvedValue({
        id: 'inv1',
        status: 'INVITED',
      });
      rfqRepo.findByIdForSupplier.mockResolvedValue({
        id: 'rfq1',
        status: 'CLOSED',
      });
      await expect(
        service.decline(supplierUser, 'rfq1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(invitationRepo.markDeclined).not.toHaveBeenCalled();
    });

    it('declines a pending invitation', async () => {
      invitationRepo.findForRfqAndSupplier.mockResolvedValue({
        id: 'inv1',
        status: 'INVITED',
      });
      rfqRepo.findByIdForSupplier.mockResolvedValue({
        id: 'rfq1',
        status: 'SENT',
      });
      const result = await service.decline(supplierUser, 'rfq1');
      expect(invitationRepo.markDeclined).toHaveBeenCalledWith(
        'inv1',
        expect.anything(),
      );
      expect(result).toEqual({ message: 'Invitation declined' });
    });

    it('forbids pharmacy users from declining', async () => {
      await expect(
        service.decline(pharmacyUser, 'rfq1'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('close', () => {
    const closeableRfq = { id: 'rfq1', status: 'IN_REVIEW' };

    it('blocks closing when non-terminal allocations remain', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(closeableRfq);
      awardRepo.countNonTerminalForRfq.mockResolvedValue(2);

      await expect(
        service.close(pharmacyUser, 'rfq1', {}),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(rfqRepo.setStatus).not.toHaveBeenCalled();
    });

    it('forces a close past open allocations when force is set', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(closeableRfq);
      awardRepo.countNonTerminalForRfq.mockResolvedValue(2);
      rfqRepo.setStatus.mockResolvedValue({ id: 'rfq1', status: 'CLOSED' });

      const result = (await service.close(pharmacyUser, 'rfq1', {
        force: true,
      })) as { status: string };

      expect(rfqRepo.setStatus).toHaveBeenCalledWith(
        'rfq1',
        'CLOSED',
        {},
        expect.anything(),
      );
      expect(result.status).toBe('CLOSED');
    });

    it('closes cleanly when no open allocations remain', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(closeableRfq);
      awardRepo.countNonTerminalForRfq.mockResolvedValue(0);
      rfqRepo.setStatus.mockResolvedValue({ id: 'rfq1', status: 'CLOSED' });

      const result = (await service.close(pharmacyUser, 'rfq1', {})) as {
        status: string;
      };

      expect(rfqRepo.setStatus).toHaveBeenCalled();
      expect(result.status).toBe('CLOSED');
    });

    it('notifies non-selected invited suppliers that the RFQ is finalized', async () => {
      rfqRepo.findByIdInOrg.mockResolvedValue(closeableRfq);
      awardRepo.countNonTerminalForRfq.mockResolvedValue(0);
      rfqRepo.setStatus.mockResolvedValue({ id: 'rfq1', status: 'CLOSED' });
      awardRepo.findActiveForRfq.mockResolvedValue([
        { supplierOrgId: 'org-awarded' },
      ]);
      invitationRepo.findForRfq.mockResolvedValue([
        { supplierOrgId: 'org-awarded' },
        { supplierOrgId: 'org-loser' },
      ]);

      await service.close(pharmacyUser, 'rfq1', {});

      expect(notifications.notifyProcurementClosed).toHaveBeenCalledWith(
        'org-awarded',
        expect.objectContaining({ rfqId: 'rfq1' }),
      );
      expect(notifications.notifyRfqFinalized).toHaveBeenCalledTimes(1);
      expect(notifications.notifyRfqFinalized).toHaveBeenCalledWith(
        'org-loser',
        expect.objectContaining({ rfqId: 'rfq1' }),
      );
    });
  });

  describe('getById as supplier', () => {
    it('marks the invitation viewed and never exposes competitor data', async () => {
      invitationRepo.findForRfqAndSupplier.mockResolvedValue({
        id: 'inv1',
        status: 'INVITED',
      });
      rfqRepo.findByIdForSupplier.mockResolvedValue({
        id: 'rfq1',
        status: 'SENT',
        items: [],
      });

      const result = (await service.getById(supplierUser, 'rfq1')) as {
        invitations?: unknown;
        targetSuppliers?: unknown;
        invitation: { id: string; status: string };
      };

      expect(invitationRepo.markViewed).toHaveBeenCalledWith('inv1');
      // Competitor invitations and the saved supplier list are never returned.
      expect(result.invitations).toBeUndefined();
      expect(result.targetSuppliers).toBeUndefined();
      expect(result.invitation.status).toBe('VIEWED');
    });

    it('hides drafts and terminal RFQs from suppliers', async () => {
      invitationRepo.findForRfqAndSupplier.mockResolvedValue({
        id: 'inv1',
        status: 'INVITED',
      });
      rfqRepo.findByIdForSupplier.mockResolvedValue({
        id: 'rfq1',
        status: 'CANCELLED',
        items: [],
      });

      await expect(
        service.getById(supplierUser, 'rfq1'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
