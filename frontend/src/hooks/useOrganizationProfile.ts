import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type { CurrentOrgStats, PublicOrgProfile } from '@/types/organization-profile';

export function usePublicOrgProfile(orgId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: queryKeys.organizations.publicProfile(orgId ?? ''),
    queryFn: async () => {
      const response = await api.get<PublicOrgProfile>(
        `/api/organizations/${orgId}/public-profile`,
      );
      return response.data as PublicOrgProfile;
    },
    enabled: !!orgId && enabled,
  });
}

export function useCurrentOrgProfile(enabled = true) {
  return useQuery({
    queryKey: queryKeys.organizations.currentProfile(),
    queryFn: async () => {
      const response = await api.get<PublicOrgProfile>(
        '/api/organizations/current/profile',
      );
      return response.data as PublicOrgProfile;
    },
    enabled,
  });
}

export function useCurrentOrgStats() {
  return useQuery({
    queryKey: queryKeys.organizations.stats(),
    queryFn: async () => {
      const response = await api.get<CurrentOrgStats>(
        '/api/organizations/current/stats',
      );
      return response.data as CurrentOrgStats;
    },
  });
}
