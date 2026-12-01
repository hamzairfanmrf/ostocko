'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, Package, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { SortingState } from '@tanstack/react-table';
import {
  CountrySelect,
  StateSelect,
  CitySelect,
  MunicipalitySelect,
} from '@/components/shared';
import { Switch } from '@/components/shared/Switch';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { DataTable } from '@/components/shared/DataTable';
import {
  FilterPopover,
  FilterSelectField,
  DateRangeField,
  FilterField,
} from '@/components/shared/FilterPopover';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/shared/Button';
import { PaywallModal } from '@/components/billing/PaywallModal';
import { useRouteListState } from '@/hooks/useRouteListState';
import { useListFilters } from '@/hooks/useListFilters';
import { useCurrentOrganization } from '@/hooks';
import { useEntitlementCheck, type PaywallIntent } from '@/hooks/usePaywall';
import { ROUTES } from '@/constants/routes';
import { MarketplaceAccessGuard } from '@/components/verification/MarketplaceAccessGuard';
import type { Supplier } from '@/hooks/useSuppliers';

import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import {
  useDeleteExternalSupplier,
  useSupplierPage,
} from '@/hooks/useSuppliers';
import { AddExternalSupplierSheet } from '@/components/suppliers/AddExternalSupplierSheet';
import { EditExternalSupplierSheet } from '@/components/suppliers/EditExternalSupplierSheet';
import { columns } from './columns';

const getTypeOptions = (t: (key: string) => string) => [
  { value: 'PLATFORM', label: t('platform') },
  { value: 'EXTERNAL', label: t('external') },
];

