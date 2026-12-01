/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useState, useCallback, useEffect } from 'react';
import type { SortingState } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { Plus } from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { useRouter } from '@/i18n/routing';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/shared/Button';
import { DataTable } from '@/components/shared/DataTable';
import {
  FilterPopover,
  FilterSelectField,
  DateRangeField,
} from '@/components/shared/FilterPopover';
import { Pagination } from '@/components/shared/Pagination';
import { PlanFormSheet } from '@/components/billing/PlanFormSheet';
import { planColumns } from './columns';
import {
  useBillingPlans,
} from '@/hooks';
import { useRouteSearch } from '@/hooks/useRouteSearch';
import { useListFilters } from '@/hooks/useListFilters';
import { ORG_TYPES } from '@/constants/roles';
import { ROUTES } from '@/constants/routes';
import type { Plan } from '@/types/billing';

const ORG_TYPE_OPTIONS = [ORG_TYPES.PHARMACY, ORG_TYPES.SUPPLIER];

interface SheetState {
  mode: 'create' | 'edit';
  plan: Plan | null;
}

export default function AdminBillingPlansPage() {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');
  const tFilters = useTranslations('filters');
  const tPricing = useTranslations('pricing');
  const router = useRouter();

  const { debouncedSearch, setSearch } = useRouteSearch();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortBy, setSortBy] = useState('createdAt');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const filters = useListFilters();
  const scrollToTop = useCallback(() => {
    const el = document.querySelector('[data-datatable-scroll]') as HTMLElement | null;
    if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);
  const [sheetState, setSheetState] = useState<SheetState | null>(null);

  const { data: plansData, isLoading } = useBillingPlans({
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

  const plans = plansData?.data ?? [];
  const totalPages = plansData?.meta?.totalPages ?? 1;

  const sorting: SortingState = sortBy ? [{ id: sortBy, desc: order === 'desc' }] : [];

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
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [debouncedSearch]);

  const openCreate = useCallback(() => {
    setSheetState({ mode: 'create', plan: null });
  }, []);

  const openEdit = useCallback((plan: Plan) => {
    setSheetState({ mode: 'edit', plan });
  }, []);

  const openDetail = useCallback(
    (plan: Plan) => {
      router.push(ROUTES.ADMIN_BILLING_PLAN_DETAIL(plan.id));
    },
    [router],
  );

  return (
    <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <PageHeader
        title={t('plansTitle')}
        description={t('plansDesc')}
        breadcrumb={[
          { label: t('billing'), href: '/admin/billing' },
          { label: t('plansTitle') },
        ]}
        actions={
          <Button leftIcon={<Plus size={16} />} onClick={openCreate} className="max-sm:h-8 max-sm:px-3 max-sm:text-xs shrink-0">
            Plan
          </Button>
        }
      />

      <PlanFormSheet
        isOpen={!!sheetState}
        mode={sheetState?.mode ?? 'create'}
        plan={sheetState?.plan ?? null}
        onClose={() => setSheetState(null)}
      />

      <DataTable
        fillHeight
        columns={planColumns}
        data={plans}
        isLoading={isLoading}
        onRowClick={openDetail}
        manualSorting
        sorting={sorting}
        onSortingChange={handleSortingChange}
        mobileView="cards"
        mobileColumns={['name', 'organizationType', 'price', 'status']}
        meta={
          {
            onEdit: openEdit,
            onViewDetail: openDetail,
            t,
            tCommon,
            tPricing,
          } as unknown as import('@tanstack/react-table').TableMeta<Plan>
        }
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
              label={t('allOrgTypes')}
              value={filters.draft.organizationType ?? ''}
              onChange={(v) => filters.setDraftField('organizationType', v || undefined)}
              options={ORG_TYPE_OPTIONS.map((type) => ({
                value: type,
                label:
                  type === ORG_TYPES.PHARMACY
                    ? (t('pharmacyType') as string)
                    : (t('supplierType') as string),
              }))}
              placeholder={t('allOrgTypes')}
            />
            <FilterSelectField
              label={t('allPlanStatuses')}
              value={filters.draft.status ?? ''}
              onChange={(v) => filters.setDraftField('status', v || undefined)}
              options={[
                { value: 'ACTIVE', label: t('activeStatus') },
                { value: 'INACTIVE', label: t('inactiveStatus') },
                { value: 'ARCHIVED', label: t('archivePlan') },
              ]}
              placeholder={t('allPlanStatuses')}
            />
            <DateRangeField
              dateFieldValue={filters.draft.dateField ?? 'createdAt'}
              onDateFieldChange={(v) => filters.setDraftField('dateField', v || undefined)}
              dateFieldOptions={[
                { value: 'createdAt', label: tFilters('dateFieldCreatedAt') },
                { value: 'updatedAt', label: tFilters('dateFieldUpdatedAt') },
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
            icon={Plus}
            title={t('noPlans')}
            description={t('noPlansDesc')}
            cta={{ label: t('createPlan'), onClick: openCreate }}
          />
        }
      />

      <div className="shrink-0 pt-4">
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={plansData?.meta?.total}
          onPageChange={(p) => {
            setPage(p);
            scrollToTop();
          }}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
            scrollToTop();
          }}
          disabled={isLoading}
        />
      </div>
    </PageContainer>
  );
}