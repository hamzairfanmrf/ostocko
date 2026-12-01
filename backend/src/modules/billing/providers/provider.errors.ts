import { raise } from '@/common/errors/app-errors';

/**
 * Normalized provider failures. Providers translate their own errors (HTTP
 * status, provider error codes, retry-after headers) into these kinds so the
 * rest of the application never needs to know about provider internals.
 *
 * `retryable` marks operations that are safe to retry automatically. Everything
 * else surfaces to the caller (and to the entity's FAILED sync state) for
 * manual retry.
 */
export type ProviderErrorKind =
  | 'configuration'
  | 'authentication'
  | 'validation'
  | 'rate_limited'
  | 'unavailable'
  | 'not_found'
  | 'sync_failed';

const DEFAULT_RETRYABLE: Record<ProviderErrorKind, boolean> = {
  configuration: false,
  authentication: false,
  validation: false,
  rate_limited: true,
  unavailable: true,
  not_found: false,
  sync_failed: false,
};

export interface ProviderSyncExceptionOptions {
  retryable?: boolean;
  cause?: unknown;
  providerErrorCode?: string;
}

export class ProviderSyncException extends Error {
  readonly kind: ProviderErrorKind;
  readonly retryable: boolean;
  readonly cause?: unknown;
  readonly providerErrorCode?: string;

  constructor(
    kind: ProviderErrorKind,
    message: string,
    options: ProviderSyncExceptionOptions = {},
  ) {
    super(message);
    this.name = 'ProviderSyncException';
    this.kind = kind;
    this.retryable = options.retryable ?? DEFAULT_RETRYABLE[kind];
    this.cause = options.cause;
    this.providerErrorCode = options.providerErrorCode;
  }
}

export function isProviderSyncException(
  err: unknown,
): err is ProviderSyncException {
  return err instanceof ProviderSyncException;
}

/** Maps a normalized provider error kind to the application error contract. */
export function raiseProviderError(kind: ProviderErrorKind): never {
  switch (kind) {
    case 'configuration':
      return raise('PROVIDER_NOT_CONFIGURED');
    case 'authentication':
      return raise('PROVIDER_AUTHENTICATION_ERROR');
    case 'validation':
      return raise('PROVIDER_VALIDATION_ERROR');
    case 'rate_limited':
      return raise('PROVIDER_RATE_LIMITED');
    case 'unavailable':
      return raise('PROVIDER_UNAVAILABLE');
    case 'not_found':
      return raise('PROVIDER_SYNC_FAILED');
    default:
      return raise('PROVIDER_SYNC_FAILED');
  }
}
