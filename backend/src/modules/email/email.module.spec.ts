import { Test } from '@nestjs/testing';
import { EmailModule } from './email.module';
import { ConfigService } from '@nestjs/config';
import { Global, Module } from '@nestjs/common';
import { SettingsCacheService } from '@/common/services/settings-cache.service';

describe('EmailModule', () => {
  it('compiles with console provider (default)', async () => {
    const mockConfigService = {
      get: jest.fn((key: string, fallback?: any) => {
        if (key === 'EMAIL_PROVIDER') return 'console';
        return fallback;
      }),
    };

    @Global()
    @Module({
      providers: [
        { provide: ConfigService, useValue: mockConfigService },
        {
          provide: SettingsCacheService,
          useValue: { getSettings: jest.fn().mockResolvedValue({}) },
        },
      ],
      exports: [ConfigService, SettingsCacheService],
    })
    class MockConfigModule {}

    const module = await Test.createTestingModule({
      imports: [MockConfigModule, EmailModule],
    }).compile();

    expect(module).toBeDefined();
  });

  it('compiles with mailpit provider', async () => {
    const mockConfigService = {
      get: jest.fn((key: string, fallback?: any) => {
        if (key === 'EMAIL_PROVIDER') return 'mailpit';
        if (key === 'MAILPIT_HOST') return 'localhost';
        if (key === 'MAILPIT_PORT') return 1025;
        return fallback;
      }),
    };

    @Global()
    @Module({
      providers: [
        { provide: ConfigService, useValue: mockConfigService },
        {
          provide: SettingsCacheService,
          useValue: { getSettings: jest.fn().mockResolvedValue({}) },
        },
      ],
      exports: [ConfigService, SettingsCacheService],
    })
    class MockConfigModule {}

    const module = await Test.createTestingModule({
      imports: [MockConfigModule, EmailModule],
    }).compile();

    expect(module).toBeDefined();
  });

  it('compiles with resend provider', async () => {
    const mockConfigService = {
      get: jest.fn((key: string, fallback?: any) => {
        if (key === 'EMAIL_PROVIDER') return 'resend';
        if (key === 'RESEND_API_KEY') return 'test-api-key';
        if (key === 'EMAIL_FROM_ADDRESS') return 'noreply@test.com';
        return fallback;
      }),
    };

    @Global()
    @Module({
      providers: [
        { provide: ConfigService, useValue: mockConfigService },
        {
          provide: SettingsCacheService,
          useValue: { getSettings: jest.fn().mockResolvedValue({}) },
        },
      ],
      exports: [ConfigService, SettingsCacheService],
    })
    class MockConfigModule {}

    const module = await Test.createTestingModule({
      imports: [MockConfigModule, EmailModule],
    }).compile();

    expect(module).toBeDefined();
  });

  it('throws for unknown EMAIL_PROVIDER', async () => {
    const mockConfigService = {
      get: jest.fn((key: string, fallback?: any) => {
        if (key === 'EMAIL_PROVIDER') return 'unknown-provider';
        return fallback;
      }),
    };

    @Global()
    @Module({
      providers: [
        { provide: ConfigService, useValue: mockConfigService },
        {
          provide: SettingsCacheService,
          useValue: { getSettings: jest.fn().mockResolvedValue({}) },
        },
      ],
      exports: [ConfigService, SettingsCacheService],
    })
    class MockConfigModule {}

    await expect(
      Test.createTestingModule({
        imports: [MockConfigModule, EmailModule],
      }).compile(),
    ).rejects.toThrow('Unknown EMAIL_PROVIDER: unknown-provider');
  });
});
