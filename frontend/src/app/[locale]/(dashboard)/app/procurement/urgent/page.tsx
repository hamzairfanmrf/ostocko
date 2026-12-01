// @ts-nocheck
'use client';

import { useMemo, useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Zap, Plus, Send, Siren } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ColumnDef, SortingState } from '@tanstack/react-table';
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
import { EmptyState } from '@/components/shared/EmptyState';
import { PaywallModal } from '@/components/billing/PaywallModal';
import { MarketplaceAccessGuard } from '@/components/verification/MarketplaceAccessGuard';
import { UrgentOrderSheet } from '@/components/procurement/UrgentOrderSheet';
import { UrgentQuotationsListSheet } from '@/components/procurement/UrgentQuotationsListSheet';
import { UrgentQuotationSheet } from '@/components/quotations/UrgentQuotationSheet';
import { UrgentComparisonSheet } from '@/components/quotations/UrgentComparisonSheet';
import { RfqMetaEditSheet } from '@/components/procurement/RfqMetaEditSheet';
import { ROUTES } from '@/constants/routes';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { buildListQueryParams } from '@/lib/listQueryParams';
import { useRouteListState } from '@/hooks/useRouteListState';
import { useListFilters } from '@/hooks/useListFilters';
import { useAuth } from '@/lib/auth';
import { usePermission } from '@/hooks/usePermission';
import { useEntitlementCheck, type PaywallIntent } from '@/hooks/usePaywall';
import type { Rfq, RfqStatus } from '@/types/rfq';
import { RFQ_STATUS_LABELS } from '@/types/rfq';
import { pharmacyColumns, supplierColumns } from '../columns';

const RFQ_STATUS_OPTIONS = Object.entries(RFQ_STATUS_LABELS).map(([value, label]) => ({
  value,
  label,
}));

const RFQ_DATE_FIELD_OPTIONS = [
  { value: 'createdAt', labelKey: 'dateFieldCreatedAt' },
  { value: 'deadline', labelKey: 'dateFieldDeadline' },
];

