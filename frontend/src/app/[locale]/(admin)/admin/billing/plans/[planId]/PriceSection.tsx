// @ts-nocheck
'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { Plus, CreditCard } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { Card, CardHeader, CardContent } from '@/components/shared/Card';
import { FormInput } from '@/components/shared/FormInput';
import { FormSelectField } from '@/components/shared/FormSelectField';
import { FormSheet } from '@/components/shared/FormSheet';
import { DataTable } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { formatCurrency } from '@/lib/utils';
import { formatDateTime } from '@/lib/date';
import type { ColumnDef } from '@tanstack/react-table';
import {
  usePlanPrices,
  useBillingProviders,
  useCreatePlanPrice,
  useUpdatePlanPrice,
  useArchivePlanPrice,
  useSyncPlanPrice,
  minorUnitsToMajor,
} from '@/hooks';
import {
  planPriceSchema,
  type PlanPriceInput,
  type PlanPriceFormValues,
} from '@/schemas';
import type { PlanPrice } from '@/types/billing';
import { PLAN_CURRENCY_CODES } from '@/constants/currencies';

const INTERVAL_OPTIONS = ['month', 'year'] as const;
const STATUS_OPTIONS = ['ACTIVE', 'INACTIVE', 'ARCHIVED'];

function syncStatusBadge(status: string, t: ReturnType<typeof useTranslations<'admin'>>) {
  switch (status) {
    case 'SYNCED':
      return <StatusBadge variant="success" label={t('syncStatusSynced')} dot />;
    case 'SYNCING':
      return <StatusBadge variant="info" label={t('syncStatusSyncing')} dot loading />;
    case 'FAILED':
      return <StatusBadge variant="destructive" label={t('syncStatusFailed')} dot />;
    default:
      return <StatusBadge variant="muted" label={t('syncStatusNotSynced')} dot />;
  }
}

