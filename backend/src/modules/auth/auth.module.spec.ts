import { Test } from '@nestjs/testing';
import { AuthModule } from './auth.module';
import { EmailService } from '@/modules/email/email.service';
import { MockRepositoriesModule } from '@/test/mock-repositories.module';

describe('AuthModule', () => {
  it('compiles the module with mocked dependencies', async () => {
    const module = await Test.createTestingModule({
      imports: [MockRepositoriesModule, AuthModule],
    })
      .overrideProvider(EmailService)
      .useValue({
        sendVerificationEmail: jest.fn(),
        sendPasswordResetEmail: jest.fn(),
        sendInvitationEmail: jest.fn(),
      })
      .overrideProvider('EMAIL_PROVIDER')
      .useValue({ send: jest.fn(), getName: jest.fn() })
      .compile();

    expect(module).toBeDefined();
  });
});
