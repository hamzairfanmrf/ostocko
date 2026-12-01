import type {
  Organization,
  User,
  Role,
  OrganizationVerificationStatus,
} from '@db';

/**
 * Verification state carried on the authenticated user's org (loaded by
 * JwtAccessGuard). Optional because the field is only present in the guard's
 * org projection, not on the base Organization model.
 */
export type AuthenticatedOrg = Organization & {
  verification?: {
    status: OrganizationVerificationStatus | null;
    verificationDeadline: Date | null;
  } | null;
};

export type AuthenticatedUser = User & {
  organization?: AuthenticatedOrg | null;
  role?: Role | null;
};

export type JwtPayload = {
  sub: string;
  userType: 'PLATFORM' | 'ORGANIZATION';
  orgId?: string;
  roleId?: string;
};
