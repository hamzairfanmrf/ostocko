'use client';

import { BadgeCheck, Check } from 'lucide-react';
import { LoadingSpinner } from './LoadingSpinner';

type BadgeVariant = 'success' | 'warning' | 'destructive' | 'info' | 'muted' | 'primary';

interface StatusBadgeProps {
  variant: BadgeVariant;
  label: string;
  dot?: boolean;
  loading?: boolean;
}

export function StatusBadge({ variant, label, dot = false, loading = false }: StatusBadgeProps) {
  return (
    <span
      className={`status-badge badge-${variant} inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 font-semibold text-[11px] leading-none`}
    >
      {loading && (
        <LoadingSpinner size="sm" />
      )}
      {!loading && dot && variant === 'primary' && (
        <BadgeCheck size={14} strokeWidth={2.5} />
      )}
      {!loading && dot && variant !== 'primary' && (
        <span className={`status-indicator status-indicator-${variant}`}>
          {variant === 'success' ? <Check size={10} strokeWidth={2.75} /> : null}
        </span>
      )}
      {label}
    </span>
  );
}