export default function UrgentRequestsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const canCreateRfq = usePermission('rfq.create');
  const t = useTranslations('urgent');
  const tProcurement = useTranslations('procurement');
  const tFilters = useTranslations('filters');
  const tCommon = useTranslations('common');
  const isPharmacy = user?.organization?.type === 'PHARMACY';

  const { data: entitlementCheck } = useEntitlementCheck('urgent_order', { enabled: isPharmacy });
  const { data: supplierEntitlement } = useEntitlementCheck('urgent_order_quotation', { enabled: !isPharmacy });

  const [sheetOpen, setSheetOpen] = useState(false);
  const [paywallModalState, setPaywallModalState] = useState<{
    isOpen: boolean;
    intent: PaywallIntent;
  }>({
    isOpen: false,
    intent: 'create',
  });
  const [editingRfq, setEditingRfq] = useState<Rfq | null>(null);
  const [quotingRfq, setQuotingRfq] = useState<Rfq | null>(null);
  const [viewingQuotationRfq, setViewingQuotationRfq] = useState<Rfq | null>(null);
  const [reviseFromState, setReviseFromState] = useState<{ rfq: Rfq; from: { id: string; version: number } } | null>(null);
  const [comparingRfq, setComparingRfq] = useState<Rfq | null>(null);
  const canUpdateRfq = usePermission('rfq.update');
  const canSubmitQuotation = usePermission('quotation.create');

  const {
    page, pageSize, debouncedSearch, sortBy, order,
    setPage, setPageSize, setSearch, setSortBy, setOrder,
  } = useRouteListState(20, 'createdAt', 'desc');

  const filters = useListFilters();

  const listParams = {
    page,
    limit: pageSize,
    sortBy,
    order,
    type: 'URGENT' as const,
    search: debouncedSearch || undefined,
    status: (filters.filters.status || undefined) as RfqStatus | undefined,
    dateField: filters.filters.dateField || undefined,
    dateFrom: filters.filters.dateFrom || undefined,
    dateTo: filters.filters.dateTo || undefined,
  };

  const apiPath = isPharmacy ? '/api/rfqs' : '/api/rfqs/invited';
  const queryKey = isPharmacy
    ? queryKeys.rfqs.urgent(listParams as Record<string, unknown>)
    : queryKeys.rfqs.urgentInvited(listParams as Record<string, unknown>);

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey,
    queryFn: async () => {
      const searchParams = buildListQueryParams(listParams as never);
      const response = await api.get<Record<string, unknown>>(`${apiPath}?${searchParams}`);
      return {
        data: (response.data?.data ?? response.data ?? []) as Rfq[],
        meta: response.meta,
      };
    },
  });

  const totalPages = data?.meta?.totalPages ?? 1;
  const totalItems = data?.meta?.total;
  const entitlementMeta = data?.meta?.entitlement as
    | { paginationLocked?: boolean; hiddenCount?: number }
    | undefined;

  const columns = useMemo<ColumnDef<Rfq>[]>(
    () => (isPharmacy ? pharmacyColumns : supplierColumns),
    [isPharmacy],
  );

  const sorting: SortingState = sortBy ? [{ id: sortBy, desc: order === 'desc' }] : [];

  const handleSortingChange = useCallback(
    (next: SortingState) => {
      const s = next[0];
      setPage(1);
      if (!s) return;
      setSortBy(s.id);
      setOrder(s.desc ? 'desc' : 'asc');
    },
    [setPage, setSortBy, setOrder],
  );

  const dateFieldOptions = RFQ_DATE_FIELD_OPTIONS.map(({ value, labelKey }) => ({
    value,
    label: tFilters(labelKey),
  }));

  const handleApplyFilters = useCallback(() => {
    filters.apply(() => setPage(1));
  }, [filters, setPage]);

  const handleResetFilters = useCallback(() => {
    filters.reset(() => setPage(1));
  }, [filters, setPage]);

  const handleClearFilters = useCallback(() => {
    setSearch('');
    filters.clearFilters();
    setPage(1);
  }, [setSearch, filters, setPage]);

  const [editingDraftRfqId, setEditingDraftRfqId] = useState<string | null>(null);
  const [viewingQuotationsListRfqId, setViewingQuotationsListRfqId] = useState<string | null>(null);
  const [quotationsListInitialAllocations, setQuotationsListInitialAllocations] = useState<Record<string, number> | undefined>();

  const handleRowClick = useCallback(
    (row: Rfq) => {
      if (isPharmacy && row.status === 'DRAFT') {
        setEditingDraftRfqId(row.id);
      } else {
        router.push(ROUTES.PROCUREMENT_URGENT_DETAIL(row.id));
      }
    },
    [router, isPharmacy],
  );

  const handleNewUrgentRequest = () => {
    if (entitlementCheck && (!entitlementCheck.allowed || entitlementCheck.limitReached)) {
      setPaywallModalState({ isOpen: true, intent: 'create' });
      return;
    }
    setEditingDraftRfqId(null);
    setSheetOpen(true);
  };

  const errorState = isError ? (
    <EmptyState
      icon={Siren}
      title={t('noRequests')}
      description={(error as Error)?.message || tProcurement('unexpectedError')}
      variant="error"
      cta={{ label: tCommon('tryAgain'), onClick: () => refetch() }}
    />
  ) : undefined;

  return (
    <MarketplaceAccessGuard>
      <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <PageHeader
          title={t('title')}
          description={isPharmacy ? t('description') : t('supplierDescription')}
          actions={
            <div className="flex w-full items-center gap-2 sm:w-auto">

              {isPharmacy && canCreateRfq && (
                <Button
                  leftIcon={<Plus size={16} />}
                  onClick={handleNewUrgentRequest}
                  className="max-sm:h-8 max-sm:px-3 max-sm:text-xs shrink-0"
                >
                  <span className="hidden sm:inline">{t('newRequest')}</span>
                  <span className="sm:hidden">New</span>
                </Button>
              )}
            </div>
          }
        />

        <DataTable
          fillHeight
          columns={columns}
          data={data?.data ?? []}
          isLoading={isLoading || (isFetching && isError)}
          onRowClick={handleRowClick}
          manualSorting
          sorting={sorting}
          onSortingChange={handleSortingChange}
          mobileView="cards"
          mobileColumns={
            isPharmacy
              ? ['rfqNumber', 'title', 'status', 'quotations']
              : ['rfqNumber', 'title', 'pharmacy', 'status', 'invitationStatus']
          }
          filterOpen={filters.open}
          onFilterOpenChange={(open) => (open ? filters.openPopover() : filters.closePopover())}
          filterActiveCount={filters.activeCount}
          filterPanel={
            <FilterPopover
              onApply={handleApplyFilters}
              onReset={handleResetFilters}
            >
              <FilterSelectField
                label={tFilters('status')}
                value={filters.draft.status ?? ''}
                onChange={(v) => filters.setDraftField('status', v || undefined)}
                options={RFQ_STATUS_OPTIONS}
                placeholder={tFilters('allStatuses')}
              />
              <DateRangeField
                dateFieldValue={filters.draft.dateField ?? 'createdAt'}
                onDateFieldChange={(v) => filters.setDraftField('dateField', v || undefined)}
                dateFieldOptions={dateFieldOptions}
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
          getRowActions={(rfq) => {
            const actions = [];
            
            if (isPharmacy && rfq.status === 'DRAFT') {
              actions.push({
                label: tProcurement('editRequestDetails'),
                onClick: () => setEditingDraftRfqId(rfq.id),
              });
            } else {
              actions.push({
                label: tCommon('viewDetails'),
                onClick: () => router.push(ROUTES.PROCUREMENT_URGENT_DETAIL(rfq.id)),
              });
            }

            const isActive = rfq.status !== 'DRAFT' && rfq.status !== 'CANCELLED';
            if (isPharmacy && isActive) {
              actions.push({
                label: tProcurement('viewQuotations'),
                onClick: () => setViewingQuotationsListRfqId(rfq.id),
              });
              actions.push({
                label: tProcurement('compareQuotations'),
                onClick: () => setComparingRfq(rfq),
              });
            }
            if (isPharmacy && canUpdateRfq && (rfq.status === 'SENT' || rfq.status === 'IN_REVIEW' || rfq.status === 'FINALIZED')) {
              actions.push({
                label: tProcurement('editRequestDetails'),
                onClick: () => setEditingRfq(rfq),
              });
            }

            if (!isPharmacy) {
              const hasDeclined = rfq.invitation?.status === 'DECLINED';
              const hasSubmitted = rfq.invitation?.status === 'SUBMITTED' || !!rfq.myQuotation;
              const isRevisionLimitReached = !!rfq.myQuotation && rfq.myQuotation.version >= (rfq.maxRevisions ?? 2);
              const canRespond = !hasSubmitted && !hasDeclined && rfq.status !== 'CANCELLED' && rfq.status !== 'CLOSED' && rfq.status !== 'DRAFT';
              const canRevise = !!rfq.myQuotation && rfq.myQuotation.status === 'SUBMITTED' && !isRevisionLimitReached && rfq.status !== 'CANCELLED' && rfq.status !== 'CLOSED' && rfq.status !== 'DRAFT';
              const urgentLimitReached = rfq.type === 'URGENT' && rfq.maxQuotations != null && (rfq._count?.quotations ?? 0) >= rfq.maxQuotations;

              if (canRespond && canSubmitQuotation && !urgentLimitReached) {
                actions.push({
                  label: tProcurement('submitQuotation'),
                  onClick: () => {
                    if (supplierEntitlement && (!supplierEntitlement.allowed || supplierEntitlement.limitReached)) {
                      setPaywallModalState({ isOpen: true, intent: 'create' });
                      return;
                    }
                    setQuotingRfq(rfq);
                  },
                });
              }

              if (canRevise && canSubmitQuotation && !urgentLimitReached) {
                actions.push({
                  label: tProcurement('sendNewQuotation'),
                  onClick: () => {
                    if (supplierEntitlement && (!supplierEntitlement.allowed || supplierEntitlement.limitReached)) {
                      setPaywallModalState({ isOpen: true, intent: 'create' });
                      return;
                    }
                    setReviseFromState({ rfq, from: { id: rfq.myQuotation!.id, version: rfq.myQuotation!.version } });
                  },
                });
              }
              
              if (hasSubmitted && rfq.myQuotation) {
                actions.push({
                  label: tProcurement('viewMyQuotation'),
                  onClick: () => setViewingQuotationRfq(rfq),
                });
              }
            }

            return actions;
          }}
          meta={{ t: tProcurement }}
          hasActiveFilters={Boolean(debouncedSearch || filters.hasActiveFilters)}
          onClearFilters={handleClearFilters}
          emptyState={
            errorState || (
              isPharmacy ? (
                <EmptyState
                  icon={Zap}
                  title={t('noRequests')}
                  description={t('noRequestsDesc')}
                  cta={
                    canCreateRfq
                      ? { label: t('newRequest'), onClick: handleNewUrgentRequest }
                      : undefined
                  }
                />
              ) : (
                <EmptyState
                  icon={Send}
                  title={t('noRequests')}
                  description={t('supplierNoRequestsDesc')}
                />
              )
            )
          }
        />

        <div className="shrink-0 pt-4">
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={totalItems}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            disabled={isLoading}
            isLocked={entitlementMeta?.paginationLocked ?? false}
            onLockedPageClick={() => setPaywallModalState({ isOpen: true, intent: 'list' })}
          />
        </div>

        {isPharmacy && (sheetOpen || editingDraftRfqId) && (
          <UrgentOrderSheet
            rfqId={editingDraftRfqId}
            onClose={() => {
              setSheetOpen(false);
              setEditingDraftRfqId(null);
            }}
          />
        )}

        {quotingRfq && (
          <UrgentQuotationSheet rfq={quotingRfq} onClose={() => setQuotingRfq(null)} />
        )}
        
        {viewingQuotationRfq && (
          <UrgentQuotationSheet rfq={viewingQuotationRfq} onClose={() => setViewingQuotationRfq(null)} viewMode />
        )}

        {reviseFromState && (
          <UrgentQuotationSheet
            rfq={reviseFromState.rfq}
            reviseFrom={reviseFromState.from}
            onClose={() => setReviseFromState(null)}
          />
        )}

        {comparingRfq && (
          <UrgentComparisonSheet
            rfqId={comparingRfq.id}
            rfqNumber={comparingRfq.rfqNumber}
            rfqTitle={comparingRfq.title ?? ''}
            onClose={() => setComparingRfq(null)}
            onPlaceOrder={(allocs) => {
              setComparingRfq(null);
              setQuotationsListInitialAllocations(allocs);
              setViewingQuotationsListRfqId(comparingRfq.id);
            }}
          />
        )}

        <PaywallModal
          isOpen={paywallModalState.isOpen}
          onClose={() => setPaywallModalState((prev) => ({ ...prev, isOpen: false }))}
          feature={isPharmacy ? 'urgent_order' : 'urgent_order_quotation'}
          intent={paywallModalState.intent}
        />

        {editingRfq && (
          <RfqMetaEditSheet
            rfq={editingRfq}
            onClose={() => setEditingRfq(null)}
          />
        )}

        {viewingQuotationsListRfqId && (
          <UrgentQuotationsListSheet
            rfqId={viewingQuotationsListRfqId}
            onClose={() => {
              setViewingQuotationsListRfqId(null);
              setQuotationsListInitialAllocations(undefined);
            }}
            onCompare={() => {
              const rfq = data?.data.find(r => r.id === viewingQuotationsListRfqId);
              if (rfq) {
                setComparingRfq(rfq as Rfq);
              }
            }}
            initialAllocations={quotationsListInitialAllocations}
          />
        )}
      </PageContainer>
    </MarketplaceAccessGuard>
  );
}
