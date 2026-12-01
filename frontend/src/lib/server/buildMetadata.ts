import type { Metadata } from 'next';
import { getPublicBranding } from './getPublicBranding';
import { toAbsoluteUrl } from '../url';

export async function buildBrandingMetadata(): Promise<Metadata> {
  const branding = await getPublicBranding();
  const faviconUrl = toAbsoluteUrl(branding.faviconUrl);
  const ogImageUrl = toAbsoluteUrl(branding.ogImageUrl);

  return {
    title: branding.seoTitle || `${branding.platformName} — Intelligent Pharmacy Procurement`,
    description: branding.seoDescription || 'Pharmaceutical procurement optimization platform',
    icons: {
      icon: faviconUrl
        ? [{ url: faviconUrl }]
        : [
            { url: '/favicons/favicon.ico', sizes: 'any' },
            { url: '/favicons/favicon.svg', type: 'image/svg+xml' },
            { url: '/favicons/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
            { url: '/favicons/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
            { url: '/favicons/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
            { url: '/favicons/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
          ],
      apple: faviconUrl ? [{ url: faviconUrl, sizes: '180x180' }] : [{ url: '/favicons/apple-touch-icon.png', sizes: '180x180' }],
    },
    openGraph: ogImageUrl ? { images: [{ url: ogImageUrl, width: 1200, height: 630 }] } : undefined,
    manifest: '/favicons/site.webmanifest',
  };
}
