import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toast } from '@/lib/toast';
import type { AwardAllocation, AcceptQuotationInput } from '@/types/rfq';

/** Fetch accepted quotation allocations for a specific RFQ. */
export function useRfqAcceptedQuotations(rfqId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.acceptedQuotations.byRfq(rfqId ?? ''),
    queryFn: async () => {
      const response = await api.get<AwardAllocation[]>(`/api/rfqs/${rfqId}/awards`);
      return (response.data ?? []) as AwardAllocation[];
    },
    enabled: !!rfqId,
  });
}

/** Accept quotations for an RFQ — creates AwardAllocations + PurchaseOrders and closes the RFQ. */
export function useAcceptQuotations(t?: (key: string, values?: Record<string, string | number | Date>) => string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      rfqId,
      data,
    }: {
      rfqId: string;
      data: AcceptQuotationInput;
    }) => {
      const response = await api.post<Record<string, unknown>>(
        `/api/rfqs/${rfqId}/awards`,
        data,
      );
      return response.data;
    },
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.acceptedQuotations.byRfq(variables.rfqId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.purchaseOrders.byRfq(variables.rfqId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.purchaseOrders.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.rfqs.detail(variables.rfqId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.rfqs.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.quotations.byRfq(variables.rfqId),
      });
      toast.success(t?.('quotationsAccepted') ?? 'Quotations accepted — Purchase Orders created successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

