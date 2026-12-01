'use client';

import React, { useCallback, useMemo, useState } from 'react';
import { Check, Calendar as CalendarIcon } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { enUS, fr, type Locale } from 'date-fns/locale';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/shared/Button';
import { Switch } from '@/components/shared/Switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Calendar } from './calendar';
import { DateInput } from './date-input';
import {
  dateStringToDate,
  dateToDateString,
  compareDateStrings,
  isSameDayString,
  type DateRangePreset,
  type DateRangeValue,
} from './date-utils';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';

export type { DateRangeValue };

interface DateRangePickerProps {
  /** Controlled range as `yyyy-MM-dd` strings. */
  value: DateRangeValue;
  /** Called when the range changes (typed directly or committed via Update). */
  onChange: (value: DateRangeValue) => void;
  /** Show the optional comparison range feature. Defaults to false for ordinary filters. */
  showCompare?: boolean;
  /** Controlled compare range. Falls back to internal state when omitted. */
  compareValue?: DateRangeValue;
  /** Called when the compare range changes (Update button). */
  onCompareChange?: (value: DateRangeValue | undefined) => void;
  /** Presets shown in the panel. Defaults to the standard reporting presets; pass `false` to disable. */
  presets?: DateRangePreset[] | boolean;
  /** BCP-47 locale used for date formatting and input order. */
  locale?: string;
  /** Alignment of the popover relative to the trigger. */
  align?: 'start' | 'center' | 'end';
  compact?: boolean;
  placeholder?: string;
  className?: string;
  /** Full-update callback mirroring the reference component. */
  onUpdate?: (values: { range: DateRangeValue; rangeCompare?: DateRangeValue }) => void;
}

function resolveDateFnsLocale(locale: string): Locale {
  return locale.toLowerCase().startsWith('fr') ? fr : enUS;
}

function dateToRangeValue(date?: Date): string | undefined {
  return dateToDateString(date);
}

function getDefaultPresets(t: ReturnType<typeof useTranslations<'datePicker'>>): DateRangePreset[] {
  const startOfToday = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return [
    { name: 'today', label: t('presetToday'), start: (n) => startOfToday(n), end: (n) => endOfToday(n) },
    {
      name: 'yesterday',
      label: t('presetYesterday'),
      start: (n) => new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1),
      end: (n) => new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1),
    },
    {
      name: 'last7',
      label: t('presetLast7'),
      start: (n) => new Date(n.getFullYear(), n.getMonth(), n.getDate() - 6),
      end: (n) => endOfToday(n),
    },
    {
      name: 'last14',
      label: t('presetLast14'),
      start: (n) => new Date(n.getFullYear(), n.getMonth(), n.getDate() - 13),
      end: (n) => endOfToday(n),
    },
    {
      name: 'last30',
      label: t('presetLast30'),
      start: (n) => new Date(n.getFullYear(), n.getMonth(), n.getDate() - 29),
      end: (n) => endOfToday(n),
    },
    {
      name: 'thisWeek',
      label: t('presetThisWeek'),
      start: (n) => new Date(n.getFullYear(), n.getMonth(), n.getDate() - n.getDay()),
      end: (n) => endOfToday(n),
    },
    {
      name: 'lastWeek',
      label: t('presetLastWeek'),
      start: (n) => new Date(n.getFullYear(), n.getMonth(), n.getDate() - n.getDay() - 7),
      end: (n) => new Date(n.getFullYear(), n.getMonth(), n.getDate() - n.getDay() - 1),
    },
    {
      name: 'thisMonth',
      label: t('presetThisMonth'),
      start: (n) => new Date(n.getFullYear(), n.getMonth(), 1),
      end: (n) => endOfToday(n),
    },
    {
      name: 'lastMonth',
      label: t('presetLastMonth'),
      start: (n) => new Date(n.getFullYear(), n.getMonth() - 1, 1),
      end: (n) => new Date(n.getFullYear(), n.getMonth(), 0),
    },
  ];
}

