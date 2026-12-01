import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/lib/toast';
import { API_BASE_URL } from '@/config/api';
import type { ItemAvailability } from '@/types/rfq';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PortalRfqItem {
  id: string;
  productName: string;
  quantity: number;
  specifications?: string | null;
  notes?: string | null;
  productImageUrl?: string | null;
}

export interface PortalSupplier {
  id: string;
  name: string;
  email?: string | null;
  city?: string | null;
  country?: string | null;
  contactPerson?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
}

export interface PortalRfq {
  id: string;
  rfqNumber: string;
  title: string;
  description?: string | null;
  status: string;
  deadline?: string | null;
  requiredDeliveryDate?: string | null;
  organization: { id: string; name: string };
  items: PortalRfqItem[];
}

export interface PortalQuotationItem {
  id: string;
  rfqItemId: string;
  unitPrice: number;
  discountPercent?: number | null;
  freeQuantity?: number | null;
  availability: ItemAvailability;
  availableQuantity?: number | null;
  expiryDate?: string | null;
  promoQuantity?: number | null;
  moq?: number | null;
  manufacturer?: string | null;
  leadTimeDays?: number | null;
  currency?: string | null;
}

export interface PortalQuotation {
  id: string;
  status: string;
  version: number;
  notes?: string | null;
  deliveryDate?: string | null;
  validUntil?: string | null;
  submittedAt?: string | null;
  items: PortalQuotationItem[];
}

export interface PortalCatalogMapping {
  id: string;
  rfqItemId: string;
  catalogProductId: string;
  productName: string;
  unitPrice: number;
  discountPercent?: number | null;
  quantity?: number | null;
  promoQuantity?: number | null;
  freeQuantity?: number | null;
  manufacturer?: string | null;
  currency?: string | null;
}

export interface PortalData {
  invitation: {
    id: string;
    status: string;
    token: string;
    invitedAt: string;
  };
  supplier: PortalSupplier;
  rfq: PortalRfq;
  quotation: PortalQuotation | null;
  catalogMappings: PortalCatalogMapping[] | null;
  submittedVersionCount: number;
}

export interface PortalQuotationItemInput {
  rfqItemId: string;
  unitPrice: number;
  discountPercent?: number;
  freeQuantity?: number;
  availableQuantity?: number;
  expiryDate?: string;
  promoQuantity?: number;
  moq?: number;
  manufacturer?: string;
  leadTimeDays?: number;
  currency?: string;
}

export interface SavePortalDraftInput {
  rfqId: string;
  notes?: string;
  deliveryDate?: string;
  validUntil?: string;
  items: PortalQuotationItemInput[];
}

// ---------------------------------------------------------------------------
// Raw fetch helper — portal endpoints are public (no auth cookie needed)
// ---------------------------------------------------------------------------

async function portalFetch<T>(
  token: string,
  path: string,
  method: 'GET' | 'POST' | 'PATCH' = 'GET',
  body?: unknown,
): Promise<T> {
  const url = `${API_BASE_URL}/api/public/portal/${token}${path}`;
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });

  if (!res.ok) {
    const err = await res.json().catch(() => null);
    const msg =
      err?.error?.message ??
      (Array.isArray(err?.message) ? err.message.join(', ') : err?.message) ??
      `Request failed (${res.status})`;
    throw new Error(msg);
  }

  const json = await res.json();
  // Backend wraps responses in { success, data }
  return (json?.data ?? json) as T;
}

// ---------------------------------------------------------------------------
// Query keys
// ---------------------------------------------------------------------------

export const portalKeys = {
  data: (token: string) => ['portal', token] as const,
  quotation: (token: string) => ['portal', token, 'quotation'] as const,
};

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

/** Load RFQ + invitation + existing quotation by token. */
export function usePortalData(token: string) {
  return useQuery({
    queryKey: portalKeys.data(token),
    queryFn: () => portalFetch<PortalData>(token, ''),
    enabled: !!token,
    retry: 1,
  });
}

/** Create a new draft quotation via portal token. */
export function usePortalSaveDraft(token: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: SavePortalDraftInput) =>
      portalFetch<PortalQuotation>(token, '/quotations', 'POST', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: portalKeys.data(token) });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

/** Update an existing draft quotation via portal token. */
export function usePortalUpdateDraft(token: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      quotationId,
      data,
    }: {
      quotationId: string;
      data: Partial<SavePortalDraftInput>;
    }) =>
      portalFetch<PortalQuotation>(
        token,
        `/quotations/${quotationId}`,
        'PATCH',
        data,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: portalKeys.data(token) });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

/** Submit a draft quotation (DRAFT → SUBMITTED). */
export function usePortalSubmit(token: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (quotationId: string) =>
      portalFetch<PortalQuotation>(
        token,
        `/quotations/${quotationId}/send`,
        'POST',
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: portalKeys.data(token) });
      toast.success('Quotation submitted successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

/** Create a revision (new DRAFT from a SUBMITTED quotation). */
export function usePortalRevise(token: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (quotationId: string) =>
      portalFetch<PortalQuotation>(
        token,
        `/quotations/${quotationId}/revise`,
        'POST',
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: portalKeys.data(token) });
      toast.success('Revision started — you can now update your quotation');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}
