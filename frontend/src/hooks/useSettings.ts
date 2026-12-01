import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { useGetApiErrorMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/query-keys';
import { toast } from '@/lib/toast';

// Types
export interface PlatformSettings {
  platformName: string;
  supportEmail: string;
  platformUrl: string;
  supportPhone?: string | null;
  logoUrl?: string | null;
  logoLightUrl?: string | null;
  logoDarkUrl?: string | null;
  logoIconUrl?: string | null;
  logoIconDarkUrl?: string | null;
  faviconUrl?: string | null;
  ogImageUrl?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  mailFromAddress?: string | null;
  mailFromName?: string | null;
  mailReplyToAddress?: string | null;
  mailReplyToName?: string | null;
  mailHeaders?: Record<string, string> | null;
  allowSelfRegistration: boolean;
  requireEmailVerification: boolean;
  enableAuditLogging: boolean;
  maintenanceMode: boolean;
  maintenanceMessage?: string | null;
  maxUsersPerOrganization?: number | null;
  billingEnabled?: boolean;
  billingMode?: 'sandbox' | 'production';
  requireSubscriptionPharmacy?: boolean;
  requireSubscriptionSupplier?: boolean;
  subscriptionRequirementEffectiveAtPharmacy?: string | null;
  subscriptionRequirementEffectiveAtSupplier?: string | null;
  privacyPolicy?: string | null;
  termsOfService?: string | null;
  privacyPolicyUpdatedAt?: string | null;
  termsOfServiceUpdatedAt?: string | null;
  socialLinkedinUrl?: string | null;
  socialTwitterUrl?: string | null;
  socialFacebookUrl?: string | null;
  socialInstagramUrl?: string | null;
}

// Database entity includes metadata
export interface PlatformSettingsEntity extends PlatformSettings {
  id: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface ClassificationInstructions {
  id: string;
  slug: string;
  name: string;
  description?: string;
  system_prompt: string;
  output_type: string;
  created_at: string;
}

// Hooks
export function usePlatformSettings() {
  return useQuery({
    queryKey: queryKeys.settings.platform(),
    queryFn: async () => {
      const response = await api.get<Record<string, unknown>>('/api/admin/settings');
      return (response.data ?? response) as unknown as PlatformSettingsEntity;
    },
  });
}

export function useUpdatePlatformSettings() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async (data: PlatformSettings | PlatformSettingsEntity) => {
      // Strip database metadata fields before sending
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { id, createdAt, updatedAt, ...settingsToUpdate } = data as PlatformSettingsEntity;
      const response = await api.post<Record<string, unknown>>('/api/admin/settings', settingsToUpdate);
      return response.data ?? response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.branding.all });
      toast.success(tSuccess('settingsSaved'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}

// Classification hooks
export function useClassification() {
  return useQuery({
    queryKey: queryKeys.classification.detail(),
    queryFn: async () => {
      const response = await api.get<Record<string, unknown>>('/api/admin/classification');
      return (response.data ?? response) as unknown as ClassificationInstructions;
    },
  });
}

export function useUpdateClassification() {
  const queryClient = useQueryClient();
  const getApiErrorMessage = useGetApiErrorMessage();
  const tSuccess = useTranslations('success');

  return useMutation({
    mutationFn: async (content: string) => {
      const response = await api.put<Record<string, unknown>>('/api/admin/classification', { content });
      return response.data ?? response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.classification.all });
      toast.success(tSuccess('classificationSaved'));
    },
    onError: (error: Error) => {
      toast.error(getApiErrorMessage(error));
    },
  });
}
