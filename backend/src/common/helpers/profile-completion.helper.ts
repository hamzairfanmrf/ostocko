/**
 * Standalone profile-completion check — independent from verification.
 *
 * An organization profile is considered complete when it has all required
 * basic info + geo/address + currency. Suppliers additionally need a
 * discoveryScope to be discoverable by pharmacies.
 *
 * Profile completion is a prerequisite for:
 * - Submitting for verification
 * - Accessing marketplace features (RFQs, quotations, etc.)
 */

import { DiscoveryScope } from '@db';

/** Fields every org must have for a complete profile. */
const REQUIRED_FIELDS = [
  'name',
  'type',
  'email',
  'phone',
  'address',
  'city',
  'state',
  'pinCode',
  'country',
  'currency',
] as const;

export type ProfileField = (typeof REQUIRED_FIELDS)[number];

export interface OrgProfileForCompletion {
  name: string | null;
  type: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state?: string | null;
  pinCode?: string | null;
  country: string | null;
  currency: string | null;
  discoveryScope?: DiscoveryScope | null;
}

function isNonEmpty(v: unknown): boolean {
  return typeof v === 'string' ? v.trim().length > 0 : v != null;
}

/** Which required fields are missing from the org profile? */
export function getMissingProfileFields(
  profile: OrgProfileForCompletion,
): ProfileField[] {
  return REQUIRED_FIELDS.filter((field) => !isNonEmpty(profile[field]));
}

/** Is the org profile complete (all required fields present)? */
export function isProfileComplete(profile: OrgProfileForCompletion): boolean {
  const missing = getMissingProfileFields(profile);
  // Suppliers also need a discoveryScope to be discoverable
  if (profile.type === 'SUPPLIER' && !profile.discoveryScope) {
    return false;
  }
  return missing.length === 0;
}
