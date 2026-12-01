import { OrganizationVerificationStatus, VerificationDocumentType } from '@db';

/** Human-readable labels for the supported verification documents. */
export const VERIFICATION_DOCUMENT_LABELS: Record<
  VerificationDocumentType,
  string
> = {
  REGISTRE_DE_COMMERCE: 'RC',
  NIF: 'NIF',
  NIS: 'NIS',
};

/** All supported document types, in display order. */
export const VERIFICATION_DOCUMENT_TYPES: VerificationDocumentType[] = [
  VerificationDocumentType.REGISTRE_DE_COMMERCE,
  VerificationDocumentType.NIF,
  VerificationDocumentType.NIS,
];

/**
 * Explicit verification state machine (never skip states).
 *
 *   PENDING_VERIFICATION → UNDER_REVIEW → VERIFIED
 *   UNDER_REVIEW → ACTION_REQUIRED → UNDER_REVIEW
 *   PENDING_VERIFICATION / UNDER_REVIEW / ACTION_REQUIRED / VERIFIED → SUSPENDED
 *
 * Admin is in control and may verify or request changes from any
 * pre-verification state (PENDING_VERIFICATION / UNDER_REVIEW /
 * ACTION_REQUIRED → VERIFIED; PENDING_VERIFICATION / UNDER_REVIEW →
 * ACTION_REQUIRED), so a submission is not required before an admin verdict.
 *
 * SUSPENDED is the single denial-of-access state. Controlled recovery:
 *   SUSPENDED → VERIFIED (unsuspend of a previously verified org),
 *   SUSPENDED → PENDING_VERIFICATION (unsuspend of an org that never
 *   passed verification — it re-enters the pipeline and must re-submit).
 */
export const VERIFICATION_TRANSITIONS: Record<
  OrganizationVerificationStatus,
  OrganizationVerificationStatus[]
> = {
  [OrganizationVerificationStatus.PENDING_VERIFICATION]: [
    OrganizationVerificationStatus.UNDER_REVIEW,
    OrganizationVerificationStatus.VERIFIED,
    OrganizationVerificationStatus.ACTION_REQUIRED,
    OrganizationVerificationStatus.SUSPENDED,
  ],
  [OrganizationVerificationStatus.UNDER_REVIEW]: [
    OrganizationVerificationStatus.VERIFIED,
    OrganizationVerificationStatus.ACTION_REQUIRED,
    OrganizationVerificationStatus.SUSPENDED,
  ],
  [OrganizationVerificationStatus.ACTION_REQUIRED]: [
    OrganizationVerificationStatus.UNDER_REVIEW,
    OrganizationVerificationStatus.VERIFIED,
    OrganizationVerificationStatus.SUSPENDED,
  ],
  [OrganizationVerificationStatus.VERIFIED]: [
    OrganizationVerificationStatus.SUSPENDED,
    OrganizationVerificationStatus.PENDING_VERIFICATION,
  ],
  [OrganizationVerificationStatus.SUSPENDED]: [
    OrganizationVerificationStatus.VERIFIED,
    OrganizationVerificationStatus.PENDING_VERIFICATION,
  ],
};

/** Forward-notification window (days) before a grace deadline expires. */
export const GRACE_APPROACHING_DAYS = 3;

/** Allowed file types for verification documents. */
export const VERIFICATION_DOCUMENT_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

export const VERIFICATION_DOCUMENT_MAX_SIZE = 10 * 1024 * 1024; // 10 MB

const EXT_BY_MIME: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
};

export function verificationMimeToExt(mime: string): string | null {
  return EXT_BY_MIME[mime] ?? null;
}
