/** Shared shape for server-side list queries (page/limit/sort + filters). */
export interface ListQueryParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  order?: string;
  search?: string;
  status?: string;
  type?: string;
  isRead?: string;
  organizationType?: string;
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
  [key: string]: string | number | undefined;
}

/**
 * Build URLSearchParams for a paginated list request. Always includes
 * page/limit/sortBy/order with defaults, then appends every other non-empty
 * filter (status, search, dateField, dateFrom, dateTo, ...).
 */
export function buildListQueryParams(filters: ListQueryParams = {}): URLSearchParams {
  const params = new URLSearchParams({
    page: String(filters.page ?? 1),
    limit: String(filters.limit ?? 20),
    sortBy: filters.sortBy ?? 'createdAt',
    order: filters.order ?? 'desc',
  });

  for (const [key, value] of Object.entries(filters)) {
    if (['page', 'limit', 'sortBy', 'order'].includes(key)) continue;
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }

  return params;
}