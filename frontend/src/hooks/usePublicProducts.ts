'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export interface TopProduct {
  id: string;
  productName: string;
  manufacturer: string | null;
  unitPrice: number | null;
  currency: string | null;
  imageUrl: string | null;
  organizationId: string | null;
  organizationName: string | null;
  salesCount?: number;
  totalQuantity?: number;
}

export function useTopProducts(limit = 10) {
  return useQuery({
    queryKey: [...queryKeys.public.topProducts(limit)] as const,
    queryFn: async () => {
      const res = await api.get<TopProduct[]>(`/api/public/products/top?limit=${limit}`);
      return (res.data ?? []) as TopProduct[];
    },
    staleTime: 5 * 60 * 1000, // 5 min cached — matches backend Cache-Control
    gcTime: 30 * 60 * 1000,
    retry: 1,
  });
}
