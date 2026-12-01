import { Injectable } from '@nestjs/common';
import { OrganizationType } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { SettingsCacheService } from './settings-cache.service';
import { raise } from '@/common/errors/app-errors';
import { ENTITLEMENT_STATUSES } from '@/modules/billing/billing.constants';

export interface OrgSubscriptionRestriction {
  /** Whether a subscription is required for the org's type (policy is ON). */
  required: boolean;
  /** Effective date for the org's type; null when enforced immediately. */
  effectiveAt: string | null;
  /** True when the policy is enforced and the org has no active subscription. */
  restricted: boolean;
}

/**
 * Org-facing subscription requirement policy (Phase 3.2).
 *
 * Reads the platform's per-org-type subscription requirements and decides
 * whether an organization is restricted. Admin configures the policy through
 * the platform settings (see UpdateSettingsDto), including an optional per
 * org-type "effective from" date (null = enforced immediately). Until that
 * date is reached the requirement is announced but not enforced.
 */
@Injectable()
export class SubscriptionRequirementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsCache: SettingsCacheService,
  ) {}

  /**
   * Full restriction state for an organization: whether the policy is on for
   * its type, when it takes effect, and whether it is currently enforced.
   */
  async getRestriction(
    organizationId: string,
  ): Promise<OrgSubscriptionRestriction> {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { type: true },
    });
    if (!org) {
      return { required: false, effectiveAt: null, restricted: false };
    }

    return this.getRestrictionForType(org.type, organizationId);
  }

  /** Restriction state for a known org type. */
  private async getRestrictionForType(
    organizationType: OrganizationType,
    organizationId: string,
  ): Promise<OrgSubscriptionRestriction> {
    const settings = await this.settingsCache.getSettings();

    const required =
      organizationType === 'PHARMACY'
        ? settings.requireSubscriptionPharmacy
        : settings.requireSubscriptionSupplier;
    if (!required) {
      return { required: false, effectiveAt: null, restricted: false };
    }

    const effectiveAt =
      organizationType === 'PHARMACY'
        ? settings.subscriptionRequirementEffectiveAtPharmacy
        : settings.subscriptionRequirementEffectiveAtSupplier;

    const enforced =
      effectiveAt === null || new Date() >= new Date(effectiveAt);

    // Once an effective date is in the future the policy is announced but not
    // yet enforceable, so the org is never restricted.
    if (!enforced) {
      return {
        required: true,
        effectiveAt: effectiveAt.toISOString(),
        restricted: false,
      };
    }

    const subscription = await this.prisma.organizationSubscription.findFirst({
      where: {
        organizationId,
        status: { in: [...ENTITLEMENT_STATUSES] },
      },
    });

    return {
      required: true,
      effectiveAt: null,
      restricted: !subscription,
    };
  }

  /** Whether the organization is currently restricted. */
  async isRestricted(organizationId: string): Promise<boolean> {
    return (await this.getRestriction(organizationId)).restricted;
  }

  /** Throws SUBSCRIPTION_REQUIRED when the organization is restricted. */
  async assertCanWrite(organizationId: string): Promise<void> {
    if (await this.isRestricted(organizationId)) {
      raise('SUBSCRIPTION_REQUIRED');
    }
  }
}
