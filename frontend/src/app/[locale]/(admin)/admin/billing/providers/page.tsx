// @ts-nocheck
'use client';

import { useState, useMemo, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { DataTable } from '@/components/shared/DataTable';
import {
  FilterPopover,
  FilterSelectField,
} from '@/components/shared/FilterPopover';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { Settings } from 'lucide-react';
import { ProviderFormSheet } from '@/components/billing/ProviderFormSheet';
import { ProviderEventsModal } from '@/components/billing/ProviderEventsModal';
import { providerColumns } from './columns';
import {
  useBillingProviders,
  useUpdateBillingProvider,
  useToggleDefaultProvider,
} from '@/hooks';
import { useRouteSearch } from '@/hooks/useRouteSearch';
import { useListFilters } from '@/hooks/useListFilters';
import type { BillingProvider } from '@/types/billing';

export default function AdminBillingProvidersPage() {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');

  const { debouncedSearch, setSearch } = useRouteSearch();
  const filters = useListFilters();
  const [editingProvider, setEditingProvider] = useState<BillingProvider | null>(null);
  const [eventsProvider, setEventsProvider] = useState<BillingProvider | null>(null);
  const [confirmToggle, setConfirmToggle] = useState<{
    id: string;
    status: string;
  } | null>(null);
  const [confirmDefault, setConfirmDefault] = useState<BillingProvider | null>(null);

  const { data: providers = [], isLoading } = useBillingProviders();

  const updateMutation = useUpdateBillingProvider();
  const defaultMutation = useToggleDefaultProvider();

  const filteredProviders = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const status = filters.filters.status;
    return providers.filter((provider) => {
      if (status && provider.status !== status) return false;
      if (
        q &&
        !provider.name.toLowerCase().includes(q) &&
        !provider.providerKey.toLowerCase().includes(q) &&
        !provider.environment.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [providers, debouncedSearch, filters.filters.status]);

  const handleApplyFilters = useCallback(() => {
    filters.apply();
  }, [filters]);

  const handleResetFilters = useCallback(() => {
    filters.reset();
  }, [filters]);

  const handleClearFilters = useCallback(() => {
    setSearch('');
    filters.clearFilters();
  }, [filters, setSearch]);

  const handleToggleStatus = useCallback((id: string, status: string) => {
    setConfirmToggle({ id, status });
  }, []);

  const confirmToggleStatus = () => {
    if (!confirmToggle) return;
    updateMutation.mutate(
      {
        id: confirmToggle.id,
        data: {
          status: confirmToggle.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
        },
      },
      { onSuccess: () => setConfirmToggle(null) },
    );
  };

  const openEdit = useCallback((provider: BillingProvider) => {
    setEditingProvider(provider);
  }, []);

  const confirmSetDefault = () => {
    if (!confirmDefault) return;
    defaultMutation.mutate(
      { id: confirmDefault.id },
      { onSuccess: () => setConfirmDefault(null) },
    );
  };

  return (
    <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <PageHeader
        title={t('providersTitle')}
        description={t('providersDesc')}
        backHref="/admin/billing"
        breadcrumb={[
          { label: t('title'), href: '/admin' },
          { label: t('billing'), href: '/admin/billing' },
          { label: t('providersTitle') },
        ]}
      />

      <ProviderFormSheet
        isOpen={!!editingProvider}
        provider={editingProvider}
        onClose={() => setEditingProvider(null)}
      />

      <ProviderEventsModal
        provider={eventsProvider}
        onClose={() => setEventsProvider(null)}
      />

      <DataTable
        fillHeight
        columns={providerColumns}
        data={filteredProviders}
        isLoading={isLoading}
        mobileView="cards"
        mobileColumns={['name', 'providerKey', 'status', 'environment']}
        getRowActions={(provider) => [
          { label: tCommon('edit'), onClick: () => openEdit(provider) },
          ...(provider.isDefault ? [] : [{ label: t('setDefaultProvider'), onClick: () => setConfirmDefault(provider) }]),
          { label: t('viewProviderEvents'), onClick: () => setEventsProvider(provider) },
          {
            label: provider.status === 'ACTIVE' ? t('deactivateProvider') : t('activateProvider'),
            onClick: () => handleToggleStatus(provider.id, provider.status),
            destructive: provider.status === 'ACTIVE',
          },
        ]}
        meta={{
          onEdit: openEdit,
          onToggleStatus: handleToggleStatus,
          onSetDefault: (provider) => setConfirmDefault(provider),
          onViewEvents: setEventsProvider,
          t,
          tCommon,
        }}
        hasActiveFilters={Boolean(debouncedSearch || filters.hasActiveFilters)}
        onClearFilters={handleClearFilters}
        filterOpen={filters.open}
        onFilterOpenChange={(open) => (open ? filters.openPopover() : filters.closePopover())}
        filterActiveCount={filters.activeCount}
        filterPanel={
          <FilterPopover onApply={handleApplyFilters} onReset={handleResetFilters}>
            <FilterSelectField
              label={t('statusColumn') ?? 'Status'}
              value={filters.draft.status ?? ''}
              onChange={(v) => filters.setDraftField('status', v || undefined)}
              options={[
                { value: 'ACTIVE', label: t('activeStatus') },
                { value: 'INACTIVE', label: t('inactiveStatus') },
              ]}
              placeholder={t('allStatuses')}
            />
          </FilterPopover>
        }
        emptyState={
          <EmptyState
            icon={Settings}
            title={t('noProviders')}
            description={t('noProvidersDesc')}
          />
        }
      />

      <ConfirmDialog
        isOpen={!!confirmToggle}
        onClose={() => setConfirmToggle(null)}
        onConfirm={confirmToggleStatus}
        title={
          confirmToggle?.status === 'ACTIVE'
            ? (t('deactivateProvider') as string)
            : (t('activateProvider') as string)
        }
        message={
          confirmToggle?.status === 'ACTIVE'
            ? (t('deactivateProviderConfirm') as string)
            : (t('activateProviderConfirm') as string)
        }
        confirmLabel={
          confirmToggle?.status === 'ACTIVE'
            ? (t('deactivateProvider') as string)
            : (t('activateProvider') as string)
        }
        variant={confirmToggle?.status === 'ACTIVE' ? 'danger' : 'info'}
        isLoading={updateMutation.isPending}
      />

      <ConfirmDialog
        isOpen={!!confirmDefault}
        onClose={() => setConfirmDefault(null)}
        onConfirm={confirmSetDefault}
        title={t('setDefaultProvider') as string}
        message={t('setDefaultProviderConfirm') as string}
        confirmLabel={t('setDefaultProvider') as string}
        variant="info"
        isLoading={defaultMutation.isPending}
      />
    </PageContainer>
  );
}