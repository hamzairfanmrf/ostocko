'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { FormSelect } from '@/components/shared/FormSelect';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { FormModal } from '@/components/shared/FormModal';
import { DatePicker } from '@/components/ui/date-picker';
import { ActionMenuCell } from '@/components/shared/DataTable';
import {
  useAdminCancelSubscription,
  useAdminPauseSubscription,
  useAdminResumeSubscription,
  useAdminChangePlan,
  useAdminRenewSubscription,
  useAdminResetUsage,
  useAdminReconcileSubscription,
  useBillingPlans,
} from '@/hooks';
import type { AdminSubscriptionDetail } from '@/hooks/useBilling';
import { minorUnitsToMajor } from '@/hooks/useBilling';

const ACTIVE_STATUSES = ['ACTIVE', 'TRIALING', 'PAST_DUE'];

interface SubscriptionActionsProps {
  subscription: AdminSubscriptionDetail;
}

type CancelMode = 'next_billing_period' | 'immediately';

export function SubscriptionActions({ subscription }: SubscriptionActionsProps) {
  const t = useTranslations('admin');

  const cancelMutation = useAdminCancelSubscription();
  const pauseMutation = useAdminPauseSubscription();
  const resumeMutation = useAdminResumeSubscription();
  const changePlanMutation = useAdminChangePlan();
  const renewMutation = useAdminRenewSubscription();
  const resetUsageMutation = useAdminResetUsage();
  const reconcileMutation = useAdminReconcileSubscription();

  const [dialog, setDialog] = useState<
    'cancel' | 'changePlan' | 'renew' | 'resetUsage' | 'pause' | 'resume' | 'reconcile' | null
  >(null);

  const isManual = subscription.billingSource === 'MANUAL';
  const status = subscription.status;
  const isActive = ACTIVE_STATUSES.includes(status);

  const handleClose = () => {
    const busy =
      cancelMutation.isPending ||
      pauseMutation.isPending ||
      resumeMutation.isPending ||
      changePlanMutation.isPending ||
      renewMutation.isPending ||
      resetUsageMutation.isPending ||
      reconcileMutation.isPending;
    if (busy) return;
    setDialog(null);
  };

  const actions = [
    ...(isActive && !isManual
      ? [{ label: t('reconcile'), onClick: () => setDialog('reconcile') }]
      : []),
    ...(isActive
      ? [{ label: t('changePlan'), onClick: () => setDialog('changePlan') }]
      : []),
    ...(isActive && status !== 'PAUSED'
      ? [{ label: t('pauseSubscription'), onClick: () => setDialog('pause') }]
      : []),
    ...(status === 'PAUSED'
      ? [{ label: t('resumeSubscription'), onClick: () => setDialog('resume') }]
      : []),
    ...(isManual && isActive
      ? [{ label: t('renewSubscription'), onClick: () => setDialog('renew') }]
      : []),
    ...(isActive
      ? [{ label: t('resetUsage'), onClick: () => setDialog('resetUsage') }]
      : []),
    ...(isActive
      ? [
          {
            label: t('cancelSubscription'),
            onClick: () => setDialog('cancel'),
            destructive: true,
          },
        ]
      : []),
  ];

  return (
    <>
      <ActionMenuCell actions={actions} />
      <CancelDialog
        isOpen={dialog === 'cancel'}
        onClose={handleClose}
        subscription={subscription}
        mutation={cancelMutation}
        t={t}
      />
      <ChangePlanDialog
        isOpen={dialog === 'changePlan'}
        onClose={handleClose}
        subscription={subscription}
        mutation={changePlanMutation}
        t={t}
      />
      <RenewDialog
        isOpen={dialog === 'renew'}
        onClose={handleClose}
        subscription={subscription}
        mutation={renewMutation}
        t={t}
      />
      <ResetUsageDialog
        isOpen={dialog === 'resetUsage'}
        onClose={handleClose}
        subscription={subscription}
        mutation={resetUsageMutation}
        t={t}
      />
      <ConfirmDialog
        isOpen={dialog === 'pause'}
        onClose={handleClose}
        onConfirm={() => pauseMutation.mutate({ id: subscription.id }, { onSuccess: handleClose })}
        title={t('pauseDialogTitle')}
        message={t('pauseDialogMessage', { org: subscription.organization.name })}
        confirmLabel={t('pauseConfirm')}
        variant="warning"
        isLoading={pauseMutation.isPending}
      />
      <ConfirmDialog
        isOpen={dialog === 'resume'}
        onClose={handleClose}
        onConfirm={() => resumeMutation.mutate({ id: subscription.id }, { onSuccess: handleClose })}
        title={t('resumeDialogTitle')}
        message={t('resumeDialogMessage', { org: subscription.organization.name })}
        confirmLabel={t('resumeConfirm')}
        variant="info"
        isLoading={resumeMutation.isPending}
      />
      <ConfirmDialog
        isOpen={dialog === 'reconcile'}
        onClose={handleClose}
        onConfirm={() =>
          reconcileMutation.mutate({ id: subscription.id }, { onSuccess: handleClose })
        }
        title={t('reconcileDialogTitle')}
        message={t('reconcileDialogMessage', {
          org: subscription.organization.name,
          provider: subscription.provider?.name ?? '',
        })}
        confirmLabel={t('reconcileConfirm')}
        variant="info"
        isLoading={reconcileMutation.isPending}
      />
    </>
  );
}

