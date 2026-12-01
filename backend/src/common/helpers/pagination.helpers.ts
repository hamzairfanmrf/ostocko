export interface PaginationParams {
  skip: number;
  take: number;
  orderBy: Record<string, 'asc' | 'desc'>;
  page: number;
  limit: number;
}

/**
 * Converts a raw pagination query into validated Prisma-ready parameters.
 * Falls back to `defaultSort` when `sortBy` is not in `allowedSorts`.
 */
export function buildPaginationParams(
  query: {
    page?: number;
    limit?: number;
    sortBy?: string;
    order?: 'asc' | 'desc';
  },
  allowedSorts: ReadonlySet<string>,
  defaultSort = 'createdAt',
): PaginationParams {
  const page = query.page ?? 1;
  const limit = Math.min(query.limit ?? 20, 100);
  const sort = allowedSorts.has(query.sortBy ?? '')
    ? query.sortBy!
    : defaultSort;
  const order = query.order ?? 'desc';

  return {
    skip: (page - 1) * limit,
    take: limit,
    orderBy: { [sort]: order },
    page,
    limit,
  };
}

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Parse an ISO date or date-time string, treating bare dates as UTC. */
function parseDateFilter(value: string, endOfDay: boolean): Date | undefined {
  const isDateOnly = DATE_ONLY_RE.test(value);
  const iso = isDateOnly
    ? endOfDay
      ? `${value}T23:59:59.999Z`
      : `${value}T00:00:00.000Z`
    : value;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export interface DateRangeFilter {
  gte?: Date;
  lte?: Date;
}

/**
 * Build a Prisma date-range where fragment for `dateField` (default
 * `createdAt`). Bare `yyyy-MM-dd` values are interpreted in UTC — `dateFrom`
 * starts at midnight, `dateTo` is inclusive through end-of-day.
 * Returns `undefined` when neither bound is provided.
 */
export function buildDateRangeFilter(
  dateFrom?: string,
  dateTo?: string,
  dateField = 'createdAt',
): Record<string, DateRangeFilter> | undefined {
  const range: DateRangeFilter = {};
  if (dateFrom) {
    const gte = parseDateFilter(dateFrom, false);
    if (gte) range.gte = gte;
  }
  if (dateTo) {
    const lte = parseDateFilter(dateTo, true);
    if (lte) range.lte = lte;
  }
  if (Object.keys(range).length === 0) return undefined;
  return { [dateField]: range };
}

/**
 * Resolve a client-supplied date field against an entity allowlist, falling
 * back to `createdAt` when absent or unknown (mirrors the sortBy guardrail).
 */
export function resolveDateField(
  dateField: string | undefined,
  allowed: ReadonlySet<string>,
): string {
  return allowed.has(dateField ?? '') ? dateField! : 'createdAt';
}

export type SearchFragment = Record<string, unknown>;

function toNested(parts: string[], leaf: unknown): Record<string, unknown> {
  const [head, ...rest] = parts;
  if (rest.length === 0) return { [head]: leaf };
  return { [head]: toNested(rest, leaf) };
}

/**
 * Build a Prisma `OR` search fragment matching `search` case-insensitively
 * across the given fields. Fields may use dotted paths for relations
 * (e.g. `'rfq.rfqNumber'` → `{ rfq: { rfqNumber: { contains, mode } } }`).
 * Returns `undefined` when `search` is empty.
 * Spread the result into a where clause:
 * `...(buildSearchFilter(search, ['title', 'rfqNumber']) && { OR: buildSearchFilter(...) })`.
 */
export function buildSearchFilter(
  search?: string,
  fields: readonly string[] = [],
): SearchFragment[] | undefined {
  const term = search?.trim();
  if (!term || fields.length === 0) return undefined;
  const leaf = { contains: term, mode: 'insensitive' as const };
  return fields.map((field) => toNested(field.split('.'), leaf));
}
