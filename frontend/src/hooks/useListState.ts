'use client';

import { useState, useCallback } from 'react';
import { useDebounce } from './useDebounce';

export interface ListState {
  page: number;
  pageSize: number;
  search: string;
  debouncedSearch: string;
  sortBy: string;
  order: 'asc' | 'desc';
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
  setSearch: (search: string) => void;
  setSortBy: (field: string) => void;
  toggleOrder: () => void;
  setOrder: (order: 'asc' | 'desc') => void;
  resetPage: () => void;
  resetAll: () => void;
}

export function useListState(
  defaultPageSize = 20,
  defaultSortBy = 'createdAt',
  defaultOrder: 'asc' | 'desc' = 'desc',
): ListState {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState(defaultSortBy);
  const [order, setOrder] = useState<'asc' | 'desc'>(defaultOrder);
  const debouncedSearch = useDebounce(search, 500);

  const handleSetPageSize = useCallback((size: number) => {
    setPageSize(size);
    setPage(1);
  }, []);

  const handleSetSearch = useCallback((value: string) => {
    setSearch(value);
    setPage(1);
  }, []);

  const toggleOrder = useCallback(() => {
    setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
  }, []);

  const resetPage = useCallback(() => setPage(1), []);

  const resetAll = useCallback(() => {
    setPage(1);
    setSearch('');
    setSortBy(defaultSortBy);
    setOrder(defaultOrder);
  }, [defaultSortBy, defaultOrder]);

  return {
    page,
    pageSize,
    search,
    debouncedSearch,
    sortBy,
    order,
    setPage,
    setPageSize: handleSetPageSize,
    setSearch: handleSetSearch,
    setSortBy,
    toggleOrder,
    setOrder,
    resetPage,
    resetAll,
  };
}
