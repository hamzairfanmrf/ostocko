'use client';

import * as React from 'react';
import { Check, Search, X } from 'lucide-react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { cn } from '@/lib/utils';
import { useTranslations } from 'next-intl';

interface ComboboxItemType {
  value: string;
  label: string;
  [key: string]: unknown;
}

interface ComboboxContextValue<T extends ComboboxItemType> {
  items: T[];
  selected: T | null;
  onSelect: (item: T) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  search: string;
  onSearchChange: (value: string) => void;
  filteredCount: number | null;
  setFilteredCount: (count: number) => void;
}

const ComboboxContext = React.createContext<ComboboxContextValue<ComboboxItemType> | null>(null);

function useComboboxContext<T extends ComboboxItemType>() {
  const ctx = React.useContext(ComboboxContext) as ComboboxContextValue<T> | null;
  if (!ctx) throw new Error('Combobox compound components must be used within <Combobox>');
  return ctx;
}

interface ComboboxProps<T extends ComboboxItemType> {
  items: T[];
  defaultValue?: T | null;
  value?: T | null;
  onValueChange?: (item: T | null) => void;
  children: React.ReactNode;
}

function ComboboxInner<T extends ComboboxItemType>({
  items,
  defaultValue = null,
  value,
  onValueChange,
  children,
}: ComboboxProps<T>) {
  const [internalOpen, setInternalOpen] = React.useState(false);
  const [internalSelected, setInternalSelected] = React.useState<T | null>(defaultValue);
  const [search, setSearch] = React.useState('');
  const [filteredCount, setFilteredCount] = React.useState<number | null>(null);

  const isControlled = value !== undefined;
  const selected = isControlled ? value : internalSelected;
  const open = internalOpen;

  const setOpen = React.useCallback((val: boolean) => {
    setInternalOpen(val);
    if (!val) setSearch('');
  }, []);

  const onSelect = React.useCallback(
    (item: T) => {
      if (!isControlled) setInternalSelected(item);
      onValueChange?.(item);
      setOpen(false);
    },
    [isControlled, onValueChange, setOpen],
  );

  return (
    <ComboboxContext.Provider
      value={{ items, selected, onSelect, open, onOpenChange: setOpen, search, onSearchChange: setSearch, filteredCount, setFilteredCount } as unknown as ComboboxContextValue<ComboboxItemType>}
    >
      <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
        {children}
      </PopoverPrimitive.Root>
    </ComboboxContext.Provider>
  );
}

const Combobox = React.memo(ComboboxInner) as typeof ComboboxInner;

const ComboboxTrigger = React.forwardRef<
  React.ComponentRef<typeof PopoverPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Trigger> & { render?: React.ReactNode }
>(({ render, children, ...props }, ref) => {
  const triggerContent = render ?? children;
  return (
    <PopoverPrimitive.Trigger ref={ref} asChild {...props}>
      {triggerContent as React.ReactElement}
    </PopoverPrimitive.Trigger>
  );
});
ComboboxTrigger.displayName = 'ComboboxTrigger';

function ComboboxValue({ placeholder }: { placeholder?: string }) {
  const ctx = useComboboxContext();
  const t = useTranslations('common');
  if (!ctx.selected) return <span className="text-muted-foreground">{placeholder ?? t('select')}</span>;
  return <span>{ctx.selected.label}</span>;
}

const ComboboxContent = React.forwardRef<
  React.ComponentRef<typeof PopoverPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, children, align = 'start', sideOffset = 4, ...props }, ref) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={ref}
      align={align}
      sideOffset={sideOffset}
      className={cn(
        'z-[100] w-[var(--radix-popover-trigger-width)] min-w-[12rem] rounded-card border border-border bg-popover text-popover-foreground shadow-lg',
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
        className,
      )}
      {...props}
    >
      {children}
    </PopoverPrimitive.Content>
  </PopoverPrimitive.Portal>
));
ComboboxContent.displayName = 'ComboboxContent';

