/**
 * Core error contract for the platform.
 *
 * Every error that reaches a client is normalized into `ErrorPayload` by the
 * global exception filter (see `error.utils.ts` + `http-exception.filter.ts`).
 * These types are the single source of truth for that contract so the backend
 * never leaks raw Prisma / database / provider internals.
 */

export interface AppErrorOptions {
  /** Override the default human-readable message for this error code. */
  message?: string;
  /**
   * Safe, curated machine-readable context (e.g. affected fields). This is
   * forwarded to the client as-is — never put raw error internals here.
   */
  details?: unknown;
  /** Frontend i18n key when a translated message is preferred. */
  i18nKey?: string;
}

/** The normalized error envelope returned by the global filter. */
export interface ErrorPayload {
  success: false;
  error: {
    statusCode: number;
    message: string;
    error: string;
    timestamp: string;
    path?: string;
    code?: string;
    details?: unknown;
    i18nKey?: string;
    /** Development-only sanitized detail. Never present in production. */
    debugMessage?: string;
  };
}

/** Internal normalized error produced by `normalizeError()` (never sent raw). */
export interface NormalizedError {
  statusCode: number;
  code?: string;
  message: string;
  error: string;
  details?: unknown;
  i18nKey?: string;
  debugMessage?: string;
  /** How the filter should record the occurrence in the server logs. */
  log: {
    level: 'warn' | 'error';
    message: string;
    stack?: string;
  };
}

/** Canonical HTTP reason phrases used for the `error` field. */
export const HTTP_REASON_PHRASES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  402: 'Payment Required',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  406: 'Not Acceptable',
  408: 'Request Timeout',
  409: 'Conflict',
  410: 'Gone',
  411: 'Length Required',
  412: 'Precondition Failed',
  413: 'Payload Too Large',
  414: 'URI Too Long',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Entity',
  423: 'Locked',
  424: 'Failed Dependency',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

export function reasonPhrase(statusCode: number): string {
  return HTTP_REASON_PHRASES[statusCode] ?? 'Error';
}
