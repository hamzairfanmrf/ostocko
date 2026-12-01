import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { QuotationRepository } from './quotation.repository';

describe('QuotationRepository', () => {
  let repo: QuotationRepository;
  let prisma: {
    quotation: {
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
    };
    quotationItem: {
      findMany: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      quotation: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      quotationItem: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuotationRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repo = module.get(QuotationRepository);
  });

  describe('latestVersionForSupplier', () => {
    it('returns 0 when no quotations exist', async () => {
      prisma.quotation.findFirst.mockResolvedValue(null);
      await expect(repo.latestVersionForSupplier('rfq1', 'org1')).resolves.toBe(
        0,
      );
    });

    it('returns latest version number', async () => {
      prisma.quotation.findFirst.mockResolvedValue({ version: 3 });
      await expect(repo.latestVersionForSupplier('rfq1', 'org1')).resolves.toBe(
        3,
      );
    });
  });

  describe('latestVersionForExternalSupplier', () => {
    it('returns 0 when no quotations exist', async () => {
      prisma.quotation.findFirst.mockResolvedValue(null);
      await expect(
        repo.latestVersionForExternalSupplier('rfq1', 'es1'),
      ).resolves.toBe(0);
    });

    it('returns latest version number', async () => {
      prisma.quotation.findFirst.mockResolvedValue({ version: 2 });
      await expect(
        repo.latestVersionForExternalSupplier('rfq1', 'es1'),
      ).resolves.toBe(2);
    });
  });

  describe('create', () => {
    it('creates quotation with items', async () => {
      const input = {
        rfqId: 'rfq1',
        organizationId: 'org1',
        createdById: 'u1',
        version: 1,
        status: 'SUBMITTED' as any,
        items: [{ rfqItemId: 'ri1', unitPrice: 10 }],
      };
      prisma.quotation.create.mockResolvedValue({ id: 'q1' });
      const result = await repo.create(input);
      expect(result).toEqual({ id: 'q1' });
      expect(prisma.quotation.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          rfqId: 'rfq1',
          version: 1,
          items: {
            create: [
              expect.objectContaining({ rfqItemId: 'ri1', unitPrice: 10 }),
            ],
          },
        }),
        include: expect.any(Object),
      });
    });
  });

  describe('markSuperseded', () => {
    it('sets isLatestVersion to false', async () => {
      prisma.quotation.update.mockResolvedValue({ id: 'q1' });
      await repo.markSuperseded('q1');
      expect(prisma.quotation.update).toHaveBeenCalledWith({
        where: { id: 'q1' },
        data: { isLatestVersion: false },
      });
    });
  });

  describe('setStatus', () => {
    it('transitions status with timestamps', async () => {
      prisma.quotation.update.mockResolvedValue({
        id: 'q1',
        status: 'REVIEWED',
      });
      const now = new Date();
      await repo.setStatus('q1', 'REVIEWED' as any, { reviewedAt: now });
      expect(prisma.quotation.update).toHaveBeenCalledWith({
        where: { id: 'q1' },
        data: { status: 'REVIEWED', reviewedAt: now },
        include: expect.any(Object),
      });
    });
  });

  describe('updateDraft', () => {
    it('updates draft quotation', async () => {
      prisma.quotation.update.mockResolvedValue({ id: 'q1' });
      await repo.updateDraft('q1', { notes: 'Updated' });
      expect(prisma.quotation.update).toHaveBeenCalledWith({
        where: { id: 'q1' },
        data: { notes: 'Updated' },
        include: expect.any(Object),
      });
    });

    it('replaces items when provided', async () => {
      prisma.quotation.update.mockResolvedValue({ id: 'q1' });
      await repo.updateDraft('q1', {
        items: [{ rfqItemId: 'ri1', unitPrice: 15 }],
      });
      expect(prisma.quotation.update).toHaveBeenCalledWith({
        where: { id: 'q1' },
        data: expect.objectContaining({
          items: {
            deleteMany: {},
            create: [
              expect.objectContaining({ rfqItemId: 'ri1', unitPrice: 15 }),
            ],
          },
        }),
        include: expect.any(Object),
      });
    });
  });

  describe('findByIdInOrg', () => {
    it('returns null when not found', async () => {
      prisma.quotation.findFirst.mockResolvedValue(null);
      await expect(repo.findByIdInOrg('q1', 'org1')).resolves.toBeNull();
    });

    it('returns quotation when found', async () => {
      prisma.quotation.findFirst.mockResolvedValue({ id: 'q1' });
      await expect(repo.findByIdInOrg('q1', 'org1')).resolves.toEqual({
        id: 'q1',
      });
    });
  });

  describe('findById', () => {
    it('returns quotation with RFQ', async () => {
      prisma.quotation.findFirst.mockResolvedValue({ id: 'q1', rfq: {} });
      await expect(repo.findById('q1')).resolves.toEqual({ id: 'q1', rfq: {} });
    });
  });

  describe('findItemsByIds', () => {
    it('returns items with parent quotation', async () => {
      prisma.quotationItem.findMany.mockResolvedValue([
        { id: 'qi1', quotation: {} },
      ]);
      await expect(repo.findItemsByIds(['qi1'], 'rfq1')).resolves.toEqual([
        { id: 'qi1', quotation: {} },
      ]);
    });
  });

  describe('findByRfqOrgPage', () => {
    it('returns paginated quotations for pharmacy', async () => {
      prisma.quotation.findMany.mockResolvedValue([{ id: 'q1' }]);
      prisma.quotation.count.mockResolvedValue(1);
      const [rows, total] = await repo.findByRfqOrgPage(
        'org1',
        {},
        { orderBy: { createdAt: 'desc' }, skip: 0, take: 10 },
      );
      expect(rows).toEqual([{ id: 'q1' }]);
      expect(total).toBe(1);
    });
  });

  describe('findOrgQuotationsPage', () => {
    it('returns paginated quotations for supplier', async () => {
      prisma.quotation.findMany.mockResolvedValue([{ id: 'q1' }]);
      prisma.quotation.count.mockResolvedValue(1);
      const [rows, total] = await repo.findOrgQuotationsPage(
        'org1',
        {},
        { orderBy: { createdAt: 'desc' }, skip: 0, take: 10 },
      );
      expect(rows).toEqual([{ id: 'q1' }]);
      expect(total).toBe(1);
    });
  });

  describe('findForRfq', () => {
    it('returns latest version per supplier', async () => {
      prisma.quotation.findMany.mockResolvedValue([
        { id: 'q1', organizationId: 's1', externalSupplierId: null },
      ]);
      const result = await repo.findForRfq('rfq1');
      expect(result).toHaveLength(1);
    });
  });

  describe('findAllVersionsForRfq', () => {
    it('returns all versions', async () => {
      prisma.quotation.findMany.mockResolvedValue([{ id: 'q1' }]);
      await expect(repo.findAllVersionsForRfq('rfq1')).resolves.toEqual([
        { id: 'q1' },
      ]);
    });
  });

  describe('findVersionsForRfqBySupplier', () => {
    it('returns versions for a supplier', async () => {
      prisma.quotation.findMany.mockResolvedValue([{ id: 'q1' }]);
      await expect(
        repo.findVersionsForRfqBySupplier('rfq1', 's1'),
      ).resolves.toEqual([{ id: 'q1' }]);
    });
  });
});
