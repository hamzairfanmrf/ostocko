import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { PurchaseOrderRepository } from './purchase-order.repository';

describe('PurchaseOrderRepository', () => {
  let repo: PurchaseOrderRepository;
  let prisma: {
    purchaseOrder: {
      count: jest.Mock;
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      purchaseOrder: {
        count: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PurchaseOrderRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repo = module.get(PurchaseOrderRepository);
  });

  describe('generatePoNumber', () => {
    it('generates sequential PO number', async () => {
      prisma.purchaseOrder.count.mockResolvedValue(0);
      const result = await repo.generatePoNumber(prisma as any, 'org1');
      expect(result).toMatch(/^PO-\d{4}-00001$/);
      expect(prisma.purchaseOrder.count).toHaveBeenCalled();
    });

    it('increments sequence for existing POs', async () => {
      prisma.purchaseOrder.count.mockResolvedValue(12);
      const result = await repo.generatePoNumber(prisma as any, 'org1');
      expect(result).toMatch(/^PO-\d{4}-00013$/);
    });
  });

  describe('createWithItems', () => {
    it('creates PO with line items inside transaction', async () => {
      const tx = {
        purchaseOrder: {
          create: jest
            .fn()
            .mockResolvedValue({ id: 'po1', poNumber: 'PO-2026-00001' }),
        },
      };
      const input = {
        poNumber: 'PO-2026-00001',
        organizationId: 'org1',
        supplierOrgId: 's1',
        rfqId: 'rfq1',
        createdById: 'u1',
        items: [
          {
            rfqItemId: 'ri1',
            quotationItemId: 'qi1',
            quantity: 10,
            unitPrice: 5,
          },
        ],
      };
      const result = await repo.createWithItems(tx as any, input);
      expect(result).toEqual({ id: 'po1', poNumber: 'PO-2026-00001' });
      expect(tx.purchaseOrder.create).toHaveBeenCalledWith({
        data: {
          poNumber: 'PO-2026-00001',
          organizationId: 'org1',
          supplierOrgId: 's1',
          externalSupplierId: undefined,
          rfqId: 'rfq1',
          createdById: 'u1',
          items: {
            create: [
              {
                rfqItemId: 'ri1',
                quotationItemId: 'qi1',
                quantity: 10,
                unitPrice: 5,
              },
            ],
          },
        },
        select: { id: true, poNumber: true },
      });
    });
  });

  describe('listAll', () => {
    it('returns all POs for org', async () => {
      prisma.purchaseOrder.findMany.mockResolvedValue([{ id: 'po1' }]);
      await expect(repo.listAll('org1')).resolves.toEqual([{ id: 'po1' }]);
    });
  });

  describe('listForRfq', () => {
    it('returns POs for RFQ scoped to org', async () => {
      prisma.purchaseOrder.findMany.mockResolvedValue([{ id: 'po1' }]);
      await expect(repo.listForRfq('org1', 'rfq1')).resolves.toEqual([
        { id: 'po1' },
      ]);
    });
  });

  describe('findById', () => {
    it('returns null when not found', async () => {
      prisma.purchaseOrder.findFirst.mockResolvedValue(null);
      await expect(repo.findById('org1', 'po1')).resolves.toBeNull();
    });

    it('returns PO when found', async () => {
      const po = { id: 'po1' };
      prisma.purchaseOrder.findFirst.mockResolvedValue(po);
      await expect(repo.findById('org1', 'po1')).resolves.toEqual(po);
    });
  });
});
