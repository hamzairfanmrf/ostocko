/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useCallback, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { SortingState } from '@tanstack/react-table';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/shared/Button';
import { DataTable } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { CreditCard, Plus } from 'lucide-react';
import {
  FilterPopover,
  FilterSelectField,
  DateRangeField,
} from '@/components/shared/FilterPopover';
import { Pagination } from '@/components/shared/Pagination';
import { columns } from './columns';
import { useAdminSubscriptions } from '@/hooks';
import { useRouteSearch } from '@/hooks/useRouteSearch';
import { useListFilters } from '@/hooks/useListFilters';
import { ORG_TYPES } from '@/constants/roles';
import { useTranslations } from 'next-intl';
import { ROUTES } from '@/constants/routes';
import { GrantSubscriptionDialog } from './GrantSubscriptionDialog';



export default function AdminSubscriptionsPage() {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');
  const tFilters = useTranslations('filters');
  const tManage = useTranslations('manageSubscription');

  const ORG_TYPE_OPTIONS = [ORG_TYPES.PHARMACY, ORG_TYPES.SUPPLIER];

  const SUBSCRIPTION_STATUS_OPTIONS = [
    { value: 'TRIALING', label: tManage('statusTrialing') },
    { value: 'ACTIVE', label: tManage('statusActive') },
    { value: 'PAST_DUE', label: tManage('statusPastDue') },
    { value: 'PAUSED', label: tManage('statusPaused') },
    { value: 'CANCELED', label: tManage('statusCanceled') },
  ];
  const router = useRouter();
  const { debouncedSearch, setSearch } = useRouteSearch();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortBy, setSortBy] = useState('createdAt');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const filters = useListFilters();
  const [showGrant, setShowGrant] = useState(false);

  // Queries
  const { data: subsData, isLoading: loading } = useAdminSubscriptions({
    page,
    limit: pageSize,
    sortBy,
    order,
    search: debouncedSearch || undefined,
    organizationType: filters.filters.organizationType || undefined,
    status: filters.filters.status || undefined,
    dateField: filters.filters.dateField || undefined,
    dateFrom: filters.filters.dateFrom || undefined,
    dateTo: filters.filters.dateTo || undefined,
  });

  const subscriptions = subsData?.data ?? [];
  const totalPages = subsData?.meta?.totalPages ?? 1;

  const sorting: SortingState = sortBy ? [{ id: sortBy, desc: order === 'desc' }] : [];

  const scrollToTop = useCallback(() => {
    const el = document.querySelector('[data-datatable-scroll]') as HTMLElement | null;
    if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSortingChange = useCallback(
    (next: SortingState) => {
      const s = next[0];
      setPage(1);
      scrollToTop();
      if (!s) return;
      setSortBy(s.id);
      setOrder(s.desc ? 'desc' : 'asc');
    },
    [scrollToTop],
  );

  const handleApplyFilters = useCallback(() => {
    filters.apply(() => {
      setPage(1);
      scrollToTop();
    });
  }, [filters, scrollToTop]);

  const handleResetFilters = useCallback(() => {
    filters.reset(() => {
      setPage(1);
      scrollToTop();
    });
  }, [filters, scrollToTop]);

  const handleClearFilters = useCallback(() => {
    setSearch('');
    filters.clearFilters();
    setPage(1);
    scrollToTop();
  }, [filters, setSearch, scrollToTop]);

  useEffect(() => {
    setPage(1);
    // scroll main container to top when search changes
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [debouncedSearch]);

  return (
    <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <PageHeader
        title={<span>{t('subscriptionsTitle')}</span>}
        description={t('subscriptionsDesc')}
        breadcrumb={[
          { label: t('title'), href: '/admin' },
          { label: t('subscriptionsTitle') },
        ]}
        actions={
          <Button onClick={() => setShowGrant(true)} leftIcon={<Plus size={16} />} className="max-sm:h-8 max-sm:px-3 max-sm:text-xs shrink-0">
            Grant
          </Button>
        }
      />

      <DataTable
        fillHeight
        columns={columns}
        data={subscriptions}
        isLoading={loading}
        onRowClick={(row) => router.push(ROUTES.ADMIN_BILLING_SUBSCRIPTION_DETAIL(row.id))}
        manualSorting
        sorting={sorting}
        onSortingChange={handleSortingChange}
        mobileView="cards"
        mobileColumns={['organization', 'plan', 'status', 'currentPeriodEnd']}
        meta={{ t, tCommon }}
        hasActiveFilters={Boolean(debouncedSearch || filters.hasActiveFilters)}
        onClearFilters={handleClearFilters}
        filterOpen={filters.open}
        onFilterOpenChange={(open) => (open ? filters.openPopover() : filters.closePopover())}
        filterActiveCount={filters.activeCount}
        filterPanel={
          <FilterPopover
            onApply={handleApplyFilters}
            onReset={handleResetFilters}
          >
            <FilterSelectField
              label={t('allTypes')}
              value={filters.draft.organizationType ?? ''}
              onChange={(v) => filters.setDraftField('organizationType', v || undefined)}
              options={ORG_TYPE_OPTIONS.map((type) => ({
                value: type,
                label: type === ORG_TYPES.PHARMACY ? t('pharmacyType') : t('supplierType'),
              }))}
              placeholder={t('allTypes')}
            />
            <FilterSelectField
              label={t('allStatuses')}
              value={filters.draft.status ?? ''}
              onChange={(v) => filters.setDraftField('status', v || undefined)}
              options={SUBSCRIPTION_STATUS_OPTIONS}
              placeholder={t('allStatuses')}
            />
            <DateRangeField
              dateFieldValue={filters.draft.dateField ?? 'createdAt'}
              onDateFieldChange={(v) => filters.setDraftField('dateField', v || undefined)}
              dateFieldOptions={[
                { value: 'createdAt', label: tFilters('dateFieldCreatedAt') },
                { value: 'updatedAt', label: tFilters('dateFieldUpdatedAt') },
                { value: 'startedAt', label: tFilters('dateFieldStartedAt') },
                { value: 'nextBilledAt', label: tFilters('dateFieldNextBilledAt') },
              ]}
              dateFieldLabel={tFilters('dateField')}
              range={{
                from: filters.draft.dateFrom,
                to: filters.draft.dateTo,
              }}
              onRangeChange={(range) => {
                filters.setDraftField('dateFrom', range.from);
                filters.setDraftField('dateTo', range.to);
              }}
            />
          </FilterPopover>
        }
        emptyState={
          <EmptyState
            icon={CreditCard}
            title={t('noSubscriptions')}
            description={t('noSubscriptionsDesc')}
          />
        }
      />

      <div className="shrink-0 pt-4">
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={subsData?.meta?.total}
          onPageChange={(p) => {
            setPage(p);
            scrollToTop();
          }}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
            scrollToTop();
          }}
          disabled={loading}
        />
      </div>

      <GrantSubscriptionDialog
        isOpen={showGrant}
        onClose={() => setShowGrant(false)}
      />
    </PageContainer>
  );
}
