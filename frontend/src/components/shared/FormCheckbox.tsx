'use client';

import { forwardRef, useId } from 'react';
import { FieldError } from './FieldError';

interface FormCheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: React.ReactNode;
  error?: string;
}

export const FormCheckbox = forwardRef<HTMLInputElement, FormCheckboxProps>(
  ({ label, error, className = '', id, ...props }, ref) => {
    const generatedId = useId();
    const checkId = id ?? generatedId;

    return (
      <div className="flex flex-col gap-1">
        <label htmlFor={checkId} className="flex items-start gap-2.5 cursor-pointer">
          <input
            ref={ref}
            type="checkbox"
            id={checkId}
            className={[
              'mt-0.5 w-4 h-4 rounded-sm border border-input',
              'bg-card accent-primary',
              'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1',
              'cursor-pointer',
              className,
            ]
              .filter(Boolean)
              .join(' ')}
            {...props}
          />
          <span
            className="text-foreground leading-normal text-sm"
          >
            {label}
          </span>
        </label>
        {error && <FieldError message={error} className="ml-6" />}
      </div>
    );
  },
);

FormCheckbox.displayName = 'FormCheckbox';
