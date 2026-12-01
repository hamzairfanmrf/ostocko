// @ts-nocheck
/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { SortingState } from '@tanstack/react-table';
import { useDebounce } from '@/hooks/useDebounce';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { FormSearchableSelect } from '@/components/shared/FormSearchableSelect';
import { FormModal } from '@/components/shared/FormModal';
import { FormSheet } from '@/components/shared/FormSheet';
import { DataTable } from '@/components/shared/DataTable';
import {
  FilterPopover,
  FilterSelectField,
  DateRangeField,
} from '@/components/shared/FilterPopover';
import { Pagination } from '@/components/shared/Pagination';
import { Plus } from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { columns } from '@/app/[locale]/(admin)/admin/users/columns';
import {
  useAdminUsers,
  useCreateAdminUser,
  useUpdateAdminUser,
  useToggleAdminUserActive,
  useResetAdminUserPassword,
  useRoles,
  useOrganizations,
  type AdminUser,
  type CreateAdminUserData,
} from '@/hooks';
import { useRouteSearch } from '@/hooks/useRouteSearch';
import { useListFilters } from '@/hooks/useListFilters';
import {
  createUserSchema,
  updateUserSchema,
  adminResetPasswordSchema,
  type CreateUserInput,
  type UpdateUserInput,
  type AdminResetPasswordInput,
} from '@/schemas';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { SCOPES } from '@/constants/roles';
import { useTranslations } from 'next-intl';

