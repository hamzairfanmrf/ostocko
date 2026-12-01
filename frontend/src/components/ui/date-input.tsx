'use client';

import React, { useRef } from 'react';
import { cn } from '@/lib/utils';

interface DateInputProps {
  /** Selected date, or undefined for an empty field. */
  value?: Date;
  /** Called whenever a complete, valid date has been entered. */
  onChange: (date: Date) => void;
  /** Display/type order. Defaults to day-first (DD/MM/YY). */
  dayFirst?: boolean;
  /** Compact sizing for filter/toolbar contexts. */
  compact?: boolean;
  /** Render its own border (false when a parent supplies the field border). */
  bordered?: boolean;
  disabled?: boolean;
  /** BCP-47 locale (kept for API compatibility). */
  locale?: string;
  className?: string;
}

interface DateParts {
  day: number | '';
  month: number | '';
  year: number | '';
}

const toParts = (d?: Date): DateParts => {
  if (!d) return { day: '', month: '', year: '' };
  return {
    day: d.getDate(),
    month: d.getMonth() + 1,
    year: d.getFullYear(),
  };
};

const isTwoDigit = (n: number) => n >= 1 && n <= 31;
const isMonth = (n: number) => n >= 1 && n <= 12;
const isYear = (n: number) => n >= 1000 && n <= 9999;

const isValidDate = (day: number, month: number, year: number): boolean => {
  const d = new Date(year, month - 1, day);
  return (
    d.getFullYear() === year && d.getMonth() + 1 === month && d.getDate() === day
  );
};

/**
 * Segmented date input (DD/MM/YY by default) that supports direct keyboard
 * entry — Tab/Arrow keys move between segments, digits type in place, ArrowUp/
 * ArrowDown step the value. Adapted from date-range-picker-for-shadcn and
 * restyled to the app's design tokens.
 *
 * Internal state tracks the in-progress typing; the committed value is always
 * the `value` prop (this component only fires `onChange` for complete, valid
 * dates), so external changes are adopted by adjusting state during render.
 */
