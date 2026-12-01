'use client';

import { useEffect } from 'react';
import { useListState, type ListState } from './useListState';
import { useRouteSearch } from './useRouteSearch';

export interface RouteListState extends ListState {
  /** Clear the `?search=` query param. */
  clearSearch: () => void;
}

/**
 * Combines `useListState` (pagination/sorting) with a search term that lives
 * in the `?search=` query param instead of local state. Page resets to 1
 * whenever the debounced search term changes.
 */
export function useRouteListState(
  defaultPageSize = 20,
  defaultSortBy = 'createdAt',
  defaultOrder: 'asc' | 'desc' = 'desc',
): RouteListState {
  const list = useListState(defaultPageSize, defaultSortBy, defaultOrder);
  const { search, debouncedSearch, setSearch, clearSearch } = useRouteSearch();

  useEffect(() => {
    list.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  return {
    ...list,
    search,
    debouncedSearch,
    setSearch,
    clearSearch,
  };
}