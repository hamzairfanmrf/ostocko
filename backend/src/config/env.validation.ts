import { Logger } from '@nestjs/common';

/**
 * Validates environment configuration once at boot.
 *
 * - Hard requirements (the API cannot work without them) fail fast with ONE
 *   readable message listing every missing key, instead of a crash deep inside
 *   a service constructor.
 * - Optional integrations (OCR, AI gateway, file service, billing) only produce
 *   warnings: the platform runs without them and the matching features report
 *   "not configured" when used.
 */

const REQUIRED = ['DATABASE_URL', 'JWT_SECRET', 'JWT_REFRESH_SECRET'] as const;

const OPTIONAL_GROUPS: Record<string, readonly string[]> = {
  'OCR (file catalog import)': [
    'OCR_SERVICE_URL',
    'OCR_SERVICE_API_KEY',
    'OCR_WEBHOOK_SECRET',
  ],
  'AI gateway (product extraction & recommendations)': [
    'AI_SERVICE_URL',
    'AI_SERVICE_API_KEY',
    'MAIN_PROMPT_SLUG',
  ],
  'File service (uploads)': ['FILE_SERVICE_URL', 'FILE_SERVICE_API_KEY'],
};

const PLACEHOLDER_PATTERN =
  /^(your-|change-?me|changeme|\.\.\.|pdl_(sbx_)?\.\.\.|osk_\.\.\.)/i;

function isSet(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPlaceholder(value: string): boolean {
  return PLACEHOLDER_PATTERN.test(value.trim());
}

export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const logger = new Logger('Config');
  const isProd = config.NODE_ENV === 'production';

  const missing = REQUIRED.filter((key) => !isSet(config[key]));
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}. ` +
        'Copy .env.example to .env and fill them in.',
    );
  }

  if (isProd) {
    const weak = (['JWT_SECRET', 'JWT_REFRESH_SECRET'] as const).filter(
      (key) => {
        const v = String(config[key]);
        return v.length < 32 || isPlaceholder(v);
      },
    );
    if (weak.length > 0) {
      throw new Error(
        `Insecure secrets in production: ${weak.join(', ')} must be at least 32 random characters.`,
      );
    }
    if (config.JWT_SECRET === config.JWT_REFRESH_SECRET) {
      throw new Error(
        'JWT_SECRET and JWT_REFRESH_SECRET must be different in production.',
      );
    }
  }

  // BACKEND_URL is the public URL external services (OCR webhooks) call back.
  if (!isSet(config.BACKEND_URL) && isSet(config.API_PUBLIC_URL)) {
    config.BACKEND_URL = config.API_PUBLIC_URL;
  }

  for (const [feature, keys] of Object.entries(OPTIONAL_GROUPS)) {
    const unset = keys.filter(
      (key) => !isSet(config[key]) || isPlaceholder(String(config[key])),
    );
    if (unset.length > 0) {
      logger.warn(
        `${feature} is disabled — not configured: ${unset.join(', ')}`,
      );
    }
  }

  return config;
}
