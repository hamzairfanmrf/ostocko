import { Test, TestingModule } from '@nestjs/testing';
import {
  PurchaseOrderController,
  PurchaseOrderByRfqController,
} from './purchase-order.controller';
import { PurchaseOrderService } from './purchase-order.service';

describe('PurchaseOrderController', () => {
  let controller: PurchaseOrderController;
  let rfqController: PurchaseOrderByRfqController;
  let service: {
    listAll: jest.Mock;
    findById: jest.Mock;
    listForRfq: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      listAll: jest.fn(),
      findById: jest.fn(),
      listForRfq: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [PurchaseOrderController, PurchaseOrderByRfqController],
      providers: [{ provide: PurchaseOrderService, useValue: service }],
    }).compile();

    controller = module.get(PurchaseOrderController);
    rfqController = module.get(PurchaseOrderByRfqController);
  });

  describe('listAll', () => {
    it('delegates to service with the query', async () => {
      const user = {
        organizationId: 'org1',
        organization: { type: 'PHARMACY' },
      } as any;
      service.listAll.mockResolvedValue({
        data: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
      await expect(controller.listAll(user, {} as any)).resolves.toEqual({
        data: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
      expect(service.listAll).toHaveBeenCalledWith(user, {});
    });
  });

  describe('findById', () => {
    it('delegates to service', async () => {
      const user = {
        organizationId: 'org1',
        organization: { type: 'PHARMACY' },
      } as any;
      service.findById.mockResolvedValue({ id: 'po1' });
      await expect(controller.findById(user, 'po1')).resolves.toEqual({
        id: 'po1',
      });
    });
  });

  describe('listForRfq', () => {
    it('delegates to service', async () => {
      const user = {
        organizationId: 'org1',
        organization: { type: 'PHARMACY' },
      } as any;
      service.listForRfq.mockResolvedValue([{ id: 'po1' }]);
      await expect(rfqController.listForRfq(user, 'rfq1')).resolves.toEqual([
        { id: 'po1' },
      ]);
    });
  });
});
