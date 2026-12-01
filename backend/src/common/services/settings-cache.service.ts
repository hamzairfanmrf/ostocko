import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { OrganizationVerificationActivationPolicy } from '@db';
import { PlatformSettingsRepository } from '@/repositories/platform-settings.repository';

export interface CachedSettings {
  platformName: string;
  supportEmail: string;
  platformUrl: string;
  supportPhone: string | null;
  logoUrl: string | null;
  logoLightUrl: string | null;
  logoDarkUrl: string | null;
  logoIconUrl: string | null;
  logoIconDarkUrl: string | null;
  faviconUrl: string | null;
  ogImageUrl: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  mailFromAddress: string | null;
  mailFromName: string | null;
  mailReplyToAddress: string | null;
  mailReplyToName: string | null;
  mailHeaders: Record<string, string> | null;
  allowSelfRegistration: boolean;
  requireEmailVerification: boolean;
  enableAuditLogging: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string | null;
  maxUsersPerOrganization: number | null;
  billingEnabled: boolean;
  billingMode: 'sandbox' | 'production';
  requireSubscriptionPharmacy: boolean;
  requireSubscriptionSupplier: boolean;
  subscriptionRequirementEffectiveAtPharmacy: Date | null;
  subscriptionRequirementEffectiveAtSupplier: Date | null;
  organizationVerificationEnabled: boolean;
  organizationVerificationActivationPolicy: OrganizationVerificationActivationPolicy;
  organizationVerificationGracePeriodDays: number | null;
  privacyPolicy: string | null;
  termsOfService: string | null;
  privacyPolicyUpdatedAt: Date | null;
  termsOfServiceUpdatedAt: Date | null;
  socialLinkedinUrl: string | null;
  socialTwitterUrl: string | null;
  socialFacebookUrl: string | null;
  socialInstagramUrl: string | null;
}

/**
 * Global settings cache service using in-memory caching.
 * Settings are loaded once on startup and cached until explicitly invalidated.
 * This avoids repeated database queries for settings on every request.
 */
@Injectable()
export class SettingsCacheService implements OnModuleInit {
  private readonly logger = new Logger(SettingsCacheService.name);
  private cache: CachedSettings | null = null;

  constructor(private readonly settingsRepo: PlatformSettingsRepository) {}

  async onModuleInit() {
    await this.loadSettings();
  }

  /**
   * Get cached settings. Returns defaults if no settings exist in DB.
   */
  async getSettings(): Promise<CachedSettings> {
    if (!this.cache) {
      await this.loadSettings();
    }
    return this.cache!;
  }

  /**
   * Invalidate cache and reload from database.
   * Call this after updating settings in the admin panel.
   */
  async invalidateCache(): Promise<void> {
    this.logger.log('Invalidating settings cache');
    await this.loadSettings();
  }

  /**
   * Load settings from database and cache them.
   */
  private async loadSettings(): Promise<void> {
    const settings = await this.settingsRepo.findFirst();

    this.cache = {
      platformName: settings?.platformName ?? 'PharmaProc',
      supportEmail: settings?.supportEmail ?? 'support@pharmaproc.com',
      platformUrl: settings?.platformUrl ?? 'https://app.pharmaproc.com',
      supportPhone: settings?.supportPhone ?? null,
      logoUrl: settings?.logoUrl ?? null,
      logoLightUrl:
        (settings as unknown as { logoLightUrl?: string | null })
          ?.logoLightUrl ?? null,
      logoDarkUrl:
        (settings as unknown as { logoDarkUrl?: string | null })?.logoDarkUrl ??
        null,
      logoIconUrl:
        (settings as unknown as { logoIconUrl?: string | null })?.logoIconUrl ??
        null,
      logoIconDarkUrl:
        (settings as unknown as { logoIconDarkUrl?: string | null })
          ?.logoIconDarkUrl ?? null,
      faviconUrl: settings?.faviconUrl ?? null,
      ogImageUrl: settings?.ogImageUrl ?? null,
      seoTitle: settings?.seoTitle ?? null,
      seoDescription: settings?.seoDescription ?? null,
      mailFromAddress: settings?.mailFromAddress ?? null,
      mailFromName: settings?.mailFromName ?? null,
      mailReplyToAddress: settings?.mailReplyToAddress ?? null,
      mailReplyToName: settings?.mailReplyToName ?? null,
      mailHeaders:
        (settings?.mailHeaders as Record<string, string> | null) ?? null,
      allowSelfRegistration: settings?.allowSelfRegistration ?? true,
      requireEmailVerification: settings?.requireEmailVerification ?? true,
      enableAuditLogging: settings?.enableAuditLogging ?? true,
      maintenanceMode: settings?.maintenanceMode ?? false,
      maintenanceMessage: settings?.maintenanceMessage ?? null,
      maxUsersPerOrganization: settings?.maxUsersPerOrganization ?? 100,
      billingEnabled: settings?.billingEnabled ?? false,
      billingMode:
        settings?.billingMode === 'production' ? 'production' : 'sandbox',
      requireSubscriptionPharmacy:
        settings?.requireSubscriptionPharmacy ?? false,
      requireSubscriptionSupplier:
        settings?.requireSubscriptionSupplier ?? false,
      subscriptionRequirementEffectiveAtPharmacy:
        settings?.subscriptionRequirementEffectiveAtPharmacy ?? null,
      subscriptionRequirementEffectiveAtSupplier:
        settings?.subscriptionRequirementEffectiveAtSupplier ?? null,
      organizationVerificationEnabled:
        settings?.organizationVerificationEnabled ?? false,
      organizationVerificationActivationPolicy:
        settings?.organizationVerificationActivationPolicy ??
        OrganizationVerificationActivationPolicy.IMMEDIATE,
      organizationVerificationGracePeriodDays:
        settings?.organizationVerificationGracePeriodDays ?? 30,
      privacyPolicy:
        (settings as unknown as { privacyPolicy?: string | null })
          ?.privacyPolicy ?? null,
      termsOfService:
        (settings as unknown as { termsOfService?: string | null })
          ?.termsOfService ?? null,
      privacyPolicyUpdatedAt:
        (settings as unknown as { privacyPolicyUpdatedAt?: Date | null })
          ?.privacyPolicyUpdatedAt ?? null,
      termsOfServiceUpdatedAt:
        (settings as unknown as { termsOfServiceUpdatedAt?: Date | null })
          ?.termsOfServiceUpdatedAt ?? null,
      socialLinkedinUrl:
        (settings as unknown as { socialLinkedinUrl?: string | null })
          ?.socialLinkedinUrl ?? null,
      socialTwitterUrl:
        (settings as unknown as { socialTwitterUrl?: string | null })
          ?.socialTwitterUrl ?? null,
      socialFacebookUrl:
        (settings as unknown as { socialFacebookUrl?: string | null })
          ?.socialFacebookUrl ?? null,
      socialInstagramUrl:
        (settings as unknown as { socialInstagramUrl?: string | null })
          ?.socialInstagramUrl ?? null,
    };

    this.logger.log('Settings loaded and cached');
  }
}
