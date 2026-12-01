/**
 * Single normalization chokepoint for every error that reaches the API layer.
 *
 * The global filter (and any callers) route ANY thrown value through
 * `normalizeError()` so that:
 *   - raw Prisma / database / provider internals never reach a client,
 *   - every response uses one consistent envelope,
 *   - machine-readable codes and curated `details` are preserved,
 *   - full diagnostic context is still recorded server-side.
 */

import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { NormalizedError } from './app-error';
import { reasonPhrase } from './app-error';
import {
  isPrismaError,
  isPrismaInitializationError,
  isPrismaValidationError,
  translatePrismaError,
  type PrismaKnownError,
} from './prisma-errors';

const GENERIC_500 = 'An unexpected error occurred. Please try again later.';

/** Safely stringify an unknown HttpException message value. */
function toMessageString(raw: unknown): string {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === 'string' ? item : JSON.stringify(item)))
      .join(', ');
  }
  if (typeof raw === 'string' || typeof raw === 'number') return String(raw);
  if (raw == null) return '';
  try {
    return JSON.stringify(raw);
  } catch {
    return '';
  }
}

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

/** Sanitize a raw message so it is safe to store or display. */
export function sanitizeMessage(message: string): string {
  let out = String(message ?? '');
  // eslint-disable-next-line no-control-regex
  out = out.replace(/\u001B\[[0-9;]*[A-Za-z]/g, '');
  // Preserve line breaks so stack-trace lines can be removed below.
  // eslint-disable-next-line no-control-regex
  out = out.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  // Redact URLs / connection strings that may carry credentials.
  out = out.replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s"'`]+/gi, '$1***');
  // Redact inline secrets.
  out = out.replace(
    /(password|passwd|token|secret|api[_-]?key|authorization|private[_-]?key)\s*[=:]\s*[^\s"'`,;]+/gi,
    '$1=***',
  );
  // Drop stack-trace lines.
  out = out
    .split(/\r?\n/)
    .filter((line) => !/^\s+at\s/i.test(line))
    .join(' ');
  // Strip absolute paths (Windows + common source extensions).
  out = out.replace(/[A-Za-z]:\\[^\s"'`]+/g, '[path]');
  out = out.replace(
    /\/(?:[^/\s"']+\/)+[^/\s"']+\.(?:ts|js|tsx|jsx|map|wasm)\b[^\s"']*/g,
    '[path]',
  );
  out = out.replace(/\s{2,}/g, ' ').trim();
  if (out.length > 500) out = out.slice(0, 500) + '…';
  return out;
}

/** Extract a sanitized, safe message from any thrown value. */
export function safeErrorMessage(
  err: unknown,
  fallback = 'Something went wrong',
): string {
  let raw = '';
  if (typeof err === 'string') raw = err;
  else if (err instanceof Error && err.message) raw = err.message;
  else if (
    err !== null &&
    typeof err === 'object' &&
    'message' in err &&
    typeof (err as { message?: unknown }).message === 'string'
  ) {
    raw = (err as { message: string }).message;
  }
  const sanitized = sanitizeMessage(raw);
  return sanitized || fallback;
}

/** Structured fields the app places on NestJS HttpException payloads. */
interface HttpExceptionPayload {
  message?: unknown;
  error?: unknown;
  code?: unknown;
  details?: unknown;
  i18nKey?: unknown;
}

function normalizeHttpException(err: HttpException): NormalizedError {
  const status = err.getStatus();
  const response = err.getResponse();
  const isString = typeof response === 'string';
  const payload: HttpExceptionPayload | null = isString ? null : response;

  const rawMessage: unknown = isString
    ? response
    : (payload?.message ?? err.message);
  const message = toMessageString(rawMessage);
  const code = typeof payload?.code === 'string' ? payload.code : undefined;
  const details = payload?.details;
  const i18nKey =
    typeof payload?.i18nKey === 'string' ? payload.i18nKey : undefined;
  const errorTitle = isString
    ? err.name
    : typeof payload?.error === 'string'
      ? payload.error
      : err.name;

  // Rate limiting (Nest Throttler or manual 429s).
  if (err.name === 'ThrottlerException' || status === 429) {
    return {
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      code: code ?? 'TOO_MANY_REQUESTS',
      message: 'Too many requests. Please try again later.',
      error: 'Too Many Requests',
      details,
      i18nKey: i18nKey ?? `errors.${code ?? 'TOO_MANY_REQUESTS'}`,
      log: {
        level: 'warn',
        message: `Request throttled: ${sanitizeMessage(message)}`,
        stack: err.stack,
      },
    };
  }

  const sanitized = sanitizeMessage(message);
  // Fallback i18nKey for any HttpException that has a code but no explicit key
  const resolvedI18nKey = i18nKey ?? (code ? `errors.${code}` : undefined);
  return {
    statusCode: status,
    code,
    message: sanitized || reasonPhrase(status),
    error: errorTitle || reasonPhrase(status),
    details,
    i18nKey: resolvedI18nKey,
    log: {
      level: status >= 500 ? 'error' : 'warn',
      message: `HTTP ${status}: ${sanitized}`,
      stack: err.stack,
    },
  };
}

function normalizePrismaKnown(err: PrismaKnownError): NormalizedError {
  const translation = translatePrismaError(err);
  const code = `PRISMA_${err.code}`;
  return {
    statusCode: translation.statusCode,
    code,
    message: translation.message,
    error: translation.error,
    i18nKey: `errors.${code}`,
    log: {
      level: 'error',
      message: `Prisma error ${err.code}: ${err.message}`,
      stack: err.stack,
    },
  };
}

function normalizeUnknown(err: unknown): NormalizedError {
  const raw = safeErrorMessage(err, GENERIC_500);
  const message = isProduction() ? GENERIC_500 : sanitizeMessage(raw);
  return {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    code: 'INTERNAL_ERROR',
    message,
    error: 'Internal Server Error',
    i18nKey: 'errors.INTERNAL_ERROR',
    ...(!isProduction() && { debugMessage: sanitizeMessage(raw) }),
    log: {
      level: 'error',
      message: `Unexpected error: ${raw}`,
      stack: err instanceof Error ? err.stack : undefined,
    },
  };
}

/**
 * Normalize ANY thrown value into the canonical internal error shape.
 * Ordering matters: most specific (HTTP contract) first, then Prisma, then
 * anything unknown — which can never leak raw internals.
 */
export function normalizeError(err: unknown): NormalizedError {
  if (err instanceof HttpException) return normalizeHttpException(err);

  if (isPrismaError(err)) return normalizePrismaKnown(err);

  if (isPrismaValidationError(err)) {
    return {
      statusCode: HttpStatus.BAD_REQUEST,
      code: 'PRISMA_VALIDATION_ERROR',
      message: 'The provided data is not valid for this request.',
      error: 'Bad Request',
      i18nKey: 'errors.PRISMA_VALIDATION_ERROR',
      ...(!isProduction() && { debugMessage: sanitizeMessage(err.message) }),
      log: {
        level: 'error',
        message: `Prisma validation error: ${err.message}`,
        stack: err.stack,
      },
    };
  }

  if (isPrismaInitializationError(err)) {
    return {
      statusCode: HttpStatus.SERVICE_UNAVAILABLE,
      code: 'DATABASE_UNAVAILABLE',
      message: 'The database is currently unavailable. Please try again later.',
      error: 'Service Unavailable',
      i18nKey: 'errors.DATABASE_UNAVAILABLE',
      ...(!isProduction() && { debugMessage: sanitizeMessage(err.message) }),
      log: {
        level: 'error',
        message: `Prisma initialization error: ${err.message}`,
        stack: err.stack,
      },
    };
  }

  return normalizeUnknown(err);
}

/** Log any error consistently with its normalized severity and context. */
export function logError(
  logger: Logger,
  context: string,
  err: unknown,
  extra: Record<string, unknown> = {},
): void {
  const normalized = normalizeError(err);
  const suffix =
    Object.keys(extra).length > 0 ? ` ${JSON.stringify(extra)}` : '';
  if (normalized.log.level === 'warn') {
    logger.warn(`${context}: ${normalized.log.message}${suffix}`, context);
  } else {
    logger.error(
      `${normalized.log.message}${suffix}`,
      normalized.log.stack,
      context,
    );
  }
}
