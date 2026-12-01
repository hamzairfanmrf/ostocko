import { API_BASE_URL } from '@/config/api';
import { dispatchPaywallRequired, markPaywallShown } from '@/lib/paywallEvents';

let refreshPromise: Promise<boolean> | null = null;

export async function attemptRefresh(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiRequestOptions {
  method?: HttpMethod;
  body?: unknown;
  headers?: Record<string, string>;
}

export interface PaginatedEntitlement {
  paginationLocked: boolean;
  feature: string | null;
  reason:
    | 'no_subscription'
    | 'subscription_expired'
    | 'feature_disabled'
    | 'limit_reached'
    | null;
  usage: number | null;
  limit: number | null;
  hiddenCount: number;
  planName: string | null;
}

export interface WrappedResponse<T> {
  success: boolean;
  data: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    entitlement?: PaginatedEntitlement;
  };
}

export interface ApiResponse<T> {
  data: T;
  status: number;
  meta?: WrappedResponse<T>['meta'];
}

export interface ApiErrorDetails {
  feature?: string;
  reason?: string | null;
  enabled?: boolean;
  limitType?: string;
  limit?: number | null;
  usage?: number | null;
  limitReached?: boolean;
}

/**
 * Error thrown for any non-2xx API response. Carries the backend's structured
 * metadata (code + details) so callers can react to specific failures such as
 * the FEATURE_NOT_ALLOWED paywall gate instead of only seeing a message.
 */
export class ApiError extends Error {
  readonly code?: string;
  readonly statusCode?: number;
  readonly details?: ApiErrorDetails;
  readonly i18nKey?: string;

  constructor(
    message: string,
    options?: {
      code?: string;
      statusCode?: number;
      details?: ApiErrorDetails;
      i18nKey?: string;
    },
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = options?.code;
    this.statusCode = options?.statusCode;
    this.details = options?.details;
    this.i18nKey = options?.i18nKey;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export function isPaywallError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === 'FEATURE_NOT_ALLOWED';
}

/** True when the request never reached the server (backend down, offline). */
export function isNetworkError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === 'NETWORK_ERROR';
}

/**
 * Thrown when `fetch` itself fails (no HTTP response), e.g. the backend is not
 * running or the device is offline. This is distinct from an ApiError built
 * from a real backend response, so callers can react / translate differently.
 */
function throwNetworkError(): never {
  throw new ApiError('Unable to reach the server. Please try again later.', {
    code: 'NETWORK_ERROR',
    statusCode: 0,
  });
}

interface RawErrorBody {
  error?: {
    message?: string | string[];
    code?: string;
    details?: unknown;
    i18nKey?: string;
  };
  message?: string;
}

function buildApiError(errorBody: unknown, status: number): ApiError {
  const body = errorBody as RawErrorBody | null | undefined;
  const err = body?.error;
  const rawMessage = err?.message ?? body?.message;
  const message = Array.isArray(rawMessage)
    ? rawMessage.join(', ')
    : (rawMessage ?? `Request failed with status ${status}`);

  return new ApiError(message, {
    statusCode: status,
    code: err?.code,
    details: err?.details as ApiErrorDetails | undefined,
    i18nKey: err?.i18nKey,
  });
}

function throwApiError(errorBody: unknown, status: number): never {
  const apiError = buildApiError(errorBody, status);

  if (apiError.code === 'FEATURE_NOT_ALLOWED') {
    // Surface a rich paywall modal globally instead of a bare error toast.
    markPaywallShown();
    dispatchPaywallRequired({
      feature: apiError.details?.feature ?? 'rfq',
      reason: apiError.details?.reason ?? null,
    });
  }

  throw apiError;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResponse<T>> {
  const body = options.body;
  const isFormData = body instanceof FormData;

  const headers: Record<string, string> = {
    ...options.headers,
  };
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    cache: 'no-store',
    body: body !== undefined ? (isFormData ? body : JSON.stringify(body)) : undefined,
  }).catch(() => throwNetworkError());

  if (response.status === 401 && !isFormData) {
    const refreshed = await attemptRefresh();

    if (refreshed) {
      const retryResponse = await fetch(`${API_BASE_URL}${path}`, {
        method: options.method ?? 'GET',
        headers,
        credentials: 'include',
        cache: 'no-store',
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }).catch(() => throwNetworkError());

      if (!retryResponse.ok) {
        if (retryResponse.status === 401 && typeof window !== 'undefined') {
          window.dispatchEvent(new Event('auth:unauthorized'));
        }

        const errorBody = await retryResponse.json().catch(() => null);
        throwApiError(errorBody, retryResponse.status);
      }

      const wrapped = await retryResponse.json() as WrappedResponse<T>;
      return { data: wrapped.data, status: retryResponse.status, meta: wrapped.meta };
    } else {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('auth:unauthorized'));
      }
    }
  }

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throwApiError(errorBody, response.status);
  }

  const wrapped = await response.json() as WrappedResponse<T>;
  return { data: wrapped.data, status: response.status, meta: wrapped.meta };
}

export const api = {
  get: <T>(path: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),

  post: <T>(path: string, body: unknown, options?: Omit<ApiRequestOptions, 'method'>) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),

  put: <T>(path: string, body: unknown, options?: Omit<ApiRequestOptions, 'method'>) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),

  patch: <T>(path: string, body: unknown, options?: Omit<ApiRequestOptions, 'method'>) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),

  delete: <T>(path: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'DELETE' }),

  upload: <T>(path: string, formData: FormData, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'POST', body: formData }),

  /** Fetch a binary resource (e.g. a protected file) with the auth cookie. */
  getBlob: async (path: string): Promise<Blob> => {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    }).catch(() => throwNetworkError());

    if (response.status === 401) {
      const refreshed = await attemptRefresh();
      if (refreshed) return api.getBlob(path);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('auth:unauthorized'));
      }
    }

    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }

    return response.blob();
  },
};
