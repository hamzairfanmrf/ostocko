import { Injectable } from '@nestjs/common';
import {
  OrganizationVerificationActivationPolicy,
  OrganizationVerificationStatus,
} from '@db';
import { SettingsCacheService } from './settings-cache.service';
import { OrganizationVerificationRepository } from '@/repositories/organization-verification.repository';
import { raise } from '@/common/errors/app-errors';

/** Shape of the verification state carried on an org (matches the JWT select). */
export interface OrgVerificationRef {
  status: OrganizationVerificationStatus | null;
  verificationDeadline: Date | string | null;
}

export type VerificationDenyReason =
  | 'not_required'
  | 'verified'
  | 'grace'
  | 'pending'
  | 'suspended';

export interface OrgVerificationAccessState {
  /** Global toggle — whether the platform runs the verification policy. */
  verificationEnabled: boolean;
  /** Whether the organization is subject to verification right now. */
  required: boolean;
  /** The org's verification status, or null when no record exists yet. */
  status: OrganizationVerificationStatus | null;
  /** Effective grace deadline (materialized or computed). Null = no grace. */
  verificationDeadline: Date | null;
  /** Whether the org may use marketplace functionality. */
  marketplaceAllowed: boolean;
  reason: VerificationDenyReason;
}

const PENDING_STATUSES: OrganizationVerificationStatus[] = [
  OrganizationVerificationStatus.PENDING_VERIFICATION,
  OrganizationVerificationStatus.UNDER_REVIEW,
  OrganizationVerificationStatus.ACTION_REQUIRED,
];

/**
 * Reusable org-verification authorization rule. Single source of truth for
 * "can this organization access marketplace functionality" and "is this
 * organization denied all application access".
 *
 * Rules:
 * - Verification OFF            → marketplace allowed
 * - VERIFIED                    → marketplace allowed
 * - Grace deadline still active → marketplace allowed
 * - PENDING / UNDER_REVIEW / ACTION_REQUIRED after restriction → denied
 * - SUSPENDED                   → all application access denied
 *
 * Consumed by the MarketplaceVerificationGuard (marketplace) and TenantGuard
 * (full-access denial). Feature services may also call assertMarketplaceAccess.
 */
@Injectable()
export class OrganizationVerificationAccessService {
  constructor(
    private readonly settingsCache: SettingsCacheService,
    private readonly verificationRepo: OrganizationVerificationRepository,
  ) {}

  /** Evaluate access for a verification ref (typically from the JWT). */
  async evaluate(org: {
    verification?: OrgVerificationRef | null;
  }): Promise<OrgVerificationAccessState> {
    const settings = await this.settingsCache.getSettings();

    if (!settings.organizationVerificationEnabled) {
      return {
        verificationEnabled: false,
        required: false,
        status: org.verification?.status ?? null,
        verificationDeadline: toDate(org.verification?.verificationDeadline),
        marketplaceAllowed: true,
        reason: 'not_required',
      };
    }

    const status = org.verification?.status ?? null;

    if (status === OrganizationVerificationStatus.VERIFIED) {
      return {
        verificationEnabled: true,
        required: true,
        status,
        verificationDeadline: toDate(org.verification?.verificationDeadline),
        marketplaceAllowed: true,
        reason: 'verified',
      };
    }

    if (status === OrganizationVerificationStatus.SUSPENDED) {
      return {
        verificationEnabled: true,
        required: true,
        status,
        verificationDeadline: toDate(org.verification?.verificationDeadline),
        marketplaceAllowed: false,
        reason: 'suspended',
      };
    }

    // Pending / under review / action required / no record yet.
    // When the org has no persisted record the deadline is derived from the
    // configured activation policy so a freshly-created org either gets an
    // effective grace period (GRACE_PERIOD) or is restricted immediately
    // (IMMEDIATE). The record is materialized lazily by the verification flow.
    const effectiveDeadline = this.effectiveDeadline(org, settings);
    const now = new Date();
    const inGrace = effectiveDeadline !== null && now < effectiveDeadline;

    return {
      verificationEnabled: true,
      required: true,
      status,
      verificationDeadline: effectiveDeadline,
      marketplaceAllowed: inGrace,
      reason: inGrace ? 'grace' : 'pending',
    };
  }

  /** Evaluate access by loading the org's verification record from the DB. */
  async evaluateForOrg(orgId: string): Promise<OrgVerificationAccessState> {
    const verification =
      await this.verificationRepo.findVerificationStateByOrgId(orgId);
    return this.evaluate({ verification: verification ?? undefined });
  }

  /** Whether the org may use marketplace functionality. */
  async isMarketplaceAllowed(org: {
    verification?: OrgVerificationRef | null;
  }): Promise<boolean> {
    return (await this.evaluate(org)).marketplaceAllowed;
  }

  /** Whether the org is denied ALL application access (SUSPENDED). */
  async isAllAccessDenied(org: {
    verification?: OrgVerificationRef | null;
  }): Promise<boolean> {
    const state = await this.evaluate(org);
    return state.reason === 'suspended';
  }

  /**
   * Throws when the org cannot access marketplace functionality. Throws a
   * structured ForbiddenException (same contract as the EntitlementGuard) so
   * the frontend can surface the verification requirement.
   */
  async assertMarketplaceAccess(org: {
    verification?: OrgVerificationRef | null;
  }): Promise<OrgVerificationAccessState> {
    const state = await this.evaluate(org);
    if (state.marketplaceAllowed) return state;

    if (state.reason === 'suspended') raise('ORG_SUSPENDED');
    raise('ORGANIZATION_VERIFICATION_REQUIRED');
  }

  /** Throws when the org is denied all application access. */
  async assertAllAccess(org: {
    verification?: OrgVerificationRef | null;
  }): Promise<void> {
    const state = await this.evaluate(org);
    if (state.reason === 'suspended') raise('ORG_SUSPENDED');
  }

  /** True when the org is still inside the pending verification pipeline. */
  isPending(status: OrganizationVerificationStatus | null): boolean {
    return status !== null && PENDING_STATUSES.includes(status);
  }

  private effectiveDeadline(
    org: { verification?: OrgVerificationRef | null },
    settings: {
      organizationVerificationActivationPolicy: OrganizationVerificationActivationPolicy;
      organizationVerificationGracePeriodDays: number | null;
    },
  ): Date | null {
    const stored = toDate(org.verification?.verificationDeadline);
    if (stored) return stored;
    if (
      settings.organizationVerificationActivationPolicy ===
      OrganizationVerificationActivationPolicy.GRACE_PERIOD
    ) {
      const days = settings.organizationVerificationGracePeriodDays ?? 30;
      return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }
    return null;
  }
}

function toDate(value?: Date | string | null): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
