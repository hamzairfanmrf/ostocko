// @ts-nocheck
'use client';

import { useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { FormSelectField } from '@/components/shared/FormSelectField';
import { FormModal } from '@/components/shared/FormModal';
import { DetailModal } from '@/components/shared/DetailModal';
import { DataTable } from '@/components/shared/DataTable';
import {
  FilterPopover,
  FilterSelectField,
  DateRangeField,
} from '@/components/shared/FilterPopover';
import { Pagination } from '@/components/shared/Pagination';
import { Mail, UserPlus, Trash2, Send } from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { SCOPES } from '@/constants/roles';
import {
  useInvitations,
  useCreateInvitation,
  useRevokeInvitation,
  useResendInvitation,
  useRoles,
  type Invitation,
} from '@/hooks';
import { useRouteListState } from '@/hooks/useRouteListState';
import { useListFilters } from '@/hooks/useListFilters';
import {
  createInvitationSchema,
  type CreateInvitationInput,
} from '@/schemas';
import { useTranslations } from 'next-intl';
import type { SortingState } from '@tanstack/react-table';
import { columns } from './columns';

export default function InvitationsPage() {
  const t = useTranslations('invitations');
  const tCommon = useTranslations('common');
  const tRoles = useTranslations('roles');
  const tFilters = useTranslations('filters');

  const {
    page, pageSize, debouncedSearch, sortBy, order,
    setPage, setPageSize, setSearch, setSortBy, setOrder,
  } = useRouteListState(20, 'createdAt', 'desc');
  const filters = useListFilters();
  const [showInvite, setShowInvite] = useState(false);
  const [showDetail, setShowDetail] = useState<Invitation | null>(null);

  // Queries
  const { data: invitesData, isLoading: loading } = useInvitations({
    page,
    limit: pageSize,
    sortBy,
    order,
    search: debouncedSearch || undefined,
    status: filters.filters.status || undefined,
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

  const { data: rolesData = [] } = useRoles({ scope: SCOPES.ORGANIZATION });
  const roles = rolesData;

  // Mutations
  const createInvitationMutation = useCreateInvitation();
  const revokeInvitationMutation = useRevokeInvitation();
  const resendInvitationMutation = useResendInvitation();

  const invites = invitesData?.data ?? [];
  const totalPages = invitesData?.meta?.totalPages ?? 1;

  // Form
  const inviteForm = useForm<CreateInvitationInput>({
    resolver: zodResolver(createInvitationSchema),
    defaultValues: { email: '', roleId: '' },
  });

  const handleInvite = (data: CreateInvitationInput) => {
    createInvitationMutation.mutate(data, {
      onSuccess: () => {
        setShowInvite(false);
        inviteForm.reset();
        setPage(1);
      },
    });
  };

  const handleCancel = useCallback((id: string) => {
    revokeInvitationMutation.mutate(id);
  }, [revokeInvitationMutation]);

  const handleResend = useCallback((id: string) => {
    resendInvitationMutation.mutate(id);
  }, [resendInvitationMutation]);

  const isExpired = (expiresAt: string) => new Date(expiresAt) < new Date();



  return (
    <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <PageHeader
        title={
          <span>{t('pageTitle')}</span>
        }
        description={t('pageDesc')}
        breadcrumb={[
          { label: t('title') },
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

      {showInvite && (
        <FormModal
          title={t('inviteTeamMember')}
          onClose={() => {
            setShowInvite(false);
            inviteForm.reset();
          }}
          onSubmit={inviteForm.handleSubmit(handleInvite)}
          isSubmitting={createInvitationMutation.isPending}
          submitLabel={t('sendInviteButton')}
        >
          <FormInput
            label={tCommon('email')}
            type="email"
            placeholder={t('emailPlaceholder')}
            leftIcon={<Mail size={16} />}
            error={inviteForm.formState.errors.email?.message}
            {...inviteForm.register('email')}
          />
          <FormSelectField
            label={tCommon('role')}
            name="roleId"
            options={roles.map((r) => ({ value: r.id, label: tRoles(r.name) }))}
            placeholder={t('selectRole')}
            control={inviteForm.control}
            error={inviteForm.formState.errors.roleId}
            required
          />
        </FormModal>
      )}

      {showDetail && (
        <DetailModal
          isOpen={true}
          onClose={() => setShowDetail(null)}
          title={t('invitationDetail')}
          actions={
            <>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Send size={14} />}
                onClick={() => {
                  handleResend(showDetail.id);
                  setShowDetail(null);
                }}
              >
                {t('resend')}
              </Button>
              <Button
                variant="destructive"
                size="sm"
                leftIcon={<Trash2 size={14} />}
                onClick={() => {
                  handleCancel(showDetail.id);
                  setShowDetail(null);
                }}
              >
                {t('revoke')}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div>
              <span className="text-xs text-muted-foreground block mb-1">{tCommon('email')}</span>
              <div className="text-sm text-foreground">{showDetail.email}</div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground block mb-1">{tCommon('role')}</span>
              <div className="text-sm text-foreground">{tRoles(showDetail.role?.name ?? '-')}</div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground block mb-1">{t('statusColumn')}</span>
              <div className="text-sm text-foreground">
                {isExpired(showDetail.expiresAt) ? (
                  <StatusBadge variant="destructive" label={t('expired')} dot />
                ) : (
                  <StatusBadge variant="warning" label={t('pending')} dot />
                )}
              </div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground block mb-1">{t('sentColumn')}</span>
              <div className="text-sm text-foreground">{new Date(showDetail.createdAt).toLocaleDateString()}</div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground block mb-1">{t('expiresColumn')}</span>
              <div className="text-sm text-foreground">{new Date(showDetail.expiresAt).toLocaleDateString()}</div>
            </div>
          </div>
        </DetailModal>
      )}

      <DataTable 
        fillHeight
        columns={columns} 
        data={invites} 
        isLoading={loading} 
        onRowClick={(row) => setShowDetail(row)}
        manualSorting
        sorting={sorting}
        onSortingChange={handleSortingChange}
        getRowActions={(inv) => [
          { label: t('resend'), onClick: () => handleResend(inv.id) },
          { label: t('revoke'), onClick: () => handleCancel(inv.id), destructive: true },
        ]}
        meta={{ t, tRoles, handleResend, handleCancel }}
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
              label={t('statusColumn')}
              value={filters.draft.status ?? ''}
              onChange={(v) => filters.setDraftField('status', v || undefined)}
              options={[
                { value: 'pending', label: t('pending') },
                { value: 'expired', label: t('expired') },
              ]}
              placeholder={t('allStatuses')}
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
        emptyState={
          <EmptyState
            icon={Mail}
            title={t('noInvites')}
            description={t('noInvitesDesc')}
            cta={{ label: t('inviteButton'), onClick: () => setShowInvite(true) }}
          />
        }
      />

      <div className="shrink-0 pt-4">
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={invitesData?.meta?.total}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          disabled={loading}
        />
      </div>
    </PageContainer>
  );
}
