'use client';

import { LucideIcon, ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/routing';

interface InsightCardProps {
  icon: LucideIcon;
  iconColor?: 'primary' | 'info' | 'warning' | 'success';
  title: string;
  description: string;
  cta?: {
    label: string;
    href: string;
  };
}

const iconColorStyles = {
  primary: 'bg-primary-subtle text-primary',
  info: 'bg-info-subtle text-info',
  warning: 'bg-warning-subtle text-warning-foreground',
  success: 'bg-success-subtle text-success',
};

const borderColorStyles = {
  primary: 'border-l-primary',
  info: 'border-l-info',
  warning: 'border-l-warning-foreground',
  success: 'border-l-success',
};

export function InsightCard({
  icon: Icon,
  iconColor = 'info',
  title,
  description,
  cta,
}: InsightCardProps) {
  return (
    <div
      className={`bg-card border border-border border-l-2 ${borderColorStyles[iconColor]} rounded-card p-3.5 sm:p-5 shadow-card`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex items-center justify-center w-9 h-9 rounded-lg flex-shrink-0 ${iconColorStyles[iconColor]}`}
        >
          <Icon className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold text-foreground mb-1">
            {title}
          </h3>
          <p className="text-sm text-muted-foreground mb-3">
            {description}
          </p>
          {cta && (
            <Link
              href={cta.href}
              className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >
              {cta.label}
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
