import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { getCountries, getCurrencies } from '@xupytersolutions/common';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  // Docker standalone output is opt-in via STANDALONE_BUILD=1 (Dockerfile).
  // Vercel must NOT use standalone — it breaks pnpm symlink tracing and
  // previously caused ENOTDIR mkdir '/tmp/lambda-.../src/node_modules/.pnpm/...'
  // and ENOENT for dist/data/*.csv.gz. We avoid both by NOT using
  // outputFileTracingIncludes at all (see src/app/api/geo/route.ts — it now
  // serves from a build-time generated JSON, not from fs at runtime).
  ...(process.env.STANDALONE_BUILD === '1' ? { output: 'standalone' as const } : {}),
  images: {
    // Keep uploads unoptimized by default (AppImage sets unoptimized=true),
    // but allowlist remote patterns so omitting unoptimized doesn't break builds.
    // upload URLs are served from API_BASE_URL (e.g. /api/uploads/product-image/xxx)
    remotePatterns: [
      { protocol: process.env.NODE_ENV == 'production' ? 'https' : 'http', hostname: '**', pathname: '/**' },
  ],
    dangerouslyAllowSVG: true,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  transpilePackages: [
    'next-intl',
    'use-intl',
    'intl-messageformat',
    '@formatjs/ecma402-abstract',
    '@formatjs/fast-memoize',
    '@formatjs/icu-messageformat-parser',
    '@formatjs/icu-skeleton-parser',
    '@formatjs/intl-localematcher',
  ],
  env: {
    NEXT_PUBLIC_CURRENCIES: JSON.stringify(getCurrencies()),
    NEXT_PUBLIC_COUNTRIES: JSON.stringify(getCountries()),
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        'fs/promises': false,
        path: false,
        url: false,
        zlib: false,
        util: false,
      };
    }
    return config;
  },
};

export default withNextIntl(nextConfig);
