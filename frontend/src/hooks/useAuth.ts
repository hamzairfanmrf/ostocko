import { useQuery, useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useGetApiErrorMessage } from '@/lib/errors';
import { toast } from '@/lib/toast';

// -- Resend email verification --
export interface ResendVerificationResult {
  message: string;
  /** Server-required wait (WhatsApp-style escalating cooldown) in seconds. */
  retryAfterSeconds?: number;
}

export function useResendVerification() {
  return useMutation({
    mutationFn: async (email: string) => {
      const result = await api.post<ResendVerificationResult>(
        '/api/auth/resend-verification',
        { email },
      );
      return result.data;
    },
  });
}

// -- Validate invite (used by AcceptInviteForm) --
export function useValidateInvite(token: string) {
  return useQuery({
    queryKey: ['invite', 'validate', token],
    queryFn: async () => {
      const result = await api.get<{ email: string; orgName: string }>(
        `/api/organizations/validate-invite?token=${encodeURIComponent(token)}`
      );
      return result.data;
    },
    enabled: !!token,
    retry: false,
  });
}

// -- Accept invite --
export function useAcceptInvite() {
  return useMutation({
    mutationFn: async (data: { token: string; firstName: string; lastName: string; password: string }) => {
      await api.post('/api/organizations/accept-invite', data);
    },
  });
}

// -- Forgot password --
export function useForgotPassword() {
  return useMutation({
    mutationFn: async (data: { email: string }) => {
      await api.post('/api/auth/forgot-password', data);
    },
  });
}

// -- Reset password --
export function useResetPassword() {
  return useMutation({
    mutationFn: async (data: { token: string; password: string }) => {
      await api.post('/api/auth/reset-password', data);
    },
  });
}

// -- Register --
export function useRegister() {
  return useMutation({
    mutationFn: async (data: {
      firstName: string;
      lastName: string;
      email: string;
      password: string;
      orgName: string;
      orgType: string;
      orgPhone?: string;
      orgAddress?: string;
      orgState?: string;
      orgCity?: string;
      orgMunicipality?: string;
      orgCountry?: string;
      orgPinCode?: string;
      orgWebsite?: string;
      contactPerson?: string;
      contactEmail?: string;
      contactPhone?: string;
      inviteToken?: string;
    }) => {
      await api.post('/api/auth/signup', data);
    },
  });
}

// -- Verify email --
export function useVerifyEmail(token: string | null) {
  return useQuery({
    queryKey: ['auth', 'verify-email', token],
    queryFn: async () => {
      if (!token) throw new Error('No token provided');
      const result = await api.post('/api/auth/verify-email', { token });
      return result.data;
    },
    enabled: !!token,
    retry: false,
    staleTime: Infinity, // Don't refetch once successful
  });
}

// -- Current organization (org settings page) --
export interface CurrentOrgData {
  name: string;
  type: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  municipality: string;
  state: string;
  country: string;
  pinCode: string;
  website: string;
  logoUrl: string | null;
  createdAt: string | null;
  contactPerson: string;
  contactEmail: string;
  contactPhone: string;
  contactUserId?: string | null;
  contactUser?: { id: string; firstName: string; lastName: string; email: string } | null;
  members?: Array<{ id: string; firstName: string; lastName: string; email: string; isActive?: boolean }>;
  currency: string;
  minOrderAmount?: number | null;
  discoveryScope?:
    | 'CITY'
    | 'MUNICIPALITY'
    | 'STATE'
    | 'COUNTRY'
    | 'ANYWHERE'
    | null;
}

export function useCurrentOrganization() {
  return useQuery({
    queryKey: ['org', 'current'],
    queryFn: async () => {
      const res = await api.get<Record<string, unknown>>('/api/organizations/current');
      const org = res.data;
      return {
        name: org.name ?? '',
        type: org.type ?? '',
        email: org.email ?? '',
        phone: org.phone ?? '',
        address: org.address ?? '',
        city: org.city ?? '',
        municipality: org.municipality ?? '',
        state: org.state ?? '',
        country: org.country ?? '',
        pinCode: org.pinCode ?? '',
        website: org.website ?? '',
        logoUrl: org.logoUrl ?? null,
        createdAt: org.createdAt ?? null,
        contactPerson: org.contactPerson ?? '',
        contactEmail: org.contactEmail ?? '',
        contactPhone: org.contactPhone ?? '',
        contactUserId: (org.contactUserId as string) ?? (org.contactUser as { id: string } | null)?.id ?? null,
        contactUser: (org.contactUser as CurrentOrgData['contactUser']) ?? null,
        members: (org.members as CurrentOrgData['members']) ?? [],
        currency: org.currency ?? '',
        discoveryScope:
          (org.discoveryScope as CurrentOrgData['discoveryScope']) ?? null,
        minOrderAmount:
          org.minOrderAmount != null ? Number(org.minOrderAmount) : null,
      } as CurrentOrgData;
    },
  });
}

export function useUpdateCurrentOrganization() {
  return useMutation({
    mutationFn: async (data: Partial<CurrentOrgData>) => {
      await api.patch('/api/organizations/current', data);
    },
  });
}

// -- Update user profile --
export function useUpdateProfile() {
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async (data: { firstName: string; lastName: string; avatarUrl?: string | null; phone?: string }) => {
      const res = await api.patch('/api/auth/me', data);
      return res.data;
    },
    onSuccess: () => {
      toast.success(tSuccess('profileUpdated'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}