export default function OrgUsersPage() {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');
  const tRoles = useTranslations('roles');
  const tFilters = useTranslations('filters');
  const { debouncedSearch, setSearch } = useRouteSearch();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortBy, setSortBy] = useState('createdAt');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const filters = useListFilters({ userType: 'ORGANIZATION' });
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState<AdminUser | null>(null);
  const [showResetPwd, setShowResetPwd] = useState<AdminUser | null>(null);
  const [showConfirmToggle, setShowConfirmToggle] = useState<{ id: string; isActive: boolean } | null>(null);
  const [showVerifyEmail, setShowVerifyEmail] = useState<AdminUser | null>(null);

  // Queries
  const { data: usersData, isLoading: loading } = useAdminUsers({
    page,
    limit: pageSize,
    sortBy,
    order,
    search: debouncedSearch || undefined,
    isActive:
      filters.filters.isActive === 'true'
        ? true
        : filters.filters.isActive === 'false'
          ? false
          : undefined,
    userType: filters.filters.userType || undefined,
    dateField: filters.filters.dateField || undefined,
    dateFrom: filters.filters.dateFrom || undefined,
    dateTo: filters.filters.dateTo || undefined,
  });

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
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [debouncedSearch]);

  const users = usersData?.data ?? [];
  const totalPages = usersData?.meta?.totalPages ?? 1;

  const { data: rolesData = [] } = useRoles();
  const roles = rolesData;

  // — Async org selector: paginated + server search (scales to thousands)
  const [orgSearch, setOrgSearch] = useState('');
  const debouncedOrgSearch = useDebounce(orgSearch, 300);
  const [orgPage, setOrgPage] = useState(1);
  const [orgsAccum, setOrgsAccum] = useState<import('@/types/domain').Organization[]>([]);
  const { data: orgsData, isLoading: orgsLoading, isFetching: orgsFetching } = useOrganizations({
    limit: 20,
    page: orgPage,
    sortBy: 'name',
    order: 'asc',
    search: debouncedOrgSearch || undefined,
  });
  // Reset page when search changes
  useEffect(() => {
    setOrgPage(1);
  }, [debouncedOrgSearch]);
  // Accumulate pages for infinite scroll
  useEffect(() => {
    if (!orgsData?.data) return;
    if (orgPage === 1) setOrgsAccum(orgsData.data);
    else setOrgsAccum((prev) => {
      const seen = new Set(prev.map((o) => o.id));
      const next = orgsData.data.filter((o) => !seen.has(o.id));
      return [...prev, ...next];
    });
  }, [orgsData, orgPage]);
  // Ensure selected org (edit) stays visible even if not in current page/search
  useEffect(() => {
    const id = showEdit?.organization?.id;
    const name = showEdit?.organization?.name;
    if (!id || !name) return;
    setOrgsAccum((prev) => (prev.some((o) => o.id === id) ? prev : [{ id, name } as import('@/types/domain').Organization, ...prev]));
  }, [showEdit]);
  const orgs = useMemo(() => orgsAccum, [orgsAccum]);
  const orgsHasMore = (orgsData?.meta?.totalPages ?? 1) > orgPage;
  const orgsSelectLoading = orgsLoading || orgsFetching;

  // Mutations
  const createUserMutation = useCreateAdminUser();
  const updateUserMutation = useUpdateAdminUser();
  const toggleActiveMutation = useToggleAdminUserActive();
  const resetPasswordMutation = useResetAdminUserPassword();

  const orgRoles = roles.filter((r) => r.scope === SCOPES.ORGANIZATION);

  // Forms
  const createForm = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
  });

  const editForm = useForm<UpdateUserInput>({
    resolver: zodResolver(updateUserSchema),
  });

  const resetPwdForm = useForm<AdminResetPasswordInput>({
    resolver: zodResolver(adminResetPasswordSchema),
  });

  const toggleActive = useCallback((id: string, current: boolean) => {
    setShowConfirmToggle({ id, isActive: current });
  }, []);

  const confirmToggleActive = () => {
    if (!showConfirmToggle) return;
    toggleActiveMutation.mutate(
      { id: showConfirmToggle.id, isActive: showConfirmToggle.isActive },
      {
        onSuccess: () => {
          setShowConfirmToggle(null);
        },
      },
    );
  };

  const confirmVerifyEmail = () => {
    if (!showVerifyEmail) return;
    updateUserMutation.mutate(
      { id: showVerifyEmail.id, data: { emailVerified: true } },
      {
        onSuccess: () => setShowVerifyEmail(null),
      },
    );
  };

  const handleCreate = (data: CreateUserInput) => {
    // organizationId is required for admin user creation
    if (!data.organizationId) {
      createForm.setError('organizationId', {
        type: 'manual',
        message: 'Please select an organization',
      });
      return;
    }

    // Clean up the data - remove empty strings for optional fields
    const cleanedData: CreateAdminUserData = {
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
      password: data.password,
      organizationId: data.organizationId,
    };

    // Only include roleId if it's not empty
    if (data.roleId && data.roleId.trim() !== '') {
      cleanedData.roleId = data.roleId;
    }
    createUserMutation.mutate(cleanedData, {
      onSuccess: () => {
        setShowCreate(false);
        createForm.reset();
        setPage(1);
      },
    });
  };

  const openEdit = useCallback((u: AdminUser) => {
    editForm.reset({
      firstName: u.firstName,
      lastName: u.lastName,
      email: u.email,
      roleId: u.role?.id ?? '',
      organizationId: u.organization?.id ?? '',
    });
    setShowEdit(u);
  }, [editForm]);

  const handleUpdate = (data: UpdateUserInput) => {
    if (!showEdit) return;

    const cleanedData: UpdateUserInput = {
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
    };

    if (data.roleId && data.roleId.trim() !== '') {
      cleanedData.roleId = data.roleId;
    }

    if (data.organizationId && data.organizationId.trim() !== '') {
      cleanedData.organizationId = data.organizationId;
    }

    updateUserMutation.mutate(
      { id: showEdit.id, data: cleanedData },
      {
        onSuccess: () => {
          setShowEdit(null);
          editForm.reset();
        },
      },
    );
  };

  const handleResetPwd = (data: AdminResetPasswordInput) => {
    if (!showResetPwd) return;
    resetPasswordMutation.mutate(
      { id: showResetPwd.id, data },
      {
        onSuccess: () => {
          setShowResetPwd(null);
          resetPwdForm.reset();
        },
      },
    );
  };



  return (
    <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <PageHeader
        title={
          <span>{t('orgUsersTitle')}</span>
        }
        description={t('orgUsersDesc')}
        breadcrumb={[{ label: t('title'), href: '/admin' }, { label: t('userManagement') }]}
        actions={
          <Button
            leftIcon={<Plus size={16} />}
            onClick={() => setShowCreate(true)}
            className="max-sm:h-8 max-sm:px-3 max-sm:text-xs shrink-0"
          >
            User
          </Button>
        }
      />

      <DataTable
        fillHeight
        columns={columns}
        data={users}
        isLoading={loading}
        onRowClick={(row) => openEdit(row)}
        manualSorting
        sorting={sorting}
        onSortingChange={handleSortingChange}
        mobileView="cards"
        mobileColumns={['user', 'organization', 'isActive', 'emailVerified']}
        getRowActions={(user) => [
          { label: tCommon('edit'), onClick: () => openEdit(user) },
          {
            label: user.isActive ? t('deactivateUser') : t('activateUser'),
            onClick: () => toggleActive(user.id, user.isActive),
            destructive: user.isActive,
          },
          ...(!user.emailVerified ? [{ label: t('verifyEmail'), onClick: () => setShowVerifyEmail(user) }] : []),
          { label: t('resetPasswordTitle'), onClick: () => setShowResetPwd(user) },
        ]}
        meta={{ onEdit: openEdit, onToggle: toggleActive, onResetPassword: setShowResetPwd, t, tCommon, tRoles }}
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
              label={tFilters('status')}
              value={filters.draft.userType ?? ''}
              onChange={(v) => filters.setDraftField('userType', v || undefined)}
              options={[
                { value: 'ORGANIZATION', label: 'Organization' },
                { value: 'PLATFORM', label: 'Platform' },
              ]}
              placeholder="All Types"
            />
            <FilterSelectField
              label={t('allStatus')}
              value={filters.draft.isActive ?? ''}
              onChange={(v) => filters.setDraftField('isActive', v || undefined)}
              options={[
                { value: 'true', label: t('activeStatus') },
                { value: 'false', label: t('inactiveStatus') },
              ]}
              placeholder={t('allStatus')}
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
            title={t('noUsers')}
            description={t('noUsersDesc')}
          />
        }
      />

      {showCreate && (
        <FormSheet
          title={t('createOrgUserTitle')}
          onClose={() => {
            setShowCreate(false);
            createForm.reset();
          }}
          onSubmit={createForm.handleSubmit(handleCreate)}
          isSubmitting={createUserMutation.isPending}
          submitLabel={tCommon('create')}
        >
          {orgs.length === 0 && !orgsLoading && (
            <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-md">
              <p className="text-sm text-yellow-800">
                No organizations available. Please create an organization first before creating users.
              </p>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormInput
              label={t('emailLabel')}
              type="email"
              placeholder={t('orgUserEmailPlaceholder')}
              error={createForm.formState.errors.email?.message}
              {...createForm.register('email')}
            />
            <FormInput
              label={t('passwordLabel')}
              type="password"
              placeholder={t('passwordPlaceholder')}
              error={createForm.formState.errors.password?.message}
              {...createForm.register('password')}
            />
            <FormInput
              label={t('firstNameLabel')}
              placeholder={t('firstNamePlaceholder')}
              error={createForm.formState.errors.firstName?.message}
              {...createForm.register('firstName')}
            />
            <FormInput
              label={t('lastNameLabel')}
              placeholder={t('lastNamePlaceholder')}
              error={createForm.formState.errors.lastName?.message}
              {...createForm.register('lastName')}
            />
            <FormSearchableSelect
              label={t('organizationsTitle')}
              name="organizationId"
              options={orgs.map((o) => ({ value: o.id, label: o.name }))}
              placeholder={t('selectOrganization')}
              searchPlaceholder={tCommon('searchPlaceholder') ?? 'Search organizations...'}
              control={createForm.control}
              error={createForm.formState.errors.organizationId}
              required
              onSearch={setOrgSearch}
              isLoading={orgsSelectLoading}
              hasMore={orgsHasMore}
              onLoadMore={() => setOrgPage((p) => p + 1)}
            />
            <FormSearchableSelect
              label={tCommon('role')}
              name="roleId"
              options={orgRoles.map((r) => {
                let label: string;
                try { label = tRoles(r.name as never); } catch { label = r.name.replace(/_/g, ' '); }
                return { value: r.id, label };
              })}
              placeholder={t('selectRole')}
              searchPlaceholder={tCommon('searchPlaceholder') ?? 'Search roles...'}
              control={createForm.control}
              error={createForm.formState.errors.roleId}
            />
          </div>
        </FormSheet>
      )}

      {showEdit && (
        <FormSheet
          title={t('editOrgUserTitle')}
          onClose={() => {
            setShowEdit(null);
            editForm.reset();
          }}
          onSubmit={editForm.handleSubmit(handleUpdate)}
          isSubmitting={updateUserMutation.isPending}
          submitDisabled={!editForm.formState.isDirty}
          submitLabel={t('saveLabel')}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormInput
              label={t('firstNameLabel')}
              placeholder={t('firstNamePlaceholder')}
              error={editForm.formState.errors.firstName?.message}
              {...editForm.register('firstName')}
            />
            <FormInput
              label={t('lastNameLabel')}
              placeholder={t('lastNamePlaceholder')}
              error={editForm.formState.errors.lastName?.message}
              {...editForm.register('lastName')}
            />
            <FormInput
              label={t('emailLabel')}
              type="email"
              placeholder={t('orgUserEmailPlaceholder')}
              error={editForm.formState.errors.email?.message}
              {...editForm.register('email')}
            />
            <FormSearchableSelect
              label={t('organizationsTitle')}
              name="organizationId"
              options={orgs.map((o) => ({ value: o.id, label: o.name }))}
              placeholder={t('selectOrganization')}
              searchPlaceholder={tCommon('searchPlaceholder') ?? 'Search organizations...'}
              control={editForm.control}
              error={editForm.formState.errors.organizationId}
              onSearch={setOrgSearch}
              isLoading={orgsSelectLoading}
              hasMore={orgsHasMore}
              onLoadMore={() => setOrgPage((p) => p + 1)}
            />
            <FormSearchableSelect
              label={tCommon('role')}
              name="roleId"
              options={orgRoles.map((r) => {
                let label: string;
                try { label = tRoles(r.name as never); } catch { label = r.name.replace(/_/g, ' '); }
                return { value: r.id, label };
              })}
              placeholder={t('selectRole')}
              searchPlaceholder={tCommon('searchPlaceholder') ?? 'Search roles...'}
              control={editForm.control}
              error={editForm.formState.errors.roleId}
            />
          </div>
        </FormSheet>
      )}

      {showResetPwd && (
        <FormModal
          title={t('resetPasswordTitle')}
          onClose={() => {
            setShowResetPwd(null);
            resetPwdForm.reset();
          }}
          onSubmit={resetPwdForm.handleSubmit(handleResetPwd)}
          isSubmitting={resetPasswordMutation.isPending}
          submitLabel={t('resetLabel')}
        >
          <FormInput
            label={t('newPasswordLabel2')}
            type="password"
            placeholder={t('newPasswordPlaceholder')}
            error={resetPwdForm.formState.errors.newPassword?.message}
            {...resetPwdForm.register('newPassword')}
          />
        </FormModal>
      )}

      <div className="shrink-0 pt-4">
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={usersData?.meta?.total}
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

      <ConfirmDialog
        isOpen={!!showConfirmToggle}
        onClose={() => setShowConfirmToggle(null)}
        onConfirm={confirmToggleActive}
        title={showConfirmToggle?.isActive ? t('deactivateUser') : t('activateUser')}
        message={
          showConfirmToggle?.isActive
            ? t('deactivateUserConfirm')
            : t('activateUserConfirm')
        }
        confirmLabel={showConfirmToggle?.isActive ? t('deactivateUser') : t('activateUser')}
        variant={showConfirmToggle?.isActive ? 'danger' : 'info'}
        isLoading={toggleActiveMutation.isPending}
      />
      <ConfirmDialog
        isOpen={!!showVerifyEmail}
        onClose={() => setShowVerifyEmail(null)}
        onConfirm={confirmVerifyEmail}
        title={t('verifyEmailTitle')}
        message={t('verifyEmailConfirm', { email: showVerifyEmail?.email ?? '' })}
        confirmLabel={t('verifyEmail')}
        variant="info"
        isLoading={updateUserMutation.isPending}
      />
    </PageContainer>
  );
}
