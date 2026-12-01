import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { buildListQueryParams } from '@/lib/listQueryParams';
import { toast } from '@/lib/toast';
import type {
  OrganizationInvite,
  CreateOrganizationInviteData,
} from '@/types/domain';

export type { OrganizationInvite, CreateOrganizationInviteData };

export interface OrgInvitesListParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  order?: 'asc' | 'desc';
  search?: string;
  organizationType?: string;
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}

/** List organization invitations sent by the current org. */
export function useOrgInvites(params: OrgInvitesListParams = {}) {
  return useQuery({
    queryKey: queryKeys.organizationInvites.list(
      params as Record<string, unknown>,
    ),
    queryFn: async () => {
      const searchParams = buildListQueryParams(params as never);

      const response = await api.get<Record<string, unknown>>(
        `/api/organizations/organization-invites?${searchParams}`,
      );
      return {
        data: (response.data?.data ?? response.data ?? []) as OrganizationInvite[],
        meta: response.meta,
      };
    },
  });
}

/** Send an invitation for an external organization to join the platform. */
export function useCreateOrgInvite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateOrganizationInviteData) => {
      const response = await api.post<Record<string, unknown>>(
        '/api/organizations/invite-organization',
        data,
      );
      return response.data ?? response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizationInvites.all,
      });
      toast.success('Organization invitation sent');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useRevokeOrgInvite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.delete<Record<string, unknown>>(
        `/api/organizations/organization-invites/${id}`,
      );
      return response.data ?? response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizationInvites.all,
      });
      toast.success('Organization invitation revoked');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useResendOrgInvite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<Record<string, unknown>>(
        `/api/organizations/organization-invites/${id}/resend`,
        {},
      );
      return response.data ?? response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizationInvites.all,
      });
      toast.success('Organization invitation resent');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

/** Public token validation used by the registration page to prefill data. */
export function useValidateOrgInvite(token: string) {
  return useQuery({
    queryKey: queryKeys.organizationInvites.validate(token),
    queryFn: async () => {
      const result = await api.get<{
        email: string;
        organizationType: string;
        invitedByOrgName: string | null;
      }>(
        `/api/organizations/validate-organization-invite?token=${encodeURIComponent(token)}`,
      );
      return result.data;
    },
    enabled: !!token,
    retry: false,
  });
}
