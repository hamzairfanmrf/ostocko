import { useQuery, useInfiniteQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toast } from '@/lib/toast';
import type { SupplierProductInput } from '@/schemas/supplier-product';

export interface SupplierProduct {
  id: string;
  organizationId: string;
  productName: string;
  description: string | null;
  unitPrice: number | null;
  currency: string | null;
  discountPercent: number | null;
  quantity: number | null;
  promoQuantity: number | null;
  freeQuantity: number | null;
  manufacturer: string | null;
  expiryDate: string | null;
  isActive: boolean;
  isClearance?: boolean;
  clearancePrice?: number | null;
  createdAt: string;
  updatedAt: string;
  productImageUrl?: string | null;
  imageUrl?: string | null;
  catalogId?: string | null;
}

export function useSupplierProducts(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.supplierProducts.list(params),
    queryFn: async () => {
      const sp = new URLSearchParams();
      if (params) Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') sp.set(k, String(v)); });
      const res = await api.get<SupplierProduct[]>(`/api/supplier-products?${sp.toString()}`);
      return { data: (res.data ?? []) as SupplierProduct[], meta: res.meta };
    },
    placeholderData: keepPreviousData,
  });
}

export function usePublicSupplierProducts(orgId: string | undefined, params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.supplierProducts.publicList(orgId!, params),
    queryFn: async () => {
      const sp = new URLSearchParams();
      if (params) Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') sp.set(k, String(v)); });
      const res = await api.get<SupplierProduct[]>(`/api/supplier-products/supplier/${orgId}?${sp.toString()}`);
      return { data: (res.data ?? []) as SupplierProduct[], meta: res.meta };
    },
    enabled: !!orgId,
  });
}

export function useInfiniteSupplierProducts(params?: Record<string, unknown>) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.supplierProducts.list(params), 'infinite'] as const,
    queryFn: async ({ pageParam = 1 }) => {
      const sp = new URLSearchParams();
      const p = { ...params, page: String(pageParam) };
      Object.entries(p).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') sp.set(k, String(v)); });
      const res = await api.get<SupplierProduct[]>(`/api/supplier-products?${sp.toString()}`);
      return { data: (res.data ?? []) as SupplierProduct[], meta: res.meta };
    },
    initialPageParam: 1,
    getNextPageParam: (last) => {
      const m = last.meta as { page: number; totalPages: number } | undefined;
      if (m && m.page < m.totalPages) return m.page + 1;
      return undefined;
    },
    placeholderData: keepPreviousData,
  });
}

export function useInfinitePublicSupplierProducts(orgId: string | undefined, params?: Record<string, unknown>) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.supplierProducts.publicList(orgId!, params), 'infinite'] as const,
    queryFn: async ({ pageParam = 1 }) => {
      const sp = new URLSearchParams();
      const p = { ...params, page: String(pageParam) };
      Object.entries(p).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') sp.set(k, String(v)); });
      const res = await api.get<SupplierProduct[]>(`/api/supplier-products/supplier/${orgId}?${sp.toString()}`);
      return { data: (res.data ?? []) as SupplierProduct[], meta: res.meta };
    },
    initialPageParam: 1,
    getNextPageParam: (last) => {
      const m = last.meta as { page: number; totalPages: number } | undefined;
      if (m && m.page < m.totalPages) return m.page + 1;
      return undefined;
    },
    enabled: !!orgId,
    placeholderData: keepPreviousData,
  });
}

export function useCreateSupplierProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: SupplierProductInput) => {
      const payload: Record<string, unknown> = { ...data };
      // clean empty strings to undefined
      Object.keys(payload).forEach((k) => { if (payload[k] === '' ) payload[k] = undefined; if (payload[k] === '' && k==='isActive') payload[k]=undefined; });
      if (payload.unitPrice === '' ) payload.unitPrice = undefined;
      const res = await api.post<SupplierProduct>('/api/supplier-products', payload);
      return res.data as SupplierProduct;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.supplierProducts.all }); toast.success('Product created'); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateSupplierProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<SupplierProductInput> }) => {
      const payload: Record<string, unknown> = { ...data };
      Object.keys(payload).forEach((k) => { if (payload[k] === '') payload[k] = undefined; });
      const res = await api.patch<SupplierProduct>(`/api/supplier-products/${id}`, payload);
      return res.data as SupplierProduct;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.supplierProducts.all }); toast.success('Product updated'); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteSupplierProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/api/supplier-products/${id}`); },
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.supplierProducts.all }); toast.success('Product deleted'); },
    onError: (e: Error) => toast.error(e.message),
  });
}
