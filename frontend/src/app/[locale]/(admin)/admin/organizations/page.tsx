// @ts-nocheck
/* eslint-disable react-hooks/incompatible-library */
'use client';

import { useState, useCallback, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import type { SortingState } from '@tanstack/react-table';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { PhoneInput } from '@/components/shared/PhoneInput';
import { FormSelectField } from '@/components/shared/FormSelectField';
import { CountrySelect, StateSelect, CitySelect, MunicipalitySelect } from '@/components/shared/geo/GeoSelect';
import { SearchableSelect } from '@/components/shared/SearchableSelect';
import { CURRENCY_OPTIONS } from '@/constants/currencies';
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
import { columns } from './columns';
import {
  useOrganizations,
  useOrganization,
  useCreateOrganization,
  useUpdateOrganization,
  useToggleOrganizationStatus,
  type Organization,
} from '@/hooks';
import { useRouteSearch } from '@/hooks/useRouteSearch';
import { useListFilters } from '@/hooks/useListFilters';
import {
  createOrganizationSchema,
  updateOrganizationSchema,
  type CreateOrganizationInput,
  type UpdateOrganizationInput,
} from '@/schemas';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { ORG_TYPES } from '@/constants/roles';
import { ROUTES } from '@/constants/routes';

const ORG_TYPE_OPTIONS = [ORG_TYPES.PHARMACY, ORG_TYPES.SUPPLIER];
import { useTranslations } from 'next-intl';

export default function AdminOrganizationsPage() {
  const t = useTranslations('admin');
  const tOrg = useTranslations('organization');
  const tCommon = useTranslations('common');
  const tFilters = useTranslations('filters');
  const router = useRouter();
  const { debouncedSearch, setSearch } = useRouteSearch();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [sortBy, setSortBy] = useState('createdAt');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const filters = useListFilters();
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState<Organization | null>(null);
  const [showConfirmToggle, setShowConfirmToggle] = useState<{ id: string; status: string } | null>(null);
  const [createTab, setCreateTab] = useState<'org' | 'contact' | 'location'>('org');
  const [editTab, setEditTab] = useState<'org' | 'contact' | 'location'>('org');

  // Queries
  const { data: orgsData, isLoading: loading } = useOrganizations({
    page,
    limit: pageSize,
    sortBy,
    order,
    search: debouncedSearch || undefined,
    type: filters.filters.type || undefined,
    status: filters.filters.status || undefined,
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

  // Mutations
  const createOrgMutation = useCreateOrganization();
  const updateOrgMutation = useUpdateOrganization();
  const toggleStatusMutation = useToggleOrganizationStatus();

  const orgs = orgsData?.data ?? [];
  const totalPages = orgsData?.meta?.totalPages ?? 1;

  // Forms
  const createForm = useForm<CreateOrganizationInput>({
    resolver: zodResolver(createOrganizationSchema),
    defaultValues: {
      name: '',
      email: '',
      type: ORG_TYPES.PHARMACY,
      website: '',
      status: 'ACTIVE',
    },
  });

  const editForm = useForm<UpdateOrganizationInput>({
    resolver: zodResolver(updateOrganizationSchema),
  });

  const { data: editOrgDetail } = useOrganization(showEdit?.id ?? '');
  const editMembers = (editOrgDetail as unknown as { members?: Array<{ id: string; firstName: string; lastName: string; email: string; isActive: boolean }> })?.members ?? [];
  const contactUserOptions = editMembers.map((m) => ({ value: m.id, label: `${m.firstName} ${m.lastName} — ${m.email}` }));
  const watchedCountry = editForm.watch('country');
  const watchedState = editForm.watch('state');

  const handleToggleStatus = useCallback((id: string, currentStatus: string) => {
    setShowConfirmToggle({ id, status: currentStatus });
  }, []);

  const confirmToggleStatus = () => {
    if (!showConfirmToggle) return;
    toggleStatusMutation.mutate(
      { id: showConfirmToggle.id, currentStatus: showConfirmToggle.status },
      { onSuccess: () => setShowConfirmToggle(null) },
    );
  };

  const sanitizeOrgPayload = <T extends Record<string, unknown>>(data: T): T => {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) {
      if (v === '' || v === undefined) cleaned[k] = undefined;
      else cleaned[k] = v;
    }
    return cleaned as T;
  };

  const handleCreate = (data: CreateOrganizationInput) => {
    createOrgMutation.mutate(sanitizeOrgPayload(data) as CreateOrganizationInput, {
      onSuccess: () => {
        setShowCreate(false);
        createForm.reset();
        setPage(1);
      },
    });
  };

  const handleUpdate = (data: UpdateOrganizationInput) => {
    if (!showEdit) return;
    updateOrgMutation.mutate(
      { id: showEdit.id, data: sanitizeOrgPayload(data) as UpdateOrganizationInput },
      {
        onSuccess: () => {
          setShowEdit(null);
          editForm.reset();
        },
      },
    );
  };

  const openEdit = useCallback((org: Organization) => {
    editForm.reset({
      name: org.name,
      email: org.email,
      type: org.type as 'PHARMACY' | 'SUPPLIER',
      website: (org as unknown as Record<string, unknown>).website as string ?? '',
      phone: (org as unknown as Record<string, unknown>).phone as string ?? '',
      address: (org as unknown as Record<string, unknown>).address as string ?? '',
      city: (org as unknown as Record<string, unknown>).city as string ?? '',
      municipality: (org as unknown as Record<string, unknown>).municipality as string ?? '',
      state: (org as unknown as Record<string, unknown>).state as string ?? '',
      country: (org as unknown as Record<string, unknown>).country as string ?? '',
      pinCode: (org as unknown as Record<string, unknown>).pinCode as string ?? '',
      taxId: (org as unknown as Record<string, unknown>).taxId as string ?? '',
      logoUrl: (org as unknown as Record<string, unknown>).logoUrl as string ?? '',
      contactUserId: (org as unknown as Record<string, unknown>).contactUserId as string ?? (org as unknown as Record<string, unknown>).contactUser as unknown as { id: string } | undefined ? ((org as unknown as { contactUser?: { id: string } }).contactUser?.id ?? '') : '',
      currency: (org as unknown as Record<string, unknown>).currency as string ?? '',
      discoveryScope: (org as unknown as Record<string, unknown>).discoveryScope as string ?? undefined,
    } as UpdateOrganizationInput);
    setShowEdit(org);
  }, [editForm]);



  return (
    <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <PageHeader
        title={
          <span>{t('organizationsTitle')}</span>
        }
        description={t('organizationsDesc')}
        breadcrumb={[
          { label: t('title'), href: '/admin' },
          { label: t('organizationsTitle') },
        ]}
        actions={
          <Button
            leftIcon={<Plus size={16} />}
            onClick={() => setShowCreate(true)}
            className="max-sm:h-8 max-sm:px-3 max-sm:text-xs shrink-0"
          >
            Organization
          </Button>
        }
      />

      {showCreate && (
        <FormSheet
          title={t('createOrganizationTitle')}
          onClose={() => {
            setShowCreate(false);
            createForm.reset();
          }}
          onSubmit={createForm.handleSubmit(handleCreate)}
          isSubmitting={createOrgMutation.isPending}
          submitLabel={tCommon('create')}
        >
          <div className="space-y-4">
            <div className="flex items-center gap-6 border-b border-border">
              {[
                { key: 'org' as const, label: tOrg('tabOrganization') },
                { key: 'location' as const, label: tOrg('tabLocation') },
              ].map((tab) => (
                <button key={tab.key} type="button" onClick={() => setCreateTab(tab.key as 'org' | 'location')} className={`pb-2.5 text-sm font-medium border-b-2 whitespace-nowrap ${createTab === tab.key ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>{tab.label}</button>
              ))}
            </div>
            {createTab === 'org' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                <FormInput label={t('organizationNameLabel')} placeholder={t('organizationNamePlaceholder')} error={createForm.formState.errors.name?.message} {...createForm.register('name')} />
                <FormInput label={t('organizationEmailLabel')} type="email" placeholder={t('organizationEmailPlaceholder')} error={createForm.formState.errors.email?.message} {...createForm.register('email')} />
                <FormSelectField label={t('organizationTypeLabel')} name="type" options={ORG_TYPE_OPTIONS.map((type) => ({ value: type, label: type }))} control={createForm.control} error={createForm.formState.errors.type} required />
                <FormInput label={t('organizationWebsiteLabel')} placeholder={t('organizationWebsitePlaceholder')} error={createForm.formState.errors.website?.message} {...createForm.register('website')} />
                <FormSelectField label={t('organizationStatusLabel')} name="status" options={[{ value: 'ACTIVE', label: t('activeStatus') },{ value: 'INACTIVE', label: t('inactiveStatus') },{ value: 'PENDING_APPROVAL', label: t('pendingApprovalStatus') }]} control={createForm.control} error={createForm.formState.errors.status} />
                <FormInput label={t('taxId')} placeholder={t('taxIdPlaceholder')} error={createForm.formState.errors.taxId?.message} {...createForm.register('taxId')} />
                <Controller name="phone" control={createForm.control} render={({ field }) => (<PhoneInput id="create-phone" label={t('phoneLabel')} placeholder={t('phonePlaceholder')} value={field.value ?? ''} onChange={field.onChange} onBlur={field.onBlur} error={createForm.formState.errors.phone?.message} />)} />
                <Controller name="currency" control={createForm.control} render={({ field }) => (<SearchableSelect label={t('currencyLabel')} value={field.value ?? ''} onChange={(v) => field.onChange(Array.isArray(v) ? v[0] ?? '' : v)} options={CURRENCY_OPTIONS} placeholder="USD" searchPlaceholder={tCommon('searchPlaceholder')} error={createForm.formState.errors.currency?.message} />)} />
                <FormSelectField label={t('discoveryScopeLabel')} name="discoveryScope" options={[{ value: 'CITY', label: 'CITY' },{ value: 'MUNICIPALITY', label: 'MUNICIPALITY' },{ value: 'STATE', label: 'STATE' },{ value: 'COUNTRY', label: 'COUNTRY' },{ value: 'ANYWHERE', label: 'ANYWHERE' }]} control={createForm.control} error={createForm.formState.errors.discoveryScope} />
              </div>
            )}
            {createTab === 'location' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                <Controller name="country" control={createForm.control} render={({ field }) => (<CountrySelect value={field.value ?? ''} onChange={(v) => field.onChange(v)} label={t('countryLabel')} error={createForm.formState.errors.country?.message} placeholder={t('countryPlaceholder')} />)} />
                <Controller name="state" control={createForm.control} render={({ field }) => (<StateSelect country={createForm.watch('country') ?? ''} value={field.value ?? ''} onChange={(v) => field.onChange(v)} label={t('state') ?? 'State'} error={createForm.formState.errors.state?.message} />)} />
                <Controller name="city" control={createForm.control} render={({ field }) => (<CitySelect country={createForm.watch('country') ?? ''} state={createForm.watch('state') ?? ''} value={field.value ?? ''} onChange={(v) => field.onChange(v)} label={t('cityLabel')} error={createForm.formState.errors.city?.message} />)} />
                <Controller name="municipality" control={createForm.control} render={({ field }) => (<MunicipalitySelect country={createForm.watch('country') ?? ''} state={createForm.watch('state') ?? ''} value={field.value ?? ''} onChange={field.onChange} label={t('municipalityLabel') ?? 'Municipality'} error={createForm.formState.errors.municipality?.message} />)} />
                <FormInput label={t('pinCodeLabel') ?? 'Pin code'} error={createForm.formState.errors.pinCode?.message} {...createForm.register('pinCode')} />
                <div className="md:col-span-2"><FormTextarea label={t('addressLabel')} placeholder={t('addressPlaceholder')} rows={3} value={createForm.watch('address') ?? ''} onChange={(e) => createForm.setValue('address', e.target.value, { shouldDirty: true })} error={createForm.formState.errors.address?.message} /></div>
              </div>
            )}
          </div>
        </FormSheet>
        )}

      {showEdit && (
        <FormSheet
          title={t('editOrganizationTitle')}
          onClose={() => {
            setShowEdit(null);
            editForm.reset();
          }}
          onSubmit={editForm.handleSubmit(handleUpdate)}
          isSubmitting={updateOrgMutation.isPending}
          submitDisabled={!editForm.formState.isDirty}
          submitLabel={t('saveLabel')}
        >
          <div className="space-y-4">
            <div className="flex items-center gap-6 border-b border-border">
              {[{ key: 'org' as const, label: tOrg('tabOrganization') },{ key: 'contact' as const, label: tOrg('tabContact') },{ key: 'location' as const, label: tOrg('tabLocation') }].map((tab) => (
                <button key={tab.key} type="button" onClick={() => setEditTab(tab.key)} className={`pb-2.5 text-sm font-medium border-b-2 whitespace-nowrap ${editTab === tab.key ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>{tab.label}</button>
              ))}
            </div>
            {editTab === 'org' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <FormInput label={t('organizationNameLabel')} placeholder={t('organizationNamePlaceholder')} error={editForm.formState.errors.name?.message} {...editForm.register('name')} />
              <FormInput label={t('organizationEmailLabel')} type="email" placeholder={t('organizationEmailPlaceholder')} error={editForm.formState.errors.email?.message} {...editForm.register('email')} />
              <FormSelectField label={t('organizationTypeLabel')} name="type" options={ORG_TYPE_OPTIONS.map((type) => ({ value: type, label: type }))} control={editForm.control} error={editForm.formState.errors.type} required />
              <FormInput label={t('organizationWebsiteLabel')} placeholder={t('organizationWebsitePlaceholder')} error={editForm.formState.errors.website?.message} {...editForm.register('website')} />
              <FormInput label={t('taxId')} placeholder={t('taxIdPlaceholder')} error={editForm.formState.errors.taxId?.message} {...editForm.register('taxId')} />
              <Controller name="phone" control={editForm.control} render={({ field }) => (<PhoneInput id="phone" label={t('phoneLabel')} placeholder={t('phonePlaceholder')} value={field.value ?? ''} onChange={field.onChange} onBlur={field.onBlur} error={editForm.formState.errors.phone?.message} />)} />
              <Controller name="currency" control={editForm.control} render={({ field }) => (<SearchableSelect label={t('currencyLabel')} value={field.value ?? ''} onChange={(v) => field.onChange(Array.isArray(v) ? v[0] ?? '' : v)} options={CURRENCY_OPTIONS} placeholder="USD" searchPlaceholder={tCommon('searchPlaceholder')} error={editForm.formState.errors.currency?.message} />)} />
              <FormSelectField
                label={t('discoveryScopeLabel')}
                name="discoveryScope"
                options={[
                  { value: 'CITY', label: 'CITY' },
                  { value: 'MUNICIPALITY', label: 'MUNICIPALITY' },
                  { value: 'STATE', label: 'STATE' },
                  { value: 'COUNTRY', label: 'COUNTRY' },
                  { value: 'ANYWHERE', label: 'ANYWHERE' },
                ]}
                control={editForm.control}
                error={editForm.formState.errors.discoveryScope}
              />
            </div>
            )}
            {editTab === 'contact' && (
              <div className="pt-2">
                <Controller name="contactUserId" control={editForm.control} render={({ field }) => (<SearchableSelect label={tOrg('contactPerson')} value={field.value ?? ''} onChange={(v) => field.onChange(Array.isArray(v) ? v[0] ?? '' : v)} options={contactUserOptions} placeholder={contactUserOptions.length ? tOrg('selectContactPerson') : tOrg('noMembersAvailable')} error={editForm.formState.errors.contactUserId?.message} searchPlaceholder={tCommon('searchPlaceholder')} />)} />
              </div>
            )}
            {editTab === 'location' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                <Controller name="country" control={editForm.control} render={({ field }) => (<CountrySelect value={field.value ?? ''} onChange={(v) => field.onChange(v)} label={t('countryLabel')} error={editForm.formState.errors.country?.message} placeholder={t('countryPlaceholder')} />)} />
                <Controller name="state" control={editForm.control} render={({ field }) => (<StateSelect country={watchedCountry ?? ''} value={field.value ?? ''} onChange={(v) => field.onChange(v)} label={t('state') ?? 'State'} error={editForm.formState.errors.state?.message} />)} />
                <Controller name="city" control={editForm.control} render={({ field }) => (<CitySelect country={watchedCountry ?? ''} state={watchedState ?? ''} value={field.value ?? ''} onChange={(v) => field.onChange(v)} label={t('cityLabel')} error={editForm.formState.errors.city?.message} />)} />
                <Controller name="municipality" control={editForm.control} render={({ field }) => (<MunicipalitySelect country={watchedCountry ?? ''} state={watchedState ?? ''} value={field.value ?? ''} onChange={field.onChange} label={t('municipalityLabel') ?? 'Municipality'} error={editForm.formState.errors.municipality?.message} />)} />
                <FormInput label={t('pinCodeLabel') ?? 'Pin code'} error={editForm.formState.errors.pinCode?.message} {...editForm.register('pinCode')} />
                <div className="md:col-span-2"><FormTextarea label={t('addressLabel')} placeholder={t('addressPlaceholder')} rows={3} value={editForm.watch('address') ?? ''} onChange={(e) => editForm.setValue('address', e.target.value, { shouldDirty: true })} error={editForm.formState.errors.address?.message} /></div>
              </div>
            )}
          </div>
        </FormSheet>
      )}

      <DataTable
        fillHeight
        columns={columns}
        data={orgs}
        isLoading={loading}
        onRowClick={(row) => router.push(ROUTES.ADMIN_ORGANIZATION_DETAIL(row.id))}
        manualSorting
        sorting={sorting}
        onSortingChange={handleSortingChange}
        mobileView="cards"
        mobileColumns={['name', 'type', 'status', 'owner']}
        getRowActions={(org) => [
          { label: tCommon('edit'), onClick: () => openEdit(org) },
          {
            label: org.status === 'ACTIVE' ? t('deactivateOrganization') : t('activateOrganization'),
            onClick: () => handleToggleStatus(org.id, org.status),
            destructive: org.status === 'ACTIVE',
          },
        ]}
        meta={{ onEdit: openEdit, onToggleStatus: handleToggleStatus, router, t, tCommon }}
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
              label={t('organizationTypeLabel')}
              value={filters.draft.type ?? ''}
              onChange={(v) => filters.setDraftField('type', v || undefined)}
              options={ORG_TYPE_OPTIONS.map((type) => ({ value: type, label: type }))}
              placeholder={t('allTypes')}
            />
            <FilterSelectField
              label={tFilters('status')}
              value={filters.draft.status ?? ''}
              onChange={(v) => filters.setDraftField('status', v || undefined)}
              options={[
                { value: 'ACTIVE', label: t('activeStatus') },
                { value: 'INACTIVE', label: t('inactiveStatus') },
                { value: 'PENDING_APPROVAL', label: t('pendingApprovalStatus') },
                { value: 'SUSPENDED', label: t('suspendedStatus') },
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
            icon={Plus}
            title={t('noOrganizationsListTitle')}
            description={t('noOrganizationsListDesc')}
          />
        }
      />

      <div className="shrink-0 pt-4">
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={orgsData?.meta?.total}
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
        onConfirm={confirmToggleStatus}
        title={showConfirmToggle?.status === 'ACTIVE' ? t('deactivateOrganization') : t('activateOrganization')}
        message={
          showConfirmToggle?.status === 'ACTIVE'
            ? t('deactivateOrgConfirm')
            : t('activateOrgConfirm')
        }
        confirmLabel={showConfirmToggle?.status === 'ACTIVE' ? t('deactivateOrganization') : t('activateOrganization')}
        variant={showConfirmToggle?.status === 'ACTIVE' ? 'danger' : 'info'}
        isLoading={toggleStatusMutation.isPending}
      />
    </PageContainer>
  );
}
