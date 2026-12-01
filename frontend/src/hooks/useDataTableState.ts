'use client';

import { useState } from 'react';
import type { SortingState, ColumnFiltersState } from '@tanstack/react-table';

export function useDataTableState(opts: {
  manualSorting?: boolean;
  sorting?: SortingState;
  onSortingChange?: (s: SortingState) => void;
  columnFilters?: ColumnFiltersState;
  onColumnFiltersChange?: (f: ColumnFiltersState) => void;
}) {
  const [internalSorting, setInternalSorting] = useState<SortingState>([]);
  const [internalFilters, setInternalFilters] = useState<ColumnFiltersState>([]);

  const sorting = opts.manualSorting ? (opts.sorting ?? []) : internalSorting;
  const setSorting = opts.manualSorting ? (opts.onSortingChange ?? (() => {})) : setInternalSorting;

  const columnFilters = opts.columnFilters ?? internalFilters;
  const setColumnFilters = opts.onColumnFiltersChange ?? setInternalFilters;

  return { sorting, setSorting, columnFilters, setColumnFilters };
}