export function DateRangePicker({
  value,
  onChange,
  showCompare = false,
  compareValue,
  onCompareChange,
  presets,
  locale = 'en-US',
  align = 'start',
  compact = true,
  className,
  onUpdate,
}: DateRangePickerProps) {
  const t = useTranslations('datePicker');
  const isSmallScreen = useMediaQuery('(max-width: 1023px)');
  const dayFnsLocale = useMemo(() => resolveDateFnsLocale(locale), [locale]);

  const presetList: DateRangePreset[] = useMemo(() => {
    if (presets === false) return [];
    if (Array.isArray(presets) && presets.length > 0) return presets;
    return getDefaultPresets(t);
  }, [presets, t]);

  const [isOpen, setIsOpen] = useState(false);

  // Draft range edited inside the calendar popover. The writable trigger
  // commits directly via `onChange`; the popover commits on Update.
  const [draft, setDraft] = useState<DateRangeValue>(value);
  const [draftCompare, setDraftCompare] = useState<DateRangeValue | undefined>(compareValue);
  const [compareOn, setCompareOn] = useState(Boolean(compareValue));

  const openedDraftRef = React.useRef<DateRangeValue>(value);
  const openedCompareRef = React.useRef<DateRangeValue | undefined>(compareValue);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (open) {
        openedDraftRef.current = value;
        openedCompareRef.current = compareValue;
        setDraft(value);
        setDraftCompare(compareValue);
        setCompareOn(Boolean(compareValue));
      } else {
        // Cancelled / dismissed — restore the committed value.
        setDraft(openedDraftRef.current);
        setDraftCompare(openedCompareRef.current);
        setCompareOn(Boolean(openedCompareRef.current));
      }
      setIsOpen(open);
    },
    [value, compareValue],
  );

  const commit = useCallback(() => {
    const normalized: DateRangeValue = {
      from: draft.from || undefined,
      to: draft.to || undefined,
    };
    const normalizedCompare: DateRangeValue | undefined =
      compareOn && draftCompare
        ? { from: draftCompare.from || undefined, to: draftCompare.to || undefined }
        : undefined;
    onChange(normalized);
    if (compareOn) {
      onCompareChange?.(normalizedCompare);
    }
    onUpdate?.({ range: normalized, rangeCompare: normalizedCompare });
    setIsOpen(false);
  }, [draft, compareOn, draftCompare, onChange, onCompareChange, onUpdate]);

  /** Typing into the writable trigger — commits immediately and mirrors the draft. */
  const setFromTyped = useCallback(
    (d: Date) => {
      const from = dateToRangeValue(d) ?? '';
      const to =
        draft.to && compareDateStrings(from, draft.to) > 0 ? from : draft.to;
      const next: DateRangeValue = { from, to };
      setDraft(next);
      onChange(next);
    },
    [draft.to, onChange],
  );

  const setToTyped = useCallback(
    (d: Date) => {
      const to = dateToRangeValue(d) ?? '';
      const from =
        draft.from && compareDateStrings(to, draft.from) < 0 ? to : draft.from;
      const next: DateRangeValue = { from, to };
      setDraft(next);
      onChange(next);
    },
    [draft.from, onChange],
  );

  const setRangeInput = useCallback((from?: Date, to?: Date) => {
    setDraft({
      from: dateToRangeValue(from),
      to: dateToRangeValue(to),
    });
  }, []);

  const setCompareInput = useCallback((from?: Date, to?: Date) => {
    setDraftCompare({
      from: dateToRangeValue(from),
      to: dateToRangeValue(to),
    });
  }, []);

  const applyPreset = useCallback(
    (preset: DateRangePreset) => {
      const now = new Date();
      const from = dateToRangeValue(preset.start(now)) ?? '';
      const to = dateToRangeValue(preset.end(now)) ?? '';
      setDraft({ from, to });
      if (compareOn) {
        const prevFrom = dateStringToDate(from);
        const prevTo = dateStringToDate(to);
        setDraftCompare({
          from: prevFrom
            ? dateToRangeValue(new Date(prevFrom.getFullYear() - 1, prevFrom.getMonth(), prevFrom.getDate()))
            : undefined,
          to: prevTo
            ? dateToRangeValue(new Date(prevTo.getFullYear() - 1, prevTo.getMonth(), prevTo.getDate()))
            : undefined,
        });
      }
    },
    [compareOn],
  );

  const activePreset = useMemo(() => {
    const now = new Date();
    return presetList.find((p) => {
      const from = dateToRangeValue(p.start(now));
      const to = dateToRangeValue(p.end(now));
      return isSameDayString(draft.from, from) && isSameDayString(draft.to, to);
    })?.name;
  }, [presetList, draft]);

  const toggleCompare = useCallback((checked: boolean) => {
    setCompareOn(checked);
    if (checked) {
      setDraft((prev) => (prev.to ? prev : { ...prev, to: prev.from || undefined }));
      setDraftCompare((prev) => {
        if (prev) return prev;
        const from = dateStringToDate(draft.from ?? '');
        const to = dateStringToDate(draft.to ?? '');
        if (!from) return { from: undefined, to: undefined };
        return {
          from: dateToRangeValue(new Date(from.getFullYear() - 1, from.getMonth(), from.getDate())),
          to: to
            ? dateToRangeValue(new Date(to.getFullYear() - 1, to.getMonth(), to.getDate()))
            : undefined,
        };
      });
    } else {
      setDraftCompare(undefined);
    }
  }, [draft]);

  const rangeFrom = dateStringToDate(draft.from);
  const rangeTo = dateStringToDate(draft.to);
  const compareFrom = dateStringToDate(draftCompare?.from);
  const compareTo = dateStringToDate(draftCompare?.to);

  return (
    <Popover.Root modal={false} open={isOpen} onOpenChange={handleOpenChange}>
      <div
        className={cn(
          'flex items-center rounded-input border border-input bg-card shadow-xs focus-within:ring-2 focus-within:ring-ring',
          compact ? 'px-1 py-0.5 gap-1' : 'px-2 py-1.5 gap-1.5',
          className,
        )}
      >
        <DateInput
          value={rangeFrom}
          onChange={setFromTyped}
          compact={compact}
          bordered={false}
          locale={locale}
          className="min-w-0"
        />
        <span className="text-muted-foreground text-xs select-none shrink-0">-</span>
        <DateInput
          value={rangeTo}
          onChange={setToTyped}
          compact={compact}
          bordered={false}
          locale={locale}
          className="min-w-0"
        />
        <Popover.Trigger asChild>
          <button
            type="button"
            title={t('selectRange')}
            aria-label={t('selectRange')}
            className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
          >
            <CalendarIcon size={compact ? 13 : 16} />
          </button>
        </Popover.Trigger>
      </div>

      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={4}
          className="z-[10000] w-auto rounded-card border border-border bg-popover text-popover-foreground shadow-lg"
        >
          <div className="flex py-2">
            <div className="flex">
              <div className="flex flex-col">
                {showCompare && (
                  <div className="flex items-center space-x-2 px-4 pb-3">
                    <Switch
                      checked={compareOn}
                      onChange={toggleCompare}
                      aria-label={t('compare')}
                    />
                    <span className="text-sm font-medium text-foreground">
                      {t('compare')}
                    </span>
                  </div>
                )}

                {compareOn && (
                  <div className="flex flex-col gap-2 px-4 pb-3">
                    <div className="flex items-center gap-2">
                      <DateInput
                        value={compareFrom}
                        onChange={(d) => {
                          const to = compareTo && d > compareTo ? d : compareTo;
                          setCompareInput(d, to);
                        }}
                        compact
                        locale={locale}
                      />
                      <span className="text-muted-foreground text-xs select-none">-</span>
                      <DateInput
                        value={compareTo}
                        onChange={(d) => {
                          const from = compareFrom && d < compareFrom ? d : compareFrom;
                          setCompareInput(from, d);
                        }}
                        compact
                        locale={locale}
                      />
                    </div>
                    <span className="text-[10px] text-muted-foreground">
                      {t('vs')}
                    </span>
                  </div>
                )}

                {isSmallScreen && presetList.length > 0 && (
                  <div className="px-3 pb-2">
                    <Select
                      value={activePreset ?? ''}
                      onValueChange={(v) => {
                        const p = presetList.find((x) => x.name === v);
                        if (p) applyPreset(p);
                      }}
                    >
                      <SelectTrigger size="sm" className="w-full">
                        <SelectValue placeholder={t('selectPreset')} />
                      </SelectTrigger>
                      <SelectContent align="end" className="z-[10000]">
                        {presetList.map((p) => (
                          <SelectItem key={p.name} value={p.name}>
                            {p.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <Calendar
                  mode="range"
                  onSelect={(sel) => {
                    const r = sel as { from?: Date; to?: Date } | undefined;
                    if (r?.from) {
                      setRangeInput(r.from, r.to);
                    }
                  }}
                  selected={{ from: rangeFrom, to: rangeTo }}
                  numberOfMonths={isSmallScreen ? 1 : 2}
                  locale={dayFnsLocale}
                  className="p-0"
                />
              </div>
            </div>

            {!isSmallScreen && presetList.length > 0 && (
              <div className="flex flex-col items-start gap-1 pr-2 pl-6 pb-6 pt-1">
                {presetList.map((preset) => (
                  <Button
                    key={preset.name}
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={cn(
                      'justify-start px-2',
                      activePreset === preset.name && 'pointer-events-none',
                    )}
                    onClick={() => applyPreset(preset)}
                  >
                    <span
                      className={cn(
                        'pr-1.5',
                        activePreset === preset.name ? 'opacity-70' : 'opacity-0',
                      )}
                    >
                      <Check size={16} />
                    </span>
                    {preset.label}
                  </Button>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-border px-3 py-2.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => handleOpenChange(false)}
            >
              {t('cancel')}
            </Button>
            <Button type="button" size="sm" onClick={commit}>
              {t('update')}
            </Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

DateRangePicker.displayName = 'DateRangePicker';