import { Test, TestingModule } from '@nestjs/testing';
import { SupplierAwardController } from './supplier-award.controller';
import { AwardReadService } from './award-read.service';

describe('SupplierAwardController', () => {
  let controller: SupplierAwardController;
  let service: { listOwn: jest.Mock };

  const supplierUser = {
    id: 'u1',
    organizationId: 'org1',
    organization: { type: 'SUPPLIER' },
  };

  beforeEach(async () => {
    service = { listOwn: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SupplierAwardController],
      providers: [{ provide: AwardReadService, useValue: service }],
    }).compile();

    controller = module.get(SupplierAwardController);
  });

  describe('listOwn', () => {
    it('delegates to read service', async () => {
      service.listOwn.mockResolvedValue({ data: [{ id: 'a1' }], total: 1 });
      const result = await controller.listOwn(supplierUser as any, {});
      expect(result).toEqual({ data: [{ id: 'a1' }], total: 1 });
      expect(service.listOwn).toHaveBeenCalledWith(supplierUser, {});
    });
  });
});
