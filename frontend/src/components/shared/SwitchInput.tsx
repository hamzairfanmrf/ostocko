'use client';

import { forwardRef } from 'react';
import { FieldError } from './FieldError';
import { Switch } from './Switch';
import { cn } from '@/lib/utils';

interface SwitchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'checked' | 'onChange'> {
  label?: string;
  helperText?: string;
  error?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  switchAriaLabel?: string;
}

export const SwitchInput = forwardRef<HTMLInputElement, SwitchInputProps>(
  (
    {
      label,
      helperText,
      error,
      checked,
      onCheckedChange,
      switchAriaLabel,
      className = '',
      id,
      disabled,
      ...props
    },
    ref
  ) => {
    const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-') ?? undefined;
    const inputDisabled = disabled || !checked;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="text-sm font-medium text-foreground whitespace-nowrap">
            {label}
          </label>
        )}
        <div
          className={cn(
            'flex items-center w-full rounded-input bg-card border transition-all duration-fast focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-0 overflow-hidden h-10',
            checked ? 'border-border' : 'border-border/60 bg-muted/20',
            error ? 'border-destructive focus-within:ring-destructive' : '',
            inputDisabled && !error ? 'opacity-100' : '',
          )}
        >
          <div className="flex items-center justify-center pl-3 pr-2 h-full shrink-0">
            <Switch checked={checked} onChange={onCheckedChange} disabled={disabled} aria-label={switchAriaLabel ?? label} />
          </div>
          <input
            ref={ref}
            id={inputId}
            disabled={inputDisabled}
            className={cn(
              'flex-1 h-full w-full bg-transparent pl-1 pr-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none disabled:cursor-not-allowed',
              !checked ? 'text-muted-foreground' : '',
              className,
            )}
            {...props}
          />
        </div>
        {error && <FieldError message={error} />}
        {!error && helperText && <p className="text-muted-foreground text-xs">{helperText}</p>}
      </div>
    );
  }
);

SwitchInput.displayName = 'SwitchInput';
