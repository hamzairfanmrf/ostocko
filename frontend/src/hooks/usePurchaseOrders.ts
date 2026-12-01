import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { buildListQueryParams, type ListQueryParams } from '@/lib/listQueryParams';
import type { PurchaseOrder } from '@/types/purchase-order';

export interface PurchaseOrderListFilters extends ListQueryParams {
  status?: string;
  search?: string;
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}

/** Fetch a page of Purchase Orders for the logged-in pharmacy org (server-side). */
export function usePurchaseOrders(filters: PurchaseOrderListFilters = {}) {
  return useQuery({
    queryKey: queryKeys.purchaseOrders.list(filters as Record<string, unknown>),
    queryFn: async () => {
      const searchParams = buildListQueryParams(filters as never);
      const response = await api.get<PurchaseOrder[]>(
        `/api/purchase-orders?${searchParams}`,
      );
      return {
        data: (response.data ?? []) as PurchaseOrder[],
        meta: response.meta,
      };
    },
  });
}

/** Fetch Purchase Orders scoped to a single RFQ. */
export function useRfqPurchaseOrders(rfqId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.purchaseOrders.byRfq(rfqId ?? ''),
    queryFn: async () => {
      const response = await api.get<PurchaseOrder[]>(
        `/api/rfqs/${rfqId}/purchase-orders`,
      );
      return (response.data ?? []) as PurchaseOrder[];
    },
    enabled: !!rfqId,
  });
}

/** Fetch a single Purchase Order by ID. */
export function usePurchaseOrder(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.purchaseOrders.detail(id ?? ''),
    queryFn: async () => {
      const response = await api.get<PurchaseOrder>(`/api/purchase-orders/${id}`);
      return response.data as PurchaseOrder;
    },
    enabled: !!id,
  });
}
