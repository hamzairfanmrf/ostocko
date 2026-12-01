'use client';

import { useState, useRef, useEffect, useCallback, useReducer } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/routing';
import { useNotifications, useUnreadCount, useMarkNotificationRead, useMarkAllNotificationsRead, useNotificationStream } from '@/hooks/useNotifications';
import { ROUTES } from '@/constants/routes';
import { getNotificationRoute } from '@/lib/notificationLinks';
import { NotificationItemRow } from '@/components/shared/NotificationItemRow';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/utils';
import type { NotificationItem } from '@/hooks/useNotifications';

interface State {
  allItems: NotificationItem[];
  page: number;
  dataKey: string;
}

type Action =
  | { type: 'RECEIVED'; items: NotificationItem[]; page: number; key: string }
  | { type: 'LOAD_MORE' }
  | { type: 'MARK_ALL_READ' }
  | { type: 'MARK_READ'; id: string };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'RECEIVED': {
      if (action.key === state.dataKey) return state;
      if (action.page === 1) {
        // If we already have more items than page 1 (pagination), merge updates instead of replacing+dropping tail
        if (state.allItems.length > action.items.length) {
          const incomingById = new Map(action.items.map((i) => [i.id, i]));
          const merged = state.allItems.map((existing) => incomingById.get(existing.id) ?? existing);
          // include any new ids that weren't in existing (e.g. new notifications)
          for (const item of action.items) {
            if (!state.allItems.some((e) => e.id === item.id)) merged.unshift(item);
          }
          return { ...state, allItems: merged, dataKey: action.key };
        }
        return { ...state, allItems: action.items, dataKey: action.key };
      }
      // page > 1: merge by id to avoid dup on refetch after bulk-read
      const merged = [...state.allItems];
      for (const item of action.items) {
        const idx = merged.findIndex((m) => m.id === item.id);
        if (idx >= 0) merged[idx] = item;
        else merged.push(item);
      }
      return { ...state, allItems: merged, dataKey: action.key };
    }
    case 'LOAD_MORE':
      return { ...state, page: state.page + 1 };
    case 'MARK_ALL_READ':
      return { ...state, allItems: state.allItems.map((n) => (n.isRead ? n : { ...n, isRead: true, readAt: new Date().toISOString() })) };
    case 'MARK_READ':
      return { ...state, allItems: state.allItems.map((n) => (n.id === action.id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n)) };
  }
}

export function NotificationDropdown() {
  const t = useTranslations('notifications');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const isMobile = useMediaQuery('(max-width: 640px)');

  const [state, dispatch] = useReducer(reducer, { allItems: [], page: 1, dataKey: '' });
  const listRef = useRef<HTMLDivElement>(null);
  const limit = isMobile ? 10 : 5;
  const { data, isFetching } = useNotifications({ page: state.page, limit });
  const { data: unreadCount = 0 } = useUnreadCount();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  useNotificationStream();

  const hasMore = data?.meta ? state.page < data.meta.totalPages : false;

  useEffect(() => {
    if (data?.data) {
      const key = `${state.page}-${data.data.map((n) => `${n.id}:${n.isRead ? 1 : 0}`).join('|')}`;
      dispatch({ type: 'RECEIVED', items: data.data, page: state.page, key });
    }
  }, [data, state.page]);

  useEffect(() => {
    if (state.page > 1 && listRef.current) {
      listRef.current.scrollTo({
        top: listRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [state.page, state.allItems.length]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLoadMore = useCallback(() => {
    if (!isFetching && hasMore) {
      dispatch({ type: 'LOAD_MORE' });
    }
  }, [isFetching, hasMore]);

  const handleMarkAllRead = useCallback(() => {
    dispatch({ type: 'MARK_ALL_READ' });
    markAllRead.mutate(undefined, {
      onError: () => {
        // revert on failure via refetch
      },
    });
  }, [markAllRead]);

  const handleNotificationClick = useCallback(
    (n: NotificationItem) => {
      if (!n.isRead) {
        dispatch({ type: 'MARK_READ', id: n.id });
        markRead.mutate(n.id);
      }
      const route = getNotificationRoute(n);
      router.push(route ?? ROUTES.NOTIFICATIONS);
      setOpen(false);
    },
    [markRead, router],
  );

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative w-9 h-9 flex items-center justify-center rounded-full transition-colors text-muted-foreground hover:text-foreground hover:bg-accent"
        aria-label={t('unreadAria', { count: unreadCount })}
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full flex items-center justify-center text-white bg-destructive text-[10px] font-bold">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className={cn(
            'z-[101] flex flex-col bg-popover text-popover-foreground',
            isMobile
              ? 'fixed top-[60px] left-0 right-0 h-[calc(100dvh-60px)] border-b border-border shadow-lg animate-slide-down'
              : 'absolute right-0 top-full mt-2 w-[360px] rounded-card border border-border shadow-lg max-h-[80vh]',
          )}
        >
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border flex-shrink-0">
            <span className="text-sm font-semibold">{t('title')}</span>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                disabled={markAllRead.isPending}
                className="flex items-center gap-1 text-xs text-primary font-medium hover:underline px-1 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {markAllRead.isPending ? (
                  <span className="w-3.5 h-3.5 border-2 border-primary border-t-transparent rounded-full animate-spin" aria-hidden />
                ) : (
                  <CheckCheck size={14} />
                )}
                {markAllRead.isPending ? t('loading') : t('markAllAsRead')}
              </button>
            )}
          </div>

          <div
            ref={listRef}
            className="flex-1 overflow-y-auto overscroll-contain"
          >
              {state.allItems.length === 0 && !isFetching ? (
                <div className="px-4 py-8 text-center text-muted-foreground text-sm">
                  {t('noNotifications')}
                </div>
              ) : (
                state.allItems.map((n) => (
                  <NotificationItemRow
                    key={n.id}
                    notification={n}
                    compact
                    flat
                    onClick={() => handleNotificationClick(n)}
                  />
                ))
              )}
              {isFetching && (
                <div className="px-4 py-3 text-center text-xs text-muted-foreground">
                  {t('loading')}
                </div>
              )}
            </div>

            {hasMore && (
              <div className="border-t border-border flex-shrink-0 pb-[env(safe-area-inset-bottom)]">
                <button
                  onClick={handleLoadMore}
                  disabled={isFetching}
                  className="flex items-center justify-center gap-2 w-full px-4 py-3 text-primary text-sm font-medium hover:bg-accent transition-colors disabled:opacity-50"
                >
                  {isFetching ? t('loading') : t('loadMore')}
                </button>
              </div>
            )}
          </div>
        )}
    </div>
  );
}