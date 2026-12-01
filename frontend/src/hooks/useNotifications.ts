import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, attemptRefresh } from '@/lib/api';
import { API_BASE_URL } from '@/config/api';
import { queryKeys } from '@/lib/query-keys';
import { buildListQueryParams } from '@/lib/listQueryParams';
import { toast } from '@/lib/toast';
import { logger } from '@/lib/logger';

export interface NotificationItem {
  id: string;
  type: string;
  channel: string;
  category?: string | null;
  title: string;
  message: string;
  data?: Record<string, unknown> | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

interface NotificationsMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface NotificationListFilters {
  page?: number;
  limit?: number;
  sortBy?: string;
  order?: 'asc' | 'desc';
  search?: string;
  type?: string;
  isRead?: boolean;
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}

export function useNotifications(filters: NotificationListFilters = {}) {
  const { page = 1, limit = 20, search, type, isRead } = filters;
  return useQuery({
    queryKey: queryKeys.notifications.list(filters as Record<string, unknown>),
    queryFn: async () => {
      const searchParams = buildListQueryParams({
        page,
        limit,
        sortBy: filters.sortBy,
        order: filters.order,
        search,
        type,
        isRead: isRead === undefined ? undefined : String(isRead),
        dateField: filters.dateField,
        dateFrom: filters.dateFrom,
        dateTo: filters.dateTo,
      });

      const response = await api.get<NotificationItem[]>(
        `/api/notifications?${searchParams}`,
      );
      return {
        data: response.data ?? [],
        meta: response.meta as NotificationsMeta | undefined,
      };
    },
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: queryKeys.notifications.unreadCount(),
    queryFn: async () => {
      const response = await api.get<{ unread: number }>(
        '/api/notifications/unread-count',
      );
      return (response.data as { unread: number })?.unread ?? 0;
    },
    refetchInterval: 60_000,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await api.patch(`/api/notifications/${id}/read`, {});
    },
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notifications.all });
      const previous = queryClient.getQueriesData({ queryKey: queryKeys.notifications.all });
      queryClient.setQueriesData(
        { queryKey: queryKeys.notifications.all },
        (old: unknown) => {
          if (!old || typeof old !== 'object') return old;
          const o = old as { data?: NotificationItem[] };
          if (!Array.isArray(o.data)) return old;
          return {
            ...(o as object),
            data: (o.data as NotificationItem[]).map((n) =>
              n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n,
            ),
          } as unknown;
        },
      );
      const prevCount = queryClient.getQueryData<number>(queryKeys.notifications.unreadCount());
      if (typeof prevCount === 'number' && prevCount > 0) {
        queryClient.setQueryData(queryKeys.notifications.unreadCount(), Math.max(0, prevCount - 1));
      }
      return { previous };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.previous) {
        for (const [key, data] of ctx.previous as Array<[unknown, unknown]>) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          queryClient.setQueryData(key as any, data as any);
        }
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      await api.patch('/api/notifications/read-all', {});
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notifications.all });
      const previous = queryClient.getQueriesData({ queryKey: queryKeys.notifications.all });
      const prevCount = queryClient.getQueryData<number>(queryKeys.notifications.unreadCount());
      queryClient.setQueriesData(
        { queryKey: queryKeys.notifications.all },
        (old: unknown) => {
          if (!old || typeof old !== 'object') return old;
          const o = old as { data?: NotificationItem[] };
          if (!Array.isArray(o.data)) return old;
          return {
            ...(o as object),
            data: (o.data as NotificationItem[]).map((n) => ({ ...n, isRead: true, readAt: new Date().toISOString() })),
          } as unknown;
        },
      );
      queryClient.setQueryData(queryKeys.notifications.unreadCount(), 0);
      return { previous, prevCount };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        for (const [key, data] of ctx.previous as Array<[unknown, unknown]>) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          queryClient.setQueryData(key as any, data as any);
        }
      }
      if (ctx && 'prevCount' in ctx) {
        queryClient.setQueryData(queryKeys.notifications.unreadCount(), (ctx as { prevCount: number }).prevCount);
      }
    },
    onSuccess: () => {
      toast.success('All notifications marked as read');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}

