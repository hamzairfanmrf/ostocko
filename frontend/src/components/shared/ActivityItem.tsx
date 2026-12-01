'use client';

import { LucideIcon } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

interface ActivityItemProps {
  icon: LucideIcon;
  iconVariant?: 'success' | 'warning' | 'destructive' | 'info' | 'muted';
  title: string;
  description: string;
  timestamp: Date;
  onClick?: () => void;
  isLast?: boolean;
}

const iconVariantStyles = {
  success: {
    bg: 'var(--color-success)',
    ring: 'var(--color-success-subtle)',
  },
  warning: {
    bg: 'var(--color-warning-foreground)',
    ring: 'var(--color-warning-subtle)',
  },
  destructive: {
    bg: 'var(--color-destructive)',
    ring: 'var(--color-destructive-subtle)',
  },
  info: {
    bg: 'var(--color-info)',
    ring: 'var(--color-info-subtle)',
  },
  muted: {
    bg: 'var(--color-muted-foreground)',
    ring: 'var(--color-muted)',
  },
};

export function ActivityItem({
  icon: Icon,
  iconVariant = 'muted',
  title,
  description,
  timestamp,
  onClick,
  isLast = false,
}: ActivityItemProps) {
  const colors = iconVariantStyles[iconVariant];

  return (
    <div className="relative flex gap-3 group">
      {/* Timeline line */}
      {!isLast && (
        <div
          className="absolute left-[14px] top-8 bottom-0 w-[2px] bg-border"
          style={{
            opacity: 0.4,
          }}
        />
      )}

      {/* Icon */}
      <div className="relative flex-shrink-0 z-10">
        <div
          className="w-7 h-7 rounded-full flex items-center justify-center"
          style={{
            backgroundColor: colors.bg,
          }}
        >
          <Icon className="w-3.5 h-3.5 text-white" />
        </div>
      </div>

      {/* Content */}
      <div
        className={`flex-1 pb-4 min-w-0 ${onClick ? 'cursor-pointer' : ''}`}
        onClick={onClick}
      >
        <div className="flex items-start justify-between gap-2 mb-0.5">
          <p className="text-sm font-medium text-foreground">
            {title}
          </p>
          <p className="text-xs whitespace-nowrap flex-shrink-0 text-muted-foreground">
            {formatDistanceToNow(timestamp, { addSuffix: true })}
          </p>
        </div>
        <p className="text-sm text-muted-foreground truncate">
          {description}
        </p>
      </div>
    </div>
  );
}
