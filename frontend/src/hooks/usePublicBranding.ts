'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export interface PublicBranding {
  platformName: string;
  logoUrl: string | null;
  logoLightUrl: string | null;
  logoDarkUrl: string | null;
  logoIconUrl: string | null;
  logoIconDarkUrl: string | null;
  faviconUrl: string | null;
  ogImageUrl: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  supportPhone: string | null;
}

const DEFAULTS: PublicBranding = {
  platformName: 'Platform',
  logoUrl: null,
  logoLightUrl: null,
  logoDarkUrl: null,
  logoIconUrl: null,
  logoIconDarkUrl: null,
  faviconUrl: null,
  ogImageUrl: null,
  seoTitle: null,
  seoDescription: null,
  supportPhone: null,
};

/**
 * Site-wide branding — logo, favicon, SEO.
 * Hits GET /api/admin/settings/branding (public, @Header Cache-Control 60s).
 * Cached client-side for 10 min (staleTime) / 30 min (gcTime) and shared via
 * queryKeys.branding.public() so every consumer (Sidebar, auth layout, etc.)
 * reuses the same fetch without extra network. The response is deduped by
 * TanStack Query even when called in parallel.
 */
export function usePublicBranding() {
  return useQuery({
    queryKey: queryKeys.branding.public(),
    queryFn: async () => {
      try {
        const res = await api.get<PublicBranding>('/api/admin/settings/branding');
        const data = (res.data ?? res) as unknown as PublicBranding;
        return { ...DEFAULTS, ...data };
      } catch {
        return DEFAULTS;
      }
    },
    staleTime: 10 * 60 * 1000, // 10 min fresh — no refetch on remount/focus
    gcTime: 30 * 60 * 1000, // keep in cache 30 min
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 1,
  });
}
