'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { SlidersHorizontal } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from './Button';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------------------
// FilterControl — trigger button + slide-in-from-right panel with close-on-blur.
// Used inside the DataTable header; can also be placed anywhere a page renders
// its own list (e.g. the notifications page) by wrapping a FilterPopover.
// ---------------------------------------------------------------------------

interface FilterControlProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeCount?: number;
  children: React.ReactNode;
  className?: string;
}

export function FilterControl({
  open,
  onOpenChange,
  activeCount = 0,
  children,
  className,
}: FilterControlProps) {
  const t = useTranslations('filters');
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const [panelStyle, setPanelStyle] = React.useState<React.CSSProperties>({
    position: 'fixed',
    top: 0,
    right: 0,
  });

  const updatePosition = React.useCallback(() => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setPanelStyle({
        position: 'fixed',
        top: rect.bottom + 6,
        right: Math.max(window.innerWidth - rect.right, 12),
        width: 'min(360px, calc(100vw - 2rem))',
      });
    }
  }, []);

  React.useEffect(() => {
    if (open) {
      updatePosition();
      window.addEventListener('resize', updatePosition);
      window.addEventListener('scroll', updatePosition, true);
      return () => {
        window.removeEventListener('resize', updatePosition);
        window.removeEventListener('scroll', updatePosition, true);
      };
    }
  }, [open, updatePosition]);

  const toggle = () => {
    if (!open) {
      updatePosition();
    }
    onOpenChange(!open);
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={t('trigger')}
        aria-expanded={open}
        title={t('trigger')}
        className={cn(
          'relative inline-flex items-center justify-center h-8 w-8 rounded-md transition-colors text-muted-foreground hover:text-foreground hover:bg-muted shrink-0',
          (open || activeCount > 0) &&
            'text-primary hover:text-primary hover:bg-primary/10',
          className,
        )}
      >
        <SlidersHorizontal size={14} />
        {activeCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground shadow-sm">
            {activeCount}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[9998]" onClick={() => onOpenChange(false)} />
          {typeof window !== 'undefined' &&
            createPortal(
              <div
                style={panelStyle}
                className="z-[9999] animate-slide-in-right"
                onClick={(e) => e.stopPropagation()}
              >
                {children}
              </div>,
              document.body,
            )}
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// FilterPopover — the filter panel body. Minimal, compact, popover panel.
// ---------------------------------------------------------------------------

interface FilterPopoverProps {
  onApply: () => void;
  onReset: () => void;
  children: React.ReactNode;
  className?: string;
}

export function FilterPopover({
  onApply,
  onReset,
  children,
  className,
}: FilterPopoverProps) {
  const t = useTranslations('filters');

  return (
    <div
      className={cn(
        'bg-popover text-popover-foreground border border-border rounded-card shadow-card overflow-hidden',
        className,
      )}
    >
      <div className="p-3.5 space-y-3 max-h-[60vh] overflow-y-auto">
        {children}
      </div>
      <div className="flex items-center justify-end gap-3 px-3.5 py-2.5 border-t border-border bg-muted/40">
        <Button type="button" variant="secondary" size="sm" onClick={onReset}>
          {t('reset')}
        </Button>
        <Button type="button" size="sm" onClick={onApply}>
          {t('apply')}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// FilterField — labelled wrapper for a field rendered inside the popover.
// Label sits to the left of its control so fields read side by side.
// ---------------------------------------------------------------------------

interface FilterFieldProps {
  label: string;
  children: React.ReactNode;
  className?: string;
}

export function FilterField({ label, children, className }: FilterFieldProps) {
  return (
    <div className={cn('flex items-center justify-between gap-3', className)}>
      <span className="text-xs font-medium text-foreground shrink-0">{label}</span>
      <div className="min-w-0 flex-1 max-w-[260px]">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// FilterSelectField — labelled select driven by the popover draft.
// ---------------------------------------------------------------------------

export interface FilterSelectOption {
  value: string;
  label: string;
}

interface FilterSelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export function FilterSelectField({
  label,
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
  className,
}: FilterSelectFieldProps) {
  return (
    <FilterField label={label} className={className}>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger size="sm" className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent align="end" className="z-[10000]">
          {placeholder && <SelectItem value="">{placeholder}</SelectItem>}
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterField>
  );
}

// ---------------------------------------------------------------------------
// FilterInputField — labelled free-text input driven by the popover draft.
// ---------------------------------------------------------------------------

interface FilterInputFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: 'text' | 'number';
  disabled?: boolean;
  className?: string;
}

export function FilterInputField({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  disabled = false,
  className,
}: FilterInputFieldProps) {
  return (
    <FilterField label={label} className={className}>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="h-8 w-full rounded-md border border-border bg-transparent px-2.5 py-1 text-sm text-foreground shadow-sm transition-colors placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
      />
    </FilterField>
  );
}

// ---------------------------------------------------------------------------
// DateRangeField — selectable date field + from/to range. Spans both columns.
// ---------------------------------------------------------------------------

interface DateRangeFieldProps {
  dateFieldValue: string;
  onDateFieldChange: (value: string) => void;
  dateFieldOptions: FilterSelectOption[];
  dateFieldLabel: string;
  range: { from?: string; to?: string };
  onRangeChange: (range: { from?: string; to?: string }) => void;
}

export function DateRangeField({
  dateFieldValue,
  onDateFieldChange,
  dateFieldOptions,
  dateFieldLabel,
  range,
  onRangeChange,
}: DateRangeFieldProps) {
  const t = useTranslations('filters');

  return (
    <>
      <FilterSelectField
        label={dateFieldLabel}
        value={dateFieldValue}
        onChange={onDateFieldChange}
        options={dateFieldOptions}
        placeholder={t('dateFieldCreatedAt')}
        className="sm:col-span-2"
      />
      <FilterField label={t('dateRange')} className="sm:col-span-2">
        <DateRangePicker value={range} onChange={onRangeChange} className="w-full" />
      </FilterField>
    </>
  );
}