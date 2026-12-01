'use client';

import { toast as sonnerToast } from 'sonner';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { shouldSuppressErrorToast } from '@/lib/paywallEvents';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastOptions {
  description?: ReactNode;
  duration?: number;
  action?: { label: string; onClick: () => void };
}

const DEFAULT_DURATION: Record<ToastType, number> = {
  success: 5000,
  error: 8000,
  info: 6000,
  warning: 6000,
};

const TYPE_CONFIG = {
  success: {
    Icon: CheckCircle2,
    color: 'var(--color-muted-foreground)',
  },
  error: {
    Icon: XCircle,
    color: 'var(--color-destructive)',
  },
  info: {
    Icon: Info,
    color: 'var(--color-muted-foreground)',
  },
  warning: {
    Icon: AlertTriangle,
    color: 'var(--color-muted-foreground)',
  },
} as const;



interface ToastCardProps {
  id: number | string;
  type: ToastType;
  title: ReactNode;
  options?: ToastOptions;
}

function ToastCard({ id, type, title, options }: ToastCardProps) {
  const { Icon, color } = TYPE_CONFIG[type];

  return (
    <div className="group relative w-[400px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-card bg-card shadow-xs">
      <div className="flex items-center group-hover:items-start gap-2 p-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center group-hover:mt-0.5">
          <Icon size={22} style={{ color }} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-x-2">
            <p
              className={`min-w-0 text-sm font-semibold ${
                type === 'error' ? 'text-destructive' : 'text-foreground'
              } ${
                options?.description
                  ? 'truncate'
                  : 'line-clamp-2 group-hover:line-clamp-none'
              }`}
            >
              {title}
            </p>
          </div>
          {options?.description && (
            <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground group-hover:line-clamp-none">
              {options.description}
            </p>
          )}
        </div>

        {options?.action && (
          <button
            type="button"
            onClick={options.action?.onClick}
            className="shrink-0 rounded-btn bg-muted px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted-foreground/15"
          >
            {options.action.label}
          </button>
        )}

        <button
          type="button"
          onClick={() => sonnerToast.dismiss(id)}
          aria-label="Dismiss notification"
          className="ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:bg-muted-foreground/15 hover:text-foreground"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

function showToast(type: ToastType, title: ReactNode, options?: ToastOptions) {
  const duration = options?.duration ?? DEFAULT_DURATION[type];
  return sonnerToast.custom(
    (id) => <ToastCard id={id} type={type} title={title} options={options} />,
    { duration, position: 'top-right' },
  );
}

export const toast = {
  success: (title: ReactNode, options?: ToastOptions) =>
    showToast('success', title, options),
  error: (title: ReactNode, options?: ToastOptions) => {
    // A gated action just triggered the paywall modal — the modal is the
    // notification, so skip the redundant raw error toast.
    if (shouldSuppressErrorToast()) return;
    return showToast('error', title, options);
  },
  info: (title: ReactNode, options?: ToastOptions) =>
    showToast('info', title, options),
  warning: (title: ReactNode, options?: ToastOptions) =>
    showToast('warning', title, options),
  dismiss: (id?: number | string) => sonnerToast.dismiss(id),
};