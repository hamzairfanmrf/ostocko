import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  AuditAction,
  NotificationType,
  OrganizationVerificationStatus,
  VerificationDocumentReviewStatus,
  VerificationDocumentType,
} from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import { OrganizationVerificationAccessService } from '@/common/services/organization-verification-access.service';
import { OrganizationRepository } from '@/repositories/organization.repository';
import { PlatformSettingsRepository } from '@/repositories/platform-settings.repository';
import { OrganizationVerificationRepository } from '@/repositories/organization-verification.repository';
import { AuditLogRepository } from '@/repositories/audit-log.repository';
import { NotificationService } from '@/modules/notification/notification.service';
import { ActivityService } from '@/modules/activity/activity.service';
import { FILE_STORAGE_PROVIDER } from '@/modules/uploads/storage/storage.interface';
import { VerificationService } from './verification.service';

const ORG_ID = 'org1';

function makeOrg(overrides: Record<string, unknown> = {}) {
  return {
    id: ORG_ID,
    name: 'Test Pharma',
    type: 'PHARMACY',
    email: 'pharma@test.com',
    phone: '+1 234 567',
    address: '1 Main St',
    city: 'Douala',
    state: 'Centre',
    pinCode: '12345',
    country: 'Cameroon',
    currency: 'XAF',
    status: 'ACTIVE',
    owner: null,
    ...overrides,
  };
}

function makeVerification(overrides: Record<string, unknown> = {}) {
  return {
    id: 'v1',
    organizationId: ORG_ID,
    status: OrganizationVerificationStatus.PENDING_VERIFICATION,
    verificationDeadline: null,
    submittedAt: null,
    verifiedAt: null,
    suspendedAt: null,
    actionRequiredReason: null,
    suspendedReason: null,
    reviewedBy: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    documents: [],
    ...overrides,
  };
}

const REQUIREMENTS = [
  {
    id: 'r1',
    documentType: VerificationDocumentType.REGISTRE_DE_COMMERCE,
    requirement: 'REQUIRED',
    enabled: true,
    updatedBy: null,
    updatedAt: new Date(),
  },
];

const DEFAULT_SETTINGS = {
  organizationVerificationEnabled: true,
  organizationVerificationActivationPolicy: 'IMMEDIATE',
  organizationVerificationGracePeriodDays: 30,
};

