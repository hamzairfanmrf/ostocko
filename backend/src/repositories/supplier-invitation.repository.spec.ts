import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { SupplierInvitationRepository } from './supplier-invitation.repository';

describe('SupplierInvitationRepository', () => {
  let repo: SupplierInvitationRepository;
  let prisma: {
    supplierInvitation: {
      createMany: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      updateMany: jest.Mock;
      update: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      supplierInvitation: {
        createMany: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SupplierInvitationRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repo = module.get(SupplierInvitationRepository);
  });

  describe('createForRfq', () => {
    it('creates invitations for supplier orgs', async () => {
      await repo.createForRfq('rfq1', ['s1', 's2']);
      expect(prisma.supplierInvitation.createMany).toHaveBeenCalledWith({
        data: [
          { rfqId: 'rfq1', supplierOrgId: 's1' },
          { rfqId: 'rfq1', supplierOrgId: 's2' },
        ],
        skipDuplicates: true,
      });
    });

    it('uses transaction client when provided', async () => {
      const tx = { supplierInvitation: { createMany: jest.fn() } };
      await repo.createForRfq('rfq1', ['s1'], tx as any);
      expect(tx.supplierInvitation.createMany).toHaveBeenCalled();
    });
  });

  describe('findForRfq', () => {
    it('returns invitations for an RFQ', async () => {
      const invitations = [{ id: 'i1', rfqId: 'rfq1' }];
      prisma.supplierInvitation.findMany.mockResolvedValue(invitations);
      const result = await repo.findForRfq('rfq1');
      expect(result).toEqual(invitations);
    });
  });

  describe('findForRfqAndSupplier', () => {
    it('returns null when not found', async () => {
      prisma.supplierInvitation.findUnique.mockResolvedValue(null);
      await expect(
        repo.findForRfqAndSupplier('rfq1', 's1'),
      ).resolves.toBeNull();
    });

    it('returns invitation when found', async () => {
      const inv = { id: 'i1' };
      prisma.supplierInvitation.findUnique.mockResolvedValue(inv);
      await expect(repo.findForRfqAndSupplier('rfq1', 's1')).resolves.toEqual(
        inv,
      );
    });
  });

  describe('markViewed', () => {
    it('updates status to VIEWED', async () => {
      await repo.markViewed('i1');
      expect(prisma.supplierInvitation.updateMany).toHaveBeenCalledWith({
        where: { id: 'i1', status: 'INVITED' },
        data: { status: 'VIEWED', viewedAt: expect.any(Date) },
      });
    });
  });

  describe('markSubmitted', () => {
    it('updates status to SUBMITTED', async () => {
      await repo.markSubmitted('i1');
      expect(prisma.supplierInvitation.updateMany).toHaveBeenCalledWith({
        where: { id: 'i1', status: { not: 'DECLINED' } },
        data: { status: 'SUBMITTED', submittedAt: expect.any(Date) },
      });
    });
  });

  describe('markDeclined', () => {
    it('updates status to DECLINED', async () => {
      prisma.supplierInvitation.update.mockResolvedValue({ id: 'i1' });
      await repo.markDeclined('i1');
      expect(prisma.supplierInvitation.update).toHaveBeenCalledWith({
        where: { id: 'i1' },
        data: { status: 'DECLINED', declinedAt: expect.any(Date) },
      });
    });
  });
});
