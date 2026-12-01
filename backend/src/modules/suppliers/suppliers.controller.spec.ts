import { Test, TestingModule } from '@nestjs/testing';
import { SuppliersController } from './suppliers.controller';
import { SuppliersService } from './suppliers.service';

describe('SuppliersController', () => {
  let controller: SuppliersController;
  let service: { list: jest.Mock; getById: jest.Mock };

  beforeEach(async () => {
    service = { list: jest.fn(), getById: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SuppliersController],
      providers: [{ provide: SuppliersService, useValue: service }],
    }).compile();

    controller = module.get(SuppliersController);
  });

  describe('list', () => {
    it('delegates to service with orgId', async () => {
      const user = {
        organizationId: 'org1',
        organization: { type: 'PHARMACY' },
      } as any;
      const query = { page: 1, limit: 10 } as any;
      service.list.mockResolvedValue({ data: [], meta: {} });
      await controller.list(user, query);
      expect(service.list).toHaveBeenCalledWith('org1', query);
    });
  });

  describe('getById', () => {
    it('delegates to service with orgId', async () => {
      const user = {
        organizationId: 'org1',
        organization: { type: 'PHARMACY' },
      } as any;
      service.getById.mockResolvedValue({ id: 's1' });
      await controller.getById(user, 's1');
      expect(service.getById).toHaveBeenCalledWith('org1', 's1');
    });
  });
});
