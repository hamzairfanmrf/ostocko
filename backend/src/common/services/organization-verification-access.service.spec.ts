import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { OrganizationVerificationStatus } from '@db';
import { OrganizationVerificationAccessService } from './organization-verification-access.service';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import { OrganizationVerificationRepository } from '@/repositories/organization-verification.repository';

const DEFAULT_SETTINGS = {
  organizationVerificationEnabled: true,
  organizationVerificationActivationPolicy: 'IMMEDIATE',
  organizationVerificationGracePeriodDays: 30,
};

describe('OrganizationVerificationAccessService', () => {
  let service: OrganizationVerificationAccessService;
  let settingsCache: { getSettings: jest.Mock };

  beforeEach(async () => {
    settingsCache = {
      getSettings: jest.fn().mockResolvedValue(DEFAULT_SETTINGS),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationVerificationAccessService,
        { provide: SettingsCacheService, useValue: settingsCache },
        {
          provide: OrganizationVerificationRepository,
          useValue: { findVerificationStateByOrgId: jest.fn() },
        },
      ],
    }).compile();

    service = module.get(OrganizationVerificationAccessService);
  });

  describe('evaluate', () => {
    it('allows access when verification is globally disabled', async () => {
      settingsCache.getSettings.mockResolvedValue({
        ...DEFAULT_SETTINGS,
        organizationVerificationEnabled: false,
      });
      const state = await service.evaluate({});
      expect(state.marketplaceAllowed).toBe(true);
      expect(state.required).toBe(false);
      expect(state.reason).toBe('not_required');
    });

    it('allows access for a VERIFIED org', async () => {
      const state = await service.evaluate({
        verification: {
          status: OrganizationVerificationStatus.VERIFIED,
          verificationDeadline: null,
        },
      });
      expect(state.marketplaceAllowed).toBe(true);
      expect(state.reason).toBe('verified');
    });

    it('denies access for a SUSPENDED org', async () => {
      const state = await service.evaluate({
        verification: {
          status: OrganizationVerificationStatus.SUSPENDED,
          verificationDeadline: null,
        },
      });
      expect(state.marketplaceAllowed).toBe(false);
      expect(state.reason).toBe('suspended');
    });

    it('allows access while inside a persisted grace deadline', async () => {
      const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const state = await service.evaluate({
        verification: {
          status: OrganizationVerificationStatus.PENDING_VERIFICATION,
          verificationDeadline: future,
        },
      });
      expect(state.marketplaceAllowed).toBe(true);
      expect(state.reason).toBe('grace');
    });

    it('denies access once a persisted grace deadline has passed', async () => {
      const past = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const state = await service.evaluate({
        verification: {
          status: OrganizationVerificationStatus.PENDING_VERIFICATION,
          verificationDeadline: past,
        },
      });
      expect(state.marketplaceAllowed).toBe(false);
      expect(state.reason).toBe('pending');
    });

    it('denies access immediately under IMMEDIATE policy with no record', async () => {
      const state = await service.evaluate({});
      expect(state.marketplaceAllowed).toBe(false);
      expect(state.reason).toBe('pending');
      expect(state.verificationDeadline).toBeNull();
    });

    it('computes an effective grace deadline under GRACE_PERIOD with no record', async () => {
      settingsCache.getSettings.mockResolvedValue({
        ...DEFAULT_SETTINGS,
        organizationVerificationActivationPolicy: 'GRACE_PERIOD',
        organizationVerificationGracePeriodDays: 10,
      });
      const state = await service.evaluate({});
      expect(state.marketplaceAllowed).toBe(true);
      expect(state.reason).toBe('grace');
      expect(state.verificationDeadline).not.toBeNull();
    });
  });

  describe('assertMarketplaceAccess', () => {
    it('returns the state when allowed', async () => {
      const state = await service.assertMarketplaceAccess({
        verification: {
          status: OrganizationVerificationStatus.VERIFIED,
          verificationDeadline: null,
        },
      });
      expect(state.marketplaceAllowed).toBe(true);
    });

    it('throws ORGANIZATION_VERIFICATION_REQUIRED for a pending org', async () => {
      await expect(
        service.assertMarketplaceAccess({
          verification: {
            status: OrganizationVerificationStatus.PENDING_VERIFICATION,
            verificationDeadline: null,
          },
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.assertMarketplaceAccess({
          verification: {
            status: OrganizationVerificationStatus.PENDING_VERIFICATION,
            verificationDeadline: null,
          },
        }),
      ).rejects.toThrow('must complete verification');
    });

    it('throws ORG_SUSPENDED for a suspended org', async () => {
      await expect(
        service.assertMarketplaceAccess({
          verification: {
            status: OrganizationVerificationStatus.SUSPENDED,
            verificationDeadline: null,
          },
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.assertMarketplaceAccess({
          verification: {
            status: OrganizationVerificationStatus.SUSPENDED,
            verificationDeadline: null,
          },
        }),
      ).rejects.toThrow('has been suspended');
    });
  });

  describe('assertAllAccess', () => {
    it('resolves for a verified org', async () => {
      await expect(
        service.assertAllAccess({
          verification: {
            status: OrganizationVerificationStatus.VERIFIED,
            verificationDeadline: null,
          },
        }),
      ).resolves.toBeUndefined();
    });

    it('rejects a suspended org for ALL application access', async () => {
      await expect(
        service.assertAllAccess({
          verification: {
            status: OrganizationVerificationStatus.SUSPENDED,
            verificationDeadline: null,
          },
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        service.assertAllAccess({
          verification: {
            status: OrganizationVerificationStatus.SUSPENDED,
            verificationDeadline: null,
          },
        }),
      ).rejects.toThrow('has been suspended');
    });
  });

  describe('isPending', () => {
    it('is true for pending pipeline statuses and false otherwise', () => {
      expect(
        service.isPending(OrganizationVerificationStatus.PENDING_VERIFICATION),
      ).toBe(true);
      expect(
        service.isPending(OrganizationVerificationStatus.UNDER_REVIEW),
      ).toBe(true);
      expect(
        service.isPending(OrganizationVerificationStatus.ACTION_REQUIRED),
      ).toBe(true);
      expect(service.isPending(OrganizationVerificationStatus.VERIFIED)).toBe(
        false,
      );
      expect(service.isPending(null)).toBe(false);
    });
  });
});