describe('VerificationService', () => {
  let service: VerificationService;
  let prisma: {
    organization: { findMany: jest.Mock; findUnique: jest.Mock };
    organizationVerification: {
      findMany: jest.Mock;
      createMany: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let orgRepo: { findById: jest.Mock };
  let verificationRepo: {
    findVerificationByOrgId: jest.Mock;
    ensureVerification: jest.Mock;
    updateVerification: jest.Mock;
    upsertDocument: jest.Mock;
    deleteDocument: jest.Mock;
    findDocumentInOrg: jest.Mock;
    findDocumentById: jest.Mock;
    findRequirements: jest.Mock;
    findRequirementByType: jest.Mock;
    upsertRequirement: jest.Mock;
    findVerificationPage: jest.Mock;
    findUnverifiedWithDeadlineWithin: jest.Mock;
    findUnverifiedWithExpiredDeadline: jest.Mock;
  };
  let settingsRepo: { findFirst: jest.Mock; upsert: jest.Mock };
  let settingsCache: { getSettings: jest.Mock; invalidateCache: jest.Mock };
  let access: { evaluate: jest.Mock };
  let notifications: { notifyOrgAdmins: jest.Mock };
  let auditRepo: { record: jest.Mock };
  let storage: {
    upload: jest.Mock;
    metadata: jest.Mock;
    read: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      organization: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue({ id: ORG_ID, name: 'Acme' }),
      },
      organizationVerification: {
        findMany: jest.fn().mockResolvedValue([]),
        createMany: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<void>) => cb(prisma)),
    };
    orgRepo = { findById: jest.fn().mockResolvedValue(makeOrg()) };
    verificationRepo = {
      findVerificationByOrgId: jest.fn().mockResolvedValue(makeVerification()),
      ensureVerification: jest.fn().mockResolvedValue(makeVerification()),
      updateVerification: jest
        .fn()
        .mockImplementation((_orgId, data) =>
          Promise.resolve(makeVerification(data)),
        ),
      upsertDocument: jest.fn().mockResolvedValue({ id: 'd1' }),
      deleteDocument: jest.fn().mockResolvedValue(undefined),
      findRequirements: jest.fn().mockResolvedValue(REQUIREMENTS),
      findRequirementByType: jest.fn(),
      upsertRequirement: jest.fn(),
      findVerificationPage: jest.fn().mockResolvedValue([[], 0]),
      findDocumentInOrg: jest.fn(),
      findDocumentById: jest.fn(),
      findUnverifiedWithDeadlineWithin: jest.fn().mockResolvedValue([]),
      findUnverifiedWithExpiredDeadline: jest.fn().mockResolvedValue([]),
    };
    settingsRepo = {
      findFirst: jest.fn().mockResolvedValue(null),
      upsert: jest.fn(),
    };
    settingsCache = {
      getSettings: jest.fn().mockResolvedValue(DEFAULT_SETTINGS),
      invalidateCache: jest.fn(),
    };
    access = {
      evaluate: jest.fn().mockResolvedValue({
        marketplaceAllowed: true,
        required: true,
        status: OrganizationVerificationStatus.PENDING_VERIFICATION,
        verificationDeadline: null,
        reason: 'grace',
      }),
    };
    notifications = { notifyOrgAdmins: jest.fn().mockResolvedValue(undefined) };
    auditRepo = { record: jest.fn().mockResolvedValue(undefined) };
    storage = {
      upload: jest.fn().mockResolvedValue({
        id: '01JX9KA1B2C3D4E5F6G7H8J9KM',
        filename: 'nif.pdf',
        contentType: 'application/pdf',
        sizeBytes: 100,
        sha256: 'abc',
        createdAt: '2026-08-18T10:00:00Z',
      }),
      metadata: jest.fn().mockResolvedValue({ contentType: 'application/pdf' }),
      read: jest.fn().mockResolvedValue(Buffer.from('pdf')),
      remove: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VerificationService,
        { provide: PrismaService, useValue: prisma },
        { provide: OrganizationRepository, useValue: orgRepo },
        {
          provide: OrganizationVerificationRepository,
          useValue: verificationRepo,
        },
        { provide: PlatformSettingsRepository, useValue: settingsRepo },
        { provide: SettingsCacheService, useValue: settingsCache },
        { provide: OrganizationVerificationAccessService, useValue: access },
        { provide: NotificationService, useValue: notifications },
        {
          provide: ActivityService,
          useValue: { record: jest.fn().mockResolvedValue(undefined) },
        },
        { provide: AuditLogRepository, useValue: auditRepo },
        { provide: FILE_STORAGE_PROVIDER, useValue: storage },
      ],
    }).compile();

    service = module.get(VerificationService);
  });

  describe('listOrganizations', () => {
    it('prioritizes orgs that submitted verification over createdAt sorting', async () => {
      verificationRepo.findVerificationPage.mockResolvedValue([[], 0]);

      await service.listOrganizations({ page: 1, limit: 20 });

      expect(verificationRepo.findVerificationPage).toHaveBeenCalledWith(
        {
          search: undefined,
          status: undefined,
          dateFrom: undefined,
          dateTo: undefined,
          dateField: 'createdAt',
        },
        {
          orderBy: [
            { verification: { submittedAt: 'desc' } },
            { createdAt: 'desc' },
          ],
          skip: 0,
          take: 20,
        },
      );
    });

    it('respects an explicit sortBy override', async () => {
      verificationRepo.findVerificationPage.mockResolvedValue([[], 0]);

      await service.listOrganizations({
        page: 1,
        limit: 20,
        sortBy: 'name',
        order: 'asc',
      });

      expect(verificationRepo.findVerificationPage).toHaveBeenCalledWith(
        {
          search: undefined,
          status: undefined,
          dateFrom: undefined,
          dateTo: undefined,
          dateField: 'createdAt',
        },
        {
          orderBy: { name: 'asc' },
          skip: 0,
          take: 20,
        },
      );
    });

    it('flattens verification fields and includes owner', async () => {
      verificationRepo.findVerificationPage.mockResolvedValue([
        [
          {
            id: 'org1',
            name: 'Acme Pharma',
            email: 'acme@test.com',
            type: 'PHARMACY',
            status: 'ACTIVE',
            owner: { email: 'owner@test.com' },
            verification: {
              status: OrganizationVerificationStatus.UNDER_REVIEW,
              submittedAt: new Date('2026-01-01T00:00:00Z'),
              verifiedAt: null,
              verificationDeadline: new Date('2026-02-01T00:00:00Z'),
              suspendedAt: null,
              actionRequiredReason: null,
            },
          },
        ],
        1,
      ]);

      const result = await service.listOrganizations({
        page: 1,
        limit: 20,
      });

      expect(result.data).toEqual([
        {
          id: 'org1',
          name: 'Acme Pharma',
          type: 'PHARMACY',
          status: OrganizationVerificationStatus.UNDER_REVIEW,
          submittedAt: '2026-01-01T00:00:00.000Z',
          verifiedAt: null,
          verificationDeadline: '2026-02-01T00:00:00.000Z',
          owner: { email: 'owner@test.com' },
        },
      ]);
    });

    it('returns null verification fields for orgs without a record', async () => {
      verificationRepo.findVerificationPage.mockResolvedValue([
        [
          {
            id: 'org2',
            name: 'Beta Suppliers',
            email: 'beta@test.com',
            type: 'SUPPLIER',
            status: 'ACTIVE',
            owner: null,
            verification: null,
          },
        ],
        1,
      ]);

      const result = await service.listOrganizations({
        page: 1,
        limit: 20,
      });

      expect(result.data[0]).toEqual(
        expect.objectContaining({
          status: null,
          submittedAt: null,
          verifiedAt: null,
          verificationDeadline: null,
          owner: null,
        }),
      );
    });
  });

  describe('getStatus', () => {
    it('returns a full verification context response', async () => {
      const response = await service.getStatus(ORG_ID);
      expect(response.verificationEnabled).toBe(true);
      expect(response.status).toBe(
        OrganizationVerificationStatus.PENDING_VERIFICATION,
      );
      expect(response.documents).toHaveLength(3);
      expect(response.marketplaceAllowed).toBe(true);
    });
  });

  describe('submitForVerification', () => {
    it('allows submission even when verification is not required', async () => {
      settingsCache.getSettings.mockResolvedValue({
        ...DEFAULT_SETTINGS,
        organizationVerificationEnabled: false,
      });
      verificationRepo.findVerificationByOrgId.mockResolvedValue(
        makeVerification({
          documents: [doc(VerificationDocumentType.REGISTRE_DE_COMMERCE)],
        }),
      );
      const result = await service.submitForVerification(ORG_ID);
      expect(verificationRepo.updateVerification).toHaveBeenCalledWith(
        ORG_ID,
        expect.objectContaining({
          status: OrganizationVerificationStatus.UNDER_REVIEW,
        }),
      );
      expect(result.verificationEnabled).toBe(false);
    });

    it('throws structured error with missing profile fields', async () => {
      orgRepo.findById.mockResolvedValue(
        makeOrg({ name: null, address: null }),
      );
      verificationRepo.findVerificationByOrgId.mockResolvedValue(
        makeVerification({ documents: [] }),
      );
      await expect(service.submitForVerification(ORG_ID)).rejects.toMatchObject(
        {
          response: {
            code: 'VERIFICATION_REQUIREMENTS_INCOMPLETE',
            details: expect.objectContaining({
              missingProfileFields: expect.arrayContaining(['name', 'address']),
            }),
          },
        },
      );
    });

    it('throws structured error when a required document is missing', async () => {
      verificationRepo.findVerificationByOrgId.mockResolvedValue(
        makeVerification({ documents: [] }),
      );
      await expect(service.submitForVerification(ORG_ID)).rejects.toMatchObject(
        {
          response: {
            code: 'VERIFICATION_REQUIREMENTS_INCOMPLETE',
            details: expect.objectContaining({
              missingDocuments: [VerificationDocumentType.REGISTRE_DE_COMMERCE],
            }),
          },
        },
      );
    });

    it('throws VERIFICATION_ALREADY_SUBMITTED while UNDER_REVIEW', async () => {
      verificationRepo.findVerificationByOrgId.mockResolvedValue(
        makeVerification({
          status: OrganizationVerificationStatus.UNDER_REVIEW,
          documents: [doc(VerificationDocumentType.REGISTRE_DE_COMMERCE)],
        }),
      );
      await expect(
        service.submitForVerification(ORG_ID),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('moves a complete org to UNDER_REVIEW and notifies', async () => {
      verificationRepo.findVerificationByOrgId.mockResolvedValue(
        makeVerification({
          documents: [doc(VerificationDocumentType.REGISTRE_DE_COMMERCE)],
        }),
      );
      const result = await service.submitForVerification(ORG_ID);
      expect(verificationRepo.updateVerification).toHaveBeenCalledWith(
        ORG_ID,
        expect.objectContaining({
          status: OrganizationVerificationStatus.UNDER_REVIEW,
          submittedAt: expect.any(Date),
        }),
      );
      expect(notifications.notifyOrgAdmins).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.VERIFICATION_SUBMITTED,
        }),
      );
      expect(result.verificationEnabled).toBe(true);
    });
  });

  describe('uploadDocument', () => {
    it('allows uploading a document whose requirement is disabled (optional)', async () => {
      verificationRepo.findRequirementByType.mockResolvedValue({
        requirement: 'REQUIRED',
        enabled: false,
      });
      verificationRepo.upsertDocument = jest
        .fn()
        .mockResolvedValue({ id: 'd1' });
      const file = {
        originalname: 'nif.pdf',
        mimetype: 'application/pdf',
        size: 100,
        buffer: Buffer.from('x'),
      };
      await service.uploadDocument(
        ORG_ID,
        VerificationDocumentType.NIF,
        undefined,
        file,
      );
      expect(verificationRepo.upsertDocument).toHaveBeenCalledWith(
        ORG_ID,
        expect.objectContaining({ documentType: VerificationDocumentType.NIF }),
      );
    });

    it('throws VERIFICATION_DOCUMENTS_LOCKED when org is under review', async () => {
      verificationRepo.ensureVerification.mockResolvedValue(
        makeVerification({
          status: OrganizationVerificationStatus.UNDER_REVIEW,
        }),
      );
      verificationRepo.findRequirementByType.mockResolvedValue({
        requirement: 'REQUIRED',
        enabled: true,
      });
      await expect(
        service.uploadDocument(
          ORG_ID,
          VerificationDocumentType.NIF,
          undefined,
          {
            originalname: 'nif.pdf',
            mimetype: 'application/pdf',
            size: 100,
            buffer: Buffer.from('x'),
          },
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('lets a VERIFIED org change a document and reverts it to PENDING_VERIFICATION', async () => {
      verificationRepo.ensureVerification.mockResolvedValue(
        makeVerification({ status: OrganizationVerificationStatus.VERIFIED }),
      );
      verificationRepo.findRequirementByType.mockResolvedValue({
        requirement: 'REQUIRED',
        enabled: true,
      });
      verificationRepo.upsertDocument = jest
        .fn()
        .mockResolvedValue({ id: 'd1' });

      await service.uploadDocument(
        ORG_ID,
        VerificationDocumentType.NIF,
        'N-NEW999',
      );

      expect(verificationRepo.updateVerification).toHaveBeenCalledWith(
        ORG_ID,
        expect.objectContaining({
          status: OrganizationVerificationStatus.PENDING_VERIFICATION,
        }),
      );
    });

    it('throws VERIFICATION_DOCUMENT_REQUIRED when neither number nor file is provided', async () => {
      verificationRepo.findRequirementByType.mockResolvedValue({
        requirement: 'REQUIRED',
        enabled: true,
      });
      await expect(
        service.uploadDocument(ORG_ID, VerificationDocumentType.NIF, '  '),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('allows upload even when verification is not required', async () => {
      settingsCache.getSettings.mockResolvedValue({
        ...DEFAULT_SETTINGS,
        organizationVerificationEnabled: false,
      });
      verificationRepo.findRequirementByType.mockResolvedValue({
        requirement: 'REQUIRED',
        enabled: true,
      });
      verificationRepo.upsertDocument = jest
        .fn()
        .mockResolvedValue({ id: 'd1' });
      const file = {
        originalname: 'nif.pdf',
        mimetype: 'application/pdf',
        size: 100,
        buffer: Buffer.from('x'),
      };
      await service.uploadDocument(
        ORG_ID,
        VerificationDocumentType.NIF,
        undefined,
        file,
      );
      expect(verificationRepo.upsertDocument).toHaveBeenCalledWith(
        ORG_ID,
        expect.objectContaining({ documentType: VerificationDocumentType.NIF }),
      );
    });

    it('saves a document number without a file', async () => {
      verificationRepo.findRequirementByType.mockResolvedValue({
        requirement: 'REQUIRED',
        enabled: true,
      });
      verificationRepo.upsertDocument = jest
        .fn()
        .mockResolvedValue({ id: 'd1' });
      await service.uploadDocument(
        ORG_ID,
        VerificationDocumentType.NIF,
        'N-987654',
      );
      expect(storage.upload).not.toHaveBeenCalled();
      expect(verificationRepo.upsertDocument).toHaveBeenCalledWith(
        ORG_ID,
        expect.objectContaining({
          documentType: VerificationDocumentType.NIF,
          documentNumber: 'N-987654',
        }),
      );
    });

    it('saves to storage and upserts the document', async () => {
      verificationRepo.findRequirementByType.mockResolvedValue({
        requirement: 'REQUIRED',
        enabled: true,
      });
      verificationRepo.upsertDocument = jest
        .fn()
        .mockResolvedValue({ id: 'd1' });
      const file = {
        originalname: 'nif.pdf',
        mimetype: 'application/pdf',
        size: 100,
        buffer: Buffer.from('x'),
      };
      await service.uploadDocument(
        ORG_ID,
        VerificationDocumentType.NIF,
        'N-123456',
        file,
      );
      expect(storage.upload).toHaveBeenCalledWith({
        filename: 'nif.pdf',
        contentType: 'application/pdf',
        data: Buffer.from('x'),
      });
      expect(verificationRepo.upsertDocument).toHaveBeenCalledWith(
        ORG_ID,
        expect.objectContaining({
          documentType: VerificationDocumentType.NIF,
          fileKey: '01JX9KA1B2C3D4E5F6G7H8J9KM',
        }),
      );
    });
  });

  describe('approve', () => {
    it('verifies an UNDER_REVIEW org and records audit + notification', async () => {
      verificationRepo.findVerificationByOrgId.mockResolvedValue(
        makeVerification({
          status: OrganizationVerificationStatus.UNDER_REVIEW,
        }),
      );
      const result = await service.approve({ id: 'admin1' } as any, ORG_ID);
      expect(result.status).toBe(OrganizationVerificationStatus.VERIFIED);
      expect(verificationRepo.updateVerification).toHaveBeenCalledWith(
        ORG_ID,
        expect.objectContaining({
          status: OrganizationVerificationStatus.VERIFIED,
          verifiedAt: expect.any(Date),
          reviewedBy: 'admin1',
        }),
      );
      expect(auditRepo.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: AuditAction.APPROVE }),
      );
      expect(notifications.notifyOrgAdmins).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.ORGANIZATION_VERIFIED,
        }),
      );
    });

    it('verifies a PENDING_VERIFICATION org directly (admin in control)', async () => {
      verificationRepo.findVerificationByOrgId.mockResolvedValue(
        makeVerification({
          status: OrganizationVerificationStatus.PENDING_VERIFICATION,
        }),
      );
      const result = await service.approve({ id: 'admin1' } as any, ORG_ID);
      expect(result.status).toBe(OrganizationVerificationStatus.VERIFIED);
      expect(verificationRepo.updateVerification).toHaveBeenCalledWith(
        ORG_ID,
        expect.objectContaining({
          status: OrganizationVerificationStatus.VERIFIED,
        }),
      );
    });
  });

  describe('requestChanges / suspend / unsuspend', () => {
    it('moves UNDER_REVIEW → ACTION_REQUIRED with reason', async () => {
      verificationRepo.findVerificationByOrgId.mockResolvedValue(
        makeVerification({
          status: OrganizationVerificationStatus.UNDER_REVIEW,
        }),
      );
      const result = await service.requestChanges(
        { id: 'admin1' } as any,
        ORG_ID,
        'Missing NIF',
      );
      expect(result.status).toBe(
        OrganizationVerificationStatus.ACTION_REQUIRED,
      );
      expect(result.actionRequiredReason).toBe('Missing NIF');
      expect(auditRepo.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: AuditAction.REQUEST_CHANGES }),
      );
    });

    it('suspends a pending org', async () => {
      verificationRepo.findVerificationByOrgId.mockResolvedValue(
        makeVerification({
          status: OrganizationVerificationStatus.PENDING_VERIFICATION,
        }),
      );
      const result = await service.suspend(
        { id: 'admin1' } as any,
        ORG_ID,
        'Fraud',
      );
      expect(result.status).toBe(OrganizationVerificationStatus.SUSPENDED);
      expect(result.suspendedReason).toBe('Fraud');
      expect(auditRepo.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: AuditAction.SUSPEND }),
      );
    });

    it('suspends a verified org', async () => {
      verificationRepo.findVerificationByOrgId.mockResolvedValue(
        makeVerification({ status: OrganizationVerificationStatus.VERIFIED }),
      );
      const result = await service.suspend(
        { id: 'admin1' } as any,
        ORG_ID,
        'Compliance',
      );
      expect(result.status).toBe(OrganizationVerificationStatus.SUSPENDED);
      expect(notifications.notifyOrgAdmins).toHaveBeenCalledWith(
        expect.objectContaining({
          type: NotificationType.ORGANIZATION_SUSPENDED,
        }),
      );
    });

    it('restores a previously verified org to VERIFIED on unsuspend', async () => {
      verificationRepo.findVerificationByOrgId.mockResolvedValue(
        makeVerification({
          status: OrganizationVerificationStatus.SUSPENDED,
          verifiedAt: new Date('2026-01-01T00:00:00Z'),
        }),
      );
      const result = await service.unsuspend({ id: 'admin1' } as any, ORG_ID);
      expect(result.status).toBe(OrganizationVerificationStatus.VERIFIED);
      expect(verificationRepo.updateVerification).toHaveBeenCalledWith(
        ORG_ID,
        expect.objectContaining({
          status: OrganizationVerificationStatus.VERIFIED,
          suspendedReason: null,
          suspendedAt: null,
        }),
      );
    });

    it('sends a suspended-but-unverified org back to re-verification', async () => {
      verificationRepo.findVerificationByOrgId.mockResolvedValue(
        makeVerification({
          status: OrganizationVerificationStatus.SUSPENDED,
          verifiedAt: null,
        }),
      );
      const result = await service.unsuspend({ id: 'admin1' } as any, ORG_ID);
      expect(result.status).toBe(
        OrganizationVerificationStatus.PENDING_VERIFICATION,
      );
      expect(verificationRepo.updateVerification).toHaveBeenCalledWith(
        ORG_ID,
        expect.objectContaining({
          status: OrganizationVerificationStatus.PENDING_VERIFICATION,
          verifiedAt: null,
        }),
      );
    });

    it('rejects unsuspending an org that is not suspended', async () => {
      verificationRepo.findVerificationByOrgId.mockResolvedValue(
        makeVerification({ status: OrganizationVerificationStatus.VERIFIED }),
      );
      await expect(
        service.unsuspend({ id: 'admin1' } as any, ORG_ID),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('updatePolicy', () => {
    it('persists settings and document requirements', async () => {
      settingsRepo.findFirst.mockResolvedValue({
        organizationVerificationEnabled: false,
        organizationVerificationActivationPolicy: 'IMMEDIATE',
        organizationVerificationGracePeriodDays: 30,
      });
      verificationRepo.findRequirements.mockResolvedValue([]);
      await service.updatePolicy({ id: 'admin1' } as any, {
        verificationEnabled: true,
        activationPolicy: 'GRACE_PERIOD',
        gracePeriodDays: 15,
        documents: [
          {
            documentType: VerificationDocumentType.REGISTRE_DE_COMMERCE,
            requirement: 'REQUIRED',
            enabled: true,
          },
        ],
      });
      expect(settingsRepo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationVerificationEnabled: true,
          organizationVerificationActivationPolicy: 'GRACE_PERIOD',
          organizationVerificationGracePeriodDays: 15,
        }),
      );
      expect(verificationRepo.upsertRequirement).toHaveBeenCalled();
      expect(settingsCache.invalidateCache).toHaveBeenCalled();
      expect(auditRepo.record).toHaveBeenCalled();
    });

    it('backfills existing organizations when enabling for the first time', async () => {
      settingsRepo.findFirst.mockResolvedValue({
        organizationVerificationEnabled: false,
        organizationVerificationActivationPolicy: 'IMMEDIATE',
        organizationVerificationGracePeriodDays: 30,
      });
      prisma.organization.findMany.mockResolvedValue([
        { id: 'org1' },
        { id: 'org2' },
      ]);
      prisma.organizationVerification.findMany.mockResolvedValue([
        {
          organizationId: 'org1',
          status: OrganizationVerificationStatus.VERIFIED,
          verificationDeadline: null,
        },
      ]);
      verificationRepo.findRequirements.mockResolvedValue([]);
      await service.updatePolicy({ id: 'admin1' } as any, {
        verificationEnabled: true,
        activationPolicy: 'IMMEDIATE',
      });
      expect(prisma.organizationVerification.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({
            organizationId: 'org2',
            status: OrganizationVerificationStatus.PENDING_VERIFICATION,
          }),
        ]),
      });
    });

    it('unverifies VERIFIED orgs that no longer provide every required document', async () => {
      settingsRepo.findFirst.mockResolvedValue({
        organizationVerificationEnabled: true,
        organizationVerificationActivationPolicy: 'GRACE_PERIOD',
        organizationVerificationGracePeriodDays: 30,
      });
      verificationRepo.findRequirements.mockResolvedValue([
        {
          id: 'r1',
          documentType: VerificationDocumentType.NIF,
          requirement: 'REQUIRED',
          enabled: true,
        },
        {
          id: 'r2',
          documentType: VerificationDocumentType.REGISTRE_DE_COMMERCE,
          requirement: 'REQUIRED',
          enabled: true,
        },
      ]);
      prisma.organization.findMany.mockResolvedValue([
        {
          id: 'org1',
          verification: {
            documents: [
              {
                documentType: VerificationDocumentType.NIF,
                documentNumber: 'N-1',
              },
            ],
          },
        },
        {
          id: 'org2',
          verification: {
            documents: [
              {
                documentType: VerificationDocumentType.NIF,
                documentNumber: 'N-1',
              },
              {
                documentType: VerificationDocumentType.REGISTRE_DE_COMMERCE,
                documentNumber: 'RC-1',
              },
            ],
          },
        },
      ]);
      await service.updatePolicy({ id: 'admin1' } as any, {
        documents: [
          {
            documentType: VerificationDocumentType.REGISTRE_DE_COMMERCE,
            requirement: 'REQUIRED',
            enabled: true,
          },
        ],
      });
      expect(prisma.organizationVerification.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { organizationId: { in: ['org1'] } },
          data: expect.objectContaining({
            status: OrganizationVerificationStatus.PENDING_VERIFICATION,
          }),
        }),
      );
    });

    it('skips backfill when verification was already enabled', async () => {
      settingsRepo.findFirst.mockResolvedValue({
        organizationVerificationEnabled: true,
        organizationVerificationActivationPolicy: 'IMMEDIATE',
        organizationVerificationGracePeriodDays: 30,
      });
      verificationRepo.findRequirements.mockResolvedValue([]);
      await service.updatePolicy({ id: 'admin1' } as any, {
        gracePeriodDays: 20,
      });
      expect(prisma.organization.findMany).not.toHaveBeenCalled();
    });
  });

  describe('getPolicy', () => {
    it('returns documents with labels and enabled defaults', async () => {
      verificationRepo.findRequirements.mockResolvedValue(REQUIREMENTS);
      const policy = await service.getPolicy();
      expect(policy.verificationEnabled).toBe(true);
      expect(policy.documents).toHaveLength(3);
      const registre = policy.documents.find(
        (d) => d.documentType === VerificationDocumentType.REGISTRE_DE_COMMERCE,
      );
      expect(registre).toMatchObject({
        requirement: 'REQUIRED',
        enabled: true,
      });
    });
  });
});

function doc(documentType: VerificationDocumentType) {
  return {
    id: 'd1',
    organizationId: ORG_ID,
    verificationId: 'v1',
    documentType,
    documentNumber: 'N-123456',
    fileName: 'x.pdf',
    fileKey: '01JX9KA1B2C3D4E5F6G7H8J9KM',
    fileSize: 100,
    mimeType: 'application/pdf',
    reviewStatus: VerificationDocumentReviewStatus.PENDING,
    rejectionReason: null,
    uploadedAt: new Date(),
    reviewedAt: null,
    reviewedBy: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}
