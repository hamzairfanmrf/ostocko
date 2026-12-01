'use client';

import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getExpandedRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
} from '@tanstack/react-table';
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronUp, ChevronDown, ChevronsUpDown, ChevronRight, MoreHorizontal, SearchX, FileText } from 'lucide-react';
import { LoadingSkeleton } from './LoadingSkeleton';
import { EmptyState } from './EmptyState';
import { useTranslations } from 'next-intl';
import { useContextMenu, ContextMenuContent } from './ContextMenu';
import type { ContextMenuItem } from './ContextMenu';
import { FilterControl } from './FilterPopover';

interface DataTableProps<TData> {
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
  meta?: import('@tanstack/react-table').TableMeta<TData> & {
    getRowActions?: (row: TData) => ContextMenuItem[];
  };
  enableFiltering?: boolean;
  columnFilters?: ColumnFiltersState;
  onColumnFiltersChange?: (filters: ColumnFiltersState) => void;
  /** On mobile, render rows as stacked cards instead of a wide scrollable table */
  mobileView?: 'cards' | 'scroll';
  /**
   * Column IDs to display in the mobile card view.
   * First entry is the primary field (rendered larger), rest are secondary.
   * Defaults to first 4 visible columns when not provided.
   */
  mobileColumns?: string[];
  /** True when a search/filter is active. When set and rows are empty, a
   * "no results" state is shown instead of the regular empty state. */
  hasActiveFilters?: boolean;
  /** Clears the active search/filters (used by the default "clear" action). */
  onClearFilters?: () => void;
  /** Custom "no results" content for the filtered-empty state. */
  filteredEmptyState?: React.ReactNode;
  /** Filter panel content (e.g. `<FilterPopover>`). When provided, a filter
   * icon appears in the table header that opens the panel from the right. */
  filterPanel?: React.ReactNode;
  /** Controlled open state for the filter panel. */
  filterOpen?: boolean;
  /** Called when the filter panel should open/close (incl. close on blur). */
  onFilterOpenChange?: (open: boolean) => void;
  /** Number of active filters, shown as a badge on the filter icon. */
  filterActiveCount?: number;
  /** Breakpoint below which the card view is shown (default: 'md'). */
  mobileBreakpoint?: 'sm' | 'md' | 'lg' | 'xl';
  /** When true, table fills available height and scrolls internally */
  fillHeight?: boolean;
  className?: string;
}

const RowActionsContext = React.createContext<{
  registerActions: (actions: ContextMenuItem[]) => void;
}>({
  registerActions: () => {},
});

function DataTableRow<TData>({
  row,
  onRowClick,
  renderSubComponent,
  getRowActions,
  meta,
}: {
  row: import('@tanstack/react-table').Row<unknown>;
  onRowClick?: (row: TData) => void;
  renderSubComponent?: (row: TData) => React.ReactNode;
  getRowActions?: (row: TData) => ContextMenuItem[];
  meta?: import('@tanstack/react-table').TableMeta<TData> & {
    getRowActions?: (row: TData) => ContextMenuItem[];
  };
}) {
  const [cellActions, setCellActions] = useState<ContextMenuItem[]>([]);
  const { position: rightClickPos, close: closeRightClick, triggerProps } = useContextMenu();

  const registerActions = React.useCallback((actions: ContextMenuItem[]) => {
    setCellActions(actions);
  }, []);

  const propActions = getRowActions?.(row.original as TData) ?? meta?.getRowActions?.(row.original as TData);
  const actions = propActions ?? cellActions;

  return (
    <RowActionsContext.Provider value={{ registerActions }}>
      <tr
        {...(actions && actions.length > 0 ? triggerProps : {})}
        className={`border-b last:border-0 transition-colors border-border hover:bg-accent ${
          onRowClick || renderSubComponent ? 'cursor-pointer' : 'cursor-default'
        }`}
        onClick={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest('button, a, input, select, textarea, [role="button"]')) {
            return;
          }
          if (renderSubComponent && row.getCanExpand()) {
            row.toggleExpanded();
          }
          onRowClick?.(row.original as TData);
        }}
      >
        {renderSubComponent && (
          <td className="px-2 py-3 w-8 text-muted-foreground">
            <ChevronRight
              size={14}
              className={`transition-transform duration-200 ${
                row.getIsExpanded() ? 'rotate-90' : ''
              }`}
            />
          </td>
        )}
        {row.getVisibleCells().map((cell) => (
          <td
            key={cell.id}
            className="px-3 py-2.5 sm:px-4 sm:py-3 text-sm text-foreground"
          >
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </td>
        ))}
      </tr>
      {renderSubComponent && row.getIsExpanded() && (
        <tr>
          <td
            colSpan={row.getVisibleCells().length + (Boolean(renderSubComponent) ? 1 : 0)}
            className="p-0 border-b border-border"
          >
            <div className="px-4 py-4">
              {renderSubComponent(row.original as TData)}
            </div>
          </td>
        </tr>
      )}
      {rightClickPos && actions && actions.length > 0 && (
        <ContextMenuContent
          items={actions}
          position={rightClickPos}
          onClose={closeRightClick}
        />
      )}
    </RowActionsContext.Provider>
  );
}

