import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { buildListQueryParams } from '@/lib/listQueryParams';
import { toast } from '@/lib/toast';
import type {
  AdminUser,
  AdminUsersListParams,
  CreateAdminUserData,
  UpdateAdminUserData,
  ResetPasswordData,
} from '@/types/domain';

export type { AdminUser, AdminUsersListParams, CreateAdminUserData, UpdateAdminUserData, ResetPasswordData };

// Hooks
export function useAdminUsers(params: AdminUsersListParams = {}) {
  return useQuery({
    queryKey: queryKeys.admin.users.list(params as Record<string, unknown>),
    queryFn: async () => {
      const searchParams = buildListQueryParams(params as never);
      if (params.isActive !== undefined) searchParams.set('isActive', params.isActive.toString());

      const response = await api.get<Record<string, unknown>>(`/api/admin/users?${searchParams}`);
      return {
        data: (response.data?.data ?? response.data ?? []) as AdminUser[],
        meta: response.meta,
      };
    },
  });
}

export function useAdminUser(id: string) {
  return useQuery({
    queryKey: queryKeys.admin.users.detail(id),
    queryFn: async () => {
      const response = await api.get<Record<string, unknown>>(`/api/admin/users/${id}`);
      return (response.data ?? response) as unknown as AdminUser;
    },
    enabled: !!id,
  });
}

export function useCreateAdminUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateAdminUserData) => {
      const response = await api.post<Record<string, unknown>>('/api/admin/users', data);
      return response.data ?? response;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.users.all });
      if ((variables as CreateAdminUserData)?.emailVerified) {
        toast.success('User created and marked as verified.');
      } else {
        toast.success('User created — a verification email has been sent. They must verify before logging in.');
      }
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useUpdateAdminUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: UpdateAdminUserData;
    }) => {
      const response = await api.patch<Record<string, unknown>>(`/api/admin/users/${id}`, data);
      return response.data ?? response;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.users.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.users.detail(variables.id),
      });
      toast.success('User updated successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useToggleAdminUserActive() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const response = await api.patch<Record<string, unknown>>(`/api/admin/users/${id}`, {
        isActive: !isActive,
      });
      return response.data ?? response;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.users.all });
      toast.success(variables.isActive ? 'User deactivated successfully' : 'User activated successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useResetAdminUserPassword() {
  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: ResetPasswordData;
    }) => {
      const response = await api.post<Record<string, unknown>>(
        `/api/admin/users/${id}/reset-password`,
        data,
      );
      return response.data ?? response;
    },
    onSuccess: () => {
      toast.success('Password reset successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

/** Platform owner only: clears a user's two-step sign-in (lost phone). */
export function useResetAdminUserTwoFactor() {
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<Record<string, unknown>>(
        `/api/admin/users/${id}/reset-two-factor`,
        {},
      );
      return response.data ?? response;
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}
