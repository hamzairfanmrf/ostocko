import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface PublicPlatformSettings {
  allowSelfRegistration: boolean;
  requireEmailVerification: boolean;
  maintenanceMode: boolean;
  maintenanceMessage?: string | null;
  platformName: string;
}

/**
 * Fetch public platform settings without authentication.
 * Used on signup/login pages to check if registration is allowed or maintenance mode is active.
 */
export function usePublicPlatformSettings() {
  return useQuery({
    queryKey: ['public-settings'],
    queryFn: async () => {
      try {
        const response = await api.get<PublicPlatformSettings>('/api/auth/public-settings');
        return response.data;
      } catch {
        // Return defaults if endpoint doesn't exist or fails
        return {
          allowSelfRegistration: true,
          requireEmailVerification: true,
          maintenanceMode: false,
          maintenanceMessage: null,
          platformName: 'Platform',
        };
      }
    },
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
    retry: 1,
  });
}
