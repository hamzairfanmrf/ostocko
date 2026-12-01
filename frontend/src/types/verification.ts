export type OrganizationVerificationStatus =
  | 'PENDING_VERIFICATION'
  | 'UNDER_REVIEW'
  | 'ACTION_REQUIRED'
  | 'VERIFIED'
  | 'SUSPENDED';

export type VerificationDocumentType =
  | 'REGISTRE_DE_COMMERCE'
  | 'NIF'
  | 'NIS';

export type VerificationDocumentRequirement = 'REQUIRED' | 'OPTIONAL';

export type VerificationDocumentReviewStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED';

export type VerificationActivationPolicy = 'IMMEDIATE' | 'GRACE_PERIOD';

export interface VerificationDocument {
  id: string | null;
  documentType: VerificationDocumentType;
  label: string;
  requirement: VerificationDocumentRequirement | null;
  enabled: boolean;
  documentNumber: string | null;
  numberProvided: boolean;
  uploaded: boolean;
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
  reviewStatus: VerificationDocumentReviewStatus | null;
  rejectionReason: string | null;
  uploadedAt: string | null;
  reviewedAt: string | null;
}

export interface MissingRequirement {
  documentType: VerificationDocumentType;
  label: string;
  reason: 'not_provided';
}

export interface RequiredDocument {
  documentType: VerificationDocumentType;
  label: string;
}

export interface VerificationStatusResponse {
  verificationEnabled: boolean;
  status: OrganizationVerificationStatus | null;
  verificationRequired: boolean;
  marketplaceAllowed: boolean;
  activationPolicy: VerificationActivationPolicy;
  gracePeriodDays: number | null;
  verificationDeadline: string | null;
  submittedAt: string | null;
  verifiedAt: string | null;
  suspendedAt: string | null;
  actionRequiredReason: string | null;
  suspendedReason: string | null;
  profileComplete: boolean;
  missingProfileFields: string[];
  documents: VerificationDocument[];
  requiredDocuments: RequiredDocument[];
  missingRequirements: MissingRequirement[];
}

export interface UploadVerificationDocumentDto {
  documentType: VerificationDocumentType;
  documentNumber?: string;
  file?: File;
}

export interface VerificationPolicyRequirement {
  documentType: VerificationDocumentType;
  requirement: VerificationDocumentRequirement;
  enabled?: boolean;
}

export interface UpdateVerificationPolicyDto {
  verificationEnabled?: boolean;
  activationPolicy?: VerificationActivationPolicy;
  gracePeriodDays?: number;
  documents?: VerificationPolicyRequirement[];
}

export interface VerificationPolicy {
  verificationEnabled: boolean;
  activationPolicy: VerificationActivationPolicy;
  gracePeriodDays: number | null;
  documents: Array<{
    documentType: VerificationDocumentType;
    label: string;
    requirement: VerificationDocumentRequirement | null;
    enabled: boolean;
  }>;
}

export interface AdminVerificationOrganization {
  id: string;
  name: string;
  type: string;
  status: string;
  email: string;
  phone: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  owner: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
}

export interface AdminVerificationDetail {
  id: string;
  status: OrganizationVerificationStatus;
  verificationDeadline: string | null;
  submittedAt: string | null;
  verifiedAt: string | null;
  suspendedAt: string | null;
  actionRequiredReason: string | null;
  suspendedReason: string | null;
  reviewedBy: string | null;
  createdAt: string;
  updatedAt: string;
  documents: Array<{
    id: string;
    documentType: VerificationDocumentType;
    label: string;
    documentNumber: string | null;
    fileName: string;
    mimeType: string;
    fileSize: number;
    reviewStatus: VerificationDocumentReviewStatus;
    rejectionReason: string | null;
    uploadedAt: string | null;
    reviewedAt: string | null;
    reviewedBy: string | null;
  }>;
}

export interface AdminVerificationResponse {
  organization: AdminVerificationOrganization;
  verification: AdminVerificationDetail | null;
  policy: {
    documents: Array<{
      documentType: VerificationDocumentType;
      label: string;
      requirement: VerificationDocumentRequirement | null;
      enabled: boolean;
    }>;
  };
}

export interface AdminVerificationListItem {
  id: string;
  name: string;
  type: string;
  status: OrganizationVerificationStatus | null;
  submittedAt: string | null;
  verifiedAt: string | null;
  verificationDeadline: string | null;
  owner: {
    email: string;
  } | null;
}

export interface VerificationReasonDto {
  reason: string;
}

export interface VerificationHistoryEntry {
  id: string;
  action: string;
  createdAt: string;
  user: {
    id: string;
    firstName: string;
    lastName: string;
  } | null;
  changes: {
    from?: string;
    to?: string;
    reason?: string | null;
  } | null;
}

export interface ReviewVerificationDocumentDto {
  action: 'APPROVE' | 'REJECT';
  reason?: string;
}