export interface EmailPreferenceItem {
  type: string;
  enabled: boolean;
}

export function useEmailPreferences() {
  return useQuery({
    queryKey: queryKeys.notifications.preferences(),
    queryFn: async () => {
      const response = await api.get<{ preferences: EmailPreferenceItem[] }>(
        '/api/notifications/preferences',
      );
      return (response.data as { preferences: EmailPreferenceItem[] })
        ?.preferences ?? [];
    },
  });
}

export function useUpdateEmailPreferences() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (preferences: EmailPreferenceItem[]) => {
      await api.patch('/api/notifications/preferences', { preferences });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.notifications.preferences(),
      });
    },
  });
}

/**
 * Realtime notification stream over SSE. Native EventSource cannot send the
 * auth cookie/header, so this uses a fetch-based reader with `credentials:
 * 'include'`, matching every other API call. On `notification`, `read`, and
 * `read-all` events the notification queries are invalidated so the bell
 * badge, dropdown, and list stay live across tabs.
 *
 * NestJS `@Sse` serializes each event as `id: N` + `data: {"type": ..., "data":
 * ...}` and never emits a standard `event:` line — the kind is recovered from
 * the payload's `type` field. Heartbeat `ping`s are ignored. If the access
 * token expires mid-stream (401), the auth cookie is refreshed the same way the
 * API client does and the connection is retried; otherwise it reconnects with
 * an exponential backoff. Cleaned up on unmount.
 */
export function useNotificationStream(enabled = true) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;

    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let consecutiveFailures = 0;

    const scheduleReconnect = (delay: number) => {
      if (!active) return;
      retryTimer = setTimeout(() => void connect(), delay);
    };

    const handleEvent = (kind: string, data: unknown) => {
      if (kind === 'ping' || kind === 'message') return;
      void data;
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    };

    const connect = async () => {
      controller = new AbortController();
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/notifications/stream`,
          { credentials: 'include', cache: 'no-store', signal: controller.signal },
        );

        // Token expired while streaming — refresh the auth cookie exactly like
        // the API client does, then reconnect immediately on success.
        if (response.status === 401) {
          consecutiveFailures += 1;
          const refreshed = await attemptRefresh();
          if (!active) return;
          if (refreshed) {
            consecutiveFailures = 0;
            scheduleReconnect(0);
          } else {
            scheduleReconnect(Math.min(5_000 * consecutiveFailures, 30_000));
          }
          return;
        }

        if (!response.ok || !response.body) {
          throw new Error(`Stream failed with status ${response.status}`);
        }

        consecutiveFailures = 0;
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (active) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';

          for (const block of blocks) {
            let kind = 'message';
            let data = '';
            for (const line of block.split('\n')) {
              if (line.startsWith('event:')) kind = line.slice(6).trim();
              if (line.startsWith('data:')) data += line.slice(5).trim();
            }
            if (!data) continue;

            let parsed: unknown;
            try {
              parsed = JSON.parse(data);
            } catch {
              parsed = data;
            }

            // NestJS @Sse never emits an `event:` line — the type lives inside
            // the payload. Fall back to it when no event field was present.
            if (
              kind === 'message' &&
              parsed &&
              typeof parsed === 'object' &&
              'type' in parsed
            ) {
              kind = String((parsed as { type?: unknown }).type ?? 'message');
            }

            handleEvent(kind, parsed);
          }
        }
      } catch (err) {
        if (active) {
          logger.warn('Notification stream disconnected', { error: err });
        }
      }

      if (active) {
        consecutiveFailures += 1;
        scheduleReconnect(Math.min(5_000 * consecutiveFailures, 30_000));
      }
    };

    void connect();

    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      controller?.abort();
    };
  }, [enabled, queryClient]);
}
