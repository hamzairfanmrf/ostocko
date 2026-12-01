import type { PriorityFactor } from '@/types/comparison';

export function formatDays(days: number, tc?: (key: string, values?: Record<string, string | number | Date>) => string): string {
  if (tc) return days === 1 ? tc('formatDay') : tc('formatDays', { days });
  return days === 1 ? '1 Day' : `${days} Days`;
}

export const RECOMMENDED_FACTORS: PriorityFactor[] = ['price', 'availability', 'expiry'];

export function getExpiryStatus(dateStr: string, locale: string): { label: string; color: string; dot: string } {
  const now = new Date();
  const expiry = new Date(dateStr);
  const monthsRemaining = (expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
  const formatted = expiry.toLocaleDateString(locale, { month: 'short', year: 'numeric' });
  if (monthsRemaining < 6) return { label: formatted, color: 'text-destructive', dot: 'bg-destructive' };
  if (monthsRemaining < 12) return { label: formatted, color: 'text-warning', dot: 'bg-warning' };
  return { label: formatted, color: 'text-success', dot: 'bg-success' };
}