const DateInput: React.FC<DateInputProps> = ({
  value,
  onChange,
  dayFirst = true,
  compact = false,
  bordered = true,
  disabled = false,
  className,
}) => {
  const [date, setDate] = React.useState<DateParts>(() => toParts(value));
  const [prevValue, setPrevValue] = React.useState(value);

  const monthRef = useRef<HTMLInputElement | null>(null);
  const dayRef = useRef<HTMLInputElement | null>(null);
  const yearRef = useRef<HTMLInputElement | null>(null);

  const valueTime = value?.getTime() ?? null;
  const prevTime = prevValue?.getTime() ?? null;
  if (valueTime !== prevTime) {
    setPrevValue(value);
    setDate(toParts(value));
  }

  const commit = (parts: DateParts) => {
    if (
      typeof parts.day === 'number' &&
      typeof parts.month === 'number' &&
      typeof parts.year === 'number'
    ) {
      onChange(new Date(parts.year, parts.month - 1, parts.day));
    }
  };

  const handleKeyDown = (field: keyof DateParts) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.metaKey || e.ctrlKey) return;

    if (
      !/^[0-9]$/.test(e.key) &&
      !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Delete', 'Tab', 'Backspace', 'Enter'].includes(e.key)
    ) {
      e.preventDefault();
      return;
    }

    if (e.key === 'ArrowUp') step(field, 1)(e);
    else if (e.key === 'ArrowDown') step(field, -1)(e);
    else if (e.key === 'ArrowRight') {
      const full =
        e.currentTarget.selectionStart === e.currentTarget.value.length ||
        (e.currentTarget.selectionStart === 0 &&
          e.currentTarget.selectionEnd === e.currentTarget.value.length);
      if (full) {
        if (dayFirst) {
          if (field === 'day') monthRef.current?.focus();
          else if (field === 'month') yearRef.current?.focus();
        } else {
          if (field === 'month') dayRef.current?.focus();
          else if (field === 'day') yearRef.current?.focus();
        }
      }
    } else if (e.key === 'ArrowLeft') {
      if (e.currentTarget.selectionStart === 0) {
        if (dayFirst) {
          if (field === 'month') dayRef.current?.focus();
          else if (field === 'year') monthRef.current?.focus();
        } else {
          if (field === 'day') monthRef.current?.focus();
          else if (field === 'year') dayRef.current?.focus();
        }
      }
    }
  };

  const handleInputChange =
    (field: keyof DateParts) => (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value.replace(/\D/g, '').slice(0, field === 'year' ? 4 : 2);
      let newValue: number | '' = raw ? parseInt(raw, 10) : '';
      
      // Validate and clamp values
      if (typeof newValue === 'number') {
        if (field === 'day' && newValue > 31) {
          newValue = 31;
        } else if (field === 'month' && newValue > 12) {
          newValue = 12;
        }
      }
      
      const next = { ...date, [field]: newValue } as DateParts;
      setDate(next);

      const segmentFull =
        (field === 'day' && raw.length === 2 && typeof newValue === 'number' && isTwoDigit(newValue)) ||
        (field === 'month' && raw.length === 2 && typeof newValue === 'number' && isMonth(newValue)) ||
        (field === 'year' && raw.length === 4 && typeof newValue === 'number' && isYear(newValue));

      if (segmentFull) {
        // Use setTimeout to ensure state update completes before moving focus
        setTimeout(() => {
          if (dayFirst) {
            if (field === 'day') monthRef.current?.focus();
            else if (field === 'month') yearRef.current?.focus();
          } else {
            if (field === 'month') dayRef.current?.focus();
            else if (field === 'day') yearRef.current?.focus();
          }
        }, 0);
      }

      if (
        typeof newValue === 'number' &&
        ((field === 'day' && isTwoDigit(newValue)) ||
          (field === 'month' && isMonth(newValue)) ||
          (field === 'year' && isYear(newValue)))
      ) {
        const candidate = {
          day: typeof next.day === 'number' ? next.day : 0,
          month: typeof next.month === 'number' ? next.month : 0,
          year: typeof next.year === 'number' ? next.year : 0,
        };
        if (
          candidate.day > 0 &&
          candidate.month > 0 &&
          candidate.year > 0 &&
          isValidDate(candidate.day, candidate.month, candidate.year)
        ) {
          commit(next);
        }
      }
    };

  const handleBlur =
    (field: keyof DateParts) => (e: React.FocusEvent<HTMLInputElement>) => {
      if (!e.target.value) {
        setDate(toParts(value));
        return;
      }
      let newValue = Number(e.target.value);
      
      // Clamp values to valid ranges
      if (field === 'day' && newValue > 31) {
        newValue = 31;
      } else if (field === 'month' && newValue > 12) {
        newValue = 12;
      }
      
      const isValid =
        (field === 'day' && isTwoDigit(newValue)) ||
        (field === 'month' && isMonth(newValue)) ||
        (field === 'year' && isYear(newValue));

      if (!isValid) {
        setDate(toParts(value));
        return;
      }
      const next = { ...date, [field]: newValue } as DateParts;
      if (
        typeof next.day === 'number' &&
        typeof next.month === 'number' &&
        typeof next.year === 'number'
      ) {
        if (isValidDate(next.day, next.month, next.year)) {
          setDate(next);
          commit(next);
        } else {
          setDate(toParts(value));
        }
      } else {
        // Incomplete but segment-valid → keep typed value so Tab to next field doesn't erase it
        setDate(next);
      }
    };

  const step =
    (field: keyof DateParts, delta: 1 | -1) => (e: React.KeyboardEvent<HTMLInputElement>) => {
      e.preventDefault();
      const base = (() => {
        if (
          typeof date.day === 'number' &&
          typeof date.month === 'number' &&
          typeof date.year === 'number'
        ) {
          return { day: date.day, month: date.month, year: date.year };
        }
        const p = toParts(value);
        if (p.day !== '' && p.month !== '' && p.year !== '') {
          return { day: p.day, month: p.month, year: p.year };
        }
        return null;
      })();

      if (!base) return;

      let d = new Date(base.year, base.month - 1, base.day);

      if (field === 'day') d.setDate(d.getDate() + delta);
      if (field === 'month') d.setMonth(d.getMonth() + delta);
      if (field === 'year') d.setFullYear(d.getFullYear() + delta);

      const next = { day: d.getDate(), month: d.getMonth() + 1, year: d.getFullYear() };
      setDate(next);
      commit(next);
    };

  const sizeClass = compact ? 'text-xs' : 'text-sm';
  const digitClass = compact ? 'w-[18px]' : 'w-7';
  const yearClass = compact ? 'w-[30px]' : 'w-12';
  const padClass = compact ? 'px-1 py-1' : 'px-2 py-1.5';

  const inputClass = (digit: boolean): string =>
    cn(
      'p-0 outline-none border-none text-center bg-transparent text-foreground placeholder:text-muted-foreground focus:ring-0',
      sizeClass,
      digit ? digitClass : yearClass,
    );

  const containerClass = bordered
    ? cn(
        'flex items-center gap-1 rounded-input border border-input bg-card text-foreground shadow-xs focus-within:ring-2 focus-within:ring-ring',
        padClass,
        sizeClass,
      )
    : cn('flex items-center gap-1', sizeClass);

  const renderField = (key: 'day' | 'month', ref: React.RefObject<HTMLInputElement | null>, index: number) => (
    <React.Fragment key={key}>
      {index > 0 && <span className="opacity-20 select-none">/</span>}
      <input
        type="text"
        inputMode="numeric"
        ref={ref}
        maxLength={2}
        disabled={disabled}
        value={date[key] === '' ? '' : String(date[key])}
        onChange={handleInputChange(key)}
        onKeyDown={handleKeyDown(key)}
        onFocus={(e) => {
          if (window.innerWidth > 1024) e.target.select();
        }}
        onBlur={handleBlur(key)}
        placeholder={key === 'month' ? 'MM' : 'DD'}
        className={inputClass(true)}
      />
    </React.Fragment>
  );

  return (
    <div className={cn(containerClass, disabled && 'opacity-50', className)}>
      {dayFirst ? (
        <>
          {renderField('day', dayRef, 0)}
          {renderField('month', monthRef, 1)}
        </>
      ) : (
        <>
          {renderField('month', monthRef, 0)}
          {renderField('day', dayRef, 1)}
        </>
      )}
      <span className="opacity-20 select-none">/</span>
      <input
        type="text"
        inputMode="numeric"
        ref={yearRef}
        maxLength={4}
        disabled={disabled}
        value={date.year === '' ? '' : String(date.year)}
        onChange={handleInputChange('year')}
        onKeyDown={handleKeyDown('year')}
        onFocus={(e) => {
          if (window.innerWidth > 1024) e.target.select();
        }}
        onBlur={handleBlur('year')}
        placeholder="YYYY"
        className={inputClass(false)}
      />
    </div>
  );
};

DateInput.displayName = 'DateInput';

export { DateInput };