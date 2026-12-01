import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { buildListQueryParams } from '@/lib/listQueryParams';
import { toast } from '@/lib/toast';
import type {
  Organization,
  OrganizationsListParams,
  CreateOrganizationData,
  UpdateOrganizationData,
} from '@/types/domain';

export type { Organization, OrganizationsListParams, CreateOrganizationData, UpdateOrganizationData };

// Hooks
export function useOrganizations(params: OrganizationsListParams = {}) {
  return useQuery({
    queryKey: queryKeys.admin.organizations.list(params as Record<string, unknown>),
    queryFn: async () => {
      const searchParams = buildListQueryParams(params as never);

      const response = await api.get<Record<string, unknown>>(
        `/api/admin/organizations?${searchParams}`,
      );
      return {
        data: (response.data?.data ?? response.data ?? []) as Organization[],
        meta: response.meta,
      };
    },
  });
}

export function useOrganization(id: string) {
  return useQuery({
    queryKey: queryKeys.admin.organizations.detail(id),
    queryFn: async () => {
      const response = await api.get<Record<string, unknown>>(`/api/admin/organizations/${id}`);
      return (response.data ?? response) as unknown as Organization;
    },
    enabled: !!id,
  });
}

export function useCreateOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateOrganizationData) => {
      const response = await api.post<Record<string, unknown>>('/api/admin/organizations', data);
      return response.data ?? response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.organizations.all,
      });
      toast.success('Organization created successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useUpdateOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: UpdateOrganizationData;
    }) => {
      const response = await api.patch<Record<string, unknown>>(
        `/api/admin/organizations/${id}`,
        data,
      );
      return response.data ?? response;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.organizations.all,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.organizations.detail(variables.id),
      });
      toast.success('Organization updated successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useToggleOrganizationStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      currentStatus,
    }: {
      id: string;
      currentStatus: string;
    }) => {
      const newStatus = currentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      const response = await api.patch<Record<string, unknown>>(`/api/admin/organizations/${id}`, {
        status: newStatus,
      });
      return response.data ?? response;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.organizations.all,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.organizations.detail(variables.id),
      });
      toast.success('Organization status updated');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}
