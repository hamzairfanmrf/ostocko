import { useTranslations } from 'next-intl';
import { ApiError, isNetworkError } from './api';

type ErrorTranslator = ReturnType<typeof useTranslations<'errors'>>;

function normalizeKey(code: string): string {
  let k = code.trim();
  // Strip namespace prefixes that backend may send: "errors.", "errors.codes.", "codes."
  if (k.startsWith('errors.codes.')) k = k.slice('errors.codes.'.length);
  else if (k.startsWith('errors.')) k = k.slice('errors.'.length);
  else if (k.startsWith('codes.')) k = k.slice('codes.'.length);
  return k;
}

function translateCode(
  code: string | undefined,
  t: ErrorTranslator,
): string | null {
  if (!code) return null;
  const normalized = normalizeKey(code);
  const key = `codes.${normalized}`;
  if (t.has(key)) return t(key);
  // Fallback: try raw key if it already was fully qualified (e.g. "codes.FOO" passed without stripping)
  if (t.has(code)) return t(code as never);
  return null;
}

/**
 * Resolve the localized message for an error thrown by the API layer.
 *
 * Priority:
 * 1. Explicit `i18nKey` sent by the backend.
 * 2. Machine-readable `code` (e.g. RFQ_NOT_FOUND) mapped through the
 *    `errors.codes` catalog in en/fr message files.
 * 3. The backend-provided message (English) as a fallback for codes that are
 *    not yet translated — these get covered sequentially.
 * 4. Network failures ("backend not ready") map to a localized NETWORK_ERROR.
 */
export function getApiErrorMessage(
  error: unknown,
  t: ErrorTranslator,
): string {
  if (isNetworkError(error)) {
    return translateCode('NETWORK_ERROR', t) ?? error.message;
  }
  if (error instanceof ApiError) {
    return (
      translateCode(error.i18nKey, t) ??
      translateCode(error.code, t) ??
      error.message
    );
  }
  if (error instanceof Error && error.message) return error.message;
  return t.has('somethingWentWrong') ? t('somethingWentWrong') : 'Something went wrong';
}

/** Hook returning a locale-aware `(error) => message` helper for toast/component usage. */
export function useGetApiErrorMessage(): (error: unknown) => string {
  const t = useTranslations('errors');
  return (error: unknown) => getApiErrorMessage(error, t);
}