import { useQuery, useInfiniteQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type {
  ComparisonResponse,
  ComparisonProduct,
  PriorityFactor,
  ComparisonMeta,
} from '@/types/comparison';

export interface ComparisonEnrichedPage {
  products: ComparisonProduct[];
  insights: ComparisonResponse['insights'];
  meta: ComparisonMeta;
  recommendedSuppliers: ComparisonResponse['recommendedSuppliers'];
}

/**
 * Tags and recommendations are computed on the backend from the actual quoted
 * data (see comparison-query.service) — the frontend never derives them.
 * `priorities` limits which factors earn tags/recommendations.
 */
export function useComparison(
  rfqId: string | undefined,
  offset = 0,
  limit = 5,
  priorities: PriorityFactor[] = [],
) {
  return useQuery({
    queryKey: [
      ...queryKeys.rfqs.detail(rfqId ?? ''),
      'comparison',
      { offset, limit, priorities },
    ],
    queryFn: async () => {
      const prioritiesParam =
        priorities.length > 0 ? `&priorities=${priorities.join(',')}` : '';
      const response = await api.get<ComparisonResponse>(
        `/api/rfqs/${rfqId}/comparison?offset=${offset}&limit=${limit}${prioritiesParam}`,
      );
      return response.data as ComparisonResponse;
    },
    enabled: !!rfqId,
    placeholderData: (prev) => prev,
  });
}

export function useComparisonInfinite(
  rfqId: string | undefined,
  activeFactors: PriorityFactor[],
  pageSize = 5,
) {
  return useInfiniteQuery<ComparisonEnrichedPage>({
    queryKey: ['comparison', rfqId, { activeFactors }],
    queryFn: async ({ pageParam = 0 }) => {
      const priorities = activeFactors.join(',');
      const url = `/api/rfqs/${rfqId}/comparison?offset=${pageParam}&limit=${pageSize}&priorities=${priorities}`;
      console.log('[Comparison API] fetching', url);
      let response;
      try {
        response = await api.get<ComparisonResponse>(url);
        console.log('[Comparison API] success', response.status, response.data);
      } catch (err: unknown) {
        console.error('[Comparison API] FAILED', err);
        throw err;
      }
      const data = response.data as ComparisonResponse;
      return {
        products: data.products,
        insights: data.insights,
        meta: data.meta,
        recommendedSuppliers: data.recommendedSuppliers,
      };
    },
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((sum, p) => sum + p.products.length, 0);
      return loaded < lastPage.meta.totalProducts ? loaded : undefined;
    },
    initialPageParam: 0,
    enabled: !!rfqId,
  });
}