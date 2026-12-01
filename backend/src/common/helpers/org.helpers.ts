import { raise } from '@/common/errors/app-errors';

/**
 * Asserts that `user` belongs to an organization and returns its ID.
 * Throws `USER_NO_ORG` (403) for platform-level users without an org.
 */
export function requireOrgId(user: { organizationId?: string | null }): string {
  if (!user.organizationId) raise('USER_NO_ORG');
  return user.organizationId;
}

type WithOrgType = { organization?: { type?: string | null } | null };

/** Asserts the caller's organization is a PHARMACY. Throws `NOT_PHARMACY`. */
export function assertPharmacy(user: WithOrgType): void {
  if (user.organization?.type !== 'PHARMACY') raise('NOT_PHARMACY');
}

/** Asserts the caller's organization is a SUPPLIER. Throws `NOT_SUPPLIER`. */
export function assertSupplier(user: WithOrgType): void {
  if (user.organization?.type !== 'SUPPLIER') raise('NOT_SUPPLIER');
}
