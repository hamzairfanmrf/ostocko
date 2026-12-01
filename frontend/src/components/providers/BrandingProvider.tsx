'use client';

import { useEffect } from 'react';
import { usePublicBranding } from '@/hooks/usePublicBranding';
import { toAbsoluteUrl } from '@/lib/url';

/**
 * Applies branding to the live document without extra fetches.
 * Mount once in the root providers. TanStack Query dedupes the branding
 * fetch (stale 10 min), so this is free after the first load.
 * Updates favicon <link> and document title when the admin changes branding.
 */
export function BrandingEffects() {
  const { data: branding } = usePublicBranding();

  useEffect(() => {
    if (!branding?.faviconUrl) return;
    const href = toAbsoluteUrl(branding.faviconUrl);
    if (!href) return;

    // Find or create favicon link
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    // Bust cache when URL changes — URL already contains content ID, so just set
    link.href = href;

    // Also keep apple-touch-icon in sync if it was the same source
    const apple = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (apple) apple.href = href;
  }, [branding?.faviconUrl]);

  useEffect(() => {
    if (branding?.seoTitle) {
      document.title = branding.seoTitle;
    }
  }, [branding?.seoTitle]);

  return null;
}