function CancelDialog({
  isOpen,
  onClose,
  subscription,
  mutation,
  t,
}: {
  isOpen: boolean;
  onClose: () => void;
  subscription: AdminSubscriptionDetail;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mutation: any;
  t: ReturnType<typeof useTranslations<"admin">>;
}) {
  const [mode, setMode] = useState<CancelMode>('next_billing_period');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (isOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMode('next_billing_period');
      setReason('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    mutation.mutate(
      { id: subscription.id, data: { effectiveFrom: mode, reason: reason || undefined } },
      { onSuccess: onClose },
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget && !mutation.isPending) onClose();
      }}
    >
      <div
        className="max-w-md w-full flex flex-col bg-card rounded-card shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-6">
          <h3 className="text-xl font-semibold text-foreground">
            {t('cancelDialogTitle')}
          </h3>
          <p className="text-sm text-muted-foreground leading-relaxed mt-1">
            {t('cancelDialogMessage', {
              org: subscription.organization.name,
              plan: subscription.plan.name,
            })}
          </p>

          <div className="mt-5 space-y-3">
            <label
              className={`flex items-start gap-3 rounded-card border p-4 cursor-pointer transition-colors ${
                mode === 'next_billing_period'
                  ? 'border-primary bg-primary/5'
                  : 'border-border hover:border-border'
              }`}
            >
              <input
                type="radio"
                name="cancel-mode"
                className="mt-1"
                style={{ accentColor: 'var(--color-primary)' }}
                checked={mode === 'next_billing_period'}
                onChange={() => setMode('next_billing_period')}
              />
              <span>
                <span className="block text-sm font-semibold text-foreground">
                  {t('cancelAtPeriodEnd')}
                </span>
                <span className="block text-xs text-muted-foreground mt-0.5">
                  {t('cancelPeriodEndInfo', {
                    date: subscription.nextBilledAt
                      ? new Date(subscription.nextBilledAt).toLocaleDateString()
                      : '—',
                  })}
                </span>
              </span>
            </label>

            <label
              className={`flex items-start gap-3 rounded-card border p-4 cursor-pointer transition-colors ${
                mode === 'immediately'
                  ? 'border-destructive/50 bg-destructive/5'
                  : 'border-border hover:border-border'
              }`}
            >
              <input
                type="radio"
                name="cancel-mode"
                className="mt-1"
                style={{ accentColor: 'var(--color-destructive)' }}
                checked={mode === 'immediately'}
                onChange={() => setMode('immediately')}
              />
              <span>
                <span className="block text-sm font-semibold text-foreground">
                  {t('cancelImmediately')}
                </span>
                <span className="block text-xs text-muted-foreground mt-0.5">
                  {t('cancelImmediatelyInfo')}
                </span>
              </span>
            </label>

            <FormInput
              label={t('reasonLabel')}
              placeholder={t('reasonPlaceholder')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-border">
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            {t('cancelAction')}
          </Button>
          <Button variant="destructive" onClick={handleConfirm} isLoading={mutation.isPending}>
            {t('cancelConfirm')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ChangePlanDialog({
  isOpen,
  onClose,
  subscription,
  mutation,
  t,
}: {
  isOpen: boolean;
  onClose: () => void;
  subscription: AdminSubscriptionDetail;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mutation: any;
  t: ReturnType<typeof useTranslations<"admin">>;
}) {
  const { data: plansRes } = useBillingPlans({ limit: 100, status: 'ACTIVE' });
  const plans = useMemo(
    () =>
      (plansRes?.data ?? []).filter(
        (plan) => plan.organizationType === subscription.organization.type,
      ),
    [plansRes, subscription.organization.type],
  );
  const [planId, setPlanId] = useState('');
  const [priceId, setPriceId] = useState('');

  useEffect(() => {
    if (isOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPlanId('');
      setPriceId('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const selectedPlan = plans.find((plan) => plan.id === planId);
  const prices =
    selectedPlan?.prices.filter((price) => {
      if (price.status !== 'ACTIVE') return false;
      if (subscription.billingSource !== 'MANUAL' && !price.providerPriceId) return false;
      return true;
    }) ?? [];

  const handlePlanChange = (next: string) => {
    setPlanId(next);
    setPriceId('');
  };

  const handleConfirm = () => {
    if (!priceId) return;
    mutation.mutate({ id: subscription.id, data: { priceId } }, { onSuccess: onClose });
  };

  return (
    <FormModal
      title={t('changePlanDialogTitle')}
      onClose={onClose}
      onSubmit={handleConfirm}
      isSubmitting={mutation.isPending}
      submitDisabled={!priceId}
      submitLabel={t('changePlanConfirm')}
      size="sm"
    >
      <div className="space-y-4">
        <FormSelect
          label={t('planLabel')}
          value={planId}
          onChange={handlePlanChange}
          options={plans.map((plan) => ({ value: plan.id, label: plan.name }))}
          placeholder={t('selectPlaceholder')}
        />

        <FormSelect
          label={t('priceLabel')}
          value={priceId}
          onChange={setPriceId}
          options={prices.map((price) => ({
            value: price.id,
            label: `${price.currency} ${minorUnitsToMajor(price.amount)} / ${
              price.billingIntervalCount > 1
                ? `${price.billingIntervalCount} ${price.billingInterval}s`
                : price.billingInterval
            }`,
          }))}
          placeholder={t('selectPlaceholder')}
          disabled={!planId}
        />
      </div>
    </FormModal>
  );
}

function RenewDialog({
  isOpen,
  onClose,
  subscription,
  mutation,
  t,
}: {
  isOpen: boolean;
  onClose: () => void;
  subscription: AdminSubscriptionDetail;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mutation: any;
  t: ReturnType<typeof useTranslations<"admin">>;
}) {
  const [periodEnd, setPeriodEnd] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (isOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPeriodEnd('');
      setReason('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    mutation.mutate(
      {
        id: subscription.id,
        data: { periodEnd: periodEnd ? new Date(periodEnd).toISOString() : undefined, reason: reason || undefined },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <FormModal
      title={t('renewDialogTitle')}
      onClose={onClose}
      onSubmit={handleConfirm}
      isSubmitting={mutation.isPending}
      submitLabel={t('renewConfirm')}
      size="sm"
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {t('renewDialogMessage', { org: subscription.organization.name })}
        </p>
        <DatePicker
          label={t('periodEndLabel')}
          value={periodEnd}
          onChange={setPeriodEnd}
        />
        <FormInput
          label={t('reasonLabel')}
          placeholder={t('reasonPlaceholder')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
    </FormModal>
  );
}

function ResetUsageDialog({
  isOpen,
  onClose,
  subscription,
  mutation,
  t,
}: {
  isOpen: boolean;
  onClose: () => void;
  subscription: AdminSubscriptionDetail;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mutation: any;
  t: ReturnType<typeof useTranslations<"admin">>;
}) {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (isOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setReason('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    mutation.mutate(
      { id: subscription.id, data: { reason: reason || undefined } },
      { onSuccess: onClose },
    );
  };

  return (
    <FormModal
      title={t('resetUsageDialogTitle')}
      onClose={onClose}
      onSubmit={handleConfirm}
      isSubmitting={mutation.isPending}
      submitLabel={t('resetUsageConfirm')}
      size="sm"
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {t('resetUsageDialogMessage', { org: subscription.organization.name })}
        </p>
        <FormInput
          label={t('reasonLabel')}
          placeholder={t('reasonPlaceholder')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
    </FormModal>
  );
}