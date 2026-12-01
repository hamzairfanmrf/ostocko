/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useState, useCallback, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { FormSelectField } from '@/components/shared/FormSelectField';
import { FormModal } from '@/components/shared/FormModal';
import { FormSheet } from '@/components/shared/FormSheet';
import { DataTable } from '@/components/shared/DataTable';
import { Pagination } from '@/components/shared/Pagination';
import { Plus, ShieldCheck } from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { columns } from './columns';
import {
  useAdminUsers,
  useCreateAdminUser,
  useUpdateAdminUser,
  useToggleAdminUserActive,
  useResetAdminUserPassword,
  useResetAdminUserTwoFactor,
  useRoles,
  type AdminUser,
} from '@/hooks';
import { useRouteSearch } from '@/hooks/useRouteSearch';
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
import { toast } from '@/lib/toast';
import { useAuth } from '@/lib/auth';

export default function PlatformUsersPage() {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');
  const tRoles = useTranslations('roles');
  const { debouncedSearch, setSearch } = useRouteSearch();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState<AdminUser | null>(null);
  const [showResetPwd, setShowResetPwd] = useState<AdminUser | null>(null);
  const [showConfirmToggle, setShowConfirmToggle] = useState<{ id: string; isActive: boolean } | null>(null);

  // Queries
  const { data: usersData, isLoading: loading } = useAdminUsers({
    page,
    limit: pageSize,
    sortBy: 'createdAt',
    order: 'desc',
    search: debouncedSearch || undefined,
    userType: 'PLATFORM',
  });

  const users = usersData?.data ?? [];
  const totalPages = usersData?.meta?.totalPages ?? 1;

  const { data: roles = [] } = useRoles();

  // Mutations
  const createUserMutation = useCreateAdminUser();
  const updateUserMutation = useUpdateAdminUser();
  const toggleActiveMutation = useToggleAdminUserActive();
  const resetPasswordMutation = useResetAdminUserPassword();
  const resetTwoFactorMutation = useResetAdminUserTwoFactor();
  const [showResetTwoFactor, setShowResetTwoFactor] = useState<AdminUser | null>(null);
  const { user: currentUser } = useAuth();
  const isOwner = currentUser?.role?.name === 'platform_owner';

  const scrollToTop = useCallback(() => {
    const el = document.querySelector('[data-datatable-scroll]') as HTMLElement | null;
    if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    setPage(1);
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [debouncedSearch]);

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
      { onSuccess: () => setShowConfirmToggle(null) },
    );
  };

  const handleCreate = (data: CreateUserInput) => {
    createUserMutation.mutate(
      { ...data },
      {
        onSuccess: () => {
          setShowCreate(false);
          createForm.reset();
          setPage(1);
        },
      },
    );
  };

  const openEdit = useCallback((u: AdminUser) => {
    editForm.reset({
      firstName: u.firstName,
      lastName: u.lastName,
      email: u.email,
      roleId: u.role?.id ?? '',
      emailVerified: u.emailVerified,
      isActive: u.isActive,
    });
    setShowEdit(u);
  }, [editForm]);

  const handleUpdate = (data: UpdateUserInput) => {
    if (!showEdit) return;
    updateUserMutation.mutate(
      { id: showEdit.id, data },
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

  const platformRoles = roles.filter((r) => r.scope === SCOPES.PLATFORM);

  return (
    <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <PageHeader
        title={
          <span>{t('platformUsersTitle')}</span>
        }
        description={t('platformUsersDesc')}
        breadcrumb={[
          { label: t('title'), href: '/admin' },
          { label: t('platformUsersTitle') },
        ]}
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

      {showCreate && (
        <FormSheet
          title={t('createPlatformUserTitle')}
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
              label={t('emailLabel')}
              type="email"
              placeholder={t('emailPlaceholder')}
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
            <FormSelectField
              label={tCommon('role')}
              name="roleId"
              options={[
                { value: '', label: t('defaultRoleOption') },
                ...platformRoles.map((r) => ({ value: r.id, label: tRoles(r.name) })),
              ]}
              control={createForm.control}
              error={createForm.formState.errors.roleId}
            />
            <label className="flex items-center gap-2 text-sm col-span-2">
              <input type="checkbox" {...createForm.register('emailVerified')} className="rounded border-border" />
              <span>{t('markVerifiedLabel') ?? 'Mark email as verified (skip verification email)'}</span>
            </label>
          </div>
        </FormSheet>
      )}

      {showEdit && (
        <FormSheet
          title={t('editPlatformUserTitle')}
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
              placeholder={t('emailPlaceholder')}
              error={editForm.formState.errors.email?.message}
              {...editForm.register('email')}
            />
            <FormSelectField
              label={tCommon('role')}
              name="roleId"
              options={platformRoles.map((r) => ({ value: r.id, label: tRoles(r.name) }))}
              control={editForm.control}
              error={editForm.formState.errors.roleId}
            />
            <label className="flex items-center gap-2 text-sm col-span-2">
              <input type="checkbox" {...editForm.register('emailVerified')} className="rounded border-border" />
              <span>{t('emailVerifiedLabel') ?? 'Email verified'}</span>
            </label>
            <label className="flex items-center gap-2 text-sm col-span-2">
              <input type="checkbox" {...editForm.register('isActive')} className="rounded border-border" />
              <span>{t('activeLabel') ?? 'Active'}</span>
            </label>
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

      <DataTable
        fillHeight
        columns={columns}
        data={users}
        isLoading={loading}
        onRowClick={(row) => openEdit(row)}
        mobileView="cards"
        mobileColumns={['admin', 'role', 'isActive', 'emailVerified']}
        getRowActions={(user) => [
          { label: tCommon('edit'), onClick: () => openEdit(user) },
          {
            label: user.isActive ? t('deactivateUser') : t('activateUser'),
            onClick: () => toggleActive(user.id, user.isActive),
            destructive: user.isActive,
          },
          { label: t('resetPasswordTitle'), onClick: () => setShowResetPwd(user) },
          ...(isOwner ? [{ label: t('resetTwoFactorTitle'), onClick: () => setShowResetTwoFactor(user) }] : []),
        ]}
        meta={{ onEdit: openEdit, onToggle: toggleActive, onResetPassword: setShowResetPwd, t, tCommon, tRoles }}
        hasActiveFilters={Boolean(debouncedSearch)}
        onClearFilters={() => setSearch('')}
        emptyState={
          <EmptyState
            icon={ShieldCheck}
            title={t('noPlatformUsers')}
            description={t('noPlatformUsersDesc')}
          />
        }
      />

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
        isOpen={!!showResetTwoFactor}
        onClose={() => setShowResetTwoFactor(null)}
        onConfirm={() =>
          showResetTwoFactor &&
          resetTwoFactorMutation.mutate(showResetTwoFactor.id, {
            onSuccess: () => {
              toast.success(t('resetTwoFactorDone'));
              setShowResetTwoFactor(null);
            },
          })
        }
        title={t('resetTwoFactorTitle')}
        message={t('resetTwoFactorMessage', { email: showResetTwoFactor?.email ?? '' })}
        confirmLabel={t('resetLabel')}
        variant="danger"
        isLoading={resetTwoFactorMutation.isPending}
      />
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
    </PageContainer>
  );
}
