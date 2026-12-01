import { Test } from '@nestjs/testing';
import { UsersModule } from './users.module';
import { EmailService } from '@/modules/email/email.service';
import { MockRepositoriesModule } from '@/test/mock-repositories.module';

describe('UsersModule', () => {
  it('compiles the module with mocked dependencies', async () => {
    const module = await Test.createTestingModule({
      imports: [MockRepositoriesModule, UsersModule],
    })
      .overrideProvider('EMAIL_PROVIDER')
      .useValue({ send: jest.fn() })
      .overrideProvider(EmailService)
      .useValue({ sendVerificationEmail: jest.fn() })
      .compile();

    expect(module).toBeDefined();
  });
});
