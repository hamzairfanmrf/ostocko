import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useGetApiErrorMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/query-keys';
import { buildListQueryParams } from '@/lib/listQueryParams';
import { toast } from '@/lib/toast';
import type { Rfq, RfqItem, RfqListFilters, CreateRfqInput, UpdateRfqInput, RfqSupplierRow } from '@/types/rfq';

export function useRfqs(filters: RfqListFilters = {}) {
  return useQuery({
    queryKey: queryKeys.rfqs.list(filters as Record<string, unknown>),
    queryFn: async () => {
      const searchParams = buildListQueryParams(filters as never);

      const response = await api.get<Record<string, unknown>>(`/api/rfqs?${searchParams}`);
      return {
        data: (response.data?.data ?? response.data ?? []) as Rfq[],
        meta: response.meta,
      };
    },
  });
}

export function useRfq(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.rfqs.detail(id ?? ''),
    queryFn: async () => {
      const response = await api.get<Record<string, unknown>>(`/api/rfqs/${id}`);
      return (response.data ?? response) as unknown as Rfq;
    },
    enabled: !!id,
  });
}

/** Server-side paginated line items for the RFQ detail page. */
export function useRfqItems(
  rfqId: string | undefined,
  filters: RfqListFilters = {},
) {
  return useQuery({
    queryKey: queryKeys.rfqs.items(
      rfqId ?? '',
      filters as Record<string, unknown>,
    ),
    queryFn: async () => {
      const searchParams = buildListQueryParams(filters as never);
      const response = await api.get<unknown[]>(
        `/api/rfqs/${rfqId}/items?${searchParams}`,
      );
      return {
        data: (response.data ?? []) as RfqItem[],
        meta: response.meta,
      };
    },
    enabled: !!rfqId,
  });
}

/** Server-side paginated invited suppliers (platform + external) for an RFQ. */
export function useRfqSuppliers(
  rfqId: string | undefined,
  filters: RfqListFilters = {},
) {
  return useQuery({
    queryKey: queryKeys.rfqs.suppliers(
      rfqId ?? '',
      filters as Record<string, unknown>,
    ),
    queryFn: async () => {
      const searchParams = buildListQueryParams(filters as never);
      const response = await api.get<unknown[]>(
        `/api/rfqs/${rfqId}/suppliers?${searchParams}`,
      );
      return {
        data: (response.data ?? []) as RfqSupplierRow[],
        meta: response.meta,
      };
    },
    enabled: !!rfqId,
  });
}

export function useCreateRfq() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async (data: CreateRfqInput) => {
      const response = await api.post<Record<string, unknown>>('/api/rfqs', data);
      return (response.data ?? response) as unknown as Rfq;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.all });
      toast.success(tSuccess('rfqCreated'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useUpdateRfq() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UpdateRfqInput }) => {
      const response = await api.patch<Record<string, unknown>>(`/api/rfqs/${id}`, data);
      return (response.data ?? response) as unknown as Rfq;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(variables.id) });
      toast.success(tSuccess('rfqSaved'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useUpdateRfqMeta() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, unknown> }) => {
      const response = await api.patch<Record<string, unknown>>(`/api/rfqs/${id}/meta`, data);
      return (response.data ?? response) as unknown as Rfq;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.all });
      if (result?.id) queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.id) });
      toast.success('RFQ details updated successfully');
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useInvitedRfqs(filters: RfqListFilters = {}) {
  return useQuery({
    queryKey: queryKeys.rfqs.invited(filters as Record<string, unknown>),
    queryFn: async () => {
      const searchParams = buildListQueryParams(filters as never);

      const response = await api.get<Record<string, unknown>>(`/api/rfqs/invited?${searchParams}`);
      return {
        data: (response.data?.data ?? response.data ?? []) as Rfq[],
        meta: response.meta,
      };
    },
  });
}

export function useSendRfq() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async (params: string | { id: string; data?: Record<string, unknown> }) => {
      const id = typeof params === 'string' ? params : params.id;
      const body = typeof params === 'string' ? {} : (params.data ?? {});
      const response = await api.post<Record<string, unknown>>(`/api/rfqs/${id}/send`, body);
      return (response.data ?? response) as unknown as Rfq;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.all });
      if (result?.id) queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.id) });
      toast.success(tSuccess('rfqSent'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useCloseRfq() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<Record<string, unknown>>(`/api/rfqs/${id}/close`, {});
      return (response.data ?? response) as unknown as Rfq;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.all });
      if (result?.id) queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.id) });
      toast.success(tSuccess('rfqClosed'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useCancelRfq() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<Record<string, unknown>>(`/api/rfqs/${id}/cancel`, {});
      return (response.data ?? response) as unknown as Rfq;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.all });
      if (result?.id) queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.id) });
      toast.success(tSuccess('rfqCancelled'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useReopenRfq() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<Record<string, unknown>>(`/api/rfqs/${id}/reopen`, {});
      return (response.data ?? response) as unknown as Rfq;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.all });
      if (result?.id) queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.id) });
      toast.success(tSuccess('rfqReopened'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export interface AddSuppliersInput {
  supplierIds?: string[];
  externalSupplierIds?: string[];
  supplierMappings?: Array<{
    externalSupplierId: string;
    mappedItems: Array<{
      itemIndex: number;
      catalogProductId: string;
      productName: string;
      unitPrice: number;
      discountPercent?: number | null;
      quantity?: number | null;
      promoQuantity?: number | null;
      freeQuantity?: number | null;
      manufacturer?: string | null;
    }>;
  }>;
}

export function useAddRfqSuppliers() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async ({ rfqId, data }: { rfqId: string; data: AddSuppliersInput }) => {
      const response = await api.post<Record<string, unknown>>(
        `/api/rfqs/${rfqId}/suppliers`,
        data,
      );
      return (response.data ?? response) as unknown as Rfq;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.all });
      if (result?.id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.id) });
      }
      toast.success(tSuccess('suppliersAdded'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useResendRfqInvite() {
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async ({
      rfqId,
      invitationId,
      type,
    }: {
      rfqId: string;
      invitationId: string;
      type: 'platform' | 'external';
    }) => {
      const response = await api.post<Record<string, unknown>>(
        `/api/rfqs/${rfqId}/invitations/${invitationId}/resend?type=${type}`,
        {},
      );
      return response.data;
    },
    onSuccess: () => {
      toast.success(tSuccess('inviteResent'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useSaveDraftRfq() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async ({ id, data }: { id?: string; data: CreateRfqInput }) => {
      if (id) {
        const { status, ...updateData } = data as CreateRfqInput & { status?: string };
        void status;
        const response = await api.patch<Record<string, unknown>>(`/api/rfqs/${id}`, updateData);
        return (response.data ?? response) as unknown as Rfq;
      }
      const response = await api.post<Record<string, unknown>>('/api/rfqs', { ...data, status: 'DRAFT' });
      return (response.data ?? response) as unknown as Rfq;
    },
    onSuccess: (result, _variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.all });
      if (result?.id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.detail(result.id) });
      }
      toast.success(tSuccess('draftSaved'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}
