export interface PaginatedEntitlement {
  /** Whether the org can paginate beyond the returned page. */
  paginationLocked: boolean;
  /** Feature key driving the lock (when locked). */
  feature: string | null;
  reason:
    | 'no_subscription'
    | 'subscription_expired'
    | 'feature_disabled'
    | 'limit_reached'
    | null;
  usage: number | null;
  limit: number | null;
  /** Real number of rows hidden beyond what the plan allows the org to view. */
  hiddenCount: number;
  /** Billing feature name for the upsell copy. */
  planName: string | null;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  entitlement?: PaginatedEntitlement;
}

export function toPaginatedResult<T>(
  data: T[],
  total: number,
  page: number,
  limit: number,
  entitlement?: PaginatedEntitlement,
): PaginatedResult<T> {
  const result: PaginatedResult<T> = {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
  if (entitlement) result.entitlement = entitlement;
  return result;
}
