import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { buildListQueryParams } from '@/lib/listQueryParams';
import { toast } from '@/lib/toast';

export interface Supplier {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  municipality: string | null;
  state: string | null;
  country: string | null;
  pinCode: string | null;
  taxId: string | null;
  website: string | null;
  type: 'PLATFORM' | 'EXTERNAL';
  contactPerson: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  logoUrl?: string | null;
  createdAt: string;
}

export interface CreateExternalSupplierData {
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  municipality?: string;
  state?: string;
  country?: string;
  pinCode?: string;
  taxId?: string;
  website?: string;
  contactPerson?: string;
  contactEmail?: string;
  contactPhone?: string;
}

export function useSupplier(id: string | undefined) {
  return useQuery<Supplier>({
    queryKey: queryKeys.organizations.supplierDetail(id!),
    queryFn: async () => {
      const response = await api.get<Supplier>(`/api/suppliers/${id}`);
      return response.data as Supplier;
    },
    enabled: !!id,
  });
}

export interface SupplierListFilters {
  page?: number;
  limit?: number;
  sortBy?: string;
  order?: 'asc' | 'desc';
  search?: string;
  type?: string;
  city?: string;
  municipality?: string;
  state?: string;
  country?: string;
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}

/** Fetch a page of suppliers (platform + external merged, server-side). */
export function useSupplierPage(filters: SupplierListFilters = {}) {
  return useQuery({
    queryKey: queryKeys.organizations.suppliersList(
      filters as Record<string, unknown>,
    ),
    queryFn: async () => {
      const searchParams = buildListQueryParams(filters as never);
      const response = await api.get<Supplier[]>(
        `/api/suppliers?${searchParams}`,
      );
      return {
        data: (response.data ?? []) as Supplier[],
        meta: response.meta,
      };
    },
  });
}

export function useSuppliers() {
  return useQuery<Supplier[]>({
    queryKey: queryKeys.organizations.suppliers(),
    queryFn: async () => {
      const response = await api.get<Supplier[]>('/api/suppliers?limit=1000');
      return response.data ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });
}

/** Supplier with the last time it quoted for this pharmacy — recent picker. */
export interface RecentSupplier extends Supplier {
  lastQuotedAt: string;
}

/** Suppliers that recently submitted quotations for this pharmacy's RFQs. */
export function useRecentSuppliers(limit = 10) {
  return useQuery<RecentSupplier[]>({
    queryKey: [...queryKeys.organizations.suppliers(), 'recent', limit],
    queryFn: async () => {
      const response = await api.get<RecentSupplier[]>(
        `/api/suppliers/recent?limit=${limit}`,
      );
      return response.data ?? [];
    },
    staleTime: 2 * 60 * 1000,
  });
}

export function useCreateExternalSupplier() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateExternalSupplierData) => {
      const response = await api.post<Record<string, unknown>>(
        '/api/external-suppliers',
        data,
      );
      return response.data ?? response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.suppliers(),
      });
      toast.success('External supplier created successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useDeleteExternalSupplier() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/external-suppliers/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.suppliers(),
      });
      toast.success('External supplier deleted');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useUpdateExternalSupplier() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: CreateExternalSupplierData }) => {
      const response = await api.patch<Record<string, unknown>>(
        `/api/external-suppliers/${id}`,
        data,
      );
      return response.data ?? response;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.suppliers(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.supplierDetail(variables.id),
      });
      toast.success('External supplier updated');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}
