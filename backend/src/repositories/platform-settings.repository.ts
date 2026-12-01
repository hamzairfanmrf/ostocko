import { Injectable } from '@nestjs/common';
import { OrganizationVerificationActivationPolicy, Prisma } from '@db';
import { PrismaService } from '@/prisma/prisma.service';

@Injectable()
export class PlatformSettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findFirst() {
    return (await this.prisma.platformSettings.findFirst()) ?? null;
  }

  async upsert(data: {
    platformName?: string;
    supportEmail?: string;
    platformUrl?: string;
    supportPhone?: string | null;
    logoUrl?: string | null;
    logoLightUrl?: string | null;
    logoDarkUrl?: string | null;
    logoIconUrl?: string | null;
    logoIconDarkUrl?: string | null;
    faviconUrl?: string | null;
    ogImageUrl?: string | null;
    seoTitle?: string | null;
    seoDescription?: string | null;
    mailFromAddress?: string | null;
    mailFromName?: string | null;
    mailReplyToAddress?: string | null;
    mailReplyToName?: string | null;
    mailHeaders?: Record<string, string> | null;
    allowSelfRegistration?: boolean;
    requireEmailVerification?: boolean;
    enableAuditLogging?: boolean;
    maintenanceMode?: boolean;
    maintenanceMessage?: string | null;
    maxUsersPerOrganization?: number;
    billingEnabled?: boolean;
    billingMode?: string;
    requireSubscriptionPharmacy?: boolean;
    requireSubscriptionSupplier?: boolean;
    subscriptionRequirementEffectiveAtPharmacy?: Date | null;
    subscriptionRequirementEffectiveAtSupplier?: Date | null;
    organizationVerificationEnabled?: boolean;
    organizationVerificationActivationPolicy?: OrganizationVerificationActivationPolicy;
    organizationVerificationGracePeriodDays?: number;
    privacyPolicy?: string | null;
    termsOfService?: string | null;
    privacyPolicyUpdatedAt?: Date | null;
    termsOfServiceUpdatedAt?: Date | null;
    socialLinkedinUrl?: string | null;
    socialTwitterUrl?: string | null;
    socialFacebookUrl?: string | null;
    socialInstagramUrl?: string | null;
  }) {
    const existing = await this.findFirst();

    // Prisma Json fields require InputJsonValue — cast null to Prisma.JsonNull if needed
    const normalized = {
      ...data,
      ...(data.mailHeaders !== undefined
        ? {
            mailHeaders:
              data.mailHeaders === null ? Prisma.JsonNull : data.mailHeaders,
          }
        : {}),
    } as typeof data & {
      mailHeaders?: Prisma.InputJsonValue | typeof Prisma.JsonNull;
    };

    if (!existing) {
      return this.prisma.platformSettings.create({ data: normalized as never });
    }

    return this.prisma.platformSettings.update({
      where: { id: existing.id },
      data: normalized as never,
    });
  }
}
