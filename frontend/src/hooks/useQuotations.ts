import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { buildListQueryParams } from '@/lib/listQueryParams';
import { toast } from '@/lib/toast';
import type { Quotation, CreateQuotationInput, QuotationVersionHistory } from '@/types/rfq';

export interface QuotationListFilters {
  page?: number;
  limit?: number;
  sortBy?: string;
  order?: 'asc' | 'desc';
  status?: string;
  search?: string;
  organizationName?: string;
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}

export function useQuotations(filters: QuotationListFilters = {}) {
  return useQuery({
    queryKey: queryKeys.quotations.list(filters as Record<string, unknown>),
    queryFn: async () => {
      const searchParams = buildListQueryParams(filters as never);

      const response = await api.get<Quotation[]>(`/api/quotations?${searchParams}`);
      return {
        data: response.data ?? [],
        meta: response.meta,
      };
    },
  });
}

export function useQuotation(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.quotations.detail(id ?? ''),
    queryFn: async () => {
      const response = await api.get<Quotation>(`/api/quotations/${id}`);
      return response.data as Quotation;
    },
    enabled: !!id,
  });
}

export function useQuotationHistory(id: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.quotations.detail(id ?? ''), 'history'],
    queryFn: async () => {
      const response = await api.get<QuotationVersionHistory>(`/api/quotations/${id}/history`);
      return (response.data ?? response) as unknown as QuotationVersionHistory;
    },
    enabled: !!id,
  });
}

export function useReviseQuotation(t?: (key: string, values?: Record<string, string | number | Date>) => string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<Record<string, unknown>>(`/api/quotations/${id}/revise`, {});
      return (response.data ?? response) as unknown as Quotation;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.rfqId) });
      toast.success(t?.('revisionCreated') ?? 'Revision created');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useRfqQuotations(
  rfqId: string | undefined,
  filters: QuotationListFilters = {},
) {
  return useQuery({
    queryKey: [...queryKeys.quotations.byRfq(rfqId ?? ''), filters],
    queryFn: async () => {
      const searchParams = buildListQueryParams(filters as never);
      const response = await api.get<Quotation[]>(
        `/api/rfqs/${rfqId}/quotations?${searchParams}`,
      );
      return {
        data: response.data ?? [],
        meta: response.meta,
      };
    },
    enabled: !!rfqId,
  });
}

export function useSaveDraft(t?: (key: string, values?: Record<string, string | number | Date>) => string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateQuotationInput) => {
      const response = await api.post<Record<string, unknown>>('/api/quotations', data);
      return (response.data ?? response) as unknown as Quotation;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.rfqId) });
      toast.success(t?.('draftSaved') ?? 'Draft saved');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useUpdateDraft(t?: (key: string, values?: Record<string, string | number | Date>) => string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<CreateQuotationInput> }) => {
      const response = await api.patch<Record<string, unknown>>(`/api/quotations/${id}`, data);
      return (response.data ?? response) as unknown as Quotation;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.rfqId) });
      toast.success(t?.('draftUpdated') ?? 'Draft updated');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useSendQuotation(t?: (key: string, values?: Record<string, string | number | Date>) => string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<Record<string, unknown>>(`/api/quotations/${id}/send`, {});
      return (response.data ?? response) as unknown as Quotation;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.rfqId) });
      toast.success(t?.('quotationSent') ?? 'Quotation sent successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useStartReview(t?: (key: string, values?: Record<string, string | number | Date>) => string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<Record<string, unknown>>(`/api/quotations/${id}/review`, {});
      return (response.data ?? response) as unknown as Quotation;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      toast.success(t?.('quotationMovedToReview') ?? 'Quotation moved to review');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useApproveQuotation(t?: (key: string, values?: Record<string, string | number | Date>) => string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<Record<string, unknown>>(`/api/quotations/${id}/approve`, {});
      return (response.data ?? response) as unknown as Quotation;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      toast.success(t?.('quotationApproved') ?? 'Quotation approved');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useRejectQuotation(t?: (key: string, values?: Record<string, string | number | Date>) => string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<Record<string, unknown>>(`/api/quotations/${id}/reject`, {});
      return (response.data ?? response) as unknown as Quotation;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      toast.success(t?.('quotationRejected') ?? 'Quotation rejected');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useCancelQuotation(t?: (key: string, values?: Record<string, string | number | Date>) => string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<Record<string, unknown>>(`/api/quotations/${id}/cancel`, {});
      return (response.data ?? response) as unknown as Quotation;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      toast.success(t?.('quotationCancelled') ?? 'Quotation cancelled');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useCreateAndSend(t?: (key: string, values?: Record<string, string | number | Date>) => string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateQuotationInput) => {
      const response = await api.post<Record<string, unknown>>('/api/quotations', { ...data, version: 1 });
      const draft = (response.data ?? response) as unknown as Quotation;
      await api.post(`/api/quotations/${draft.id}/send`, {});
      return draft;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.rfqId) });
      toast.success(t?.('quotationSent') ?? 'Quotation sent successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useUpdateAndSend(t?: (key: string, values?: Record<string, string | number | Date>) => string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<CreateQuotationInput> }) => {
      await api.patch(`/api/quotations/${id}`, data);
      const response = await api.post<Record<string, unknown>>(`/api/quotations/${id}/send`, {});
      return (response.data ?? response) as unknown as Quotation;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.rfqId) });
      toast.success(t?.('quotationSent') ?? 'Quotation sent successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

/** Revise an existing quotation (create v+1 draft) then update items and send — single action. */
export function useReviseAndSend(t?: (key: string, values?: Record<string, string | number | Date>) => string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ existingId, data }: { existingId: string; data: CreateQuotationInput }) => {
      const reviseRes = await api.post<Record<string, unknown>>(`/api/quotations/${existingId}/revise`, {});
      const draft = (reviseRes.data ?? reviseRes) as unknown as Quotation;
      await api.patch(`/api/quotations/${draft.id}`, { items: data.items, notes: data.notes });
      await api.post(`/api/quotations/${draft.id}/send`, {});
      return draft;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.rfqId) });
      toast.success(t?.('quotationSent') ?? 'Quotation revised and sent');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useCloseQuotation(t?: (key: string, values?: Record<string, string | number | Date>) => string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<Record<string, unknown>>(`/api/quotations/${id}/close`, {});
      return (response.data ?? response) as unknown as Quotation;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.quotations.all });
      toast.success(t?.('quotationClosed') ?? 'Quotation closed');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}
