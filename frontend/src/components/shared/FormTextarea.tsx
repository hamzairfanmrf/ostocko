'use client';

import { forwardRef } from 'react';
import { FieldError } from './FieldError';

interface FormTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: React.ReactNode;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  variant?: 'default' | 'subtle';
}

export const FormTextarea = forwardRef<HTMLTextAreaElement, FormTextareaProps>(
  ({ label, error, helperText, leftIcon, variant = 'default', className = '', id, rows = 3, ...props }, ref) => {
    const inputId = id ?? (typeof label === 'string' ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="text-sm font-medium text-foreground text-sm font-medium"
          >
            {label}
          </label>
        )}
        <div className="relative">
          {leftIcon && (
            <span className="absolute left-3 top-3.5 flex items-center text-muted-foreground pointer-events-none">
              {leftIcon}
            </span>
          )}
          <textarea
            ref={ref}
            id={inputId}
            rows={rows}
            className={[
              'w-full rounded-input bg-card',
              'text-foreground placeholder:text-muted-foreground',
              'transition-all duration-fast',
              'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0',
              'disabled:bg-muted disabled:cursor-not-allowed disabled:opacity-60',
              variant === 'default' ? 'border border-border' : 'border border-transparent',
              error
                ? 'focus:ring-destructive border-destructive'
                : '',
              leftIcon ? 'pl-10' : 'pl-4',
              'pr-4 py-3 text-base resize-y',
              className,
            ]
              .filter(Boolean)
              .join(' ')}
            {...props}
          />
        </div>
        {error && <FieldError message={error} />}
        {!error && helperText && (
          <p className="text-muted-foreground text-xs">
            {helperText}
          </p>
        )}
      </div>
    );
  },
);

FormTextarea.displayName = 'FormTextarea';
