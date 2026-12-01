'use client';

import { useController, type Control, type FieldPath, type FieldValues, type FieldError } from 'react-hook-form';
import { SearchableSelect } from './SearchableSelect';
import { FieldError as FieldErrorMessage } from './FieldError';

interface FormSearchableSelectProps<TFieldValues extends FieldValues> {
  label: string;
  name: FieldPath<TFieldValues>;
  control: Control<TFieldValues, unknown, unknown>;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  searchPlaceholder?: string;
  error?: FieldError;
  disabled?: boolean;
  required?: boolean;
  hint?: string;
  onSearch?: (query: string) => void;
  isLoading?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
}

export function FormSearchableSelect<TFieldValues extends FieldValues>({
  label,
  name,
  control,
  options,
  placeholder,
  searchPlaceholder,
  error,
  disabled = false,
  required = false,
  hint,
  onSearch,
  isLoading,
  hasMore,
  onLoadMore,
}: FormSearchableSelectProps<TFieldValues>) {
  const { field } = useController({ name, control });

  return (
    <div className="space-y-1.5">
      <label htmlFor={name} className="text-sm font-medium text-foreground block">
        {label}
        {required && <span className="text-destructive"> *</span>}
        {hint && <span className="ml-2 text-xs font-normal text-destructive">{hint}</span>}
      </label>
      <SearchableSelect
        value={field.value ?? ''}
        onChange={(val) => field.onChange(Array.isArray(val) ? val[0] ?? '' : val)}
        options={options}
        placeholder={placeholder}
        searchPlaceholder={searchPlaceholder}
        disabled={disabled}
        error={error?.message}
        onSearch={onSearch}
        isLoading={isLoading}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
      />
      {error && <FieldErrorMessage message={error.message} />}
    </div>
  );
}
