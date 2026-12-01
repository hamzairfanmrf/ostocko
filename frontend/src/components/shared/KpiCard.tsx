'use client';

import type { LucideIcon } from 'lucide-react';
import { TrendingUp, TrendingDown } from 'lucide-react';

type IconColor = 'primary' | 'info' | 'warning' | 'destructive';

interface KpiCardProps {
  icon?: LucideIcon;
  iconColor?: IconColor;
  title: string;
  value: string;
  trend?: {
    percent: number;
    direction: 'up' | 'down';
    positive: boolean;
  };
  sparkline?: number[];
  size?: 'default' | 'compact';
}

const iconBg: Record<IconColor, string> = {
  primary: 'var(--color-primary-subtle)',
  info: 'var(--color-info-subtle)',
  warning: 'var(--color-warning-subtle)',
  destructive: 'var(--color-destructive-subtle)',
};

const iconFg: Record<IconColor, string> = {
  primary: 'var(--color-primary)',
  info: 'var(--color-info)',
  warning: 'var(--color-warning)',
  destructive: 'var(--color-destructive)',
};

export function KpiCard({
  icon: Icon,
  iconColor = 'primary',
  title,
  value,
  trend,
  size = 'default',
}: KpiCardProps) {
  const isCompact = size === 'compact';
  const trendColor = trend?.positive ? 'var(--color-success)' : 'var(--color-destructive)';
  const trendBg = trend?.positive ? 'var(--color-success-subtle)' : 'var(--color-destructive-subtle)';

  return (
    <div className={`bg-card rounded-card ${isCompact ? 'p-3.5 sm:p-4' : 'p-3.5 sm:p-5'} flex flex-col gap-2 sm:gap-3`}>
      {/* Icon chip — top-left, small */}
      {Icon && (
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ background: iconBg[iconColor] }}
        >
          <Icon size={16} style={{ color: iconFg[iconColor] }} />
        </div>
      )}

      {/* Value row — big number + trend chip inline */}
      <div className="flex items-end justify-between gap-2">
        <p
          className={`text-display text-foreground leading-tight font-bold tabular-nums ${isCompact ? 'text-lg sm:text-xl' : 'text-2xl sm:text-3xl'}`}
        >
          {value}
        </p>
        {trend && (
          <span
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-xs font-semibold flex-shrink-0 mb-0.5"
            style={{ color: trendColor, background: trendBg }}
          >
            {trend.direction === 'up' ? (
              <TrendingUp size={11} />
            ) : (
              <TrendingDown size={11} />
            )}
            {trend.percent}%
          </span>
        )}
      </div>

      {/* Label — below value, muted */}
      <p className={`text-muted-foreground font-normal leading-snug ${isCompact ? 'text-xs' : 'text-xs sm:text-sm'}`}>
        {title}
      </p>
    </div>
  );
}
