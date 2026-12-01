'use client';

import { forwardRef } from 'react';
import { FieldError } from './FieldError';

interface FormInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  variant?: 'default' | 'subtle';
}

export const FormInput = forwardRef<HTMLInputElement, FormInputProps>(
  ({ label, error, helperText, leftIcon, rightElement, variant = 'default', className = '', id, ...props }, ref) => {
    const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-');

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="text-sm font-medium text-foreground text-sm font-medium whitespace-nowrap"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <span className="absolute left-3 flex items-center text-muted-foreground pointer-events-none">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            className={[
              'w-full rounded-input bg-card',
              'text-foreground placeholder:text-muted-foreground',
              'transition-all duration-fast',
              'focus:outline-none',
              'disabled:bg-muted disabled:cursor-not-allowed disabled:opacity-60',
              variant === 'default' ? 'border' : 'border border-transparent',
              error
                ? 'border-destructive focus:border-destructive'
                : 'border-border focus:border-primary',
              leftIcon ? 'pl-10' : 'pl-3',
              rightElement ? 'pr-10' : 'pr-3',
              'h-10 text-sm',
              className,
            ]
              .filter(Boolean)
              .join(' ')}
            {...props}
          />
          {rightElement && (
            <span className="absolute right-3 flex items-center">{rightElement}</span>
          )}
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

FormInput.displayName = 'FormInput';