export default function SuppliersPage() {
  const router = useRouter();
  const t = useTranslations('suppliers');
  const tFilters = useTranslations('filters');
  const tCommon = useTranslations('common');

  const { data: entitlementCheck } = useEntitlementCheck('supplier_management');

  const [paywallModalState, setPaywallModalState] = useState<{
    isOpen: boolean;
    intent: PaywallIntent;
  }>({
    isOpen: false,
    intent: 'create',
  });

  const { page, pageSize, debouncedSearch, sortBy, order, setPage, setPageSize, setSearch, setSortBy, setOrder } =
    useRouteListState(20, 'name', 'asc');

  const filters = useListFilters();
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editSupplierItem, setEditSupplierItem] = useState<Supplier | null>(null);
  const [deleteSupplierItem, setDeleteSupplierItem] = useState<Supplier | null>(null);
  const { mutate: deleteSupplier, isPending: isDeleting } = useDeleteExternalSupplier();
  const { data: org } = useCurrentOrganization();

  const listParams = {
    page,
    limit: pageSize,
    sortBy,
    order,
    search: debouncedSearch || undefined,
    type: filters.filters.type || undefined,
    city: filters.filters.city || undefined,
    municipality: filters.filters.municipality || undefined,
    state: filters.filters.state || undefined,
    country: filters.filters.country || undefined,
    myRegion: filters.filters.myRegion || undefined,
    dateField: filters.filters.dateField || undefined,
    dateFrom: filters.filters.dateFrom || undefined,
    dateTo: filters.filters.dateTo || undefined,
  };

  const { data, isLoading, isFetching, isError, refetch } = useSupplierPage(listParams);

  const totalPages = data?.meta?.totalPages ?? 1;
  const totalItems = data?.meta?.total;
  const entitlementMeta = data?.meta?.entitlement as
    | { paginationLocked?: boolean }
    | undefined;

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

  const handleRowClick = useCallback(
    (row: Supplier) => {
      router.push(ROUTES.SUPPLIER_DETAIL(row.id));
    },
    [router],
  );

  const getRowActions = useCallback(
    (row: Supplier) => {
      const actions = [];
      if (row.id) {
        actions.push({
          label: tCommon('viewDetails'),
          onClick: () => router.push(ROUTES.SUPPLIER_DETAIL(row.id)),
        });
      }
      if (row.type === 'EXTERNAL') {
        actions.push({ label: tCommon('edit'), onClick: () => setEditSupplierItem(row) });
        actions.push({ label: tCommon('delete'), onClick: () => setDeleteSupplierItem(row), destructive: true });
      }
      return actions;
    },
    [router, tCommon],
  );

  const handleAddSupplierClick = () => {
    if (entitlementCheck && (!entitlementCheck.allowed || entitlementCheck.limitReached)) {
      setPaywallModalState({ isOpen: true, intent: 'create' });
      return;
    }
    setAddModalOpen(true);
  };

  const errorState = isError ? (
    <EmptyState
      icon={Building2}
      title={t('failedToLoad')}
      description={t('unexpectedError')}
      variant="error"
      cta={{ label: t('retry'), onClick: () => refetch() }}
    />
  ) : undefined;

  return (
    <MarketplaceAccessGuard>
      <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
        <PageHeader
          title={t('title')}
          description={t('description')}
        breadcrumb={[{ label: t('title') }]}
        actions={
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus size={15} />}
            onClick={handleAddSupplierClick}
          >
            {t('addSupplier')}
          </Button>
        }
      />

        <>
          <DataTable
            fillHeight
            columns={columns}
            data={data?.data ?? []}
            isLoading={isLoading || (isFetching && isError)}
            onRowClick={handleRowClick}
            getRowActions={getRowActions}
            manualSorting
            sorting={sorting}
            onSortingChange={handleSortingChange}
            mobileView="cards"
            mobileColumns={['name', 'type', 'email', 'city', 'country']}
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
                  value={filters.draft.type ?? ''}
                  onChange={(v) => filters.setDraftField('type', v || undefined)}
                  options={getTypeOptions(t)}
                  placeholder={t('allTypes')}
                />
                
                <FilterField label={t('myRegionFilter')}>
                  <div className="flex h-8 items-center justify-end w-full pr-1">
                    <Switch 
                      checked={filters.draft.myRegion === 'true'} 
                      onChange={(checked) => {
                        filters.setDraftField('myRegion', checked ? 'true' : undefined);
                        if (checked) {
                          filters.setDraftField('country', org?.country || undefined);
                          filters.setDraftField('state', org?.state || undefined);
                          filters.setDraftField('city', org?.city || undefined);
                          filters.setDraftField('municipality', org?.municipality || undefined);
                        } else {
                          filters.setDraftField('country', undefined);
                          filters.setDraftField('state', undefined);
                          filters.setDraftField('city', undefined);
                          filters.setDraftField('municipality', undefined);
                        }
                      }} 
                    />
                  </div>
                </FilterField>

                <FilterField label={tFilters('country')}>
                  <CountrySelect
                    label=""
                    size="sm"
                    value={filters.draft.country ?? ''}
                    disabled={filters.draft.myRegion === 'true'}
                    onChange={(c) => {
                      filters.setDraftField('country', c || undefined);
                      filters.setDraftField('state', undefined);
                      filters.setDraftField('city', undefined);
                      filters.setDraftField('municipality', undefined);
                    }}
                  />
                </FilterField>
                <FilterField label={tFilters('state')}>
                  <StateSelect
                    country={filters.draft.country ?? ''}
                    label=""
                    size="sm"
                    value={filters.draft.state ?? ''}
                    disabled={filters.draft.myRegion === 'true'}
                    onChange={(s) => {
                      filters.setDraftField('state', s || undefined);
                      filters.setDraftField('city', undefined);
                      filters.setDraftField('municipality', undefined);
                    }}
                  />
                </FilterField>
                <FilterField label={tFilters('city')}>
                  <CitySelect
                    country={filters.draft.country ?? ''}
                    state={filters.draft.state ?? ''}
                    label=""
                    size="sm"
                    value={filters.draft.city ?? ''}
                    disabled={filters.draft.myRegion === 'true'}
                    onChange={(c) => filters.setDraftField('city', c || undefined)}
                  />
                </FilterField>
                <FilterField label={tFilters('municipality')}>
                  <MunicipalitySelect
                    country={filters.draft.country ?? ''}
                    state={filters.draft.state ?? ''}
                    label=""
                    size="sm"
                    value={filters.draft.municipality ?? ''}
                    disabled={filters.draft.myRegion === 'true'}
                    onChange={(m) => filters.setDraftField('municipality', m || undefined)}
                  />
                </FilterField>
                <DateRangeField
                  dateFieldValue={filters.draft.dateField ?? 'createdAt'}
                  onDateFieldChange={(v) => filters.setDraftField('dateField', v || undefined)}
                  dateFieldOptions={[
                    { value: 'createdAt', label: tFilters('dateFieldCreatedAt') },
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

            meta={{ t }}
            hasActiveFilters={Boolean(debouncedSearch || filters.hasActiveFilters)}
            onClearFilters={handleClearFilters}
            emptyState={
              errorState || (
                <EmptyState
                  icon={Package}
                  title={t('noSupplierOrganizations')}
                  description={t('addFirstSupplierHint')}
                  cta={{
                    label: t('addSupplier'),
                    onClick: handleAddSupplierClick,
                  }}
                />
              )
            }
          />
          {deleteSupplierItem && (
            <ConfirmDialog
              isOpen={!!deleteSupplierItem}
              onClose={() => setDeleteSupplierItem(null)}
              onConfirm={() => deleteSupplier(deleteSupplierItem.id, { onSuccess: () => setDeleteSupplierItem(null) })}
              title={t('deleteSupplierTitle')}
              message={t('deleteSupplierMessage', { name: deleteSupplierItem.name })}
              confirmLabel={tCommon('delete')}
              variant="danger"
              isLoading={isDeleting}
            />
          )}
          {editSupplierItem && (
            <EditExternalSupplierSheet
              isOpen={!!editSupplierItem}
              onClose={() => setEditSupplierItem(null)}
              supplier={editSupplierItem}
            />
          )}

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
        </>

      <AddExternalSupplierSheet isOpen={addModalOpen} onClose={() => setAddModalOpen(false)} />

      <PaywallModal
        isOpen={paywallModalState.isOpen}
        onClose={() => setPaywallModalState((prev) => ({ ...prev, isOpen: false }))}
        feature="supplier_management"
        intent={paywallModalState.intent}
      />
      </PageContainer>
    </MarketplaceAccessGuard>
  );
}
