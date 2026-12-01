import type {
  OrganizationVerificationStatus,
  VerificationDocumentReviewStatus,
  VerificationDocumentType,
} from '@/types/verification';

export interface OrganizationStats {
  orderCount: number;
  totalSpent: number;
  currency: string | null;
}

export interface CurrentOrgStats extends OrganizationStats {
  scope: 'PLACED' | 'RECEIVED';
}

export interface PublicOrgProfileDocument {
  documentType: VerificationDocumentType;
  label: string;
  reviewStatus: VerificationDocumentReviewStatus | null;
  uploaded: boolean;
  documentNumber: string | null;
}

export interface PublicOrgProfile {
  id: string;
  name: string;
  type: string;
  status: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  municipality: string | null;
  state: string | null;
  country: string | null;
  pinCode: string | null;
  website: string | null;
  logoUrl: string | null;
  currency: string | null;
  contactPerson: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactUser: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    avatarUrl: string | null;
    emailVerified: boolean;
    isActive: boolean;
  } | null;
  createdAt: string;
  verification: {
    status: OrganizationVerificationStatus | null;
    verifiedAt: string | null;
  } | null;
  /** True when contact details and order totals are withheld (no business relationship). */
  restricted?: boolean;
  stats: OrganizationStats;
  performance: {
    fulfillmentRate: number;
    performanceScore: number;
  } | null;
  documents: PublicOrgProfileDocument[];
}
