import { Test } from '@nestjs/testing';
import { OrganizationsModule } from './organizations.module';
import { EmailService } from '@/modules/email/email.service';
import { MockRepositoriesModule } from '@/test/mock-repositories.module';

describe('OrganizationsModule', () => {
  it('compiles the module with mocked dependencies', async () => {
    const module = await Test.createTestingModule({
      imports: [MockRepositoriesModule, OrganizationsModule],
    })
      .overrideProvider(EmailService)
      .useValue({ sendInvitationEmail: jest.fn() })
      .overrideProvider('EMAIL_PROVIDER')
      .useValue({ send: jest.fn(), getName: jest.fn() })
      .compile();

    expect(module).toBeDefined();
  });
});
