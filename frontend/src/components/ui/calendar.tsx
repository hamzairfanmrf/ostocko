'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DayPicker, getDefaultClassNames } from 'react-day-picker';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * shadcn-style calendar built on react-day-picker v10, styled to the app's
 * design tokens. Supports single and range selection. Navigation is driven by
 * a compact month/year dropdown header (matching the rest of the app) instead
 * of the default DayPicker caption.
 */
export function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  month,
  defaultMonth,
  onMonthChange,
  ...props
}: CalendarProps) {
  const [internalMonth, setInternalMonth] = React.useState<Date>(
    month ?? defaultMonth ?? new Date(),
  );

  const currentMonth = month ?? internalMonth;

  const setMonth = React.useCallback(
    (next: Date) => {
      if (!month) setInternalMonth(next);
      onMonthChange?.(next);
    },
    [month, onMonthChange],
  );

  const handlePrevMonth = React.useCallback(() => {
    setMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  }, [currentMonth, setMonth]);

  const handleNextMonth = React.useCallback(() => {
    setMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
  }, [currentMonth, setMonth]);

  const handleMonthSelect = React.useCallback(
    (value: string) => {
      setMonth(new Date(currentMonth.getFullYear(), parseInt(value, 10), 1));
    },
    [currentMonth, setMonth],
  );

  const handleYearSelect = React.useCallback(
    (value: string) => {
      setMonth(new Date(parseInt(value, 10), currentMonth.getMonth(), 1));
    },
    [currentMonth, setMonth],
  );

  const currentYearNum = new Date().getFullYear();
  const years = React.useMemo(() => {
    const start = Math.min(currentYearNum - 60, currentMonth.getFullYear() - 10);
    const end = Math.max(currentYearNum + 20, currentMonth.getFullYear() + 10);
    const list: number[] = [];
    for (let y = start; y <= end; y++) list.push(y);
    return list;
  }, [currentMonth, currentYearNum]);

  const defaults = getDefaultClassNames();

  return (
    <div className={cn('p-3', className)}>
      <div className="flex items-center justify-between pb-2.5 mb-2 px-1 border-b border-border">
        <button
          type="button"
          onClick={handlePrevMonth}
          title="Previous month"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md text-foreground hover:bg-muted transition-colors focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <ChevronLeft className="w-4 h-4 shrink-0" />
        </button>

        <div className="flex items-center gap-1.5">
          <Select value={String(currentMonth.getMonth())} onValueChange={handleMonthSelect}>
            <SelectTrigger
              size="sm"
              aria-label="Month"
              className="h-7 w-[104px] gap-1 px-2 py-0 text-xs font-semibold shadow-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="center" className="z-[10000]">
              {MONTH_NAMES.map((name, index) => (
                <SelectItem key={name} value={String(index)}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={String(currentMonth.getFullYear())} onValueChange={handleYearSelect}>
            <SelectTrigger
              size="sm"
              aria-label="Year"
              className="h-7 w-[76px] gap-1 px-2 py-0 text-xs font-semibold shadow-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="center" className="z-[10000]">
              {years.map((yr) => (
                <SelectItem key={yr} value={String(yr)}>
                  {yr}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <button
          type="button"
          onClick={handleNextMonth}
          title="Next month"
          className="inline-flex items-center justify-center w-7 h-7 rounded-md text-foreground hover:bg-muted transition-colors focus:outline-none focus:ring-1 focus:ring-ring"
        >
          <ChevronRight className="w-4 h-4 shrink-0" />
        </button>
      </div>

      <DayPicker
        className="m-0 p-0"
        classNames={{
          ...defaults,
          root: cn(defaults.root, 'm-0 p-0'),
          months: cn(defaults.months, 'flex-col'),
          month_caption: 'hidden',
          nav: 'hidden',
          month_grid: cn(defaults.month_grid, 'w-full border-collapse'),
          weekdays: cn(defaults.weekdays, 'flex'),
          weekday: cn(
            defaults.weekday,
            'w-9 text-xs font-medium text-muted-foreground text-center pb-2',
          ),
          weeks: defaults.weeks,
          week: cn(defaults.week, 'flex w-full mt-1'),
          day: cn(defaults.day, 'w-9 h-9 text-center text-sm p-0 relative'),
          day_button: cn(
            defaults.day_button,
            'inline-flex items-center justify-center w-9 h-9 rounded-md text-foreground hover:bg-muted transition-colors text-sm font-medium aria-selected:bg-primary aria-selected:text-primary-foreground aria-selected:font-semibold aria-selected:shadow-sm hover:aria-selected:bg-primary hover:aria-selected:text-primary-foreground',
          ),
          selected: 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground font-semibold shadow-sm',
          range_start:
            'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground font-semibold rounded-md shadow-sm',
          range_end:
            'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground font-semibold rounded-md shadow-sm',
          range_middle: 'bg-primary-subtle text-primary hover:bg-primary-subtle',
          today: cn(defaults.today, 'ring-1 ring-primary ring-inset font-semibold'),
          outside: cn(defaults.outside, 'text-muted-foreground opacity-50'),
          disabled: cn(defaults.disabled, 'opacity-40 hover:bg-transparent cursor-not-allowed'),
          ...classNames,
        }}
        month={currentMonth}
        onMonthChange={setMonth}
        showOutsideDays={showOutsideDays}
        {...props}
      />
    </div>
  );
}

Calendar.displayName = 'Calendar';