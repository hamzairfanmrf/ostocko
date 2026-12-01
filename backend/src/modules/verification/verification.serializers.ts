import { OrganizationVerificationStatus } from '@db';
import type {
  RequirementRow,
  VerificationDocumentRow,
} from '@/repositories/organization-verification.repository';
import {
  VERIFICATION_DOCUMENT_LABELS,
  VERIFICATION_DOCUMENT_TYPES,
} from './verification.constants';
import {
  getMissingProfileFields,
  type OrgProfileForCompletion,
} from '@/common/helpers/profile-completion.helper';

/** @deprecated Use OrgProfileForCompletion from profile-completion.helper */
export type OrgProfile = OrgProfileForCompletion;

interface VerificationSummary {
  status: OrganizationVerificationStatus | null;
  verificationDeadline: Date | null;
  submittedAt: Date | null;
  verifiedAt: Date | null;
  suspendedAt: Date | null;
  actionRequiredReason: string | null;
  suspendedReason: string | null;
}

interface BuildStatusParams {
  profile: OrgProfile;
  verification: VerificationSummary | null;
  documents: VerificationDocumentRow[];
  requirements: RequirementRow[];
  verificationEnabled: boolean;
  activationPolicy: 'IMMEDIATE' | 'GRACE_PERIOD';
  gracePeriodDays: number | null;
  marketplaceAllowed: boolean;
  /** Effective deadline including the computed grace period when none is stored. */
  effectiveVerificationDeadline?: Date | null;
}

/** Compute which required profile fields are missing for submission. */
export function missingProfileFields(profile: OrgProfile): string[] {
  return getMissingProfileFields(profile);
}

/**
 * Full org-facing verification context (requirement 17). Lets the frontend
 * derive status, whether verification is required, marketplace access, the
 * deadline, required documents, uploads, and any action-required/suspend
 * reasons.
 */
export function buildVerificationStatusResponse(params: BuildStatusParams) {
  const {
    profile,
    verification,
    documents,
    requirements,
    verificationEnabled,
    activationPolicy,
    gracePeriodDays,
    marketplaceAllowed,
    effectiveVerificationDeadline,
  } = params;

  const status = verification?.status ?? null;
  const missing = missingProfileFields(profile);

  const documentView = VERIFICATION_DOCUMENT_TYPES.map((documentType) => {
    const requirement = requirements.find(
      (r) => r.documentType === documentType,
    );
    const enabled = requirement?.enabled ?? false;
    const doc = documents.find((d) => d.documentType === documentType);
    return {
      id: doc?.id ?? null,
      documentType,
      label: VERIFICATION_DOCUMENT_LABELS[documentType],
      requirement: requirement?.requirement ?? null,
      enabled,
      documentNumber: doc?.documentNumber ?? null,
      numberProvided: isNonEmpty(doc?.documentNumber),
      uploaded: Boolean(doc?.fileKey),
      fileName: doc?.fileName ?? null,
      fileSize: doc?.fileSize ?? null,
      mimeType: doc?.mimeType ?? null,
      reviewStatus: doc ? doc.reviewStatus : null,
      rejectionReason: doc?.rejectionReason ?? null,
      uploadedAt: doc?.uploadedAt?.toISOString() ?? null,
      reviewedAt: doc?.reviewedAt?.toISOString() ?? null,
    };
  });

  const requiredDocuments = documentView
    .filter((d) => d.enabled && d.requirement === 'REQUIRED')
    .map((d) => ({ documentType: d.documentType, label: d.label }));

  const missingRequirements = documentView
    .filter(
      (d) => d.enabled && d.requirement === 'REQUIRED' && !d.numberProvided,
    )
    .map((d) => ({
      documentType: d.documentType,
      label: d.label,
      reason: 'not_provided' as const,
    }));

  return {
    verificationEnabled,
    status,
    verificationRequired: verificationEnabled,
    marketplaceAllowed,
    activationPolicy,
    gracePeriodDays,
    verificationDeadline:
      (
        verification?.verificationDeadline ?? effectiveVerificationDeadline
      )?.toISOString() ?? null,
    submittedAt: verification?.submittedAt?.toISOString() ?? null,
    verifiedAt: verification?.verifiedAt?.toISOString() ?? null,
    suspendedAt: verification?.suspendedAt?.toISOString() ?? null,
    actionRequiredReason: verification?.actionRequiredReason ?? null,
    suspendedReason: verification?.suspendedReason ?? null,
    profileComplete: missing.length === 0,
    missingProfileFields: missing,
    documents: documentView,
    requiredDocuments,
    missingRequirements,
  };
}

/** Org profile projection for the admin verification detail view. */
export function buildAdminVerificationResponse(
  org: {
    id: string;
    name: string;
    type: string;
    status: string;
    email: string;
    phone: string | null;
    address: string | null;
    city: string | null;
    country: string | null;
    owner?: {
      id: string;
      firstName: string;
      lastName: string;
      email: string;
    } | null;
  },
  verification: {
    id: string;
    status: OrganizationVerificationStatus;
    verificationDeadline: Date | null;
    submittedAt: Date | null;
    verifiedAt: Date | null;
    suspendedAt: Date | null;
    actionRequiredReason: string | null;
    suspendedReason: string | null;
    reviewedBy: string | null;
    createdAt: Date;
    updatedAt: Date;
    documents: VerificationDocumentRow[];
  } | null,
  requirements: RequirementRow[],
) {
  return {
    organization: {
      id: org.id,
      name: org.name,
      type: org.type,
      status: org.status,
      email: org.email,
      phone: org.phone,
      address: org.address,
      city: org.city,
      country: org.country,
      owner: org.owner ?? null,
    },
    verification: verification
      ? {
          id: verification.id,
          status: verification.status,
          verificationDeadline:
            verification.verificationDeadline?.toISOString() ?? null,
          submittedAt: verification.submittedAt?.toISOString() ?? null,
          verifiedAt: verification.verifiedAt?.toISOString() ?? null,
          suspendedAt: verification.suspendedAt?.toISOString() ?? null,
          actionRequiredReason: verification.actionRequiredReason,
          suspendedReason: verification.suspendedReason,
          reviewedBy: verification.reviewedBy,
          createdAt: verification.createdAt.toISOString(),
          updatedAt: verification.updatedAt.toISOString(),
          documents: verification.documents.map((d) => ({
            id: d.id,
            documentType: d.documentType,
            label: VERIFICATION_DOCUMENT_LABELS[d.documentType],
            documentNumber: d.documentNumber ?? null,
            fileName: d.fileName,
            mimeType: d.mimeType,
            fileSize: d.fileSize,
            reviewStatus: d.reviewStatus,
            rejectionReason: d.rejectionReason,
            uploadedAt: d.uploadedAt?.toISOString() ?? null,
            reviewedAt: d.reviewedAt?.toISOString() ?? null,
            reviewedBy: d.reviewedBy,
          })),
        }
      : null,
    policy: {
      documents: VERIFICATION_DOCUMENT_TYPES.map((documentType) => {
        const requirement = requirements.find(
          (r) => r.documentType === documentType,
        );
        return {
          documentType,
          label: VERIFICATION_DOCUMENT_LABELS[documentType],
          requirement: requirement?.requirement ?? null,
          enabled: requirement?.enabled ?? false,
        };
      }),
    },
  };
}

function isNonEmpty(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}
