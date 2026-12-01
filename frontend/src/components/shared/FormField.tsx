import { ReactNode } from 'react';
import { UseFormRegister, FieldError } from 'react-hook-form';
import { FieldError as FieldErrorMessage } from './FieldError';

interface FormFieldProps {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  error?: FieldError;
  leftIcon?: ReactNode;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  register: UseFormRegister<any>;
  disabled?: boolean;
  required?: boolean;
  textarea?: boolean;
  rows?: number;
}

export function FormField({
  label,
  name,
  type = 'text',
  placeholder,
  error,
  leftIcon,
  register,
  disabled = false,
  required = false,
  textarea = false,
  rows = 3,
}: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={name}
        className="text-sm font-medium text-foreground block"
      >
        {label}
        {required && <span className="text-destructive"> *</span>}
      </label>
      <div className="relative">
        {!textarea && leftIcon && (
          <div
            className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground"
          >
            {leftIcon}
          </div>
        )}
        {textarea ? (
          <textarea
            id={name}
            placeholder={placeholder}
            disabled={disabled}
            rows={rows}
            {...register(name)}
            className={`w-full ${leftIcon ? 'pl-10' : 'pl-3'} pr-3 py-2 rounded-input bg-card shadow-xs focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50 disabled:cursor-not-allowed text-sm text-foreground resize-vertical ${error ? 'bg-destructive-subtle focus:ring-destructive' : ''}`}
          />
        ) : (
          <input
            id={name}
            type={type}
            placeholder={placeholder}
            disabled={disabled}
            {...register(name)}
            className={`w-full ${leftIcon ? 'pl-10' : 'pl-3'} pr-3 py-2 rounded-input bg-card shadow-xs focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50 disabled:cursor-not-allowed text-sm text-foreground ${error ? 'bg-destructive-subtle focus:ring-destructive' : ''}`}
          />
        )}
      </div>
      {error && <FieldErrorMessage message={error.message} />}
    </div>
  );
}
