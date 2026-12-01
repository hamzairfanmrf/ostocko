export type RfqStatus = 'DRAFT' | 'SENT' | 'IN_REVIEW' | 'FINALIZED' | 'CLOSED' | 'CANCELLED';

export type RfqType = 'STANDARD' | 'URGENT';

export type SupplierInvitationStatus = 'INVITED' | 'VIEWED' | 'STARTED' | 'SUBMITTED' | 'DECLINED' | 'EXPIRED';

export interface RfqItem {
  id: string;
  productName: string;
  quantity: number;
  specifications?: string | null;
  notes?: string | null;
  productImageUrl?: string | null;
}

export interface CreateRfqItemInput {
  productName: string;
  quantity: number;
  specifications?: string;
  notes?: string;
  productImageUrl?: string;
}

export interface SupplierInvitation {
  id: string;
  rfqId: string;
  supplierOrgId: string;
  status: SupplierInvitationStatus;
  invitedAt: string;
  viewedAt?: string | null;
  startedAt?: string | null;
  submittedAt?: string | null;
  declinedAt?: string | null;
  expiredAt?: string | null;
  supplierOrg?: {
    id: string;
    name: string;
    email: string;
    type: string;
    logoUrl?: string | null;
  };
}

/**
 * Merged row shape returned by the paginated suppliers endpoint
 * (`GET /rfqs/:id/suppliers`) — platform and external invitations combined.
 */
export interface RfqSupplierRow {
  id: string;
  orgId?: string;
  name: string;
  email: string | null;
  type: 'Platform' | 'External';
  status: string;
  mappedCount: number;
  /** Populated for external suppliers so the mapping editor can be opened. */
  externalSupplier?: {
    id: string;
    name: string;
    email: string | null;
    contactPerson: string | null;
  };
}

export interface Rfq {
  id: string;
  rfqNumber: string;
  title: string;
  description?: string | null;
  status: RfqStatus;
  type: RfqType;
  // URGENT only: cap on number of quotations accepted; null = unlimited.
  maxQuotations?: number | null;
  deadline?: string | null;
  requiredDeliveryDate?: string | null;
  organizationId: string;
  organization?: {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    country?: string | null;
    currency?: string | null;
    logoUrl?: string | null;
  };
  createdById?: string;
  targetSuppliers?: string[];
  sentAt?: string | null;
  createdAt: string;
  updatedAt: string;
  items: RfqItem[];
  invitations?: SupplierInvitation[];
  invitation?: SupplierInvitation;
  createdBy?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  _count?: {
    items: number;
    invitations: number;
    quotations: number;
  };
  externalInvitations?: Array<{
    id: string;
    status: string;
    externalSupplier: {
      id: string;
      name: string;
      email: string | null;
      contactPerson: string | null;
    };
    _count?: {
      catalogMappingItems: number;
    };
  }>;
  /** Supplier's own quotation reference, populated when viewing as supplier. */
  myQuotation?: {
    id: string;
    status: QuotationStatus;
    version: number;
    submittedAt: string | null;
  } | null;
  /**
   * URGENT only (supplier view): count of other suppliers that already
   * responded — used to hide the respond CTA once maxQuotations is reached.
   */
  respondingCount?: number;
  /** URGENT only: max allowed revisions (initial submission + N). */
  maxRevisions?: number;
  /** URGENT only: whether this supplier can still revise their quotation. */
  canRevise?: boolean;
}

export interface RfqListFilters {
  page?: number;
  limit?: number;
  sortBy?: string;
  order?: 'asc' | 'desc';
  status?: RfqStatus;
  type?: RfqType;
  search?: string;
  invitationStatus?: string;
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateRfqInput {
  title: string;
  description?: string;
  deadline?: string;
  requiredDeliveryDate?: string;
  items: CreateRfqItemInput[];
  supplierIds?: string[];
  externalSupplierIds?: string[];
  catalogMappings?: Array<{
    externalSupplierId: string;
    externalSupplierName: string;
    catalogIds: string[];
    mappedItems: Array<{
      rfqItemId: string;
      catalogProductId: string;
      catalogId: string;
      rfqItemName: string;
      catalogProductName: string;
      unitPrice: number;
      currency?: string;
    }>;
  }>;
  status?: 'DRAFT' | 'SENT';
  type?: RfqType;
  maxQuotations?: number;
}

export interface UpdateRfqInput {
  title?: string;
  description?: string;
  deadline?: string;
  requiredDeliveryDate?: string;
  items?: CreateRfqItemInput[];
  supplierIds?: string[];
  externalSupplierIds?: string[];
  catalogMappings?: Array<{
    externalSupplierId: string;
    externalSupplierName: string;
    catalogIds: string[];
    mappedItems: Array<{
      rfqItemId: string;
      catalogProductId: string;
      catalogId: string;
      rfqItemName: string;
      catalogProductName: string;
      unitPrice: number;
      currency?: string;
    }>;
  }>;
}

export interface RfqFormData {
  title: string;
  description: string;
  deadline: string;
  requiredDeliveryDate: string;
  items: CreateRfqItemInput[];
}

export const RFQ_STATUS_LABELS: Record<RfqStatus, string> = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  IN_REVIEW: 'In Review',
  FINALIZED: 'Finalized',
  CLOSED: 'Closed',
  CANCELLED: 'Cancelled',
};

export const RFQ_STATUS_VARIANTS: Record<RfqStatus, 'muted' | 'info' | 'warning' | 'success' | 'destructive'> = {
  DRAFT: 'muted',
  SENT: 'info',
  IN_REVIEW: 'warning',
  FINALIZED: 'success',
  CLOSED: 'success',
  CANCELLED: 'destructive',
};

