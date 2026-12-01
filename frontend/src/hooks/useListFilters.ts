'use client';

import { useCallback, useState } from 'react';

/** Simple string-keyed filter bag — keys map 1:1 to list query params. */
export type ListFilters = Record<string, string | undefined>;

export interface ListFiltersState {
  /** Applied filters (committed and sent to the API). */
  filters: ListFilters;
  /** Staged draft shown inside the popover while it is open. */
  draft: ListFilters;
  open: boolean;
  activeCount: number;
  hasActiveFilters: boolean;
  openPopover: () => void;
  closePopover: () => void;
  setDraftField: (key: string, value: string | undefined) => void;
  setDraft: (filters: ListFilters) => void;
  apply: (onApply?: () => void) => void;
  reset: (onReset?: () => void) => void;
  setFilter: (key: string, value: string | undefined) => void;
  clearFilters: () => void;
}

function cleanFilters(filters: ListFilters): ListFilters {
  const cleaned: ListFilters = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') cleaned[key] = value;
  }
  return cleaned;
}

/**
 * Manages the filter state for a server-side list — an applied bag, a staged
 * draft for the FilterPopover (Draft + Apply + Reset semantics), and a running
 * active-filter count used to badge the trigger button.
 */
export function useListFilters(initial: ListFilters = {}): ListFiltersState {
  const [filters, setFilters] = useState<ListFilters>(initial);
  const [draft, setDraftState] = useState<ListFilters>(initial);
  const [open, setOpen] = useState(false);

  const openPopover = useCallback(() => {
    setDraftState(filters);
    setOpen(true);
  }, [filters]);

  const closePopover = useCallback(() => setOpen(false), []);

  const setDraftField = useCallback((key: string, value: string | undefined) => {
    setDraftState((prev) => {
      const next = { ...prev };
      if (!value) delete next[key];
      else next[key] = value;
      return next;
    });
  }, []);

  const setDraft = useCallback((next: ListFilters) => {
    setDraftState(cleanFilters(next));
  }, []);

  const apply = useCallback(
    (onApply?: () => void) => {
      setFilters(cleanFilters(draft));
      setOpen(false);
      onApply?.();
    },
    [draft],
  );

  const reset = useCallback((onReset?: () => void) => {
    setFilters({});
    setDraftState({});
    setOpen(false);
    onReset?.();
  }, []);

  const setFilter = useCallback((key: string, value: string | undefined) => {
    setFilters((prev) => {
      const next = { ...prev };
      if (!value) delete next[key];
      else next[key] = value;
      return next;
    });
  }, []);

  const clearFilters = useCallback(() => {
    setFilters({});
    setDraftState({});
  }, []);

  const activeCount = Object.values(filters).filter(Boolean).length;

  return {
    filters,
    draft,
    open,
    activeCount,
    hasActiveFilters: activeCount > 0,
    openPopover,
    closePopover,
    setDraftField,
    setDraft,
    apply,
    reset,
    setFilter,
    clearFilters,
  };
}