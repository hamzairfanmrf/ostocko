'use client';

import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface CardProps {
  children: ReactNode;
  className?: string;
}

interface CardHeaderProps {
  title: ReactNode;
  subtitle?: string;
  action?: ReactNode;
}

interface CardContentProps {
  children: ReactNode;
  className?: string;
}

interface CardFooterProps {
  children: ReactNode;
}

export function Card({ children, className }: CardProps) {
  return (
    <div
      className={cn('bg-card rounded-card p-0 overflow-hidden', className)}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action }: CardHeaderProps) {
  return (
    <div
      className="flex flex-row items-center justify-between gap-3 px-4 py-3 border-b border-b-border sm:px-6 sm:py-4"
    >
      <div className="min-w-0 flex-1">
        <h3
          className="text-base sm:text-lg font-semibold text-foreground truncate"
        >
          {title}
        </h3>
        {subtitle && (
          <p className="text-xs sm:text-sm text-muted-foreground mt-[2px] truncate">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function CardContent({ children, className }: CardContentProps) {
  return (
    <div className={cn('p-4 sm:p-6', className)}>
      {children}
    </div>
  );
}

export function CardFooter({ children }: CardFooterProps) {
  return (
    <div
      className="px-4 py-3 border-t border-t-border sm:px-6 sm:py-4"
    >
      {children}
    </div>
  );
}
