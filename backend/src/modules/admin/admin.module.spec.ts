import { Test } from '@nestjs/testing';
import { AdminModule } from './admin.module';
import { EmailService } from '@/modules/email/email.service';
import { MockRepositoriesModule } from '@/test/mock-repositories.module';
import { ActivityService } from '@/modules/activity/activity.service';

describe('AdminModule', () => {
  it('compiles the module with mocked dependencies', async () => {
    const module = await Test.createTestingModule({
      imports: [MockRepositoriesModule, AdminModule],
    })
      .overrideProvider('EMAIL_PROVIDER')
      .useValue({ send: jest.fn() })
      .overrideProvider(EmailService)
      .useValue({ sendVerificationEmail: jest.fn() })
      .overrideProvider(ActivityService)
      .useValue({ record: jest.fn() })
      .compile();

    expect(module).toBeDefined();
  });
});
