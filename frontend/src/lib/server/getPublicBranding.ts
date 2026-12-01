const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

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
  platformUrl: string | null;
  socialLinkedinUrl: string | null;
  socialTwitterUrl: string | null;
  socialFacebookUrl: string | null;
  socialInstagramUrl: string | null;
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
  platformUrl: null,
  socialLinkedinUrl: null,
  socialTwitterUrl: null,
  socialFacebookUrl: null,
  socialInstagramUrl: null,
};

let cached: PublicBranding | null = null;
let cacheExpiry = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 min in-memory

export async function getPublicBranding(): Promise<PublicBranding> {
  const now = Date.now();
  if (cached && now < cacheExpiry) return cached;

  try {
    const res = await fetch(`${API_BASE}/api/admin/settings/branding`, {
      next: { revalidate: 300, tags: ['branding'] },
    });
    if (!res.ok) return cached ?? DEFAULTS;
    const body = await res.json();
    // API wraps in { success, data }; fallback to body itself
    const data = body.data ?? body;
    const result: PublicBranding = { ...DEFAULTS, ...data };
    cached = result;
    cacheExpiry = now + CACHE_TTL_MS;
    return result;
  } catch {
    return cached ?? DEFAULTS;
  }
}

/** Bust the in-memory branding cache (called after admin mutate if needed) */
export function bustBrandingCache() {
  cached = null;
  cacheExpiry = 0;
}
