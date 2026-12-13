import { useQuery, useInfiniteQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { toast } from '@/lib/toast';
import type { AddCatalogProductInput } from '@/schemas/catalog';

export interface CatalogImport {
  id: string;
  name: string;
  sourceType: 'FILE' | 'MANUAL' | 'API';
  fileName: string | null;
  fileUrl: string | null;
  mimeType: string | null;
  rawText: string | null;
  status: 'PENDING' | 'PROCESSING' | 'OCR_PROCESSING' | 'CLASSIFYING' | 'REVIEW_REQUIRED' | 'COMPLETED' | 'FAILED';
  errorMessage: string | null;
  externalSupplierId: string | null;
  externalSupplierName: string | null;
  externalSupplierEmail: string | null;
  externalSupplierPhone: string | null;
  externalSupplierCity: string | null;
  externalSupplierCountry: string | null;
  confirmedAt: string | null;
  ocrResultText?: string | null;
  queuedAt?: string | null;
  processedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: { products: number };
}

export interface CatalogProduct {
  id: string;
  catalogId: string;
  productName: string;
  description?: string | null;
  imageUrl?: string | null;
  unitPrice: number | null;
  discountPercent: number | null;
  quantity: number | null;
  promoQuantity: number | null;
  freeQuantity: number | null;
  /** UG — free units per 100 paid. */
  ugPercent?: number | null;
  manufacturer: string | null;
  expiryDate: string | null;
  currency?: string | null;
  pageNumber?: number | null;
  createdAt: string;
  updatedAt: string;
}

export function useCatalogImports(params?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.catalogImports.list(params),
    queryFn: async () => {
      const searchParams = new URLSearchParams();
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          if (v !== undefined && v !== null && v !== '') searchParams.set(k, String(v));
        });
      }
      const response = await api.get<CatalogImport[]>(`/api/catalog-imports?${searchParams.toString()}`);
      return {
        data: (response.data ?? []) as CatalogImport[],
        meta: response.meta,
      };
    },
  });
}

export function useInfiniteCatalogImports(params?: Record<string, unknown>) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.catalogImports.list(params ?? {}), 'infinite'] as const,
    queryFn: async ({ pageParam = 1 }) => {
      const searchParams = new URLSearchParams();
      const p = { ...(params ?? {}), page: String(pageParam) };
      Object.entries(p).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') searchParams.set(k, String(v));
      });
      const response = await api.get<CatalogImport[]>(`/api/catalog-imports?${searchParams.toString()}`);
      return { data: (response.data ?? []) as CatalogImport[], meta: response.meta };
    },
    initialPageParam: 1,
    getNextPageParam: (last) => {
      const m = last.meta as { page: number; totalPages: number } | undefined;
      if (m && m.page < m.totalPages) return m.page + 1;
      return undefined;
    },
  });
}

export function useCatalogImport(id: string | undefined) {
  return useQuery<CatalogImport>({
    queryKey: queryKeys.catalogImports.detail(id!),
    queryFn: async () => {
      const response = await api.get<CatalogImport>(`/api/catalog-imports/${id}`);
      return response.data as CatalogImport;
    },
    enabled: !!id,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data?.status === 'OCR_PROCESSING' || data?.status === 'CLASSIFYING') return 3000;
      return false;
    },
  });
}

export function useExternalSupplierCatalogs(externalSupplierId: string | null | undefined) {
  return useQuery<CatalogImport[]>({
    queryKey: [...queryKeys.catalogImports.list({ externalSupplierId: externalSupplierId!, status: 'COMPLETED' })],
    queryFn: async () => {
      const params = new URLSearchParams({
        externalSupplierId: externalSupplierId!,
        status: 'COMPLETED',
        limit: '100',
      });
      const response = await api.get<CatalogImport[]>(`/api/catalog-imports?${params}`);
      // API may wrap in { data: [...] }
      const raw = response.data as unknown;
      if (Array.isArray(raw)) return raw as CatalogImport[];
      if (raw && typeof raw === 'object' && 'data' in (raw as object)) {
        return (raw as { data: CatalogImport[] }).data ?? [];
      }
      return [];
    },
    enabled: !!externalSupplierId,
    staleTime: 30_000,
  });
}

export function useCatalogProducts(catalogId: string | undefined, filters?: Record<string, unknown>) {
  return useQuery({
    queryKey: queryKeys.catalogImports.products(catalogId!, filters),
    queryFn: async () => {
      const searchParams = new URLSearchParams();
      if (filters) {
        Object.entries(filters).forEach(([key, value]) => {
          if (value !== undefined && value !== '') searchParams.set(key, String(value));
        });
      }
      const response = await api.get<CatalogProduct[]>(`/api/catalog-imports/${catalogId}/products?${searchParams}`);
      return {
        data: response.data ?? [],
        meta: response.meta,
      };
    },
    enabled: !!catalogId,
    placeholderData: keepPreviousData,
  });
}

