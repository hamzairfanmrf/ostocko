import { Test, TestingModule } from '@nestjs/testing';
import { VerificationController } from './verification.controller';
import { AdminVerificationController } from './admin-verification.controller';
import { VerificationService } from './verification.service';
import { ActivityService } from '@/modules/activity/activity.service';

describe('VerificationModule', () => {
  let module: TestingModule;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      controllers: [VerificationController, AdminVerificationController],
      providers: [
        { provide: VerificationService, useValue: {} },
        { provide: ActivityService, useValue: { record: jest.fn() } },
      ],
    }).compile();
  });

  it('compiles', () => {
    expect(module.get(VerificationController)).toBeDefined();
    expect(module.get(AdminVerificationController)).toBeDefined();
  });
});
