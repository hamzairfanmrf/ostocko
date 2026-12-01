import { API_BASE_URL } from '@/config/api';

/**
 * Resolve a backend-relative file URL (e.g. `/api/uploads/org-logo/01JX...`)
 * into an absolute URL the browser can load. Absolute http(s), data: and blob:
 * URLs pass through unchanged.
 */
export function toAbsoluteUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  // Backend uploads are under /api — prefix with API host. Public assets (/logo.png, /images/...) are served by Next.js
  if (url.startsWith('/api/')) return `${API_BASE_URL}${url}`;
  return url;
}