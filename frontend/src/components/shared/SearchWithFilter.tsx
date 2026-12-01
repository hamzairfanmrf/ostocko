'use client';

import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { FilterControl } from './FilterPopover';

interface SearchWithFilterProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  filterOpen: boolean;
  onFilterOpenChange: (open: boolean) => void;
  activeCount?: number;
  filterContent: React.ReactNode;
  disabled?: boolean;
}

/**
 * Reusable search + filter combo.
 * Search icon on the left, filter trigger embedded on the right inside the same input border.
 * Use this wherever a list needs search + popover filters — single import, consistent look.
 *
 * Example:
 * <SearchWithFilter
 *   value={search}
 *   onChange={setSearch}
 *   placeholder="Search..."
 *   filterOpen={filters.open}
 *   onFilterOpenChange={(o)=> o ? filters.openPopover() : filters.closePopover()}
 *   activeCount={filters.activeCount}
 *   filterContent={<FilterPopover ...><DateRangeField .../></FilterPopover>}
 * />
 */
export function SearchWithFilter({
  value,
  onChange,
  placeholder,
  className = '',
  inputClassName,
  filterOpen,
  onFilterOpenChange,
  activeCount = 0,
  filterContent,
  disabled = false,
}: SearchWithFilterProps) {
  const t = useTranslations('common');

  return (
    <div className={cn('relative flex-1 max-w-sm', className)}>
      <Search
        size={16}
        className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground"
      />
      <input
        type="search"
        placeholder={placeholder ?? t('searchPlaceholder')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={cn(
          'w-full pl-9 pr-9 py-2 rounded-input bg-card border border-border focus:outline-none focus:ring-2 focus:ring-ring text-sm text-foreground placeholder:text-muted-foreground disabled:opacity-50',
          inputClassName,
        )}
      />
      <div className="absolute right-1 top-1/2 -translate-y-1/2">
        <FilterControl
          open={filterOpen}
          onOpenChange={onFilterOpenChange}
          activeCount={activeCount}
          className="h-7 w-7 rounded-md hover:bg-muted"
        >
          {filterContent}
        </FilterControl>
      </div>
    </div>
  );
}
