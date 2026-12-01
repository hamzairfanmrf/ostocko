import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { buildListQueryParams } from '@/lib/listQueryParams';
import { toast } from '@/lib/toast';
import type {
  User,
  UsersListParams,
  CreateUserData,
  UpdateUserData,
  ResetPasswordData,
} from '@/types/domain';

export type { User, UsersListParams, CreateUserData, UpdateUserData, ResetPasswordData };

// Hooks
export function useUsers(params: UsersListParams = {}) {
  return useQuery({
    queryKey: queryKeys.users.list(params as Record<string, unknown>),
    queryFn: async () => {
      const searchParams = buildListQueryParams(params as never);
      if (params.isActive !== undefined) searchParams.set('isActive', String(params.isActive));

      const response = await api.get<Record<string, unknown>>(`/api/users?${searchParams}`);
      return {
        data: (response.data?.data ?? response.data ?? []) as User[],
        meta: response.meta,
      };
    },
  });
}

export function useUser(id: string) {
  return useQuery({
    queryKey: queryKeys.users.detail(id),
    queryFn: async () => {
      const response = await api.get<Record<string, unknown>>(`/api/users/${id}`);
      return (response.data ?? response) as unknown as User;
    },
    enabled: !!id,
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateUserData) => {
      const response = await api.post<Record<string, unknown>>('/api/users', data);
      return response.data ?? response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      toast.success('User created successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UpdateUserData }) => {
      const response = await api.patch<Record<string, unknown>>(`/api/users/${id}`, data);
      return response.data ?? response;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.users.detail(variables.id),
      });
      toast.success('User updated successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useToggleUserActive() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const response = await api.patch<Record<string, unknown>>(
        `/api/organizations/members/${id}`,
        { isActive: !isActive },
      );
      return response.data ?? response;
    },

    // Optimistic update
    onMutate: async ({ id, isActive }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.users.all });

      const previousUsers = queryClient.getQueryData(queryKeys.users.lists());

      queryClient.setQueryData(queryKeys.users.lists(), (old: Record<string, unknown> | undefined) => {
        if (!old?.data || !Array.isArray(old.data)) return old;
        return {
          ...old,
          data: old.data.map((user: Record<string, unknown>) =>
            user.id === id ? { ...user, isActive: !isActive } : user
          ),
        };
      });

      return { previousUsers };
    },

    onError: (error: Error, _variables, context) => {
      if (context?.previousUsers) {
        queryClient.setQueryData(queryKeys.users.lists(), context.previousUsers);
      }
      toast.error(error.message);
    },

    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      toast.success(
        variables.isActive ? 'User deactivated successfully' : 'User activated successfully'
      );
    },
  });
}

export function useResetUserPassword() {
  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: ResetPasswordData;
    }) => {
      const response = await api.post<Record<string, unknown>>(
        `/api/users/${id}/reset-password`,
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

export function useOrgMembers(params: Record<string, unknown> = { limit: 100 }) {
  return useQuery({
    queryKey: [...queryKeys.users.all, 'org-members', params] as const,
    queryFn: async () => {
      const searchParams = buildListQueryParams(params as never);
      const response = await api.get<Record<string, unknown>>(
        `/api/organizations/members?${searchParams}`,
      );
      const data = (response.data as { data?: unknown[] })?.data ?? response.data;
      return (Array.isArray(data) ? data : []) as Array<{
        id: string;
        firstName: string;
        lastName: string;
        email: string;
        isActive?: boolean;
        role?: { id: string; name: string } | null;
      }>;
    },
  });
}