export function PriceSection({ planId }: { planId: string }) {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');

  const { data: prices = [], isLoading } = usePlanPrices(planId);
  const { data: providers = [] } = useBillingProviders();

  const createMutation = useCreatePlanPrice(planId);
  const updateMutation = useUpdatePlanPrice(planId);
  const archiveMutation = useArchivePlanPrice(planId);
  const syncMutation = useSyncPlanPrice(planId);

  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState<PlanPrice | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<PlanPrice | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const form = useForm<PlanPriceFormValues, any, PlanPriceInput>({
    resolver: zodResolver(planPriceSchema),
    defaultValues: {
      providerId: '',
      currency: 'USD',
      amount: '',
      billingInterval: 'month',
      status: 'ACTIVE',
    },
  });

  const resetForm = (price?: PlanPrice) => {
    form.reset({
      providerId: price?.provider?.id ?? providers[0]?.id ?? '',
      currency: (price?.currency ?? 'USD') as (typeof PLAN_CURRENCY_CODES)[number],
      amount: price ? minorUnitsToMajor(price.amount) : '',
      billingInterval: (price?.billingInterval as 'month' | 'year') ?? 'month',
      status: price?.status ?? 'ACTIVE',
    });
  };

  const providerOptions = providers.map((provider) => ({
    value: provider.id,
    label: `${provider.name} (${provider.providerKey})`,
  }));

  // Include legacy currencies (e.g. existing DZD/AED prices) so the select can display them,
  // but validation only allows PLAN_CURRENCY_CODES — saving requires switching to a Paddle-supported currency.
  const currencyOptions = (() => {
    const legacy = prices.map((p) => p.currency).filter((c) => !(PLAN_CURRENCY_CODES as readonly string[]).includes(c));
    const deduped = [...new Set([...legacy, ...PLAN_CURRENCY_CODES])];
    return deduped.map((code) => ({ value: code, label: code }));
  })();

  const intervalLabel = (interval: string) =>
    interval === 'month'
      ? (t('intervalMonth') as string)
      : (t('intervalYear') as string);

  const handleCreate = (data: PlanPriceInput) => {
    createMutation.mutate(data, {
      onSuccess: () => {
        setShowCreate(false);
        form.reset();
      },
    });
  };

  const handleUpdate = (data: PlanPriceInput) => {
    if (!showEdit) return;
    updateMutation.mutate(
      { priceId: showEdit.id, data },
      { onSuccess: () => setShowEdit(null) },
    );
  };

  const priceColumns: ColumnDef<PlanPrice>[] = [
    {
      id: 'amount',
      header: t('priceAmountLabel') as string,
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-muted">
            <CreditCard size={16} className="text-muted-foreground" />
          </div>
          <span className="text-sm font-medium text-foreground">
            {formatCurrency(row.original.amount / 100, row.original.currency)}
            <span className="text-xs text-muted-foreground font-normal">
              {' '}/ {intervalLabel(row.original.billingInterval)}
            </span>
          </span>
        </div>
      ),
    },
    {
      accessorKey: 'currency',
      header: t('priceCurrencyLabel') as string,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">{row.original.currency}</span>
      ),
    },
    {
      id: 'provider',
      header: t('priceProviderLabel') as string,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.provider?.name ?? '—'}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: t('priceStatusLabel') as string,
      cell: ({ row }) => (
        <StatusBadge
          variant={
            row.original.status === 'ACTIVE'
              ? 'success'
              : row.original.status === 'INACTIVE'
                ? 'warning'
                : 'muted'
          }
          label={row.original.status.toLowerCase()}
          dot
        />
      ),
    },
    {
      id: 'syncStatus',
      header: t('syncStatusLabel') as string,
      cell: ({ row }) => {
        const price = row.original;
        const badge = syncStatusBadge(price.syncStatus, t);
        return (
          <div className="flex flex-col items-start gap-1">
            {badge}
            {price.lastSyncedAt && (
              <span className="text-xs text-muted-foreground">
                {t('lastSyncedAt')}: {formatDateTime(price.lastSyncedAt)}
              </span>
            )}
            {price.syncStatus === 'FAILED' && price.lastSyncError && (
              <span
                className="text-xs text-destructive max-w-56 truncate"
                title={price.lastSyncError}
              >
                {price.lastSyncError}
              </span>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <Card>
      <CardHeader
        title={t('tabPrices')}
        subtitle={t('priceAmountHint')}
        action={
          <Button
            leftIcon={<Plus size={16} />}
            onClick={() => {
              resetForm();
              setShowCreate(true);
            }}
          >
            {t('addPrice')}
          </Button>
        }
      />

      {showCreate && (
        <FormSheet
          title={t('createPriceTitle')}
          onClose={() => setShowCreate(false)}
          onSubmit={form.handleSubmit(handleCreate)}
          isSubmitting={createMutation.isPending}
          submitLabel={tCommon('create')}
        >
          {renderPriceForm()}
        </FormSheet>
      )}

      {showEdit && (
        <FormSheet
          title={t('editPriceTitle')}
          onClose={() => {
            setShowEdit(null);
            form.reset();
          }}
          onSubmit={form.handleSubmit(handleUpdate)}
          isSubmitting={updateMutation.isPending}
          submitDisabled={!form.formState.isDirty}
          submitLabel={t('saveLabel')}
        >
          {renderPriceForm()}
        </FormSheet>
      )}

      <CardContent className="p-0">
        <DataTable
          columns={priceColumns}
          data={prices}
          isLoading={isLoading}
          getRowActions={(price) => [
            {
              label: t('editPriceTitle') as string,
              onClick: () => {
                resetForm(price);
                setShowEdit(price);
              },
            },
            ...(price.status !== 'ARCHIVED'
              ? [
                  {
                    label: t('syncPlanPrice') as string,
                    onClick: () => syncMutation.mutate({ priceId: price.id }),
                  },
                ]
              : []),
            {
              label: t('archivePrice') as string,
              onClick: () => setConfirmArchive(price),
              destructive: true,
            },
          ]}
          emptyState={
            <EmptyState
              icon={CreditCard}
              title={t('noPrices')}
              description={t('noPricesDesc')}
            />
          }
        />
      </CardContent>

      <ConfirmDialog
        isOpen={!!confirmArchive}
        onClose={() => setConfirmArchive(null)}
        onConfirm={() => {
          if (!confirmArchive) return;
          archiveMutation.mutate(
            { priceId: confirmArchive.id },
            { onSuccess: () => setConfirmArchive(null) },
          );
        }}
        title={t('archivePrice') as string}
        message={t('archivePriceConfirm') as string}
        confirmLabel={t('archivePrice') as string}
        variant="danger"
        isLoading={archiveMutation.isPending}
      />
    </Card>
  );

  function renderPriceForm() {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <FormSelectField
          label={t('priceProviderLabel')}
          name="providerId"
          control={form.control}
          error={form.formState.errors.providerId}
          options={providerOptions}
          placeholder={tCommon('select')}
          required
        />
        <FormSelectField
          label={t('priceCurrencyLabel')}
          name="currency"
          control={form.control}
          error={form.formState.errors.currency}
          options={currencyOptions}
          placeholder={t('priceCurrencyPlaceholder')}
          required
        />
        <FormInput
          label={t('priceAmountLabel')}
          type="number"
          placeholder={t('priceAmountPlaceholder')}
          error={form.formState.errors.amount?.message}
          {...form.register('amount')}
        />
        <FormSelectField
          label={t('priceIntervalLabel')}
          name="billingInterval"
          control={form.control}
          error={form.formState.errors.billingInterval}
          options={INTERVAL_OPTIONS.map((interval) => ({
            value: interval,
            label: intervalLabel(interval),
          }))}
        />
        <FormSelectField
          label={t('priceStatusLabel')}
          name="status"
          control={form.control}
          error={form.formState.errors.status}
          options={STATUS_OPTIONS.map((status) => ({
            value: status,
            label: status.toLowerCase(),
          }))}
        />
        {/* providerProductId / providerPriceId are managed by the sync service (Paddle) — not user editable.
            Existing values are shown as read-only in the table via sync status if needed. */}
      </div>
    );
  }
}