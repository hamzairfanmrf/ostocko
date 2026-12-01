'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { usePathname, useRouter } from '@/i18n/routing';

export interface RouteSearchState {
  /** Immediate input value — updates on every keystroke (for inputs). */
  search: string;
  /** Committed value — syncs to `debouncedSearch` when the URL is written. */
  debouncedSearch: string;
  /** Update the input value now and write the `?search=` query param after a debounce. */
  setSearch: (value: string) => void;
  /** Clear the `?search=` query param immediately. */
  clearSearch: () => void;
}

/**
 * Binds a list's search term to the `?search=` query param on the current URL
 * so it survives refresh and back/forward navigation. The input value updates
 * instantly, but the URL is only replaced after `debounceDelay` of inactivity,
 * so typing does not spam `router.replace` and history.
 */
export function useRouteSearch(debounceDelay = 500): RouteSearchState {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsRef = useRef(searchParams);

  useEffect(() => {
    searchParamsRef.current = searchParams;
  }, [searchParams]);

  const urlSearch = searchParams.get('search') ?? '';

  const [search, setSearchValue] = useState(urlSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(urlSearch);

  // Keep local state in sync when the URL changes externally (navigation,
  // back/forward, or another component bound to the same query param).
  const [prevUrlSearch, setPrevUrlSearch] = useState(urlSearch);
  if (prevUrlSearch !== urlSearch) {
    setPrevUrlSearch(urlSearch);
    setSearchValue(urlSearch);
    setDebouncedSearch(urlSearch);
  }

  const writeUrl = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParamsRef.current.toString());
      if (value) params.set('search', value);
      else params.delete('search');
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname],
  );

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(
    (value: string) => {
      setDebouncedSearch(value);
      writeUrl(value);
    },
    [writeUrl],
  );

  const setSearch = useCallback(
    (value: string) => {
      setSearchValue(value);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => flush(value), debounceDelay);
    },
    [flush, debounceDelay],
  );

  const clearSearch = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    setSearchValue('');
    setDebouncedSearch('');
    writeUrl('');
  }, [writeUrl]);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  return { search, debouncedSearch, setSearch, clearSearch };
}
