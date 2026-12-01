'use client';

import { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { Search, Check, ChevronDown } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { useTranslations } from 'next-intl';
import { FieldError } from './FieldError';

interface Option {
  value: string;
  label: string;
  id?: string | number;
}

interface SearchableSelectProps {
  value: string | string[];
  onChange: (value: string | string[]) => void;
  options: readonly Option[] | Option[];
  placeholder?: string;
  searchPlaceholder?: string;
  label?: string;
  error?: string;
  multiple?: boolean;
  exclusiveValues?: string[];
  disabled?: boolean;
  size?: 'default' | 'sm';
  contentClassName?: string;
  /** When provided, search is delegated to parent (server-side). No client filtering. */
  onSearch?: (query: string) => void;
  /** Show loading indicator inside dropdown */
  isLoading?: boolean;
  /** Pagination: has more data to load */
  hasMore?: boolean;
  /** Called when scroll reaches bottom (infinite scroll) */
  onLoadMore?: () => void;
}

export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  searchPlaceholder = 'Search...',
  label,
  error,
  multiple = false,
  exclusiveValues = [],
  disabled = false,
  size = 'default',
  contentClassName,
  onSearch,
  isLoading = false,
  hasMore = false,
  onLoadMore,
}: SearchableSelectProps) {
  const tCommon = useTranslations('common');
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<string[]>(() =>
    multiple ? (Array.isArray(value) ? value : [value].filter(Boolean)) : [],
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const prevOpen = useRef(false);

  useEffect(() => {
    if (prevOpen.current && !open && multiple) {
      onChange(draft);
    }
    prevOpen.current = open;
  }, [open, multiple, draft, onChange]);

  const handleOpenChange = useCallback((isOpen: boolean) => {
    setOpen(isOpen);
    if (isOpen) {
      const initial = multiple
        ? Array.isArray(value)
          ? value
          : [value].filter(Boolean)
        : [];
      setDraft(initial);
      setTimeout(() => inputRef.current?.focus(), 10);
      setSearch('');
      if (onSearch) onSearch('');
    }
  }, [multiple, value, onSearch]);

  // Debounced server search — when onSearch is provided, delegate filtering to parent
  useEffect(() => {
    if (!onSearch) return;
    const id = setTimeout(() => onSearch(search), 300);
    return () => clearTimeout(id);
  }, [search, onSearch]);

  const filtered = useMemo(() => {
    if (onSearch) return options; // server already filtered
    if (!search.trim()) return options;
    const q = search.toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, search, onSearch]);

  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      if (!onLoadMore || !hasMore || isLoading) return;
      const el = e.currentTarget;
      const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 40;
      if (nearBottom) onLoadMore();
    },
    [onLoadMore, hasMore, isLoading],
  );

  const isInDraft = (optionValue: string) =>
    multiple ? draft.includes(optionValue) : (Array.isArray(value) ? value : [value]).includes(optionValue);

  const rawValue = Array.isArray(value) ? value[0] ?? '' : value;
  const selectedLabel = multiple
    ? (() => {
        const selected = options.filter((o) => draft.includes(o.value));
        if (selected.length === 0) return placeholder;
        if (selected.length === 1) return selected[0].label;
        return `${selected[0].label} +${selected.length - 1}`;
      })()
    : options.find((o) => o.value === rawValue)?.label ?? (rawValue || placeholder);

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label className="text-sm font-medium text-foreground text-sm font-medium">
          {label}
        </label>
      )}
      <Popover.Root open={disabled ? false : open} onOpenChange={disabled ? undefined : handleOpenChange}>
        <Popover.Trigger asChild>
          <button
            type="button"
            disabled={disabled}
            className={`w-full rounded-input bg-card border border-border text-foreground transition-all duration-fast focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0 flex items-center ${size === 'sm' ? 'h-8 pl-2.5 pr-8 text-xs' : 'h-11 px-3 text-sm'} ${disabled ? 'opacity-50 cursor-not-allowed bg-muted' : ''}`}
          >
            <span className={`flex-1 text-left truncate ${(multiple ? draft.length > 0 : value) ? 'text-foreground' : 'text-muted-foreground'}`}>
              {selectedLabel}
            </span>
            <ChevronDown size={size === 'sm' ? 14 : 16} className="text-muted-foreground shrink-0 ml-2" />
          </button>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={4}
            className={`z-[10000] border border-border rounded-card bg-card shadow-lg overflow-hidden ${contentClassName ?? 'w-[var(--radix-popover-trigger-width)]'}`}
          >
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                placeholder={searchPlaceholder}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-input bg-card pl-9 pr-4 py-2 text-sm focus:outline-none text-foreground placeholder:text-muted-foreground"
              />
            </div>

            <div className="max-h-60 overflow-y-auto divide-y divide-border" onScroll={handleScroll}>
              {filtered.length === 0 && !isLoading ? (
                <div className="p-4 text-center text-sm text-muted-foreground">{tCommon('noResultsFound')}</div>
              ) : (
                <>
                  {filtered.map((option) => {
                  const selected = isInDraft(option.value);
                  return (
                    <button
                      key={option.id ?? option.value}
                      type="button"
                      className={`flex w-full items-center gap-3 px-4 py-3 text-sm text-left transition-colors ${selected ? 'bg-accent' : ''} hover:bg-muted cursor-pointer`}
                      onClick={() => {
                        if (multiple) {
                          setDraft((prev) => {
                            if (prev.includes(option.value)) {
                              return prev.filter((v) => v !== option.value);
                            }
                            if (exclusiveValues.includes(option.value)) {
                              return [option.value];
                            }
                            return [...prev.filter((v) => !exclusiveValues.includes(v)), option.value];
                          });
                        } else {
                          onChange(option.value);
                          setOpen(false);
                        }
                      }}
                    >
                      <span className="flex-1 text-foreground truncate">{option.label}</span>
                      {selected && <Check size={16} className="text-primary shrink-0" />}
                    </button>
                  );
                })}
                  {isLoading && (
                    <div className="px-4 py-3 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
                      <span className="w-4 h-4 rounded-full border-2 border-t-transparent animate-spin border-muted-foreground" />
                      {tCommon('loading')}
                    </div>
                  )}
                  {!isLoading && hasMore && filtered.length > 0 && (
                    <div className="px-4 py-2 text-center text-xs text-muted-foreground">Scroll for more</div>
                  )}
                </>
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {error && <FieldError message={error} />}
    </div>
  );
}
