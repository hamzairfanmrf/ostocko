'use client';

import { useState, useEffect, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { Check, ShieldCheck, Loader2 } from 'lucide-react';
import { useRouter } from '@/i18n/routing';
import { Button } from '@/components/shared/Button';
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton';
import { EmptyState } from '@/components/shared/EmptyState';
import { formatCurrency } from '@/lib/utils';
import { openPaddleCheckout, onPaddleEvent } from '@/lib/paddle';
import {
  useOrgPricingPlans,
  useOrgBillingStatus,
  useCreateOrgCheckout,
  usePreviewSubscriptionChange,
  useChangeSubscriptionPlan,
  useAbandonCheckout,
} from '@/hooks';
import { ROUTES } from '@/constants/routes';
import { ChangePlanPreviewDialog } from './ChangePlanPreviewDialog';
import type {
  OrgPricingPlanResponse,
  OrgPricingPrice,
  SubscriptionChangePreviewResponse,
} from '@/types/billing';

type Interval = OrgPricingPrice['billingInterval'];
type TrialUnit = 'day' | 'month' | 'year';
type BillingCycle = 'month' | 'year';

export function PricingPage() {
  const t = useTranslations('pricing');
  const router = useRouter();

  const { data: plans, isLoading: loadingPlans } = useOrgPricingPlans();
  const { data: billingStatus, isLoading: loadingStatus } = useOrgBillingStatus();
  const checkoutMutation = useCreateOrgCheckout();
  const previewMutation = usePreviewSubscriptionChange();
  const changePlanMutation = useChangeSubscriptionPlan();
  const abandonMutation = useAbandonCheckout();

  const subscription = billingStatus?.subscription ?? null;
  const pendingCheckout = billingStatus?.pendingCheckout ?? null;

  const [pending, setPending] = useState<{ planId: string; priceId: string } | null>(null);
  const [switchingPriceId, setSwitchingPriceId] = useState<string | null>(null);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('month');
  const [previewState, setPreviewState] = useState<{
    priceId: string;
    preview: SubscriptionChangePreviewResponse;
  } | null>(null);

  useEffect(() => {
    const unsubscribe = onPaddleEvent('checkout.completed', () => {
      router.push(ROUTES.BILLING_CHECKOUT_SUCCESS);
    });
    return unsubscribe;
  }, [router]);

  const isLoading = loadingPlans || loadingStatus;
  const sortedPlans = [...(plans ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
  // Derive org type from first plan (all plans share same org type for this org)
  const orgTypeLabel = sortedPlans[0]?.organizationType
    ? sortedPlans[0].organizationType === 'SUPPLIER'
      ? t('supplierPlans')
      : t('pharmacyPlans')
    : null;

  const maxYearlySaving = useMemo(() => {
    let max = 0;
    for (const plan of sortedPlans) {
      const m = plan.prices.find((p) => p.billingInterval === 'month')?.amount;
      const y = plan.prices.find((p) => p.billingInterval === 'year')?.amount;
      if (m && y && m > 0 && y < m * 12) {
        const pct = Math.round((1 - y / (m * 12)) * 100);
        if (pct > max) max = pct;
      }
    }
    return max;
  }, [sortedPlans]);

  const saveBadgeLabel = maxYearlySaving > 0 ? `Save ${maxYearlySaving}%` : (t('saveBadge') as string);

  const intervalLabel = (interval: Interval, count: number) => {
    const every = count > 1;
    const key =
      every
        ? `everyCount${interval[0].toUpperCase()}${interval.slice(1)}`
        : `perInterval${interval[0].toUpperCase()}${interval.slice(1)}`;
    return every ? (t(key, { count }) as string) : (t(key) as string);
  };

  const trialUnitLabel = (unit: TrialUnit | null | undefined) => {
    if (!unit) return '';
    const key = `trialUnit${unit[0].toUpperCase()}${unit.slice(1)}`;
    return t(key) as string;
  };

  const handleChoose = (plan: OrgPricingPlanResponse, price: OrgPricingPrice, applyTrial: boolean) => {
    if (subscription || !price.id) return;
    setPending({ planId: plan.id, priceId: price.id });
    checkoutMutation.mutate(
      {
        planId: plan.id,
        priceId: price.id,
        applyTrial,
        successUrl: `${window.location.origin}${ROUTES.BILLING_CHECKOUT_SUCCESS}`,
        cancelUrl: `${window.location.origin}${ROUTES.BILLING_CHECKOUT_CANCEL}`,
      },
      {
        onSuccess: async (response) => {
          if (response.checkoutId) {
            try {
              await openPaddleCheckout(response.checkoutId);
            } catch (error) {
              console.error('Failed to open checkout:', error);
              setPending(null);
            }
          } else if (response.checkoutUrl) {
            window.location.href = response.checkoutUrl;
          } else {
            setPending(null);
          }
        },
        onError: () => setPending(null),
      },
    );
  };

  const handleSwitch = (priceId: string) => {
    if (!subscription) return;
    setSwitchingPriceId(priceId);
    previewMutation.mutate(
      { priceId },
      {
        onSuccess: (preview) => setPreviewState({ priceId, preview }),
        onSettled: () => setSwitchingPriceId(null),
      },
    );
  };

  const handleConfirmChange = () => {
    if (!previewState) return;
    changePlanMutation.mutate(
      { priceId: previewState.priceId },
      {
        onSuccess: () => {
          setPreviewState(null);
          router.push(ROUTES.BILLING_MANAGE);
        },
        onSettled: () => setSwitchingPriceId(null),
      },
    );
  };

  const handleClosePreview = () => {
    if (changePlanMutation.isPending) return;
    setPreviewState(null);
    setSwitchingPriceId(null);
  };

  return (
    <div className="w-full">
      {/* Hero Section */}
      <div className="container mx-auto px-6 py-16 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6">
          <span>{t('pricingBadge')}</span>
        </div>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold text-foreground mb-4">
          {t('title')}
        </h1>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto">{t('subtitle')}</p>
        {orgTypeLabel && (
          <div className="mt-4 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-muted border text-xs font-medium text-muted-foreground">
            {orgTypeLabel}
          </div>
        )}

        {/* Billing Toggle */}
        {!isLoading && sortedPlans.length > 0 && (
          <div className="flex items-center justify-center gap-3 mt-10">
            <span
              className={`text-sm font-medium transition-colors ${
                billingCycle === 'month' ? 'text-foreground' : 'text-muted-foreground'
              }`}
            >
              {t('monthlyBilling')}
            </span>
            <button
              type="button"
              onClick={() => setBillingCycle(billingCycle === 'month' ? 'year' : 'month')}
              className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                billingCycle === 'year'
                  ? 'bg-primary'
                  : 'bg-muted'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  billingCycle === 'year' ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
            <span
              className={`text-sm font-medium transition-colors ${
                billingCycle === 'year' ? 'text-foreground' : 'text-muted-foreground'
              }`}
            >
              {t('yearlyBilling')}
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-success/10 text-success text-xs font-medium">
              {saveBadgeLabel}
            </span>
          </div>
        )}
      </div>

      {/* Plans Section */}
      <div className="container mx-auto px-6 pb-20">
        {isLoading ? (
          <div className="space-y-4">
            <LoadingSkeleton className="h-12 w-48 mx-auto" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
              <LoadingSkeleton className="h-96 w-full" />
              <LoadingSkeleton className="h-96 w-full" />
              <LoadingSkeleton className="h-96 w-full" />
            </div>
          </div>
        ) : pendingCheckout ? (
          <div className="max-w-xl mx-auto">
            <div className="relative rounded-card border border-primary/30 overflow-hidden flex flex-col items-center text-center px-8 py-14 bg-card">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                <Loader2
                  size={28}
                  className="text-primary animate-spin"
                />
              </div>
              <h3 className="text-xl font-semibold text-foreground mt-6">
                {t('subscriptionActivating')}
              </h3>
              <p className="text-sm text-muted-foreground mt-2 max-w-sm">
                {t('subscriptionActivatingDesc', {
                  plan: pendingCheckout.planName,
                })}
              </p>
              <Button
                variant="outline"
                className="mt-8"
                onClick={() => router.push(ROUTES.SETTINGS_ORGANIZATION)}
              >
                {t('goToDashboard')}
              </Button>
              <Button
                variant="outline"
                className="mt-3 text-destructive hover:text-destructive"
                isLoading={abandonMutation.isPending}
                onClick={() => abandonMutation.mutate()}
              >
                {t('cancelActivation')}
              </Button>
            </div>
          </div>
        ) : subscription ? (
          <div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
              {sortedPlans.map((plan) => {
                const selectedPrice =
                  plan.prices.find(
                    (price) => price.billingInterval === billingCycle,
                  ) ?? plan.prices[0];
                const isCurrent = plan.prices.some(
                  (price) => price.id === subscription.planPriceId,
                );
                const isCurrentPrice =
                  !!selectedPrice &&
                  selectedPrice.id === subscription.planPriceId;
                return (
                  <PlanCard
                    key={plan.id}
                    plan={plan}
                    billingCycle={billingCycle}
                    mode="switch"
                    current={isCurrent}
                    currentPrice={isCurrentPrice}
                    pending={
                      switchingPriceId === selectedPrice?.id ||
                      changePlanMutation.isPending
                    }
                    processingLabel={t('switching')}
                    onSwitch={handleSwitch}
                    intervalLabel={intervalLabel}
                    chooseLabel={t('switchToPlan')}
                    currentLabel={t('currentPlanBadge')}
                  />
                );
              })}
            </div>
          </div>
        ) : sortedPlans.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title={t('noPlansTitle')}
            description={t('noPlansDesc')}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
            {sortedPlans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                billingCycle={billingCycle}
                pending={pending?.planId === plan.id}
                processingLabel={t('processing')}
                onChoose={handleChoose}
                intervalLabel={intervalLabel}
                trialBadge={t('trialBadge')}
                trialUnitLabel={trialUnitLabel}
                chooseLabel={t('choosePrice')}
              />
            ))}
          </div>
        )}
      </div>

      <ChangePlanPreviewDialog
        isOpen={!!previewState}
        onClose={handleClosePreview}
        preview={previewState?.preview ?? null}
        isPending={changePlanMutation.isPending}
        onConfirm={handleConfirmChange}
      />
    </div>
  );
}

