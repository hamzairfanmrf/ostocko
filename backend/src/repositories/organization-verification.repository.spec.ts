import { Test, TestingModule } from '@nestjs/testing';
import {
  OrganizationVerificationStatus,
  VerificationDocumentReviewStatus,
  VerificationDocumentType,
} from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { OrganizationVerificationRepository } from './organization-verification.repository';

describe('OrganizationVerificationRepository', () => {
  let repo: OrganizationVerificationRepository;
  let prisma: {
    organizationVerification: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      createMany: jest.Mock;
      updateMany: jest.Mock;
    };
    organizationVerificationDocument: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      deleteMany: jest.Mock;
    };
    organization: {
      findMany: jest.Mock;
      count: jest.Mock;
    };
    organizationVerificationDocumentRequirement: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      upsert: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      organizationVerification: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        createMany: jest.fn(),
        updateMany: jest.fn(),
      },
      organizationVerificationDocument: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        deleteMany: jest.fn(),
      },
      organization: {
        findMany: jest.fn(),
        count: jest.fn(),
      },
      organizationVerificationDocumentRequirement: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationVerificationRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repo = module.get(OrganizationVerificationRepository);
  });

  describe('ensureVerification', () => {
    it('returns the existing record when present', async () => {
      const existing = { id: 'v1', organizationId: 'org1' };
      prisma.organizationVerification.findUnique.mockResolvedValue(existing);
      await expect(
        repo.ensureVerification('org1', {
          status: OrganizationVerificationStatus.PENDING_VERIFICATION,
        }),
      ).resolves.toEqual(existing);
      expect(prisma.organizationVerification.create).not.toHaveBeenCalled();
    });

    it('creates a PENDING record when none exists', async () => {
      prisma.organizationVerification.findUnique.mockResolvedValue(null);
      const created = {
        id: 'v1',
        organizationId: 'org1',
        status: 'PENDING_VERIFICATION',
      };
      prisma.organizationVerification.create.mockResolvedValue(created);
      await repo.ensureVerification('org1', {
        status: OrganizationVerificationStatus.PENDING_VERIFICATION,
      });
      expect(prisma.organizationVerification.create).toHaveBeenCalledWith({
        data: {
          organizationId: 'org1',
          status: OrganizationVerificationStatus.PENDING_VERIFICATION,
          verificationDeadline: null,
        },
        include: expect.anything(),
      });
    });
  });

  describe('upsertDocument', () => {
    const data = {
      verificationId: 'v1',
      documentType: VerificationDocumentType.REGISTRE_DE_COMMERCE,
      fileName: 'licence.pdf',
      fileKey: 'verification/org1/x.pdf',
      fileSize: 1000,
      mimeType: 'application/pdf',
    };

    it('creates a new document row on first upload', async () => {
      prisma.organizationVerificationDocument.findUnique.mockResolvedValue(
        null,
      );
      await repo.upsertDocument('org1', data);
      expect(
        prisma.organizationVerificationDocument.create,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            organizationId: 'org1',
            reviewStatus: VerificationDocumentReviewStatus.PENDING,
          }),
        }),
      );
    });

    it('resets review status to PENDING on re-upload', async () => {
      const existing = { id: 'd1', documentType: data.documentType };
      prisma.organizationVerificationDocument.findUnique.mockResolvedValue(
        existing,
      );
      await repo.upsertDocument('org1', data);
      expect(
        prisma.organizationVerificationDocument.update,
      ).toHaveBeenCalledWith({
        where: { id: 'd1' },
        data: expect.objectContaining({
          fileName: data.fileName,
          fileKey: data.fileKey,
          reviewStatus: VerificationDocumentReviewStatus.PENDING,
          rejectionReason: null,
        }),
        select: expect.anything(),
      });
    });
  });

  describe('deleteDocument', () => {
    it('scopes deletion to the owning org', async () => {
      prisma.organizationVerificationDocument.deleteMany.mockResolvedValue({
        count: 1,
      });
      await repo.deleteDocument('d1', 'org1');
      expect(
        prisma.organizationVerificationDocument.deleteMany,
      ).toHaveBeenCalledWith({ where: { id: 'd1', organizationId: 'org1' } });
    });
  });

  describe('findVerificationPage', () => {
    it('filters by verification status and returns total', async () => {
      prisma.organization.findMany.mockResolvedValue([{ id: 'org1' }]);
      prisma.organization.count.mockResolvedValue(1);
      const [rows, total] = await repo.findVerificationPage(
        { status: OrganizationVerificationStatus.UNDER_REVIEW },
        { orderBy: { createdAt: 'desc' }, skip: 0, take: 20 },
      );
      expect(total).toBe(1);
      expect(rows).toHaveLength(1);
      expect(prisma.organization.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            deletedAt: null,
            verification: {
              status: OrganizationVerificationStatus.UNDER_REVIEW,
            },
          }),
        }),
      );
    });

    it('never returns soft-deleted organizations', async () => {
      prisma.organization.findMany.mockResolvedValue([]);
      prisma.organization.count.mockResolvedValue(0);
      await repo.findVerificationPage(
        {},
        { orderBy: { createdAt: 'desc' }, skip: 0, take: 20 },
      );
      expect(prisma.organization.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deletedAt: null }),
        }),
      );
    });
  });
});