export function useInfiniteCatalogProducts(catalogId: string | undefined, filters?: Record<string, unknown>) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.catalogImports.products(catalogId!, filters), 'infinite'] as const,
    queryFn: async ({ pageParam = 1 }) => {
      const searchParams = new URLSearchParams();
      const p = { ...(filters ?? {}), page: String(pageParam) };
      Object.entries(p).forEach(([key, value]) => {
        if (value !== undefined && value !== '') searchParams.set(key, String(value));
      });
      const response = await api.get<CatalogProduct[]>(`/api/catalog-imports/${catalogId}/products?${searchParams}`);
      return { data: response.data ?? [], meta: response.meta };
    },
    enabled: !!catalogId,
    initialPageParam: 1,
    getNextPageParam: (last) => {
      const m = last.meta as { page: number; totalPages: number } | undefined;
      if (m && m.page < m.totalPages) return m.page + 1;
      return undefined;
    },
    placeholderData: keepPreviousData,
  });
}

export function useExternalSupplierProducts(externalSupplierId: string | undefined, params?: Record<string, unknown>) {
  return useQuery({
    queryKey: [...queryKeys.catalogImports.list({ externalSupplierId, ...params }), 'external-products'] as const,
    queryFn: async () => {
      const sp = new URLSearchParams();
      if (params) Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') sp.set(k, String(v)); });
      const res = await api.get<CatalogProduct[]>(`/api/catalog-imports/external-supplier/${externalSupplierId}/products?${sp.toString()}`);
      return { data: (res.data ?? []) as CatalogProduct[], meta: res.meta };
    },
    enabled: !!externalSupplierId,
    placeholderData: keepPreviousData,
  });
}

export function useInfiniteExternalSupplierProducts(externalSupplierId: string | undefined, params?: Record<string, unknown>) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.catalogImports.list({ externalSupplierId, ...params }), 'external-products', 'infinite'] as const,
    queryFn: async ({ pageParam = 1 }) => {
      const sp = new URLSearchParams();
      const p = { ...params, page: String(pageParam) };
      Object.entries(p).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') sp.set(k, String(v)); });
      const res = await api.get<CatalogProduct[]>(`/api/catalog-imports/external-supplier/${externalSupplierId}/products?${sp.toString()}`);
      return { data: (res.data ?? []) as CatalogProduct[], meta: res.meta };
    },
    initialPageParam: 1,
    getNextPageParam: (last) => {
      const m = last.meta as { page: number; totalPages: number } | undefined;
      if (m && m.page < m.totalPages) return m.page + 1;
      return undefined;
    },
    enabled: !!externalSupplierId,
    placeholderData: keepPreviousData,
  });
}

export function useCreateCatalogImport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (formData: FormData) => {
      const response = await api.upload<CatalogImport>('/api/catalog-imports', formData);
      return response.data as CatalogImport;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.catalogImports.all });
      toast.success('Catalog import created');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useRetryCatalogImport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<CatalogImport>(`/api/catalog-imports/${id}/retry`, {});
      return response.data as CatalogImport;
    },
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.catalogImports.all });
      queryClient.invalidateQueries({ queryKey: ['catalogImports', 'products', id] });
      toast.success('Retrying catalog import...');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useDeleteCatalogImport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/catalog-imports/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.catalogImports.all });
      toast.success('Catalog import deleted');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useConfirmCatalogImport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.patch<CatalogImport>(`/api/catalog-imports/${id}/confirm`, {});
      return response.data as CatalogImport;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.catalogImports.all });
      toast.success('Catalog import confirmed');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useAddCatalogProduct(catalogId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: AddCatalogProductInput) => {
      const response = await api.post<CatalogProduct>(`/api/catalog-imports/${catalogId}/products`, data);
      return response.data as CatalogProduct;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['catalogImports', 'products', catalogId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.catalogImports.detail(catalogId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.catalogImports.all });
      toast.success('Product added');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useUpdateCatalogProduct(catalogId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ productId, data }: { productId: string; data: Partial<AddCatalogProductInput> }) => {
      const response = await api.patch<CatalogProduct>(
        `/api/catalog-imports/${catalogId}/products/${productId}`,
        data,
      );
      return response.data as CatalogProduct;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['catalogImports', 'products', catalogId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.catalogImports.detail(catalogId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.catalogImports.all });
      toast.success('Product updated');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useDeleteCatalogProduct(catalogId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (productId: string) => {
      await api.delete(`/api/catalog-imports/${catalogId}/products/${productId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['catalogImports', 'products', catalogId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.catalogImports.detail(catalogId!) });
      queryClient.invalidateQueries({ queryKey: queryKeys.catalogImports.all });
      toast.success('Product removed');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export interface CatalogCapabilities {
  pastedText: boolean;
  spreadsheets: boolean;
  textPdf: boolean;
  pictures: boolean;
  scannedPdf: boolean;
}

/** Which kinds of listing this installation can read (pictures need an AI reader). */
export function useCatalogCapabilities() {
  return useQuery({
    queryKey: ['catalogImports', 'capabilities'] as const,
    queryFn: async () => (await api.get<CatalogCapabilities>('/api/catalog-imports/capabilities')).data,
    staleTime: 5 * 60 * 1000,
  });
}
