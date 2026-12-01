/**
 * Shared helpers for the date UI components. Values are `yyyy-MM-dd` strings
 * (date-only) throughout the application; these helpers convert to/from local
 * Date objects without any UTC shift so date-only values never move a day.
 */

export const DATE_INPUT_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parse a `yyyy-MM-dd` string into a local Date (invalid → undefined). */
export function dateStringToDate(value?: string): Date | undefined {
  if (!value) return undefined;
  const match = DATE_INPUT_PATTERN.exec(value);
  if (!match) return undefined;
  const [, y, m, d] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  return isNaN(date.getTime()) ? undefined : date;
}

/** Format a local Date as a `yyyy-MM-dd` string. */
export function dateToDateString(date?: Date | null): string | undefined {
  if (!date || isNaN(date.getTime())) return undefined;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Start of day for a local date. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export interface DateRangeValue {
  from?: string;
  to?: string;
}

/** Compare two date-only strings as dates (empty/undefined sorts lowest). */
export function compareDateStrings(a?: string, b?: string): number {
  const da = dateStringToDate(a);
  const db = dateStringToDate(b);
  if (!da && !db) return 0;
  if (!da) return -1;
  if (!db) return 1;
  return da.getTime() - db.getTime();
}

/** Preset definition for the date range picker. `start`/`end` compute relative to "now". */
export interface DateRangePreset {
  name: string;
  label: string;
  start: (now: Date) => Date;
  end: (now: Date) => Date;
}

export function isSameDayString(a?: string, b?: string): boolean {
  if (!a || !b) return a === b;
  return dateStringToDate(a)?.getTime() === dateStringToDate(b)?.getTime();
}
