import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface ProductSearchHit {
  id: string;
  productName: string;
  manufacturer: string | null;
  unitPrice: number | null;
  currency: string | null;
  type: 'PLATFORM' | 'EXTERNAL';
  organizationId?: string;
  organizationName?: string;
  externalSupplierId?: string;
  externalSupplierName?: string;
  catalogId?: string;
  catalogName?: string;
}

export function useProductSearch(query: string, enabled = true) {
  const q = query.trim();
  return useQuery({
    queryKey: ['product-search', q],
    queryFn: async () => {
      const res = await api.get<ProductSearchHit[]>(`/api/supplier-products/search?q=${encodeURIComponent(q)}&limit=10`);
      return (res.data ?? []) as ProductSearchHit[];
    },
    enabled: enabled && q.length >= 1,
    staleTime: 30_000,
  });
}
