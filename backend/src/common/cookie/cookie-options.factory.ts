import type { CookieOptions } from 'express';
import { AUTH_CONSTANTS } from '@/common/constants/auth.constants';

export interface CookieConfig {
  accessToken: CookieOptions;
  refreshToken: CookieOptions;
  clearAccessToken: CookieOptions;
  clearRefreshToken: CookieOptions;
}

/** Builds the full set of cookie option objects for a given environment. */
export function buildCookieConfig(
  isProduction: boolean,
  cookieDomain?: string,
  crossSite = false,
): CookieConfig {
  // crossSite (dev only) covers tunnels like ngrok where the frontend origin
  // differs from the API host — the cookie then needs SameSite=None + Secure.
  const sameSite: 'none' | 'lax' = isProduction || crossSite ? 'none' : 'lax';
  const secure = isProduction || crossSite;
  const domainOption = cookieDomain ? { domain: cookieDomain } : {};

  const base: CookieOptions = {
    httpOnly: true,
    secure,
    sameSite,
    ...domainOption,
  };

  const accessToken: CookieOptions = {
    ...base,
    path: '/',
    maxAge: AUTH_CONSTANTS.ACCESS_TOKEN_TTL_MS,
  };

  const refreshToken: CookieOptions = {
    ...base,
    path: AUTH_CONSTANTS.REFRESH_COOKIE_PATH,
    maxAge: AUTH_CONSTANTS.REFRESH_TOKEN_TTL_MS,
  };

  return {
    accessToken,
    refreshToken,
    clearAccessToken: { ...accessToken, maxAge: 0 },
    clearRefreshToken: { ...refreshToken, maxAge: 0 },
  };
}