function ComboboxInput({
  placeholder,
}: {
  placeholder?: string;
}) {
  const ctx = useComboboxContext();
  const t = useTranslations('common');
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (ctx.open) setTimeout(() => inputRef.current?.focus(), 0);
  }, [ctx.open]);

  return (
    <div className={'flex items-center gap-1.5 border-b border-border px-2'}>
      <Search size={14} className="text-muted-foreground shrink-0" />
      <input
        ref={inputRef}
        type="text"
        placeholder={placeholder ?? t('searchPlaceholder')}
        value={ctx.search}
        onChange={(e) => ctx.onSearchChange(e.target.value)}
        className="flex-1 bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none"
      />
      {ctx.search && (
        <button
          type="button"
          onClick={() => ctx.onSearchChange('')}
          className="p-0.5 rounded hover:bg-accent text-muted-foreground"
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
}

function ComboboxEmpty({ children, className }: { children: React.ReactNode; className?: string }) {
  const ctx = useComboboxContext();
  // filteredCount is null until ComboboxList mounts and reports; treat null as "not empty" to avoid flash
  if (ctx.filteredCount === null || ctx.filteredCount > 0) return null;
  return <div className={cn('py-6 text-center text-sm text-muted-foreground', className)}>{children}</div>;
}

function ComboboxList<T extends ComboboxItemType>({
  children,
  className,
  pageSize,
}: {
  children: (item: T) => React.ReactNode;
  className?: string;
  pageSize?: number;
}) {
  const ctx = useComboboxContext<T>();
  const [visibleCount, setVisibleCount] = React.useState(pageSize ?? Infinity);
  const sentinelRef = React.useRef<HTMLDivElement>(null);
  const shouldPaginate = !!pageSize && !ctx.search;

  const filtered = React.useMemo(() => {
    if (!ctx.search) return ctx.items;
    const q = ctx.search.toLowerCase();
    const qCode = q.replace(/^\+/, '');
    return ctx.items.filter((item) => {
      const searchable = [
        item.label,
        item.value,
        ...Object.values(item).filter((v): v is string => typeof v === 'string'),
      ];
      return searchable.some((s) => {
        const low = s.toLowerCase();
        return low.includes(q) || low.includes(qCode);
      });
    });
  }, [ctx.items, ctx.search]);

  // Report filtered count up to the main context so ComboboxEmpty can read it
  React.useEffect(() => {
    ctx.setFilteredCount(filtered.length);
  }, [filtered.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset visible count when search changes
  const [prevSearch, setPrevSearch] = React.useState(ctx.search);
  if (ctx.search !== prevSearch) {
    setPrevSearch(ctx.search);
    setVisibleCount(pageSize ?? Infinity);
  }

  React.useEffect(() => {
    if (!shouldPaginate || visibleCount >= filtered.length) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + (pageSize ?? 10), filtered.length));
        }
      },
      { threshold: 0.1 },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [shouldPaginate, visibleCount, filtered.length, pageSize]);

  const displayed = shouldPaginate ? filtered.slice(0, visibleCount) : filtered;

  if (displayed.length === 0) return null;

  return (
    <div className={cn('max-h-[260px] overflow-y-auto p-1', className)}>
      {displayed.map((item) => children(item))}
      {shouldPaginate && visibleCount < filtered.length && <div ref={sentinelRef} className="h-2" />}
    </div>
  );
}

function ComboboxItem<T extends ComboboxItemType>({
  value,
  children,
  className,
  ...props
}: {
  value: T;
  children: React.ReactNode;
  className?: string;
}) {
  const ctx = useComboboxContext<T>();
  const isSelected = ctx.selected?.value === value.value;

  return (
    <button
      type="button"
      onClick={() => ctx.onSelect(value)}
      className={cn(
        'relative flex w-full cursor-default select-none items-start rounded-md py-1.5 pl-8 pr-2 text-sm text-foreground outline-none transition-colors text-left',
        'hover:bg-accent hover:text-accent-foreground',
        isSelected && 'bg-accent text-accent-foreground',
        className,
      )}
      {...props}
    >
      <span className="absolute left-2 flex h-5 w-3.5 items-center justify-center">
        {isSelected && <Check size={14} />}
      </span>
      {children}
    </button>
  );
}

export {
  Combobox,
  ComboboxTrigger,
  ComboboxValue,
  ComboboxContent,
  ComboboxInput,
  ComboboxEmpty,
  ComboboxList,
  ComboboxItem,
};
export type { ComboboxItemType };
