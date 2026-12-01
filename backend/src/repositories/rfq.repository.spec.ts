import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { RfqRepository } from './rfq.repository';

describe('RfqRepository', () => {
  let repo: RfqRepository;
  let prisma: {
    rfq: {
      count: jest.Mock;
      create: jest.Mock;
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      rfq: {
        count: jest.fn(),
        create: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [RfqRepository, { provide: PrismaService, useValue: prisma }],
    }).compile();

    repo = module.get(RfqRepository);
  });

  describe('countForOrgInYear', () => {
    it('returns count', async () => {
      prisma.rfq.count.mockResolvedValue(5);
      const result = await repo.countForOrgInYear('org1', 2026);
      expect(result).toBe(5);
      expect(prisma.rfq.count).toHaveBeenCalled();
    });
  });

  describe('create', () => {
    it('creates an RFQ with items and suppliers', async () => {
      const input = {
        rfqNumber: 'RFQ-2026-00001',
        title: 'Test',
        description: 'Desc',
        deadline: new Date(),
        requiredDeliveryDate: new Date(),
        organizationId: 'org1',
        createdById: 'u1',
        targetSuppliers: ['s1'],
        items: [{ productName: 'Item', quantity: 10 }],
      };
      prisma.rfq.create.mockResolvedValue({ id: 'rfq1' });
      const result = await repo.create(input);
      expect(result).toEqual({ id: 'rfq1' });
      expect(prisma.rfq.create).toHaveBeenCalledWith({
        data: {
          rfqNumber: 'RFQ-2026-00001',
          title: 'Test',
          description: 'Desc',
          deadline: expect.any(Date),
          requiredDeliveryDate: expect.any(Date),
          organizationId: 'org1',
          createdById: 'u1',
          targetSuppliers: ['s1'],
          type: 'STANDARD',
          maxQuotations: null,
          items: {
            create: [{ productName: 'Item', quantity: 10 }],
          },
        },
        include: expect.any(Object),
      });
    });
  });

  describe('findByIdInOrg', () => {
    it('returns null when not found', async () => {
      prisma.rfq.findFirst.mockResolvedValue(null);
      await expect(repo.findByIdInOrg('rfq1', 'org1')).resolves.toBeNull();
    });

    it('returns RFQ when found', async () => {
      const rfq = { id: 'rfq1' };
      prisma.rfq.findFirst.mockResolvedValue(rfq);
      await expect(repo.findByIdInOrg('rfq1', 'org1')).resolves.toEqual(rfq);
    });
  });

  describe('findByIdForSupplier', () => {
    it('returns RFQ visible to supplier', async () => {
      prisma.rfq.findFirst.mockResolvedValue({ id: 'rfq1' });
      await expect(repo.findByIdForSupplier('rfq1')).resolves.toEqual({
        id: 'rfq1',
      });
    });
  });

  describe('setStatus', () => {
    it('updates status', async () => {
      prisma.rfq.update.mockResolvedValue({ id: 'rfq1', status: 'SENT' });
      const result = await repo.setStatus('rfq1', 'SENT');
      expect(result).toEqual({ id: 'rfq1', status: 'SENT' });
      expect(prisma.rfq.update).toHaveBeenCalledWith({
        where: { id: 'rfq1' },
        data: { status: 'SENT' },
        include: expect.any(Object),
      });
    });

    it('sets sentAt when provided', async () => {
      const now = new Date();
      await repo.setStatus('rfq1', 'SENT', { sentAt: now });
      expect(prisma.rfq.update).toHaveBeenCalledWith({
        where: { id: 'rfq1' },
        data: { status: 'SENT', sentAt: now },
        include: expect.any(Object),
      });
    });
  });

  describe('updateDraft', () => {
    it('updates draft fields', async () => {
      prisma.rfq.update.mockResolvedValue({ id: 'rfq1' });
      await repo.updateDraft('rfq1', { title: 'Updated' });
      expect(prisma.rfq.update).toHaveBeenCalledWith({
        where: { id: 'rfq1' },
        data: { title: 'Updated' },
        include: expect.any(Object),
      });
    });
  });

  describe('findOrgRfqsPage', () => {
    it('returns paginated RFQs', async () => {
      prisma.rfq.findMany.mockResolvedValue([{ id: 'rfq1' }]);
      prisma.rfq.count.mockResolvedValue(1);
      const [rows, total] = await repo.findOrgRfqsPage(
        'org1',
        {},
        { orderBy: { createdAt: 'desc' }, skip: 0, take: 10 },
      );
      expect(rows).toEqual([{ id: 'rfq1' }]);
      expect(total).toBe(1);
    });
  });

  describe('findSupplierInvitedPage', () => {
    it('returns paginated RFQs for supplier', async () => {
      prisma.rfq.findMany.mockResolvedValue([{ id: 'rfq1' }]);
      prisma.rfq.count.mockResolvedValue(1);
      const [rows, total] = await repo.findSupplierInvitedPage(
        's1',
        {},
        { orderBy: { createdAt: 'desc' }, skip: 0, take: 10 },
      );
      expect(rows).toEqual([{ id: 'rfq1' }]);
      expect(total).toBe(1);
    });
  });

  describe('findById', () => {
    it('returns RFQ with org info for admin', async () => {
      prisma.rfq.findFirst.mockResolvedValue({ id: 'rfq1', organization: {} });
      await expect(repo.findById('rfq1')).resolves.toEqual({
        id: 'rfq1',
        organization: {},
      });
    });
  });

  describe('findAllRfqsPage', () => {
    it('returns paginated RFQs for admin', async () => {
      prisma.rfq.findMany.mockResolvedValue([{ id: 'rfq1' }]);
      prisma.rfq.count.mockResolvedValue(1);
      const [rows, total] = await repo.findAllRfqsPage(
        {},
        { orderBy: { createdAt: 'desc' }, skip: 0, take: 10 },
      );
      expect(rows).toEqual([{ id: 'rfq1' }]);
      expect(total).toBe(1);
    });
  });
});
