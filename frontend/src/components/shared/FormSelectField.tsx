'use client';

import { useController, type Control, type FieldError, type FieldPath, type FieldValues } from 'react-hook-form';
import { FieldError as FieldErrorMessage } from './FieldError';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { useTranslations } from 'next-intl';

interface FormSelectFieldProps<TFieldValues extends FieldValues> {
  label: string;
  name: FieldPath<TFieldValues>;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  error?: FieldError;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  control: Control<TFieldValues, any, any>;
  disabled?: boolean;
  required?: boolean;
  hint?: string;
}

export function FormSelectField<TFieldValues extends FieldValues>({
  label,
  name,
  options,
  placeholder,
  error,
  control,
  disabled = false,
  required = false,
  hint,
}: FormSelectFieldProps<TFieldValues>) {
  const { field } = useController({ name, control });
  const t = useTranslations('common');

  return (
    <div className="space-y-1.5">
      <label htmlFor={name} className="text-sm font-medium text-foreground block">
        {label}
        {required && <span className="text-destructive"> *</span>}
        {hint && (
          <span className="ml-2 text-xs font-normal text-destructive">
            {hint}
          </span>
        )}
      </label>
      <Select
        value={field.value ?? ''}
        onValueChange={(val) => field.onChange(val)}
        disabled={disabled}
      >
        <SelectTrigger
          id={name}
          className={`w-full ${error ? 'border-destructive' : ''}`}
        >
          <SelectValue placeholder={placeholder ?? t('select')} />
        </SelectTrigger>
        <SelectContent>
          {placeholder && (
            <SelectItem value="">{placeholder}</SelectItem>
          )}
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && <FieldErrorMessage message={error.message} />}
    </div>
  );
}
