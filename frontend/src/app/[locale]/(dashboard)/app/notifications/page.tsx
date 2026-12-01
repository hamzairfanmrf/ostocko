'use client';

import { useCallback } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/shared/Button';
import {
  FilterControl,
  FilterPopover,
  FilterSelectField,
  FilterField,
} from '@/components/shared/FilterPopover';
import { DateRangePicker } from '@/components/ui/date-range-picker';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton';
import { NotificationItemRow } from '@/components/shared/NotificationItemRow';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/routing';
import { ROUTES } from '@/constants/routes';
import { getNotificationRoute } from '@/lib/notificationLinks';
import {
  useNotifications,
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
} from '@/hooks/useNotifications';
import { useRouteListState } from '@/hooks/useRouteListState';
import { useListFilters } from '@/hooks/useListFilters';

const READ_STATUS_OPTIONS = [
  { value: 'true', labelKey: 'read' },
  { value: 'false', labelKey: 'unread' },
];

export default function NotificationsPage() {
  const t = useTranslations('notifications');
  const tFilters = useTranslations('filters');
  const tCommon = useTranslations('common');

  const {
    page, pageSize, debouncedSearch,
    setPage, setPageSize,
  } = useRouteListState(20);

  const filters = useListFilters();

  const isReadValue = filters.filters.isRead;
  const isRead =
    isReadValue === 'true' ? true : isReadValue === 'false' ? false : undefined;

  const { data, isLoading, isFetching, isError, error, refetch } = useNotifications({
    page,
    limit: pageSize,
    search: debouncedSearch || undefined,
    isRead,
    dateFrom: filters.filters.dateFrom || undefined,
    dateTo: filters.filters.dateTo || undefined,
  });
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const router = useRouter();

  const notifications = data?.data ?? [];
  const meta = data?.meta;
  const totalPages = meta?.totalPages ?? 1;
  const totalItems = meta?.total;

  const readStatusOptions = READ_STATUS_OPTIONS.map(({ value, labelKey }) => ({
    value,
    label: tCommon(labelKey),
  }));

  const handleApplyFilters = useCallback(() => {
    filters.apply(() => setPage(1));
  }, [filters, setPage]);

  const handleResetFilters = useCallback(() => {
    filters.reset(() => setPage(1));
  }, [filters, setPage]);

  return (
    <PageContainer>
      <PageHeader
        title={t('title')}
        breadcrumb={[{ label: t('title') }]}
        actions={
          notifications.length > 0 ? (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<CheckCheck size={16} />}
              onClick={() => markAllRead.mutate()}
              disabled={markAllRead.isPending}
              isLoading={markAllRead.isPending}
            >
              {t('markAllAsRead')}
            </Button>
          ) : undefined
        }
      />

      <div className="flex justify-end mb-4">
        <FilterControl
          open={filters.open}
          onOpenChange={(open) => (open ? filters.openPopover() : filters.closePopover())}
          activeCount={filters.activeCount}
        >
          <FilterPopover
            onApply={handleApplyFilters}
            onReset={handleResetFilters}
          >
            <FilterSelectField
              label={tFilters('status')}
              value={filters.draft.isRead ?? ''}
              onChange={(v) => filters.setDraftField('isRead', v || undefined)}
              options={readStatusOptions}
              placeholder={tFilters('allStatuses')}
            />
            <FilterField label={tFilters('dateRange')} className="sm:col-span-2">
              <DateRangePicker
                value={{ from: filters.draft.dateFrom, to: filters.draft.dateTo }}
                onChange={(range) => {
                  filters.setDraftField('dateFrom', range.from);
                  filters.setDraftField('dateTo', range.to);
                }}
              />
            </FilterField>
          </FilterPopover>
        </FilterControl>
      </div>

      {isLoading || (isFetching && isError) ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="rounded-card border border-border p-4">
              <LoadingSkeleton className="h-5 w-48 mb-2" />
              <LoadingSkeleton className="h-4 w-96" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <EmptyState
          icon={Bell}
          title={t('failedToLoad')}
          description={(error as Error)?.message || 'An unexpected error occurred.'}
          variant="error"
          cta={{ label: t('retry'), onClick: () => refetch() }}
        />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={t('noNotifications')}
          description={t('emptyDesc')}
        />
      ) : (
        <>
          <div className="space-y-1">
            {notifications.map((n) => (
              <NotificationItemRow
                key={n.id}
                notification={n}
                isMarking={markRead.isPending && (markRead.variables as string) === n.id}
                onClick={() => {
                  if (!n.isRead) markRead.mutate(n.id);
                  router.push(getNotificationRoute(n) ?? ROUTES.NOTIFICATIONS);
                }}
                onMarkRead={(id) => markRead.mutate(id)}
              />
            ))}
          </div>

          <Pagination
            currentPage={page}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={totalItems}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            disabled={isLoading}
          />
        </>
      )}
    </PageContainer>
  );
}