export const INVITATION_STATUS_LABELS: Record<SupplierInvitationStatus, string> = {
  INVITED: 'Invited',
  VIEWED: 'Viewed',
  STARTED: 'Started',
  SUBMITTED: 'Submitted',
  DECLINED: 'Declined',
  EXPIRED: 'Expired',
};

export const INVITATION_STATUS_VARIANTS: Record<SupplierInvitationStatus, 'muted' | 'info' | 'warning' | 'success' | 'destructive'> = {
  INVITED: 'info',
  VIEWED: 'muted',
  STARTED: 'warning',
  SUBMITTED: 'success',
  DECLINED: 'destructive',
  EXPIRED: 'muted',
};

// ---------------------------------------------------------------------------
// Quotation types
// ---------------------------------------------------------------------------

export type QuotationStatus = 'DRAFT' | 'SUBMITTED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'CLOSED';

export type ItemAvailability = 'FULL' | 'PARTIAL' | 'UNAVAILABLE';

export interface QuotationItem {
  id: string;
  quotationId: string;
  rfqItemId: string;
  productName?: string | null;
  rfqItemName?: string | null;
  description?: string | null;
  rfqItem?: {
    productName: string;
  } | null;
  unitPrice: number;
  discountPercent?: number | null;
  freeUnits?: number | null;
  availability: ItemAvailability;
  availableQuantity?: number | null;
  expiryDate?: string | null;
  promoQuantity?: number | null;
  moq?: number | null;
  notes?: string | null;
  currency?: string | null;
  leadTimeDays?: number | null;
  manufacturer?: string | null;
}

export interface Quotation {
  id: string;
  status: QuotationStatus;
  version: number;
  notes?: string | null;
  deliveryDate?: string | null;
  validUntil?: string | null;
  rfqId: string;
  organizationId: string;
  createdById: string;
  submittedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  items: QuotationItem[];
  organization?: {
    id: string;
    name: string;
    email: string;
    logoUrl?: string | null;
  } | null;
  externalSupplier?: {
    id: string;
    name: string;
    email: string | null;
  } | null;
  createdBy?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
  rfq?: {
    id: string;
    rfqNumber: string;
    title: string;
  };
  _count?: {
    items: number;
  };
}

export const QUOTATION_STATUS_LABELS: Record<QuotationStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  IN_REVIEW: 'In Review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  CLOSED: 'Closed',
};

export const QUOTATION_STATUS_VARIANTS: Record<QuotationStatus, 'muted' | 'info' | 'warning' | 'success' | 'destructive'> = {
  DRAFT: 'muted',
  SUBMITTED: 'info',
  IN_REVIEW: 'warning',
  APPROVED: 'success',
  REJECTED: 'destructive',
  CANCELLED: 'destructive',
  CLOSED: 'success',
};

export const ITEM_AVAILABILITY_LABELS: Record<ItemAvailability, string> = {
  FULL: 'Full',
  PARTIAL: 'Partial',
  UNAVAILABLE: 'Unavailable',
};

// ---------------------------------------------------------------------------
// Award / Allocation types
// ---------------------------------------------------------------------------

export type AwardOutcomeStatus = 'PENDING_DELIVERY' | 'PARTIALLY_DELIVERED' | 'DELIVERED' | 'CLOSED';

export interface AwardAllocation {
  id: string;
  awardedQuantity: number;
  awardedUnitPrice: number;
  overAwardReason?: string | null;
  awardedAt: string;
  outcomeStatus: AwardOutcomeStatus;
  expectedDeliveryDate?: string | null;
  actualDeliveryDate?: string | null;
  deliveredQuantity?: number | null;
  deliveredOnTime?: boolean | null;
  outcomeNotes?: string | null;
  outcomeRecordedAt?: string | null;
  supplierOrg: {
    id: string;
    name: string;
    email: string;
    type: string;
  };
  rfqItem: {
    id: string;
    productName: string;
    quantity: number;
  };
  quotationItem: {
    id: string;
    unitPrice: number;
    currency?: string | null;
    availability: string;
    availableQuantity?: number | null;
  };
  quotation: {
    id: string;
    version: number;
    organizationId: string;
  };
}

export interface AcceptQuotationInput {
  allocations: {
    quotationItemId: string;
    awardedQuantity: number;
    overAwardReason?: string;
    expectedDeliveryDate?: string;
  }[];
}


export const AWARD_OUTCOME_LABELS: Record<AwardOutcomeStatus, string> = {
  PENDING_DELIVERY: 'Pending Delivery',
  PARTIALLY_DELIVERED: 'Partially Delivered',
  DELIVERED: 'Delivered',
  CLOSED: 'Closed',
};

export const AWARD_OUTCOME_VARIANTS: Record<AwardOutcomeStatus, 'muted' | 'info' | 'warning' | 'success' | 'destructive'> = {
  PENDING_DELIVERY: 'info',
  PARTIALLY_DELIVERED: 'warning',
  DELIVERED: 'success',
  CLOSED: 'muted',
};

export interface CreateQuotationItemInput {
  rfqItemId: string;
  unitPrice: number;
  discountPercent?: number;
  freeUnits?: number;
  freeQuantity?: number;
  availableQuantity?: number;
  expiryDate?: string;
  promoQuantity?: number;
  moq?: number;
  notes?: string;
  currency?: string;
}

export interface CreateQuotationInput {
  rfqId: string;
  notes?: string;
  deliveryDate?: string;
  validUntil?: string;
  version?: number;
  items: CreateQuotationItemInput[];
}

export interface QuotationVersionHistory {
  supplierId: string;
  supplierName: string;
  versions: (Quotation & {
    changes: {
      itemId: string;
      field: string;
      from: string;
      to: string;
    }[];
  })[];
}