function PlanCard({
  plan,
  billingCycle,
  pending,
  processingLabel,
  onChoose,
  mode = 'choose',
  current = false,
  currentPrice = false,
  onSwitch,
  intervalLabel,
  trialBadge,
  trialUnitLabel,
  chooseLabel,
  currentLabel,
}: {
  plan: OrgPricingPlanResponse;
  billingCycle: BillingCycle;
  pending: boolean;
  processingLabel: string;
  mode?: 'choose' | 'switch';
  current?: boolean;
  /** True when the currently selected price is the subscription's exact price. */
  currentPrice?: boolean;
  onSwitch?: (priceId: string) => void;
  onChoose?: (plan: OrgPricingPlanResponse, price: OrgPricingPrice, applyTrial: boolean) => void;
  intervalLabel: (interval: Interval, count: number) => string;
  trialBadge?: string;
  trialUnitLabel?: (unit: TrialUnit | null | undefined) => string;
  chooseLabel: string;
  currentLabel?: string;
}) {
  const t = useTranslations('pricing');
  const prices = plan.prices.filter((price) => price.id);

  // Find price based on billing cycle
  const selectedPrice = prices.find(
    (price) => price.billingInterval === billingCycle
  ) ?? prices[0];

  // Use real features from the API — do not invent mock features
  const features = plan.features ?? [];

  const isPopular = plan.displayOrder === 1; // Mark second plan as popular

  return (
    <div
      className={`relative rounded-card border overflow-hidden flex flex-col transition-all hover:shadow-lg ${
        current
          ? 'border-success shadow-md'
          : isPopular
            ? 'border-primary shadow-md scale-105'
            : 'border-border bg-card'
      }`}
    >
      {/* Popular Badge */}
      {isPopular && !current && (
        <div className="absolute top-0 right-0 bg-primary text-white text-xs font-semibold px-4 py-1 rounded-bl-lg">
          {t('popularBadge')}
        </div>
      )}
      {/* Current plan badge */}
      {current && currentLabel && (
        <div className="absolute top-0 right-0 bg-success text-white text-xs font-semibold px-4 py-1 rounded-bl-lg">
          {currentLabel}
        </div>
      )}

      {/* Header */}
      <div className="p-8 pb-6">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-xl font-semibold text-foreground mb-2">{plan.name}</h3>
            {plan.label && (
              <span className={`inline-flex items-center text-xs font-bold px-2 py-0.5 rounded-full uppercase tracking-wide ${
                plan.label === 'PRO'
                  ? 'bg-primary/10 text-primary'
                  : plan.label === 'ENTERPRISE'
                    ? 'bg-amber-500/10 text-amber-600'
                    : 'bg-muted text-muted-foreground'
              }`}>
                {plan.label}
              </span>
            )}
            {plan.description && (
              <p className="text-sm text-muted-foreground">{plan.description}</p>
            )}
          </div>
          {mode === 'choose' && plan.allowTrial && !isPopular && (
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-primary/10 text-primary flex-shrink-0">
              {trialBadge}
            </span>
          )}
        </div>

        {/* Pricing */}
        {selectedPrice && (
          <div className="mt-6">
            <div className="flex items-end gap-2">
              <span className="text-4xl font-bold text-foreground tabular-nums">
                {formatCurrency(selectedPrice.amount / 100, selectedPrice.currency)}
              </span>
              <span className="text-base text-muted-foreground pb-1.5">
                {intervalLabel(
                  selectedPrice.billingInterval,
                  selectedPrice.billingIntervalCount,
                )}
              </span>
            </div>
            {billingCycle === 'year' && (
              <p className="text-sm text-muted-foreground mt-2">
                {t('billedAnnually')}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Features — real entitlements from plan.features */}
      <div className="px-8 pb-8 flex-1">
        {features.length === 0 ? (
          <p className="text-sm text-muted-foreground">No entitlements listed</p>
        ) : (
          <ul className="space-y-3">
            {features.map((f) => (
              <li key={f.featureKey} className="flex items-start gap-3 text-sm">
                <Check size={18} className="text-success flex-shrink-0 mt-0.5" />
                <span className="text-foreground">
                  {f.limit == null ? `Unlimited ${f.featureName}` : `${f.limit} ${f.featureName}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* CTA */}
      <div className="p-8 pt-0">
        <div className="space-y-3">
          <Button
            fullWidth
            size="lg"
            variant="primary"
            isLoading={pending}
            disabled={!selectedPrice || currentPrice}
            onClick={() => {
              if (!selectedPrice) return;
              if (mode === 'switch') {
                onSwitch?.(selectedPrice.id);
              } else {
                onChoose?.(plan, selectedPrice, false);
              }
            }}
            className="bg-primary hover:bg-primary-hover"
          >
            {pending
              ? processingLabel
              : currentPrice && currentLabel
                ? currentLabel
                : chooseLabel}
          </Button>

          {mode === 'choose' && plan.allowTrial && plan.trialDuration && (
            <button
              type="button"
              disabled={!selectedPrice}
              onClick={() => selectedPrice && onChoose?.(plan, selectedPrice, true)}
              className="w-full text-sm text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed py-1"
            >
              {t('startTrialButton', {
                count: plan.trialDuration,
                unit: trialUnitLabel?.(plan.trialDurationUnit as TrialUnit | null) ?? '',
              })}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
