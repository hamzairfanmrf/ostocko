'use client';

/**
 * InlineNotice — full-width contextual alert banner.
 *
 * Usage inside a padded container (e.g. a sheet/modal with px-6 py-6):
 *
 *   <InlineNotice
 *     variant="destructive"
 *     message="Something went wrong."
 *     className="-mx-6 -mt-6"
 *   />
 *
 * The negative margin classes (-mx-6 -mt-6) break out of the parent padding so
 * the banner sits flush against the container edges — no rounded corners, no gap.
 * Adjust the negative values to match the parent's padding (e.g. -mx-4 for px-4).
 *
 * Variants: "info" | "success" | "warning" | "destructive"
 * Props:    title (bold heading), message (secondary text), children (custom content), action (right-side slot)
 *
 * Do NOT add rounded corners or border overrides — the component is intentionally
 * edge-to-edge. Toasts are for API errors; InlineNotice is for form/step validation.
 */

import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

export type InlineNoticeVariant = 'info' | 'success' | 'warning' | 'destructive';

const VARIANT_CONFIG = {
  info: {
    Icon: Info,
    bg: 'bg-info/5',
    color: 'text-info',
  },
  success: {
    Icon: CheckCircle2,
    bg: 'bg-success/5',
    color: 'text-success',
  },
  warning: {
    Icon: AlertTriangle,
    bg: 'bg-warning/5',
    color: 'text-warning',
  },
  destructive: {
    Icon: AlertCircle,
    bg: 'bg-destructive/5',
    color: 'text-destructive',
  },
} as const;

interface InlineNoticeProps {
  variant?: InlineNoticeVariant;
  title?: ReactNode;
  message?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function InlineNotice({
  variant = 'info',
  title,
  message,
  children,
  action,
  className,
}: InlineNoticeProps) {
  const { Icon, bg, color } = VARIANT_CONFIG[variant];

  return (
    <div
      className={cn(
        'flex flex-col gap-3 px-4 py-3 border border-border rounded-lg sm:flex-row sm:items-start',
        bg,
        className,
      )}
    >
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <Icon size={16} className={cn('flex-shrink-0 mt-0.5', color)} />
        <div className="flex-1 min-w-0">
          {title && (
            <p className="text-sm font-semibold text-foreground">{title}</p>
          )}
          {message && (
            <p className={cn('text-xs text-muted-foreground', title && 'mt-0.5')}>
              {message}
            </p>
          )}
          {children}
        </div>
      </div>
      {action && (
        <div className="flex-shrink-0 self-start sm:self-center">
          {action}
        </div>
      )}
    </div>
  );
}