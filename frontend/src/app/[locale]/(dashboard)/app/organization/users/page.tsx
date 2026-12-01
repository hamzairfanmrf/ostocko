// @ts-nocheck
'use client';

import { useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { useTranslations } from 'next-intl';
import type { SortingState } from '@tanstack/react-table';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { FormSelectField } from '@/components/shared/FormSelectField';
import { FormModal } from '@/components/shared/FormModal';
import { FormSheet } from '@/components/shared/FormSheet';
import { DataTable, ActionMenuCell } from '@/components/shared/DataTable';
import {
  FilterPopover,
  FilterSelectField,
  DateRangeField,
} from '@/components/shared/FilterPopover';
import { Pagination } from '@/components/shared/Pagination';
import { UserPlus, Mail, Plus } from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { SCOPES } from '@/constants/roles';
import {
  useUsers,
  useCreateUser,
  useUpdateUser,
  useToggleUserActive,
  useResetUserPassword,
  useRoles,
  useCreateInvitation,
  type User,
  type CreateUserData,
} from '@/hooks';
import { useRouteListState } from '@/hooks/useRouteListState';
import { useListFilters } from '@/hooks/useListFilters';
import {
  createUserSchema,
  updateUserSchema,
  adminResetPasswordSchema,
  createInvitationSchema,
  type CreateUserInput,
  type UpdateUserInput,
  type AdminResetPasswordInput,
  type CreateInvitationInput,
} from '@/schemas';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { columns } from './columns';


export default function UsersPage() {
  const t = useTranslations('users');
  const tCommon = useTranslations('common');
  const tOrg = useTranslations('organization');
  const tRoles = useTranslations('roles');
  const tFilters = useTranslations('filters');

  const {
    page, pageSize, debouncedSearch,
    setPage, setPageSize, setSearch, setSortBy, setOrder, sortBy, order,
  } = useRouteListState(20, 'createdAt', 'desc');
  const filters = useListFilters();
  const [showInvite, setShowInvite] = useState(false);
  const [showEdit, setShowEdit] = useState<User | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showResetPwd, setShowResetPwd] = useState<User | null>(null);
  const [showConfirmToggle, setShowConfirmToggle] = useState<{ id: string; isActive: boolean } | null>(null);

  // Queries
  const { data: usersData, isLoading: loading } = useUsers({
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
  const createUserMutation = useCreateUser();
  const updateUserMutation = useUpdateUser();
  const toggleActiveMutation = useToggleUserActive();
  const resetPasswordMutation = useResetUserPassword();
  const createInvitationMutation = useCreateInvitation();

  const users = usersData?.data ?? [];
  const totalPages = usersData?.meta?.totalPages ?? 1;

  // Forms
  const inviteForm = useForm<CreateInvitationInput>({
    resolver: zodResolver(createInvitationSchema),
    defaultValues: { email: '', roleId: '' },
  });

  const createForm = useForm<CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { email: '', firstName: '', lastName: '', password: '', roleId: '' },
  });

  const editForm = useForm<UpdateUserInput>({
    resolver: zodResolver(updateUserSchema),
  });

  const resetPwdForm = useForm<AdminResetPasswordInput>({
    resolver: zodResolver(adminResetPasswordSchema),
    defaultValues: { newPassword: '' },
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

  const handleInvite = (data: CreateInvitationInput) => {
    createInvitationMutation.mutate(data, {
      onSuccess: () => {
        setShowInvite(false);
        inviteForm.reset();
      },
    });
  };

  const handleCreate = (data: CreateUserInput) => {
    // Clean up the data - remove empty strings for optional fields
    // Note: organizationId is NOT sent to /api/users - it uses the current user's org context
    const cleanedData: CreateUserData = {
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
      password: data.password,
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

  const openEdit = useCallback((u: User) => {
    editForm.reset({
      firstName: u.firstName,
      lastName: u.lastName,
      email: u.email,
      roleId: u.role?.id ?? '',
    });
    setShowEdit(u);
  }, [editForm]);

  const handleUpdate = (data: UpdateUserInput) => {
    if (!showEdit) return;

    const cleanedData: Partial<UpdateUserInput> = {
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
    };

    if (data.roleId && data.roleId.trim() !== '') {
      cleanedData.roleId = data.roleId;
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
            <>{t('userManagementTitle')}</>
          }
          description={t('userManagementDesc')}
          breadcrumb={[{ label: tOrg('title'), href: '/app/organization' }, { label: t('title') }]}
          actions={
            <>
              <div className="hidden sm:flex gap-2">
                <Button leftIcon={<UserPlus size={16} />} variant="outline" onClick={() => setShowInvite(true)}>{t('inviteButton')}</Button>
                <Button leftIcon={<Plus size={16} />} onClick={() => setShowCreate(true)}>User</Button>
              </div>
              <div className="sm:hidden">
                <ActionMenuCell actions={[
                  { label: t('inviteButton'), onClick: () => setShowInvite(true) },
                  { label: 'User', onClick: () => setShowCreate(true) }
                ]} />
              </div>
            </>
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
            submitLabel={t('sendInvite')}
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

         {showCreate && (
          <FormSheet
            title={t('createUserTitle')}
            onClose={() => {
              setShowCreate(false);
              createForm.reset();
            }}
            onSubmit={createForm.handleSubmit(handleCreate)}
            isSubmitting={createUserMutation.isPending}
            submitLabel={tCommon('create')}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormInput
                label={t('firstName')}
                placeholder={t('firstNamePlaceholder')}
                error={createForm.formState.errors.firstName?.message}
                {...createForm.register('firstName')}
              />
              <FormInput
                label={t('lastName')}
                placeholder={t('lastNamePlaceholder')}
                error={createForm.formState.errors.lastName?.message}
                {...createForm.register('lastName')}
              />
              <FormInput
                label={tCommon('email')}
                type="email"
                placeholder={t('userEmailPlaceholder')}
                error={createForm.formState.errors.email?.message}
                {...createForm.register('email')}
              />
              <FormInput
                label={t('passwordPlaceholder')}
                type="password"
                placeholder={t('passwordPlaceholder')}
                error={createForm.formState.errors.password?.message}
                {...createForm.register('password')}
              />
              <FormSelectField
                label={tCommon('role')}
                name="roleId"
                options={roles.map((r) => ({ value: r.id, label: tRoles(r.name) }))}
                placeholder={t('selectRole')}
                control={createForm.control}
                error={createForm.formState.errors.roleId}
              />
            </div>
          </FormSheet>
        )}

        {showEdit && (
          <FormSheet
            title={t('editUserTitle')}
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
                label={t('firstName')}
                placeholder={t('firstNamePlaceholder')}
                error={editForm.formState.errors.firstName?.message}
                {...editForm.register('firstName')}
              />
              <FormInput
                label={t('lastName')}
                placeholder={t('lastNamePlaceholder')}
                error={editForm.formState.errors.lastName?.message}
                {...editForm.register('lastName')}
              />
              <FormInput
                label={tCommon('email')}
                type="email"
                placeholder={t('userEmailPlaceholder')}
                error={editForm.formState.errors.email?.message}
                {...editForm.register('email')}
              />
              <FormSelectField
                label={tCommon('role')}
                name="roleId"
                options={roles.map((r) => ({ value: r.id, label: tRoles(r.name) }))}
                placeholder={t('selectRole')}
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
            label={t('newPasswordLabel')}
            type="password"
            placeholder={t('newPasswordPlaceholder')}
            error={resetPwdForm.formState.errors.newPassword?.message}
            {...resetPwdForm.register('newPassword')}
          />
          </FormModal>
        )}

        <DataTable 
          fillHeight
          columns={columns} 
          data={users} 
          isLoading={loading} 
          onRowClick={(row) => openEdit(row)}
          manualSorting
          sorting={sorting}
          onSortingChange={handleSortingChange}
          getRowActions={(user) => [
            { label: tCommon('edit'), onClick: () => openEdit(user) },
            ...(user.isOwner
              ? []
              : [
                  {
                    label: user.isActive ? t('deactivate') : t('activate'),
                    onClick: () => toggleActive(user.id, user.isActive),
                    destructive: user.isActive,
                  },
                  {
                    label: t('resetPasswordTitle'),
                    onClick: () => setShowResetPwd(user),
                  },
                ]),
          ]}
          meta={{ t, tCommon, tRoles, openEdit, toggleActive, setShowResetPwd }}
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
                value={filters.draft.isActive ?? ''}
                onChange={(v) => filters.setDraftField('isActive', v || undefined)}
                options={[
                  { value: 'true', label: t('active') },
                  { value: 'false', label: t('inactive') },
                ]}
                placeholder={t('allStatuses')}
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
              icon={UserPlus}
              title={t('noUsers')}
              description={t('noUsersDesc')}
              cta={{ label: t('inviteButton'), onClick: () => setShowInvite(true) }}
            />
          }
        />

        <div className="shrink-0 pt-4">
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={usersData?.meta?.total}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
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
              ? t('deactivateConfirm')
              : t('activateConfirm')
          }
          confirmLabel={showConfirmToggle?.isActive ? t('deactivate') : t('activate')}
          variant={showConfirmToggle?.isActive ? 'danger' : 'info'}
          isLoading={toggleActiveMutation.isPending}
        />
    </PageContainer>
  );
}
