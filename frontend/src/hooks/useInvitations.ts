import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useGetApiErrorMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/query-keys';
import { buildListQueryParams } from '@/lib/listQueryParams';
import { toast } from '@/lib/toast';
import type {
  Invitation,
  InvitationsListParams,
  CreateInvitationData,
} from '@/types/domain';

export type { Invitation, InvitationsListParams, CreateInvitationData };

// Hooks
export function useInvitations(params: InvitationsListParams = {}) {
  return useQuery({
    queryKey: queryKeys.invitations.list(params as Record<string, unknown>),
    queryFn: async () => {
      const searchParams = buildListQueryParams(params as never);

      const response = await api.get<Record<string, unknown>>(
        `/api/organizations/invites?${searchParams}`,
      );
      return {
        data: (response.data?.data ?? response.data ?? []) as Invitation[],
        meta: response.meta,
      };
    },
  });
}

export function useInvitationCount() {
  return useQuery({
    queryKey: [...queryKeys.invitations.all, 'count'],
    queryFn: async () => {
      const response = await api.get<Record<string, unknown>>(
        '/api/organizations/invites?page=1&limit=1',
      );
      return response.meta?.total ?? 0;
    },
  });
}

export function useCreateInvitation() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async (data: CreateInvitationData) => {
      const response = await api.post<Record<string, unknown>>('/api/organizations/invite', data);
      return response.data ?? response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invitations.all });
      toast.success(tSuccess('inviteSent'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useRevokeInvitation() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.delete<Record<string, unknown>>(
        `/api/organizations/invites/${id}`,
      );
      return response.data ?? response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invitations.all });
      toast.success(tSuccess('inviteRevoked'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

export function useResendInvitation() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.post<Record<string, unknown>>(
        `/api/organizations/invites/${id}/resend`,
        {},
      );
      return response.data ?? response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invitations.all });
      toast.success(tSuccess('inviteResent'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}
