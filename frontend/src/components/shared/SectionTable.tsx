'use client';

import React, { useState, useMemo } from 'react';
import { DataTable } from './DataTable';
import { SearchInput } from './SearchInput';
import { Card } from './Card';
import type { ColumnDef, SortingState, ColumnFiltersState } from '@tanstack/react-table';
import type { ContextMenuItem } from './ContextMenu';

interface SectionTableProps<TData> {
  // ── Header ──────────────────────────────────────────────────────────────────
  /** Section title, e.g. "Line Items" */
  title: string;
  /** Count shown in muted parentheses next to the title */
  count?: number;
  /** Optional short description shown inline after an em-dash */
  subtitle?: string;
  /**
   * When true, wraps the section in a Card (background, shadow, rounded corners).
   * Use for detail pages. Leave false (default) for flat inline sections like RFQ review.
   */
  card?: boolean;
  /**
   * Custom content rendered to the right of the title.
   * When provided, the built-in search input is suppressed.
   */
  headerAction?: React.ReactNode;
  /**
   * Content rendered below the table (e.g. Pagination, grand-total row).
   */
  footer?: React.ReactNode;

  // ── Built-in client-side search (only when headerAction is absent) ──────────
  /** Show a built-in search input that filters rows client-side */
  searchable?: boolean;
  /** Placeholder text for the built-in search input */
  searchPlaceholder?: string;
  /** Keys of TData to search. Defaults to all string keys when omitted. */
  searchKeys?: (keyof TData)[];

  // ── DataTable props (passed straight through) ────────────────────────────────
  columns: ColumnDef<TData>[];
  data: TData[];
  isLoading?: boolean;
  emptyState?: React.ReactNode;
  onRowClick?: (row: TData) => void;
  getRowActions?: (row: TData) => ContextMenuItem[];
  stickyHeader?: boolean;
  renderSubComponent?: (row: TData) => React.ReactNode;
  getRowCanExpand?: (row: TData) => boolean;
  manualPagination?: boolean;
  pageCount?: number;
  manualSorting?: boolean;
  onSortingChange?: (sorting: SortingState) => void;
  sorting?: SortingState;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meta?: import('@tanstack/react-table').TableMeta<TData> & { [key: string]: any };
  enableFiltering?: boolean;
  columnFilters?: ColumnFiltersState;
  onColumnFiltersChange?: (filters: ColumnFiltersState) => void;
  mobileView?: 'cards' | 'scroll';
  mobileColumns?: string[];
  /** True when an external search/filter is active. Shows "no results" state. */
  hasActiveFilters?: boolean;
  /** Called when the user clicks "clear" in the no-results state. */
  onClearFilters?: () => void;
  filteredEmptyState?: React.ReactNode;
  filterPanel?: React.ReactNode;
  filterOpen?: boolean;
  onFilterOpenChange?: (open: boolean) => void;
  filterActiveCount?: number;

  className?: string;
}

export function SectionTable<TData>({
  // header
  title,
  count,
  subtitle,
  headerAction,
  footer,
  // built-in search
  searchable = false,
  searchPlaceholder = 'Search...',
  searchKeys,
  // DataTable
  columns,
  data,
  isLoading,
  emptyState,
  onRowClick,
  getRowActions,
  stickyHeader,
  renderSubComponent,
  getRowCanExpand,
  manualPagination,
  pageCount,
  manualSorting,
  onSortingChange,
  sorting,
  meta,
  enableFiltering,
  columnFilters,
  onColumnFiltersChange,
  mobileView,
  mobileColumns,
  hasActiveFilters,
  onClearFilters,
  filteredEmptyState,
  filterPanel,
  filterOpen,
  onFilterOpenChange,
  filterActiveCount,
  card = false,
  className,
}: SectionTableProps<TData>) {
  const [query, setQuery] = useState('');

  // Client-side filtering — only active when using built-in search
  const filtered = useMemo(() => {
    if (headerAction || !query.trim()) return data;
    const q = query.toLowerCase();
    return data.filter((row) => {
      const keys = searchKeys ?? (Object.keys(row as object) as (keyof TData)[]);
      return keys.some((k) => {
        const val = row[k];
        return typeof val === 'string' && val.toLowerCase().includes(q);
      });
    });
  }, [data, query, searchKeys, headerAction]);

  const displayCount = count ?? data.length;
  const isQueryActive = !headerAction && !!query;

  const header = (
    <div className={`flex items-center justify-between gap-3 flex-wrap ${
      card ? 'px-4 py-2 sm:px-6 sm:py-2.5' : 'mb-3'
    }`}>
      <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
        <h3 className="text-base font-semibold text-foreground whitespace-nowrap">
          {title}
          {displayCount !== undefined && (
            <span className="ml-1.5 text-muted-foreground font-normal">
              ({displayCount})
            </span>
          )}
        </h3>
        {subtitle && (
          <span className="text-sm text-muted-foreground">
            &mdash; {subtitle}
          </span>
        )}
      </div>

      {/* Right side: custom action OR built-in search */}
      {headerAction ? (
        <div className="shrink-0">{headerAction}</div>
      ) : searchable && data.length > 0 ? (
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder={searchPlaceholder}
          className="max-w-[200px] flex-none"
        />
      ) : null}
    </div>
  );

  // Card mode: wrapper px gives the card gutter; flush th+td first/last so content aligns with header.
  // Flat mode: no wrapper padding, just flush td first/last to align with section title.
  const tableWrapClass = card
    ? 'px-4 sm:px-6 [&_tbody_td:first-child]:pl-0 [&_tbody_td:last-child]:pr-0'
    : '[&_tbody_td:first-child]:pl-0 [&_tbody_td:last-child]:pr-0';



  const table = (
    <div className={tableWrapClass}>
      <DataTable
        columns={columns}
        data={filtered}
        isLoading={isLoading}
        emptyState={emptyState}
        onRowClick={onRowClick}
        getRowActions={getRowActions}
        stickyHeader={stickyHeader}
        renderSubComponent={renderSubComponent}
        getRowCanExpand={getRowCanExpand}
        manualPagination={manualPagination}
        pageCount={pageCount}
        manualSorting={manualSorting}
        onSortingChange={onSortingChange}
        sorting={sorting}
        meta={meta}
        enableFiltering={enableFiltering}
        columnFilters={columnFilters}
        onColumnFiltersChange={onColumnFiltersChange}
        mobileView={mobileView}
        mobileColumns={mobileColumns}
        hasActiveFilters={hasActiveFilters ?? isQueryActive}
        onClearFilters={onClearFilters ?? (() => setQuery(''))}
        filteredEmptyState={filteredEmptyState}
        filterPanel={filterPanel}
        filterOpen={filterOpen}
        onFilterOpenChange={onFilterOpenChange}
        filterActiveCount={filterActiveCount}
      />
    </div>
  );

  if (card) {
    return (
      <Card className={className}>
        {header}
        {table}
        {footer && <div>{footer}</div>}
      </Card>
    );
  }

  return (
    <div className={className}>
      {header}
      {table}
      {footer && <div>{footer}</div>}
    </div>
  );
}
