import { Test, TestingModule } from '@nestjs/testing';
import { PurchaseOrderService } from './purchase-order.service';
import { PurchaseOrderRepository } from '@/repositories';

describe('PurchaseOrderService', () => {
  let service: PurchaseOrderService;
  let poRepo: {
    findOrgPage: jest.Mock;
    listAll: jest.Mock;
    listForRfq: jest.Mock;
    findById: jest.Mock;
  };

  const pharmacyUser = {
    id: 'u1',
    organizationId: 'org1',
    organization: { type: 'PHARMACY' },
  } as any;

  beforeEach(async () => {
    poRepo = {
      findOrgPage: jest.fn(),
      listAll: jest.fn(),
      listForRfq: jest.fn(),
      findById: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PurchaseOrderService,
        { provide: PurchaseOrderRepository, useValue: poRepo },
      ],
    }).compile();

    service = module.get(PurchaseOrderService);
  });

  describe('listAll', () => {
    it('returns a paginated result for the pharmacy org', async () => {
      poRepo.findOrgPage.mockResolvedValue([[{ id: 'po1' }], 1]);
      const result = await service.listAll(pharmacyUser, {});
      expect(result).toHaveProperty('data', [{ id: 'po1' }]);
      expect(result).toHaveProperty('total', 1);
      expect(poRepo.findOrgPage).toHaveBeenCalledWith(
        'org1',
        {
          status: undefined,
          search: undefined,
          dateFrom: undefined,
          dateTo: undefined,
          dateField: undefined,
        },
        { orderBy: { createdAt: 'desc' }, skip: 0, take: 20 },
      );
    });

    it('throws for non-pharmacy users', async () => {
      const supplierUser = {
        organizationId: 's1',
        organization: { type: 'SUPPLIER' },
      } as any;
      await expect(service.listAll(supplierUser, {} as any)).rejects.toThrow();
    });
  });

  describe('listForRfq', () => {
    it('returns POs for an RFQ', async () => {
      poRepo.listForRfq.mockResolvedValue([{ id: 'po1' }]);
      const result = await service.listForRfq(pharmacyUser, 'rfq1');
      expect(result).toEqual([{ id: 'po1' }]);
      expect(poRepo.listForRfq).toHaveBeenCalledWith('org1', 'rfq1');
    });
  });

  describe('findById', () => {
    it('returns PO when found', async () => {
      poRepo.findById.mockResolvedValue({ id: 'po1' });
      const result = await service.findById(pharmacyUser, 'po1');
      expect(result).toEqual({ id: 'po1' });
    });

    it('throws when PO not found', async () => {
      poRepo.findById.mockResolvedValue(null);
      await expect(service.findById(pharmacyUser, 'po1')).rejects.toThrow();
    });
  });
});
