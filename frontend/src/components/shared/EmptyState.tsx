'use client';

import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Button } from './Button';

interface EmptyStateCta {
  label: string;
  href?: string;
  onClick?: () => void;
}

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  /** Primary next step — renders as a button, or as a link when `href` is set */
  cta?: EmptyStateCta;
  /** Reduces vertical padding for use inside cards, tables, and small panels */
  compact?: boolean;
  variant?: 'default' | 'error';
  className?: string;
}

export function EmptyState({
  icon: _Icon,
  title,
  description,
  cta,
  compact = false,
  variant: _variant = 'default',
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 text-center px-4 ${compact ? 'py-10' : 'py-16'} ${className}`}
    >
      {/* {Icon && (
        <Icon
          size={compact ? 32 : 40}
          strokeWidth={1.5}
          fill="currentColor"
          className={variant === 'error' ? 'text-destructive' : 'text-muted-foreground'}
          aria-hidden
        />
      )} */}
      <div className="flex flex-col gap-1.5 items-center text-center max-w-sm mx-auto">
        <h3 className="text-foreground text-base font-semibold">
          {title}
        </h3>
        {description && (
          <p className="text-muted-foreground text-sm leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {cta &&
        (cta.href ? (
          <Link href={cta.href}>
            <Button variant="primary" size="sm" onClick={cta.onClick}>
              {cta.label}
            </Button>
          </Link>
        ) : (
          <Button variant="primary" size="sm" onClick={cta.onClick}>
            {cta.label}
          </Button>
        ))}
    </div>
  );
}
