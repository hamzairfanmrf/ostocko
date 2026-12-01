import { format } from 'date-fns';

export function toDateValue(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : format(date, 'yyyy-MM-dd');
}

export function nextMonthDefaultDate(): string {
  const now = new Date();
  return format(new Date(now.getFullYear(), now.getMonth() + 1, 1), 'yyyy-MM-dd');
}
