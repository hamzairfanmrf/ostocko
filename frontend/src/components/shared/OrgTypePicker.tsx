'use client';

import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';
import { FieldError } from './FieldError';

export interface OrgTypePickerOption {
  type: string;
  icon: LucideIcon;
  title: string;
  desc: string;
}

interface OrgTypePickerProps {
  options: OrgTypePickerOption[];
  value: string;
  onChange: (type: string) => void;
  error?: string;
  className?: string;
}

export function OrgTypePicker({
  options,
  value,
  onChange,
  error,
  className,
}: OrgTypePickerProps) {
  return (
    <div>
      <div className={cn('grid grid-cols-1 sm:grid-cols-2 gap-3', className)}>
        {options.map((opt) => (
          <button
            key={opt.type}
            type="button"
            onClick={() => onChange(opt.type)}
            aria-pressed={value === opt.type}
            className={cn(
              'p-4 rounded-lg border transition-all text-left',
              value === opt.type
                ? 'border-primary bg-primary-subtle'
                : 'border-border bg-card',
            )}
          >
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground mb-1">
                {opt.title}
              </p>
              <p className="text-xs text-muted-foreground">{opt.desc}</p>
            </div>
          </button>
        ))}
      </div>
      {error && <FieldError message={error} className="mt-2" />}
    </div>
  );
}