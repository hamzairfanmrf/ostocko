import { Test, TestingModule } from '@nestjs/testing';
import { AwardController } from './award.controller';
import { AwardService } from './award.service';
import { AwardReadService } from './award-read.service';

describe('AwardController', () => {
  let controller: AwardController;
  let awardService: { award: jest.Mock; listForRfq: jest.Mock };
  let awardReadService: { procurementSummary: jest.Mock };

  const pharmacyUser = {
    id: 'u1',
    organizationId: 'org1',
    organization: { type: 'PHARMACY' },
  };

  beforeEach(async () => {
    awardService = { award: jest.fn(), listForRfq: jest.fn() };
    awardReadService = { procurementSummary: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AwardController],
      providers: [
        { provide: AwardService, useValue: awardService },
        { provide: AwardReadService, useValue: awardReadService },
      ],
    }).compile();

    controller = module.get(AwardController);
  });

  describe('award', () => {
    it('delegates to service', async () => {
      const dto = {
        allocations: [{ quotationItemId: 'qi1', awardedQuantity: 10 }],
      };
      awardService.award.mockResolvedValue([{ id: 'a1' }]);
      const result = await controller.award(pharmacyUser as any, 'rfq1', dto);
      expect(result).toEqual([{ id: 'a1' }]);
      expect(awardService.award).toHaveBeenCalledWith(
        pharmacyUser,
        'rfq1',
        dto,
      );
    });
  });

  describe('listForRfq', () => {
    it('delegates to service', async () => {
      awardService.listForRfq.mockResolvedValue([{ id: 'a1' }]);
      const result = await controller.listForRfq(pharmacyUser as any, 'rfq1');
      expect(result).toEqual([{ id: 'a1' }]);
      expect(awardService.listForRfq).toHaveBeenCalledWith(
        pharmacyUser,
        'rfq1',
      );
    });
  });

  describe('procurementSummary', () => {
    it('delegates to read service', async () => {
      awardReadService.procurementSummary.mockResolvedValue({
        rfqId: 'rfq1',
        items: [],
      });
      const result = await controller.procurementSummary(
        pharmacyUser as any,
        'rfq1',
      );
      expect(result).toEqual({ rfqId: 'rfq1', items: [] });
      expect(awardReadService.procurementSummary).toHaveBeenCalledWith(
        pharmacyUser,
        'rfq1',
      );
    });
  });
});
