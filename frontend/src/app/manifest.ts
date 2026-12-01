import type { MetadataRoute } from 'next';
import { getPublicBranding } from '@/lib/server/getPublicBranding';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const branding = await getPublicBranding();
  const name = branding.platformName || 'Platform';
  return {
    name,
    short_name: name,
    icons: [
      {
        src: '/favicons/android-chrome-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/favicons/android-chrome-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    theme_color: '#ffffff',
    background_color: '#ffffff',
    display: 'standalone',
  };
}
