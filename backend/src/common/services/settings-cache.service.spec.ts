import { Test, TestingModule } from '@nestjs/testing';
import { SettingsCacheService } from './settings-cache.service';
import { PlatformSettingsRepository } from '@/repositories/platform-settings.repository';

describe('SettingsCacheService', () => {
  let service: SettingsCacheService;
  let repo: { findFirst: jest.Mock };

  beforeEach(async () => {
    repo = { findFirst: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettingsCacheService,
        { provide: PlatformSettingsRepository, useValue: repo },
      ],
    }).compile();

    service = module.get(SettingsCacheService);
  });

  it('loads settings from repo on init', async () => {
    repo.findFirst.mockResolvedValue({
      platformName: 'MyPharma',
      supportEmail: 'help@mypharma.com',
      platformUrl: 'https://mypharma.com',
      allowSelfRegistration: false,
      requireEmailVerification: false,
      enableAuditLogging: false,
      maintenanceMode: true,
      maintenanceMessage: 'Down for maintenance',
      maxUsersPerOrganization: 500,
    });

    await service.onModuleInit();

    const settings = await service.getSettings();
    expect(settings.platformName).toBe('MyPharma');
    expect(settings.supportEmail).toBe('help@mypharma.com');
    expect(settings.maintenanceMode).toBe(true);
  });

  it('returns defaults when no settings in DB', async () => {
    repo.findFirst.mockResolvedValue(null);

    await service.onModuleInit();

    const settings = await service.getSettings();
    expect(settings.platformName).toBe('PharmaProc');
    expect(settings.supportEmail).toBe('support@pharmaproc.com');
    expect(settings.allowSelfRegistration).toBe(true);
    expect(settings.maintenanceMode).toBe(false);
    expect(settings.maxUsersPerOrganization).toBe(100);
  });

  it('loads settings on first getSettings if not loaded', async () => {
    repo.findFirst.mockResolvedValue({
      platformName: 'OnDemand',
      supportEmail: 'help@ondemand.com',
      platformUrl: 'https://ondemand.com',
      allowSelfRegistration: true,
      requireEmailVerification: true,
      enableAuditLogging: true,
      maintenanceMode: false,
      maintenanceMessage: null,
      maxUsersPerOrganization: null,
    });

    const settings = await service.getSettings();
    expect(settings.platformName).toBe('OnDemand');
    expect(settings.maxUsersPerOrganization).toBe(100);
  });

  it('invalidateCache reloads settings', async () => {
    repo.findFirst.mockResolvedValueOnce({
      platformName: 'Old Name',
      supportEmail: 'old@example.com',
      platformUrl: 'https://old.com',
      allowSelfRegistration: true,
      requireEmailVerification: true,
      enableAuditLogging: true,
      maintenanceMode: false,
      maintenanceMessage: null,
      maxUsersPerOrganization: 100,
    });
    repo.findFirst.mockResolvedValueOnce({
      platformName: 'New Name',
      supportEmail: 'new@example.com',
      platformUrl: 'https://new.com',
      allowSelfRegistration: true,
      requireEmailVerification: true,
      enableAuditLogging: true,
      maintenanceMode: false,
      maintenanceMessage: null,
      maxUsersPerOrganization: 100,
    });

    await service.onModuleInit();
    const before = await service.getSettings();
    expect(before.platformName).toBe('Old Name');

    await service.invalidateCache();
    const after = await service.getSettings();
    expect(after.platformName).toBe('New Name');
  });
});
