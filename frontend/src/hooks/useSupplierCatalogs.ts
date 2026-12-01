import { useQuery, useInfiniteQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toast } from '@/lib/toast';

export interface SupplierCatalog {
  id: string;
  name: string;
  sourceType: 'FILE' | 'TEXT';
  fileName: string | null;
  fileUrl: string | null;
  mimeType: string | null;
  rawText: string | null;
  ocrResultText: string | null;
  status: 'PENDING' | 'PROCESSING' | 'OCR_PROCESSING' | 'CLASSIFYING' | 'REVIEW_REQUIRED' | 'COMPLETED' | 'FAILED';
  errorMessage: string | null;
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: { products: number };
  products?: import('./useSupplierProducts').SupplierProduct[];
}

export function useSupplierCatalogs(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.supplierCatalogs.list(params),
    queryFn: async () => {
      const sp = new URLSearchParams();
      if (params) Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') sp.set(k, String(v)); });
      const res = await api.get<SupplierCatalog[]>(`/api/supplier-catalogs?${sp.toString()}`);
      return { data: (res.data ?? []) as SupplierCatalog[], meta: res.meta };
    },
    placeholderData: keepPreviousData,
  });
}

export function useSupplierCatalog(id: string | undefined) {
  return useQuery<SupplierCatalog>({
    queryKey: queryKeys.supplierCatalogs.detail(id!),
    queryFn: async () => {
      const res = await api.get<SupplierCatalog>(`/api/supplier-catalogs/${id}`);
      return res.data as SupplierCatalog;
    },
    enabled: !!id,
    refetchInterval: (q) => {
      const d = q.state.data as SupplierCatalog | undefined;
      if (d?.status === 'OCR_PROCESSING' || d?.status === 'CLASSIFYING' || d?.status === 'PENDING') return 3000;
      return false;
    },
  });
}

export function usePublicSupplierCatalogs(orgId: string | undefined, params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.supplierCatalogs.publicList(orgId!, params),
    queryFn: async () => {
      const sp = new URLSearchParams();
      if (params) Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') sp.set(k, String(v)); });
      const res = await api.get<SupplierCatalog[]>(`/api/suppliers/${orgId}/catalogs?${sp.toString()}`);
      return { data: (res.data ?? []) as SupplierCatalog[], meta: res.meta };
    },
    enabled: !!orgId,
  });
}

export function useInfiniteSupplierCatalogs(params?: Record<string, unknown>) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.supplierCatalogs.list(params), 'infinite'] as const,
    queryFn: async ({ pageParam = 1 }) => {
      const sp = new URLSearchParams();
      const p = { ...params, page: String(pageParam) };
      Object.entries(p).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') sp.set(k, String(v)); });
      const res = await api.get<SupplierCatalog[]>(`/api/supplier-catalogs?${sp.toString()}`);
      return { data: (res.data ?? []) as SupplierCatalog[], meta: res.meta };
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

export function useInfinitePublicSupplierCatalogs(orgId: string | undefined, params?: Record<string, unknown>) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.supplierCatalogs.publicList(orgId!, params), 'infinite'] as const,
    queryFn: async ({ pageParam = 1 }) => {
      const sp = new URLSearchParams();
      const p = { ...params, page: String(pageParam) };
      Object.entries(p).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') sp.set(k, String(v)); });
      const res = await api.get<SupplierCatalog[]>(`/api/suppliers/${orgId}/catalogs?${sp.toString()}`);
      return { data: (res.data ?? []) as SupplierCatalog[], meta: res.meta };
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

export function useCreateSupplierCatalog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (formData: FormData) => {
      const res = await api.upload<SupplierCatalog>('/api/supplier-catalogs', formData);
      return res.data as SupplierCatalog;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.supplierCatalogs.all }); toast.success('Catalog created'); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useConfirmSupplierCatalog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await api.patch<SupplierCatalog>(`/api/supplier-catalogs/${id}/confirm`, {});
      return res.data as SupplierCatalog;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.supplierCatalogs.all }); toast.success('Catalog confirmed'); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteSupplierCatalog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/api/supplier-catalogs/${id}`); },
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.supplierCatalogs.all }); toast.success('Catalog deleted'); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRetrySupplierCatalog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await api.post<SupplierCatalog>(`/api/supplier-catalogs/${id}/retry`, {});
      return res.data as SupplierCatalog;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.supplierCatalogs.all }); toast.success('Retrying...'); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSupplierCatalogProducts(catalogId: string | undefined, params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.supplierCatalogs.products(catalogId!, params),
    queryFn: async () => {
      const sp = new URLSearchParams();
      if (params) Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') sp.set(k, String(v)); });
      const res = await api.get(`/api/supplier-catalogs/${catalogId}/products?${sp.toString()}`);
      // supplier-catalog products endpoint returns SupplierProduct[]
      return { data: (res.data ?? []) as import('./useSupplierProducts').SupplierProduct[], meta: res.meta };
    },
    enabled: !!catalogId,
    placeholderData: keepPreviousData,
  });
}

export function useInfiniteSupplierCatalogProducts(catalogId: string | undefined, params?: Record<string, unknown>) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.supplierCatalogs.products(catalogId!, params), 'infinite'] as const,
    queryFn: async ({ pageParam = 1 }) => {
      const sp = new URLSearchParams();
      const p = { ...params, page: String(pageParam) };
      Object.entries(p).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') sp.set(k, String(v)); });
      const res = await api.get(`/api/supplier-catalogs/${catalogId}/products?${sp.toString()}`);
      return { data: (res.data ?? []) as import('./useSupplierProducts').SupplierProduct[], meta: res.meta };
    },
    initialPageParam: 1,
    getNextPageParam: (last) => {
      const m = last.meta as { page: number; totalPages: number } | undefined;
      if (m && m.page < m.totalPages) return m.page + 1;
      return undefined;
    },
    enabled: !!catalogId,
    placeholderData: keepPreviousData,
  });
}

export function useAddSupplierCatalogProduct(catalogId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      const res = await api.post(`/api/supplier-catalogs/${catalogId}/products`, data);
      return res.data;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.supplierCatalogs.all }); toast.success('Product added'); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateSupplierCatalogProduct(catalogId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ productId, data }: { productId: string; data: Record<string, unknown> }) => {
      const res = await api.patch(`/api/supplier-catalogs/${catalogId}/products/${productId}`, data);
      return res.data;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.supplierCatalogs.all }); toast.success('Product updated'); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteSupplierCatalogProduct(catalogId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (productId: string) => { await api.delete(`/api/supplier-catalogs/${catalogId}/products/${productId}`); },
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.supplierCatalogs.all }); toast.success('Product removed'); },
    onError: (e: Error) => toast.error(e.message),
  });
}
