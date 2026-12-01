import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

// Types
export interface Role {
  id: string;
  name: string;
  scope: string;
  description?: string;
}

export interface RolesListParams {
  scope?: 'ORGANIZATION' | 'PLATFORM';
}

// Hooks
export function useRoles(params: RolesListParams = {}) {
  return useQuery({
    queryKey: queryKeys.roles.list(params as Record<string, unknown>),
    queryFn: async () => {
      // Use different endpoint based on scope
      const endpoint = params.scope === 'ORGANIZATION' 
        ? '/api/organizations/roles'
        : '/api/admin/roles';
      
      const response = await api.get<Record<string, unknown>>(endpoint);
      let roles = (response.data ?? response ?? []) as unknown as Role[];

      // Filter by scope if provided and using admin endpoint
      if (params.scope && endpoint === '/api/admin/roles') {
        roles = roles.filter((r) => r.scope === params.scope);
      }

      return roles;
    },
  });
}

export function useRole(id: string) {
  return useQuery({
    queryKey: queryKeys.roles.detail(id),
    queryFn: async () => {
      const response = await api.get<Record<string, unknown>>(`/api/admin/roles/${id}`);
      return (response.data ?? response) as unknown as Role;
    },
    enabled: !!id,
  });
}
