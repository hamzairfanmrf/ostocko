import { Test, TestingModule } from '@nestjs/testing';
import { EmailService } from './email.service';
import { ConfigService } from '@nestjs/config';
import { SettingsCacheService } from '@/common/services/settings-cache.service';

describe('EmailService', () => {
  let service: EmailService;
  let provider: { send: jest.Mock };
  let config: jest.Mocked<ConfigService>;

  beforeEach(async () => {
    provider = { send: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmailService,
        { provide: 'EMAIL_PROVIDER', useValue: provider },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue('http://localhost:3000') },
        },
        {
          provide: SettingsCacheService,
          useValue: {
            getSettings: jest.fn().mockResolvedValue({
              platformUrl: undefined,
              platformName: 'Test',
              supportEmail: 'test@test.com',
              allowSelfRegistration: true,
              requireEmailVerification: true,
              enableAuditLogging: true,
              maintenanceMode: false,
              maintenanceMessage: null,
              maxUsersPerOrganization: null,
              mailFromAddress: null,
              mailFromName: null,
            }),
          },
        },
      ],
    }).compile();

    service = module.get<EmailService>(EmailService);
    config = module.get(ConfigService);
  });

  describe('sendVerificationEmail', () => {
    it('calls provider.send with verification link', async () => {
      await service.sendVerificationEmail('user@test.com', 'tok123');
      expect(provider.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'user@test.com',
          subject: 'Verify your email address',
        }),
      );
      const call = provider.send.mock.calls[0][0];
      expect(call.html).toContain('tok123');
      expect(call.text).toContain('tok123');
    });
  });

  describe('sendPasswordResetEmail', () => {
    it('calls provider.send with reset link', async () => {
      await service.sendPasswordResetEmail('user@test.com', 'reset-tok');
      expect(provider.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'user@test.com',
          subject: 'Reset your password',
        }),
      );
      const call = provider.send.mock.calls[0][0];
      expect(call.html).toContain('reset-tok');
    });
  });

  describe('sendInvitationEmail', () => {
    it('calls provider.send with invite link and org name', async () => {
      await service.sendInvitationEmail(
        'invited@test.com',
        'Pharma Co',
        'invite-tok',
      );
      expect(provider.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'invited@test.com',
        }),
      );
      const call = provider.send.mock.calls[0][0];
      expect(call.subject).toContain('Pharma Co');
      expect(call.html).toContain('invite-tok');
    });
  });

  it('uses APP_URL from config to build links', async () => {
    (config.get as jest.Mock).mockReturnValue('https://app.example.com');
    await service.sendVerificationEmail('u@e.com', 'tok');
    const call = provider.send.mock.calls[0][0];
    expect(call.html).toContain('https://app.example.com');
  });

  it('falls back to localhost:3000 when APP_URL not set', async () => {
    (config.get as jest.Mock).mockReturnValue(undefined);
    await service.sendVerificationEmail('u@e.com', 'tok');
    const call = provider.send.mock.calls[0][0];
    expect(call.html).toContain('http://localhost:3000');
  });
});
