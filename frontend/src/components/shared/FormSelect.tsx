'use client';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTranslations } from 'next-intl';

interface FormSelectOption {
  value: string;
  label: string;
}

interface FormSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FormSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  hint?: string;
  variant?: 'default' | 'subtle';
}

export function FormSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
  hint,
  variant = 'default',
}: FormSelectProps) {
  const t = useTranslations('common');

  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium text-foreground block">
        {label}
        {hint && (
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            {hint}
          </span>
        )}
      </label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger variant={variant} className="w-full">
          <SelectValue placeholder={placeholder ?? t('select')} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}