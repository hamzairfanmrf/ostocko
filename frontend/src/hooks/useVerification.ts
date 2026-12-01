import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { buildListQueryParams } from '@/lib/listQueryParams';
import type {
  VerificationStatusResponse,
  UploadVerificationDocumentDto,
  VerificationPolicy,
  UpdateVerificationPolicyDto,
  AdminVerificationListItem,
  AdminVerificationResponse,
  VerificationHistoryEntry,
  VerificationReasonDto,
  ReviewVerificationDocumentDto,
} from '@/types/verification';
import { queryKeys } from '@/lib/query-keys';

// Organization Verification Hooks

export function useVerificationStatus() {
  return useQuery({
    queryKey: queryKeys.verification.status(),
    queryFn: () => api.get<VerificationStatusResponse>('/api/organizations/verification'),
    select: (response) => response.data,
  });
}

export function useSubmitVerification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<void>('/api/organizations/verification/submit', {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.verification.status() });
    },
  });
}

export function useUploadVerificationDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ documentType, documentNumber, file }: UploadVerificationDocumentDto) => {
      const formData = new FormData();
      formData.append('documentType', documentType);
      if (documentNumber !== undefined && documentNumber.trim()) {
        formData.append('documentNumber', documentNumber.trim());
      }
      if (file) formData.append('file', file);
      return api.upload<void>('/api/organizations/verification/documents', formData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.verification.status() });
    },
  });
}

export function useRemoveVerificationDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (documentId: string) =>
      api.delete<void>(`/api/organizations/verification/documents/${documentId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.verification.status() });
    },
  });
}

export function getVerificationDocumentUrl(documentId: string): string {
  return `/api/organizations/verification/documents/${documentId}/file`;
}

// Admin Verification Hooks

export function useAdminVerificationList(params: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  sortBy?: string;
  order?: 'asc' | 'desc';
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}) {
  const query = buildListQueryParams(params as never);

  return useQuery({
    queryKey: queryKeys.admin.verification.list(params),
    queryFn: () =>
      api.get<AdminVerificationListItem[]>(
        `/api/admin/verification/organizations?${query.toString()}`,
      ),
    select: (response) => response,
  });
}

export function useAdminVerificationDetail(organizationId: string) {
  return useQuery({
    queryKey: queryKeys.admin.verification.detail(organizationId),
    queryFn: () =>
      api.get<AdminVerificationResponse>(
        `/api/admin/verification/organizations/${organizationId}`,
      ),
    select: (response) => response.data,
    enabled: !!organizationId,
  });
}

export function useAdminVerificationHistory(
  organizationId: string,
  page: number,
  limit: number,
) {
  return useQuery({
    queryKey: queryKeys.admin.verification.history(
      organizationId,
      page,
      limit,
    ),
    queryFn: async () => {
      const response = await api.get<VerificationHistoryEntry[]>(
        `/api/admin/verification/organizations/${organizationId}/history?page=${page}&limit=${limit}`,
      );
      return {
        data: response.data ?? [],
        meta: response.meta,
      };
    },
    enabled: !!organizationId,
  });
}

export function useAdminApproveVerification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (organizationId: string) =>
      api.put<void>(`/api/admin/verification/organizations/${organizationId}/approve`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.verification.all });
    },
  });
}

export function useAdminRequestChanges() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      organizationId,
      reason,
    }: {
      organizationId: string;
      reason?: string;
    }) =>
      api.put<void>(
        `/api/admin/verification/organizations/${organizationId}/request-changes`,
        { reason } as VerificationReasonDto,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.verification.all });
    },
  });
}

export function useAdminSuspendOrganization() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ organizationId, reason }: { organizationId: string; reason: string }) =>
      api.put<void>(
        `/api/admin/verification/organizations/${organizationId}/suspend`,
        { reason } as VerificationReasonDto,
      ),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.verification.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.organizations.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.organizations.detail(variables.organizationId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.publicProfile(variables.organizationId),
      });
    },
  });
}

export function useAdminUnsuspendOrganization() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (organizationId: string) =>
      api.put<void>(`/api/admin/verification/organizations/${organizationId}/unsuspend`, {}),
    onSuccess: (_, organizationId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.verification.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.organizations.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.organizations.detail(organizationId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.publicProfile(organizationId),
      });
    },
  });
}

export function useAdminReverifyOrganization() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (organizationId: string) =>
      api.put<void>(`/api/admin/verification/organizations/${organizationId}/reverify`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.verification.all });
    },
  });
}

export function useAdminVerificationPolicy() {
  return useQuery({
    queryKey: queryKeys.admin.verification.policy(),
    queryFn: () => api.get<VerificationPolicy>('/api/admin/verification/policy'),
    select: (response) => response.data,
  });
}

export function useAdminUpdateVerificationPolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dto: UpdateVerificationPolicyDto) =>
      api.put<VerificationPolicy>('/api/admin/verification/policy', dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.verification.all });
    },
  });
}

export function useAdminUploadVerificationDocument(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ documentType, documentNumber, file }: UploadVerificationDocumentDto) => {
      const formData = new FormData();
      formData.append('documentType', documentType);
      if (documentNumber !== undefined && documentNumber.trim()) {
        formData.append('documentNumber', documentNumber.trim());
      }
      if (file) formData.append('file', file);
      return api.upload<void>(
        `/api/admin/verification/organizations/${orgId}/documents`,
        formData,
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.verification.detail(orgId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.verification.documents(orgId),
      });
    },
  });
}

export function useAdminReviewVerificationDocument(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      documentId,
      dto,
    }: {
      documentId: string;
      dto: ReviewVerificationDocumentDto;
    }) =>
      api.put<void>(
        `/api/admin/verification/organizations/${orgId}/documents/${documentId}/review`,
        dto as VerificationReasonDto,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.verification.detail(orgId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.admin.verification.documents(orgId),
      });
    },
  });
}

export function getAdminVerificationDocumentUrl(
  orgId: string,
  documentId: string,
): string {
  return `/api/admin/verification/organizations/${orgId}/documents/${documentId}/file`;
}
