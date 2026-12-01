// @ts-nocheck
'use client';

import { useCallback, useState } from 'react';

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
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { InviteOrganizationSheet } from '@/components/organization/InviteOrganizationSheet';
import { Building2, UserPlus } from 'lucide-react';
import { useRouteListState } from '@/hooks/useRouteListState';
import { useListFilters } from '@/hooks/useListFilters';
import {
  useOrgInvites,
  useRevokeOrgInvite,
  useResendOrgInvite,
  type OrganizationInvite,
} from '@/hooks/useOrgInvites';
import { useTranslations } from 'next-intl';
import type { SortingState } from '@tanstack/react-table';
import { columns } from './columns';

export default function OrganizationInvitesPage() {
  const t = useTranslations('organizationInvites');
  const tOrg = useTranslations('organization');
  const tFilters = useTranslations('filters');

  const {
    page, pageSize, debouncedSearch, sortBy, order,
    setPage, setPageSize, setSearch, setSortBy, setOrder,
  } = useRouteListState(20, 'createdAt', 'desc');
  const filters = useListFilters();

  const [showInvite, setShowInvite] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<OrganizationInvite | null>(null);

  const { data: invitesData, isLoading: loading } = useOrgInvites({
    page,
    limit: pageSize,
    sortBy,
    order,
    search: debouncedSearch || undefined,
    organizationType: filters.filters.organizationType || undefined,
    dateField: filters.filters.dateField || undefined,
    dateFrom: filters.filters.dateFrom || undefined,
    dateTo: filters.filters.dateTo || undefined,
  });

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

  const revokeMutation = useRevokeOrgInvite();
  const resendMutation = useResendOrgInvite();

  const invites = invitesData?.data ?? [];

  const typeLabel = (type: string) =>
    type === 'PHARMACY' ? tOrg('pharmacy') : type === 'SUPPLIER' ? tOrg('supplier') : type;

  return (
    <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <PageHeader
        title={t('pageTitle')}
        description={t('pageDesc')}
        breadcrumb={[
          { label: tOrg('title'), href: '/app/organization' },
          { label: t('pageTitle') },
        ]}
        actions={
          <Button
            leftIcon={<UserPlus size={16} />}
            onClick={() => setShowInvite(true)}
          >
            {t('inviteButton')}
          </Button>
        }
      />

      <DataTable
        fillHeight
        columns={columns}
        data={invites}
        isLoading={loading}
        manualSorting
        sorting={sorting}
        onSortingChange={handleSortingChange}
        filterOpen={filters.open}
        onFilterOpenChange={(open) => (open ? filters.openPopover() : filters.closePopover())}
        filterActiveCount={filters.activeCount}
        filterPanel={
          <FilterPopover
            onApply={handleApplyFilters}
            onReset={handleResetFilters}
          >
            <FilterSelectField
              label={t('typeColumn')}
              value={filters.draft.organizationType ?? ''}
              onChange={(v) => filters.setDraftField('organizationType', v || undefined)}
              options={[
                { value: 'PHARMACY', label: tOrg('pharmacy') },
                { value: 'SUPPLIER', label: tOrg('supplier') },
              ]}
              placeholder={t('allTypes')}
            />
            <DateRangeField
              dateFieldValue={filters.draft.dateField ?? 'createdAt'}
              onDateFieldChange={(v) => filters.setDraftField('dateField', v || undefined)}
              dateFieldOptions={[
                { value: 'createdAt', label: tFilters('dateFieldCreatedAt') },
                { value: 'expiresAt', label: tFilters('dateFieldExpiresAt') },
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
        getRowActions={(inv) => [
          { label: t('resend'), onClick: () => resendMutation.mutate(inv.id) },
          { label: t('revoke'), onClick: () => setRevokeTarget(inv), destructive: true },
        ]}
        meta={{ t, typeLabel }}
        hasActiveFilters={Boolean(debouncedSearch || filters.hasActiveFilters)}
        onClearFilters={handleClearFilters}
        emptyState={
          <EmptyState
            icon={Building2}
            title={t('noInvites')}
            description={t('noInvitesDesc')}
            cta={{ label: t('inviteButton'), onClick: () => setShowInvite(true) }}
          />
        }
      />

      <div className="shrink-0 pt-4">
        <Pagination
          currentPage={page}
          totalPages={invitesData?.meta?.totalPages ?? 1}
          pageSize={pageSize}
          totalItems={invitesData?.meta?.total}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          disabled={loading}
        />
      </div>

      {revokeTarget && (
        <ConfirmDialog
          isOpen={!!revokeTarget}
          onClose={() => setRevokeTarget(null)}
          onConfirm={() =>
            revokeMutation.mutate(revokeTarget.id, {
              onSuccess: () => setRevokeTarget(null),
            })
          }
          title={t('revokeTitle')}
          message={t('revokeConfirm', { email: revokeTarget.email })}
          confirmLabel={t('revoke')}
          variant="danger"
          isLoading={revokeMutation.isPending}
        />
      )}

      <InviteOrganizationSheet
        isOpen={showInvite}
        onClose={() => setShowInvite(false)}
      />
    </PageContainer>
  );
}
