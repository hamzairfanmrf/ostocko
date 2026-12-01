import { Test, TestingModule } from '@nestjs/testing';
import { ExternalSuppliersController } from './external-suppliers.controller';
import { ExternalSuppliersService } from './external-suppliers.service';

describe('ExternalSuppliersController', () => {
  let controller: ExternalSuppliersController;
  let service: { create: jest.Mock; remove: jest.Mock };

  const pharmacyUser = {
    id: 'u1',
    organizationId: 'org1',
    organization: { type: 'PHARMACY' },
  };

  beforeEach(async () => {
    service = { create: jest.fn(), remove: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ExternalSuppliersController],
      providers: [{ provide: ExternalSuppliersService, useValue: service }],
    }).compile();

    controller = module.get(ExternalSuppliersController);
  });

  describe('create', () => {
    it('delegates to service', async () => {
      const dto = { name: 'Test Supplier' };
      service.create.mockResolvedValue({ id: 'es1', name: 'Test Supplier' });
      const result = await controller.create(pharmacyUser as any, dto);
      expect(result).toEqual({ id: 'es1', name: 'Test Supplier' });
      expect(service.create).toHaveBeenCalledWith(pharmacyUser, dto);
    });
  });

  describe('remove', () => {
    it('delegates to service', async () => {
      service.remove.mockResolvedValue({
        message: 'External supplier deleted successfully',
      });
      const result = await controller.remove(pharmacyUser as any, 'es1');
      expect(result).toEqual({
        message: 'External supplier deleted successfully',
      });
      expect(service.remove).toHaveBeenCalledWith(pharmacyUser, 'es1');
    });
  });
});
