import { Test, TestingModule } from '@nestjs/testing';
import { AwardController } from './award.controller';
import { AwardOutcomeController } from './award-outcome.controller';
import { SupplierAwardController } from './supplier-award.controller';
import { AwardService } from './award.service';
import { AwardReadService } from './award-read.service';
import { AwardOutcomeService } from './award-outcome.service';

describe('AwardModule', () => {
  let module: TestingModule;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      controllers: [
        AwardController,
        AwardOutcomeController,
        SupplierAwardController,
      ],
      providers: [
        { provide: AwardService, useValue: {} },
        { provide: AwardReadService, useValue: {} },
        { provide: AwardOutcomeService, useValue: {} },
      ],
    }).compile();
  });

  it('compiles', () => {
    expect(module.get(AwardController)).toBeDefined();
    expect(module.get(AwardOutcomeController)).toBeDefined();
    expect(module.get(SupplierAwardController)).toBeDefined();
  });
});
