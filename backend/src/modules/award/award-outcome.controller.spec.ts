import { Test, TestingModule } from '@nestjs/testing';
import { AwardOutcomeController } from './award-outcome.controller';
import { AwardOutcomeService } from './award-outcome.service';

describe('AwardOutcomeController', () => {
  let controller: AwardOutcomeController;
  let service: { recordOutcome: jest.Mock };

  const pharmacyUser = {
    id: 'u1',
    organizationId: 'org1',
    organization: { type: 'PHARMACY' },
  };

  beforeEach(async () => {
    service = { recordOutcome: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AwardOutcomeController],
      providers: [{ provide: AwardOutcomeService, useValue: service }],
    }).compile();

    controller = module.get(AwardOutcomeController);
  });

  describe('recordOutcome', () => {
    it('delegates to service', async () => {
      const dto = { deliveredQuantity: 50 };
      service.recordOutcome.mockResolvedValue({ id: 'a1' });
      const result = await controller.recordOutcome(
        pharmacyUser as any,
        'a1',
        dto,
      );
      expect(result).toEqual({ id: 'a1' });
      expect(service.recordOutcome).toHaveBeenCalledWith(
        pharmacyUser,
        'a1',
        dto,
      );
    });
  });
});
