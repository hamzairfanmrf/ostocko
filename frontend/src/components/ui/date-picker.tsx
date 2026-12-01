'use client';

import { useCallback, useState } from 'react';
import { enUS, fr, type Locale } from 'date-fns/locale';
import { CalendarIcon } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { Calendar } from './calendar';
import { DateInput } from './date-input';
import { dateStringToDate, dateToDateString } from './date-utils';
import { FieldError } from '@/components/shared/FieldError';
import { cn } from '@/lib/utils';

function resolveDateFnsLocale(locale: string): Locale {
  return locale.toLowerCase().startsWith('fr') ? fr : enUS;
}

interface DatePickerProps {
  /** Controlled value as a `yyyy-MM-dd` string. */
  value?: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  error?: string;
  compact?: boolean;
  /** Earliest selectable date (inclusive). */
  min?: string;
  /** Latest selectable date (inclusive). */
  max?: string;
  disabled?: boolean;
  locale?: string;
  className?: string;
}

/**
 * Single-date picker. The closed trigger is a writable DD/MM/YY input — users
 * can type the date straight from the keyboard (Tab between segments) or open
 * the calendar via the trailing icon. Values are `yyyy-MM-dd` strings (date-only,
 * no timezone shift).
 */
export function DatePicker({
  value,
  onChange,
  label,
  error,
  compact = false,
  min,
  max,
  disabled = false,
  locale = 'en-US',
  className,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);

  const selectedDate = dateStringToDate(value);
  const minDate = dateStringToDate(min);
  const maxDate = dateStringToDate(max);

  const disabledDay = useCallback(
    (day: Date) => {
      const t = day.getTime();
      if (minDate && t < minDate.getTime()) return true;
      if (maxDate && t > maxDate.getTime()) return true;
      return false;
    },
    [minDate, maxDate],
  );

  const handleSelect = useCallback(
    (date: Date | undefined) => {
      if (date) {
        onChange(dateToDateString(date) ?? '');
        setOpen(false);
      }
    },
    [onChange],
  );

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label className="text-sm font-medium text-foreground whitespace-nowrap">{label}</label>
      )}
      <div
        className={cn(
          'relative flex items-center w-full rounded-input bg-card transition-all duration-fast focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-0',
          compact ? 'px-1 py-0.5' : 'px-3 h-10 text-sm border border-border',
          error && 'focus-within:ring-destructive border-destructive',
          disabled && 'bg-muted opacity-60 cursor-not-allowed',
        )}
      >
        <DateInput
          value={selectedDate}
          onChange={(d) => onChange(dateToDateString(d) ?? '')}
          compact={compact}
          bordered={false}
          disabled={disabled}
          locale={locale}
          className="min-w-0 flex-1"
        />

        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Trigger asChild>
            <button
              type="button"
              disabled={disabled}
              title="Open calendar"
              aria-label="Open calendar"
              className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0 disabled:cursor-not-allowed"
            >
              <CalendarIcon size={compact ? 13 : 16} />
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="start"
              sideOffset={4}
              className="z-[10000] rounded-card border border-border bg-popover text-popover-foreground p-3 shadow-lg"
            >
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={handleSelect}
                disabled={disabledDay}
                locale={resolveDateFnsLocale(locale)}
                className="p-0"
              />
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>
      {error && <FieldError message={error} />}
    </div>
  );
}

DatePicker.displayName = 'DatePicker';