'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { FormSheet } from '@/components/shared/FormSheet';
import { FormInput } from '@/components/shared/FormInput';
import { FormSelect } from '@/components/shared/FormSelect';
import { useGrantSubscription, useBillingPlans, useOrganizations } from '@/hooks';
import { minorUnitsToMajor } from '@/hooks/useBilling';

interface GrantSubscriptionDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export function GrantSubscriptionDialog({ isOpen, onClose }: GrantSubscriptionDialogProps) {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');

  const grantMutation = useGrantSubscription();
  const { data: orgsRes } = useOrganizations({ limit: 100, sortBy: 'name', order: 'asc' });
  const { data: plansRes } = useBillingPlans({ limit: 100, status: 'ACTIVE' });

  const [organizationId, setOrganizationId] = useState('');
  const [planId, setPlanId] = useState('');
  const [priceId, setPriceId] = useState('');
  const [trialDays, setTrialDays] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (isOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOrganizationId('');
      setPlanId('');
      setPriceId('');
      setTrialDays('');
      setReason('');
    }
  }, [isOpen]);

  const organizations = (orgsRes?.data ?? []) as Array<{
    id: string;
    name: string;
    type: string;
    status: string;
  }>;

  const selectedOrg = organizations.find((org) => org.id === organizationId);
  const plans = useMemo(
    () =>
      (plansRes?.data ?? []).filter(
        (plan) => plan.organizationType === (selectedOrg?.type.toUpperCase() ?? ''),
      ),
    [plansRes, selectedOrg?.type],
  );

  const selectedPlan = plans.find((plan) => plan.id === planId);
  const prices =
    selectedPlan?.prices.filter((price) => price.status === 'ACTIVE') ?? [];

  const handleOrgChange = (next: string) => {
    setOrganizationId(next);
    setPlanId('');
    setPriceId('');
  };

  const handlePlanChange = (next: string) => {
    setPlanId(next);
    setPriceId('');
  };

  const handleSubmit = () => {
    if (!organizationId || !planId || !priceId) return;
    grantMutation.mutate(
      {
        organizationId,
        planId,
        priceId,
        trialDays: trialDays ? Number(trialDays) : undefined,
        reason: reason || undefined,
      },
      { onSuccess: onClose },
    );
  };

  if (!isOpen) return null;

  return (
    <FormSheet
      title={t('grantDialogTitle')}
      onClose={onClose}
      onSubmit={handleSubmit}
      isSubmitting={grantMutation.isPending}
      submitDisabled={!organizationId || !planId || !priceId}
      submitLabel={t('grantConfirm')}
    >
      <div className="space-y-4">
        <FormSelect
          label={t('organizationLabel')}
          value={organizationId}
          onChange={handleOrgChange}
          options={organizations.map((org) => ({
            value: org.id,
            label: `${org.name} (${org.type.toLowerCase()})`,
          }))}
          placeholder={tCommon('select')}
        />

        <FormSelect
          label={t('planLabel')}
          value={planId}
          onChange={handlePlanChange}
          options={plans.map((plan) => ({ value: plan.id, label: plan.name }))}
          placeholder={tCommon('select')}
          disabled={!organizationId}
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
          placeholder={tCommon('select')}
          disabled={!planId}
        />

        <FormInput
          label={t('trialDaysLabel')}
          type="number"
          min={0}
          value={trialDays}
          onChange={(e) => setTrialDays(e.target.value)}
          disabled={!selectedPlan?.allowTrial}
        />

        <FormInput
          label={t('reasonLabel')}
          placeholder={t('reasonPlaceholder')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
    </FormSheet>
  );
}