/** Lightweight â‹¯ button for mobile card view rows (no RowActionsContext needed). */
function MobileActionMenu({ actions }: { actions: ContextMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [menuStyles, setMenuStyles] = useState<React.CSSProperties>({});

  useEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    setMenuStyles({
      position: 'fixed',
      top: rect.bottom + 4,
      right: Math.max(window.innerWidth - rect.right, 16),
      width: 'max-content',
      zIndex: 9999,
    });
  }, [open]);

  if (!actions || actions.length === 0) return null;

  return (
    <>
      <button
        ref={buttonRef}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="flex-shrink-0 p-1.5 rounded-md transition-colors text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <MoreHorizontal size={16} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[9998]" onClick={() => setOpen(false)} />
          {typeof window !== 'undefined' &&
            createPortal(
              <div style={menuStyles} className="w-max bg-card border border-border rounded-card shadow-lg py-1" onClick={(e) => e.stopPropagation()}>
                {actions.map((action, i) => (
                  <button
                    key={i}
                    className={`w-full text-left px-3.5 py-2 text-sm whitespace-nowrap transition-colors ${action.destructive ? 'text-destructive hover:bg-destructive/10' : 'text-foreground hover:bg-muted/50'}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      action.onClick();
                      setOpen(false);
                    }}
                  >
                    {action.label}
                  </button>
                ))}
              </div>,
              document.body,
            )}
        </>
      )}
    </>
  );
}

export function DataTable<TData>({
  columns,
  data,
  isLoading = false,
  emptyState,
  onRowClick,
  getRowActions,
  stickyHeader = true,
  renderSubComponent,
  getRowCanExpand,
  manualPagination = false,
  pageCount,
  manualSorting = false,
  onSortingChange: externalOnSortingChange,
  sorting: externalSorting,
  meta,
  enableFiltering = false,
  columnFilters: externalColumnFilters,
  onColumnFiltersChange: externalOnColumnFiltersChange,
  mobileView = 'cards',
  mobileColumns,
  hasActiveFilters = false,
  onClearFilters,
  filteredEmptyState,
  filterPanel,
  filterOpen = false,
  onFilterOpenChange,
  filterActiveCount = 0,
  mobileBreakpoint = 'md',
  fillHeight = false,
  className,
}: DataTableProps<TData>) {
  const t = useTranslations('empty');
  const [internalSorting, setInternalSorting] = useState<SortingState>([]);
  const [internalColumnFilters, setInternalColumnFilters] = useState<ColumnFiltersState>([]);

  const sorting = React.useMemo(() => (manualSorting ? (externalSorting ?? []) : internalSorting), [manualSorting, externalSorting, internalSorting]);

  const handleSortingChange = React.useCallback((updater: SortingState | ((old: SortingState) => SortingState)) => {
    const next = typeof updater === 'function' ? (updater as (old: SortingState) => SortingState)(sorting) : updater;
    if (manualSorting) {
      externalOnSortingChange?.(next);
    } else {
      setInternalSorting(next);
    }
  }, [sorting, manualSorting, externalOnSortingChange]);

  const columnFilters = React.useMemo(() => (enableFiltering ? (externalColumnFilters ?? internalColumnFilters) : []), [enableFiltering, externalColumnFilters, internalColumnFilters]);

  const handleColumnFiltersChange = React.useCallback((updater: ColumnFiltersState | ((old: ColumnFiltersState) => ColumnFiltersState)) => {
    const next = typeof updater === 'function' ? (updater as (old: ColumnFiltersState) => ColumnFiltersState)(columnFilters) : updater;
    if (enableFiltering) {
      if (externalOnColumnFiltersChange) externalOnColumnFiltersChange(next);
      else setInternalColumnFilters(next);
    } else {
      setInternalColumnFilters(next);
    }
  }, [columnFilters, enableFiltering, externalOnColumnFiltersChange]);

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns: columns as ColumnDef<unknown, unknown>[],
    state: { 
      sorting,
      ...(enableFiltering ? { columnFilters } : {}),
    },
    onSortingChange: handleSortingChange as (updaterOrValue: unknown) => void,
    ...(enableFiltering ? { 
      onColumnFiltersChange: handleColumnFiltersChange as (updaterOrValue: unknown) => void,
      getFilteredRowModel: getFilteredRowModel(),
    } : {}),
    ...(renderSubComponent ? {
      getRowCanExpand: (row) => getRowCanExpand?.(row.original as TData) ?? true,
      getExpandedRowModel: getExpandedRowModel(),
    } : {}),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: manualSorting ? undefined : getSortedRowModel(),
    manualSorting,
    manualPagination,
    pageCount,
    meta,
  });

  // Resolve which column IDs to show in mobile card view
  const allHeaderGroups = table.getHeaderGroups();
  const allHeaders = allHeaderGroups[0]?.headers ?? [];
  const visibleHeaderIds = allHeaders
    .filter((h) => !h.isPlaceholder && h.column.id !== 'actions')
    .map((h) => h.column.id);
  const cardColumnIds = mobileColumns ?? visibleHeaderIds.slice(0, 4);
  const [primaryColId, ...secondaryColIds] = cardColumnIds;

  const getHeaderLabel = (colId: string): React.ReactNode => {
    const header = allHeaders.find((h) => h.column.id === colId);
    if (!header || header.isPlaceholder) return colId;
    return flexRender(header.column.columnDef.header, header.getContext());
  };

  const rows = table.getRowModel().rows;
  const hasCards = mobileView === 'cards';

  const emptyNode = hasActiveFilters
    ? (filteredEmptyState ?? (
        <EmptyState
          icon={SearchX}
          title={t('noResultsTitle')}
          description={t('noResultsDesc')}
          cta={
            onClearFilters
              ? { label: t('clearFilters'), onClick: onClearFilters }
              : undefined
          }
          compact
        />
      ))
    : (emptyState ?? (
        <EmptyState
          icon={FileText}
          title={t('noDataTitle')}
          description={t('noRecordsFound')}
          compact
        />
      ));

  const hiddenClass = mobileBreakpoint === 'lg' ? 'lg:hidden' : mobileBreakpoint === 'sm' ? 'sm:hidden' : mobileBreakpoint === 'xl' ? 'xl:hidden' : 'md:hidden';
  const blockClass = mobileBreakpoint === 'lg' ? 'lg:block' : mobileBreakpoint === 'sm' ? 'sm:block' : mobileBreakpoint === 'xl' ? 'xl:block' : 'md:block';

  return (
    <div className={`bg-card rounded-card overflow-hidden border border-border ${fillHeight ? 'flex flex-col flex-1 min-h-0' : ''} ${className ?? ''}`}>
      {/* â”€â”€ CARD TOP TOOLBAR (Mobile Only) â”€â”€ */}
      {filterPanel && onFilterOpenChange && hasCards && (
        <div className={`${hiddenClass} flex items-center justify-end px-3.5 py-2 border-b border-border bg-muted/50`}>
          <FilterControl
            open={filterOpen}
            onOpenChange={onFilterOpenChange}
            activeCount={filterActiveCount}
          >
            {filterPanel}
          </FilterControl>
        </div>
      )}

      {/* â”€â”€ MOBILE CARD VIEW â”€â”€ */}
      {hasCards && (
        <div className={`${hiddenClass} divide-y divide-border ${fillHeight ? 'flex-1 overflow-y-auto min-h-0 overscroll-contain scrollbar-thin' : ''}`}>
          {isLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="p-3.5 space-y-2">
                <LoadingSkeleton className="h-4 w-2/3" />
                <LoadingSkeleton className="h-3 w-1/2" />
                <LoadingSkeleton className="h-3 w-3/4" />
              </div>
            ))
          ) : rows.length === 0 ? (
            <div className="w-full">
              {emptyNode}
            </div>
          ) : (
            rows.map((row) => {
              const propActions =
                getRowActions?.(row.original as TData) ??
                meta?.getRowActions?.(row.original as TData);
              const cellMap = Object.fromEntries(
                row.getVisibleCells().map((c) => [c.column.id, c]),
              );
              const primaryCell = primaryColId ? cellMap[primaryColId] : undefined;

              return (
                <div
                  key={row.id}
                  className={`relative p-4 transition-colors hover:bg-accent ${
                    onRowClick ? 'cursor-pointer' : 'cursor-default'
                  }`}
                  onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest('button, a, input, select, textarea, [role="button"]')) return;
                    onRowClick?.(row.original as TData);
                  }}
                >
                  {/* Primary field + actions button row */}
                  <div className="flex items-start justify-between gap-3 mb-2.5">
                    <div className="min-w-0 font-semibold text-[15px] text-foreground leading-snug line-clamp-2">
                      {primaryCell
                        ? flexRender(primaryCell.column.columnDef.cell, primaryCell.getContext())
                        : null}
                    </div>
                    {propActions && propActions.length > 0 && (
                      <MobileActionMenu actions={propActions} />
                    )}
                  </div>

                  {/* Secondary fields as stacked label: value rows */}
                  <div className="mt-3 divide-y divide-border/60">
                    {secondaryColIds.map((colId) => {
                      const cell = cellMap[colId];
                      if (!cell) return null;
                      return (
                        <div
                          key={colId}
                          className="flex items-baseline justify-between gap-3 py-2"
                        >
                          <dt className="text-xs font-medium text-muted-foreground shrink-0 max-w-[45%] truncate">
                            {getHeaderLabel(colId)}
                          </dt>
                          <dd className="text-sm text-foreground text-right min-w-0 break-words">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </dd>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* â”€â”€ TABLE VIEW â”€â”€ */}
      <div className={`relative ${hasCards ? `hidden ${blockClass}` : 'block'} ${fillHeight ? 'flex-1 overflow-auto flex flex-col min-h-0' : ''}`}>
        {filterPanel && onFilterOpenChange && (
          <div className="absolute right-0 top-0 h-[37px] sm:h-[41px] px-3 z-20 flex items-center justify-center bg-muted border-b border-b-border-strong">
            <FilterControl
              open={filterOpen}
              onOpenChange={onFilterOpenChange}
              activeCount={filterActiveCount}
              className="h-6 w-6 bg-transparent border-none shadow-none rounded hover:bg-transparent text-muted-foreground hover:text-foreground p-0"
            >
              {filterPanel}
            </FilterControl>
          </div>
        )}
        <div className={`${fillHeight ? 'overflow-auto' : 'overflow-x-auto'} scrollbar-thin`}>
          <table className="table-enterprise w-full min-w-[720px]">
          <thead
            style={
              stickyHeader
                ? { position: 'sticky', top: 0, zIndex: 10 }
                : undefined
            }
          >
            {table.getHeaderGroups().map((headerGroup) => (
              <tr
                key={headerGroup.id}
                className="bg-muted border-b border-b-border-strong"
              >
                {renderSubComponent && (
                  <th className="px-2 py-2.5 sm:py-3 w-8" />
                )}
                {headerGroup.headers.map((header, index) => {
                  const isLast = index === headerGroup.headers.length - 1;
                  const hasFilter = isLast && Boolean(filterPanel && onFilterOpenChange);

                  return (
                    <th
                      key={header.id}
                      className={`relative text-left px-3 py-2.5 sm:px-4 sm:py-3 whitespace-nowrap text-xs font-medium text-muted-foreground uppercase tracking-wide select-none ${header.column.getCanSort() ? 'cursor-pointer' : 'cursor-default'} ${hasFilter ? 'pr-8 sm:pr-10' : ''}`}
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      <div className="flex items-center gap-1.5">
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getCanSort() && (
                          <span className="text-border-strong">
                            {header.column.getIsSorted() === 'asc' ? (
                              <ChevronUp size={12} className="text-primary" />
                            ) : header.column.getIsSorted() === 'desc' ? (
                              <ChevronDown size={12} className="text-primary" />
                            ) : (
                              <ChevronsUpDown size={12} />
                            )}
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr
                  key={i}
                  className="border-b border-b-border"
                >
                  {renderSubComponent && <td className="px-2 py-2.5 sm:py-3 w-8" />}
                  {columns.map((_, j) => (
                    <td key={j} className="px-3 py-2.5 sm:px-4 sm:py-3">
                      <LoadingSkeleton className="h-4 w-full max-w-[120px]" />
                    </td>
                  ))}
                </tr>
              ))
            ) : table.getRowModel().rows.length === 0 ? (
              <tr>
                <td
                  colSpan={
                    columns.length +
                    (Boolean(renderSubComponent) ? 1 : 0)
                  }
                  className="w-full"
                >
                  {emptyNode}
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <DataTableRow
                  key={row.id}
                  row={row}
                  onRowClick={onRowClick}
                  renderSubComponent={renderSubComponent}
                  getRowActions={getRowActions}
                  meta={meta}
                />
              ))
            )}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}

export function ActionMenuCell({ actions }: { actions: ContextMenuItem[] }) {
  const { registerActions } = React.useContext(RowActionsContext);

  useEffect(() => {
    registerActions(actions);
  }, [actions, registerActions]);

  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [menuStyles, setMenuStyles] = useState<React.CSSProperties>({});
  const { position: rightClickPos, close: closeRightClick, triggerProps } = useContextMenu();

  useEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    setMenuStyles({
      position: 'fixed',
      top: rect.bottom + 4,
      right: Math.max(window.innerWidth - rect.right, 16),
      zIndex: 9999,
    });
  }, [open]);

  if (!actions || actions.length === 0) return null;

  return (
    <>
      <span {...triggerProps} style={{ display: 'contents' }}>
        <button
          ref={buttonRef}
          onClick={(e) => {
            e.stopPropagation();
            setOpen((v) => !v);
          }}
          className="p-1.5 rounded-md transition-colors text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <MoreHorizontal size={16} />
        </button>
      </span>
      {open && (
        <>
          <div className="fixed inset-0 z-[9998]" onClick={() => setOpen(false)} />
          {typeof window !== 'undefined' &&
            createPortal(
              <div style={menuStyles} className="min-w-[160px] bg-card border border-border rounded-card shadow-lg py-1" onClick={(e) => e.stopPropagation()}>
                {actions.map((action, i) => (
                  <button
                    key={i}
                    className={`w-full text-left px-3.5 py-2 text-sm whitespace-nowrap transition-colors ${action.destructive ? 'text-destructive hover:bg-destructive/10' : 'text-foreground hover:bg-muted/50'}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      action.onClick();
                      setOpen(false);
                    }}
                  >
                    {action.label}
                  </button>
                ))}
              </div>,
              document.body,
            )}
        </>
      )}
      {rightClickPos && <ContextMenuContent items={actions} position={rightClickPos} onClose={closeRightClick} />}
    </>
  );
}
