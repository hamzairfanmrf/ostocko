'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  useForm,
  type FieldError,
  type UseFormReturn,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { FormSelectField } from '@/components/shared/FormSelectField';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Stepper } from '@/components/shared/Stepper';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import {
  useBillingPlans,
  useBillingProviders,
  useCreatePlanWithPrices,
  useUpdatePlanWithPrices,
  useBillingFeatures,
  usePlanFeatures,
  useReplacePlanFeatures,
  type PlanBillingDraftPrice,
} from '@/hooks';
import {
  createPlanSchema,
  updatePlanSchema,
  type CreatePlanInput,
  type CreatePlanFormValues,
  type UpdatePlanInput,
  type UpdatePlanFormValues,
} from '@/schemas';
import { InlineNotice } from '@/components/shared/InlineNotice';
import { ORG_TYPES } from '@/constants/roles';
import { PLAN_CURRENCY_CODES } from '@/constants/currencies';
import type { Plan, PlanPrice, Feature, PlanFeature } from '@/types/billing';

const ORG_TYPE_OPTIONS = [ORG_TYPES.PHARMACY, ORG_TYPES.SUPPLIER];
const DEFAULT_TRIAL_DURATION = 14;
const DEFAULT_ANNUAL_DISCOUNT = 10;

const STEPS = [
  { key: 'details', labelKey: 'planDetailStep' },
  { key: 'pricing', labelKey: 'planPricingStep' },
  { key: 'features', labelKey: 'planFeaturesStep' },
  { key: 'review', labelKey: 'planReviewStep' },
] as const;

interface PlanFormSheetProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  plan: Plan | null;
  onClose: () => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SheetForm = UseFormReturn<any, any, any>;

interface FeatureEdit {
  limit: number | null; // null = unlimited (for supportsLimit=true features), null also for non-limit features
}

interface IntervalPriceState {
  enabled: boolean;
  amount: string;
  price?: PlanPrice;
}

function formatAmount(currency: string, raw: string): string {
  const value = parseFloat(raw);
  if (!raw.trim() || !Number.isFinite(value)) return '';
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency} ${formatted}`;
}

// Local styled switch used for the annual-discount and allow-trial toggles.
function Switch({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? 'bg-primary' : 'bg-muted-foreground/30'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

// Compact price input with an inline currency prefix.
// Intentionally smaller than h-10 — lives inline within a card row alongside a Switch.
function PriceInput({
  currency,
  value,
  onChange,
  placeholder,
  invalid,
  disabled,
}: {
  currency: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="relative">
      <span className="absolute inset-y-0 left-2.5 flex items-center text-xs font-medium text-muted-foreground pointer-events-none">
        {currency}
      </span>
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={`w-28 rounded-input border bg-card pl-12 pr-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0 disabled:opacity-50 disabled:cursor-not-allowed ${
          invalid
            ? 'border-destructive focus:ring-destructive'
            : 'border-border'
        }`}
      />
    </div>
  );
}

export function PlanFormSheet({
  isOpen,
  mode,
  plan,
  onClose,
}: PlanFormSheetProps) {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');

  const [step, setStep] = useState(0);
  const [pricingErrors, setPricingErrors] = useState<Record<string, string>>({});
  const [trialErrors, setTrialErrors] = useState<{ duration?: string }>({});
  const [featureError, setFeatureError] = useState(false);

  const { data: providers = [], isLoading: providersLoading } =
    useBillingProviders();

  const { data: allFeatures = [], isLoading: featuresLoading } = useBillingFeatures();
  const { data: planFeatures = [], isLoading: planFeaturesLoading } = usePlanFeatures(
    mode === 'edit' && plan ? plan.id : '',
  );
  const replacePlanFeatures = useReplacePlanFeatures(plan?.id ?? '');

  const [featureEdits, setFeatureEdits] = useState<Record<string, FeatureEdit>>({});


  const existingMonthly = plan?.prices.find(
    (p) => p.billingInterval === 'month' && p.billingIntervalCount === 1,
  );
  const existingYearly = plan?.prices.find(
    (p) => p.billingInterval === 'year' && p.billingIntervalCount === 1,
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const createForm = useForm<CreatePlanFormValues, any, CreatePlanInput>({
    resolver: zodResolver(createPlanSchema),
    defaultValues: {
      name: '',
      description: '',
      organizationType: ORG_TYPES.PHARMACY,
      status: 'ACTIVE',
      displayOrder: '1',
      label: null,
      allowTrial: true,
      trialDuration: String(DEFAULT_TRIAL_DURATION),
      trialDurationUnit: 'day',
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const editForm = useForm<UpdatePlanFormValues, any, UpdatePlanInput>({
    resolver: zodResolver(updatePlanSchema),
    defaultValues: {
      name: plan?.name ?? '',
      description: plan?.description ?? '',
      organizationType: plan?.organizationType ?? ORG_TYPES.PHARMACY,
      status: plan?.status ?? 'ACTIVE',
      displayOrder:
        plan?.displayOrder != null ? String(plan.displayOrder) : '1',
      label: plan?.label ?? null,
      allowTrial: plan?.allowTrial ?? true,
      trialDuration:
        plan?.trialDuration != null
          ? String(plan.trialDuration)
          : String(DEFAULT_TRIAL_DURATION),
      trialDurationUnit: plan?.trialDurationUnit ?? 'day',
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const form: SheetForm = (mode === 'create' ? createForm : editForm) as any;
  // eslint-disable-next-line react-hooks/incompatible-library
  const watchOrgType = form.watch('organizationType');

  const filteredFeatures = useMemo(
    () => allFeatures.filter((f) => f.applicableOrgTypes.includes(watchOrgType)),
    [allFeatures, watchOrgType]
  );

  const initFeatureEdits = (features: Feature[], existing: PlanFeature[]) => {
    if (existing.length === 0 && mode === 'create') return {}; // empty = all off for new plan
    const byFeatureId = new Map(existing.map((pf) => [pf.featureId, pf]));
    const init: Record<string, FeatureEdit> = {};
    for (const f of features) {
      const current = byFeatureId.get(f.id);
      if (current !== undefined) {
        init[f.id] = { limit: current.limit };
      }
    }
    return init;
  };

  useEffect(() => {
    if (filteredFeatures.length > 0) {
      setFeatureEdits(initFeatureEdits(filteredFeatures, planFeatures));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredFeatures, planFeatures.length]);

  const [currency, setCurrency] = useState(
    existingMonthly?.currency ?? existingYearly?.currency ?? 'USD',
  );
  const [providerId, setProviderId] = useState(
    existingMonthly?.provider?.id ?? existingYearly?.provider?.id ?? '',
  );
  const [discountRate, setDiscountRate] = useState(DEFAULT_ANNUAL_DISCOUNT);

  const [monthly, setMonthly] = useState<IntervalPriceState>({
    enabled: mode === 'create' ? true : !!existingMonthly && existingMonthly.status !== 'ARCHIVED',
    amount: existingMonthly ? String(existingMonthly.amount / 100) : '',
    price: existingMonthly,
  });
  const [yearly, setYearly] = useState<IntervalPriceState>({
    enabled: mode === 'create' ? true : !!existingYearly && existingYearly.status !== 'ARCHIVED',
    amount: existingYearly ? String(existingYearly.amount / 100) : '',
    price: existingYearly,
  });
  const defaultProvider = providers.find((p) => p.isDefault) ?? providers[0];
  const effectiveProviderId = providerId || defaultProvider?.id || '';

  const computedYearly = useMemo(() => {
    const m = parseFloat(monthly.amount);
    if (!Number.isFinite(m) || m < 0) return '';
    return (Math.round(m * 12 * 100) / 100).toString();
  }, [monthly.amount]);

  const annualDiscount = Number.isFinite(discountRate)
    ? Math.min(Math.max(discountRate, 0), 100)
    : 0;

  const yearlyComputed = computedYearly !== '';
  const yearlyBase = yearlyComputed ? computedYearly : yearly.amount;

  const effectiveYearly = useMemo(() => {
    const b = parseFloat(yearlyBase);
    if (!Number.isFinite(b) || b < 0) return '';
    if (annualDiscount <= 0) return yearlyBase;
    return (Math.round(b * (1 - annualDiscount / 100) * 100) / 100).toString();
  }, [yearlyBase, annualDiscount]);

  const createMutation = useCreatePlanWithPrices();
  const editMutation = useUpdatePlanWithPrices();
  const isSubmitting = mode === 'create' ? createMutation.isPending : editMutation.isPending;

  const allowTrial = !!form.watch('allowTrial');
  const watchName = form.watch('name');
  const watchStatus = form.watch('status');
  const watchDescription = form.watch('description');
  const watchDisplayOrder = form.watch('displayOrder');
  const watchTrialDuration = form.watch('trialDuration');
  const watchTrialDurationUnit = form.watch('trialDurationUnit');
  const errors = form.formState.errors as Record<string, FieldError | undefined>;

  const { data: orgPlansData } = useBillingPlans({
    organizationType: watchOrgType,
    limit: 100,
  });

  // displayOrder is a position selector: 1..count for edit (the plan already
  // holds one slot), 1..count+1 for create (a new slot can be appended).
  const displayOrderOptions = useMemo(() => {
    const count = (orgPlansData?.data ?? []).filter(
      (p) => p.status !== 'ARCHIVED',
    ).length;
    let max = mode === 'create' ? count + 1 : count;
    if (mode === 'edit' && plan && plan.displayOrder > max) {
      max = plan.displayOrder;
    }
    return Array.from({ length: max }, (_, i) => ({
      value: String(i + 1),
      label: String(i + 1),
    }));
  }, [orgPlansData, mode, plan]);

  // Re-seed the active form + local state whenever the sheet opens so edit
  // values are pre-filled (defaultValues only apply on first mount).
  useEffect(() => {
    if (!isOpen) return;
    const targetForm = mode === 'create' ? createForm : editForm;
    targetForm.reset({
      name: plan?.name ?? '',
      description: plan?.description ?? '',
      organizationType: plan?.organizationType ?? ORG_TYPES.PHARMACY,
      status: plan?.status ?? 'ACTIVE',
      displayOrder:
        plan?.displayOrder != null ? String(plan.displayOrder) : '1',
      label: plan?.label ?? null,
      allowTrial: plan?.allowTrial ?? true,
      trialDuration:
        plan?.trialDuration != null
          ? String(plan.trialDuration)
          : String(DEFAULT_TRIAL_DURATION),
      trialDurationUnit: plan?.trialDurationUnit ?? 'day',
    });

    setStep(0);
    setPricingErrors({});
    setTrialErrors({});
    setFeatureError(false);

    setCurrency(
      existingMonthly?.currency ?? existingYearly?.currency ?? 'USD',
    );
    setProviderId(
      existingMonthly?.provider?.id ?? existingYearly?.provider?.id ?? '',
    );
    setMonthly({
      enabled:
        mode === 'create'
          ? true
          : !!existingMonthly && existingMonthly.status !== 'ARCHIVED',
      amount: existingMonthly ? String(existingMonthly.amount / 100) : '',
      price: existingMonthly,
    });
    setYearly({
      enabled:
        mode === 'create'
          ? true
          : !!existingYearly && existingYearly.status !== 'ARCHIVED',
      amount: existingYearly ? String(existingYearly.amount / 100) : '',
      price: existingYearly,
    });
    setDiscountRate(DEFAULT_ANNUAL_DISCOUNT);
    setFeatureEdits(initFeatureEdits(filteredFeatures, planFeatures));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mode, plan]);

  if (!isOpen) return null;

  const orgTypeOptions = ORG_TYPE_OPTIONS.map((type) => ({
    value: type,
    label:
      type === ORG_TYPES.PHARMACY
        ? (t('pharmacyType') as string)
        : (t('supplierType') as string),
  }));

  const statusOptions =
    mode === 'create'
      ? [
          { value: 'ACTIVE', label: t('activeStatus') },
          { value: 'INACTIVE', label: t('inactiveStatus') },
        ]
      : [
          { value: 'ACTIVE', label: t('activeStatus') },
          { value: 'INACTIVE', label: t('inactiveStatus') },
          { value: 'ARCHIVED', label: t('archivePlan') },
        ];

  const currencyOptions = PLAN_CURRENCY_CODES.map((code) => ({
    value: code,
    label: code,
  }));

  const trialUnitOptions = [
    { value: 'day', label: t('durationUnitDay') },
    { value: 'month', label: t('durationUnitMonth') },
    { value: 'year', label: t('durationUnitYear') },
  ];

  const providerOptions =
    providers?.map((p) => ({ value: p.id, label: p.name })) ?? [];

  const validatePricing = () => {
    const errors: Record<string, string> = {};
    if (!effectiveProviderId) errors.provider = t('planProviderRequired');
    if (!monthly.enabled && !yearly.enabled)
      errors.intervals = t('planPricingRequired');

    const checkAmount = (raw: string) => {
      const value = parseFloat(raw);
      if (!raw.trim() || !Number.isFinite(value) || value < 0)
        return t('planAmountRequired');
      return undefined;
    };
    if (monthly.enabled) {
      const e = checkAmount(monthly.amount);
      if (e) errors.monthly = e;
    }
    if (yearly.enabled) {
      const e = checkAmount(effectiveYearly);
      if (e) errors.yearly = e;
    }
    setPricingErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateTrial = () => {
    const values = form.getValues();
    if (values.allowTrial) {
      const duration = Number(values.trialDuration);
      if (
        values.trialDuration === null ||
        values.trialDuration === '' ||
        !Number.isFinite(duration) ||
        duration < 1
      ) {
        setTrialErrors({ duration: t('planTrialDurationRequired') });
        return false;
      }
    }
    setTrialErrors({});
    return true;
  };

  const validateFeatures = () => {
    if (Object.keys(featureEdits).length === 0) {
      setFeatureError(true);
      return false;
    }
    setFeatureError(false);
    return true;
  };

  const validateStep = async (target: number): Promise<boolean> => {
    if (target === 0) return form.trigger();
    if (target === 1) return validatePricing() && validateTrial();
    if (target === 2) return validateFeatures();
    return true;
  };

  const handleNext = async () => {
    if (await validateStep(step)) setStep((p) => Math.min(p + 1, 3));
  };

  const handleStepClick = async (next: number) => {
    if (next === step) return;
    if (next > step && !(await validateStep(step))) return;
    setStep(next);
  };

  const buildPlanValues = () => {
    const values = form.getValues();
    const allowTrial = !!values.allowTrial;
    return {
      name: values.name,
      description: values.description ?? '',
      organizationType: values.organizationType,
      status: values.status,
      displayOrder: values.displayOrder,
      label: values.label ?? null,
      allowTrial,
      trialDuration: allowTrial
        ? Number(values.trialDuration) || DEFAULT_TRIAL_DURATION
        : null,
      trialDurationUnit: allowTrial
        ? (values.trialDurationUnit || 'day')
        : null,
    };
  };

  const buildPrices = (): PlanBillingDraftPrice[] => {
    const prices: PlanBillingDraftPrice[] = [];
    if (monthly.enabled) {
      prices.push({
        id: monthly.price?.id,
        providerId: effectiveProviderId,
        currency,
        amount: monthly.amount,
        billingInterval: 'month',
      });
    }
    if (yearly.enabled) {
      prices.push({
        id: yearly.price?.id,
        providerId: effectiveProviderId,
        currency,
        amount: effectiveYearly,
        billingInterval: 'year',
      });
    }
    return prices;
  };

  const buildFeaturePayload = () =>
    Object.entries(featureEdits).map(([featureId, edit]) => ({
      featureId,
      limit: edit.limit ?? null,
    }));

  const handleSubmit = async () => {
    if (!(await validatePricing())) {
      setStep(1);
      return;
    }
    if (!(await validateTrial())) {
      setStep(2);
      return;
    }
    const payload = buildFeaturePayload();
    if (payload.length === 0) {
      setFeatureError(true);
      setStep(2);
      return;
    }

    const planValues = buildPlanValues();
    const prices = buildPrices();

    if (mode === 'create') {
      createMutation.mutate(
        {
          plan: { ...(planValues as CreatePlanInput), features: payload },
          prices,
        },
        {
          onSuccess: () => {
            onClose();
          },
        },
      );
    } else if (plan) {
      const removePriceIds: string[] = [];
      if (monthly.price && !monthly.enabled && monthly.price.status !== 'ARCHIVED')
        removePriceIds.push(monthly.price.id);
      if (yearly.price && !yearly.enabled && yearly.price.status !== 'ARCHIVED')
        removePriceIds.push(yearly.price.id);
      editMutation.mutate(
        {
          id: plan.id,
          plan: planValues as UpdatePlanInput,
          prices,
          removePriceIds,
        },
        {
          onSuccess: () => {
            replacePlanFeatures.mutate({ features: payload }, { onSuccess: onClose });
          },
        },
      );
    }
  };

  const reviewInterval = (
    interval: IntervalPriceState,
    label: string,
    suffix: string,
    discount: boolean,
  ) => {
    if (!interval.enabled) return null;
    return (
      <div className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1 px-4 py-3">
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">
          {label}
        </span>
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm font-semibold text-foreground">
            {formatAmount(currency, interval.amount)}
            <span className="text-xs font-normal text-muted-foreground">
              {' '}
              {suffix}
            </span>
          </p>
          {discount && (
            <span className="shrink-0 text-xs font-medium text-primary bg-muted px-2.5 py-1 rounded-full">
              {t('planSaveDiscount', { discount: discountRate })}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[640px] bg-card shadow-2xl flex flex-col max-w-full">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">
            {mode === 'create' ? t('createPlanTitle') : t('editPlanTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"
          >
            <X size={15} />
          </button>
        </div>

        {/* Stepper */}
        <Stepper
          steps={STEPS.map((s) => ({ key: s.key, label: t(s.labelKey) }))}
          current={step}
          onStepClick={(idx) => void handleStepClick(idx)}
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {/* ── Details ── */}
          {step === 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <FormInput
                label={t('planNameLabel')}
                placeholder={t('planNamePlaceholder')}
                error={errors.name?.message}
                {...form.register('name')}
              />
              <FormSelectField
                label={t('planOrgTypeLabel')}
                name="organizationType"
                control={form.control}
                error={errors.organizationType}
                options={orgTypeOptions}
                required
              />
              <div className="md:col-span-2">
                <FormTextarea
                  label={t('planDescriptionLabel')}
                  placeholder={t('planDescriptionPlaceholder')}
                  error={errors.description?.message}
                  rows={3}
                  {...form.register('description')}
                />
              </div>
              <FormSelectField
                label={t('planDisplayOrderLabel')}
                name="displayOrder"
                control={form.control}
                error={errors.displayOrder}
                options={displayOrderOptions}
              />
              <FormSelectField
                label={t('planStatusLabel')}
                name="status"
                control={form.control}
                error={errors.status}
                options={statusOptions}
              />
              <FormSelectField
                label={t('planLabelLabel')}
                name="label"
                control={form.control}
                error={errors.label}
                placeholder={t('planLabelNone')}
                options={[
                  { value: 'BASIC', label: t('planLabelBasic') },
                  { value: 'PRO', label: t('planLabelPro') },
                  { value: 'ENTERPRISE', label: t('planLabelEnterprise') },
                ]}
              />
            </div>
          )}

          {/* ── Pricing (Paddle-style monthly / annually) ── */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground block">
                    {t('planProviderLabel')}
                  </label>
                  {providersLoading ? (
                    <div className="flex items-center justify-center py-3 border border-input rounded-input">
                      <LoadingSpinner size="sm" />
                    </div>
                  ) : (
                    <Select
                      value={effectiveProviderId}
                      onValueChange={setProviderId}
                    >
                      <SelectTrigger
                        className={`w-full ${pricingErrors.provider ? 'border-destructive' : ''}`}
                      >
                        <SelectValue
                          placeholder={providerOptions.length ? t('planProviderPlaceholder') : t('planProviderNone')}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {providerOptions.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {pricingErrors.provider && (
                    <p className="text-xs text-destructive">{pricingErrors.provider}</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground block">
                    {t('planCurrencyLabel')}
                  </label>
                  <Select value={currency} onValueChange={setCurrency}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {currencyOptions.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {pricingErrors.intervals && (
                <p className="text-xs text-destructive">{pricingErrors.intervals}</p>
              )}

              {/* Monthly */}
              <div className="rounded-lg border border-border px-4 py-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{t('planBillingMonthly')}</p>
                    <p className="text-xs text-muted-foreground">{t('planPerMonth')}</p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <PriceInput
                      currency={currency}
                      value={monthly.amount}
                      onChange={(val) => setMonthly((p) => ({ ...p, amount: val }))}
                      placeholder="0.00"
                      disabled={!monthly.enabled}
                      invalid={!!pricingErrors.monthly}
                    />
                    <Switch
                      checked={monthly.enabled}
                      onChange={(next) => setMonthly((p) => ({ ...p, enabled: next }))}
                    />
                  </div>
                </div>
                {pricingErrors.monthly && (
                  <p className="text-xs text-destructive mt-1.5">{pricingErrors.monthly}</p>
                )}
              </div>

              {/* Yearly */}
              <div className="rounded-lg border border-border px-4 py-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{t('planBillingYearly')}</p>
                    <p className="text-xs text-muted-foreground">
                      {t('planPerYear')}
                      {yearly.enabled && effectiveYearly && (
                        <>
                          {' '}
                          <span className="text-foreground font-medium">
                            ({formatAmount(currency, effectiveYearly)}
                            {annualDiscount > 0 && (
                              <>
                                {' '}
                                {t('planWithDiscount', {
                                  discount: discountRate,
                                })}
                              </>
                            )}
                            )
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <PriceInput
                      currency={currency}
                      value={yearlyComputed ? effectiveYearly : yearly.amount}
                      onChange={(val) => setYearly((p) => ({ ...p, amount: val }))}
                      placeholder="0.00"
                      disabled={!yearly.enabled || yearlyComputed}
                      invalid={!!pricingErrors.yearly}
                    />
                    {yearly.enabled && (
                      <div className="relative">
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          max="100"
                          step="1"
                          value={discountRate}
                          onChange={(e) => {
                            const num = parseFloat(e.target.value);
                            setDiscountRate(Number.isFinite(num) ? num : 0);
                          }}
                          aria-label={t('planDiscountLabel')}
                          className="w-16 rounded-input border border-border bg-card pr-6 pl-2 py-1.5 text-sm text-right text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0"
                        />
                        <span className="absolute inset-y-0 right-2 flex items-center text-xs font-medium text-primary pointer-events-none">
                          %
                        </span>
                      </div>
                    )}
                    <Switch
                      checked={yearly.enabled}
                      onChange={(next) => setYearly((p) => ({ ...p, enabled: next }))}
                    />
                  </div>
                </div>
                {pricingErrors.yearly && (
                  <p className="text-xs text-destructive mt-1.5">{pricingErrors.yearly}</p>
                )}
              </div>

              {/* Trial */}
              <div className="rounded-lg border border-border px-4 py-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{t('planAllowTrialLabel')}</p>
                    <p className="text-xs text-muted-foreground">{t('planAllowTrialDesc')}</p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {allowTrial && (
                      <>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="1"
                          placeholder="14"
                          aria-label={t('trialDurationLabel')}
                          {...form.register('trialDuration')}
                          className={`w-16 rounded-input border bg-card px-2 py-1.5 text-sm text-center text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0 ${
                            trialErrors.duration ? 'border-destructive focus:ring-destructive' : 'border-border'
                          }`}
                        />
                        <Select
                          value={watchTrialDurationUnit}
                          onValueChange={(val) => form.setValue('trialDurationUnit', val)}
                        >
                          <SelectTrigger className="w-20 py-1.5 text-sm">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {trialUnitOptions.map((o) => (
                              <SelectItem key={o.value} value={o.value}>
                                {o.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </>
                    )}
                    <Switch
                      checked={allowTrial}
                      onChange={(next) => form.setValue('allowTrial', next)}
                    />
                  </div>
                </div>
                {allowTrial && (trialErrors.duration || errors.trialDuration) && (
                  <p className="text-xs text-destructive mt-1.5">
                    {trialErrors.duration || (errors.trialDuration?.message as string)}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ── Features ── */}
          {step === 2 && (
            <div className="space-y-3">
              {featureError && (
                <InlineNotice
                  variant="destructive"
                  message={t('planFeaturesRequired')}
                  className="-mx-6 -mt-6"
                />
              )}
              <p className="text-xs text-muted-foreground pb-1">
                {t('planFeaturesStepDesc')}
              </p>
              {featuresLoading || planFeaturesLoading ? (
                <div className="flex items-center justify-center py-8">
                  <LoadingSpinner size="sm" />
                </div>
              ) : filteredFeatures.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-8 text-center">
                  <p className="text-sm text-muted-foreground">{t('noRegistryFeatures')}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredFeatures.map((feature) => {
                    const isOn = !!featureEdits[feature.id];
                    const edit = featureEdits[feature.id];
                    const isUnlimited = isOn && feature.supportsLimit && edit?.limit === null;

                    return (
                      <div
                        key={feature.id}
                        className={`rounded-lg border p-4 transition-colors ${
                          isOn ? 'border-border' : 'border-border/40'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-foreground">{feature.name}</p>
                            {feature.description && (
                              <p className="text-xs text-muted-foreground mt-0.5">{feature.description}</p>
                            )}
                          </div>
                          <Switch
                            checked={isOn}
                            onChange={(next) => {
                              if (next) {
                                // Add feature with default limit
                                setFeatureEdits((prev) => ({
                                  ...prev,
                                  [feature.id]: {
                                    limit: feature.supportsLimit ? null : null,
                                  },
                                }));
                                setFeatureError(false);
                              } else {
                                // Remove feature from plan
                                setFeatureEdits((prev) => {
                                  const next = { ...prev };
                                  delete next[feature.id];
                                  return next;
                                });
                              }
                            }}
                          />
                        </div>

                        {isOn && feature.supportsLimit && (
                          <div className="mt-3 pt-3 border-t border-border -mx-4 px-4 flex items-center gap-3">
                            <div className="flex-1">
                              <label className="text-xs font-medium text-muted-foreground block mb-1">
                                {t('featureLimitLabel')}
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={isUnlimited ? '' : (edit?.limit ?? '')}
                                disabled={isUnlimited}
                                onChange={(e) =>
                                  setFeatureEdits((prev) => ({
                                    ...prev,
                                    [feature.id]: { limit: e.target.value === '' ? null : Number(e.target.value) },
                                  }))
                                }
                                placeholder={t('featureUnlimited')}
                                className="w-full px-3 py-1.5 h-8 rounded-input border border-border bg-card text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0 disabled:opacity-40 disabled:cursor-not-allowed"
                              />
                            </div>
                            <div className="flex items-center gap-2 mt-5">
                              <button
                                type="button"
                                onClick={() =>
                                  setFeatureEdits((prev) => ({
                                    ...prev,
                                    [feature.id]: { limit: isUnlimited ? 0 : null },
                                  }))
                                }
                                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                                  isUnlimited
                                    ? 'bg-primary'
                                    : 'bg-muted-foreground/30'
                                }`}
                              >
                                <span
                                  className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                                    isUnlimited ? 'translate-x-4' : 'translate-x-0'
                                  }`}
                                />
                              </button>
                              <span className="text-xs text-muted-foreground whitespace-nowrap">{t('featureUnlimited')}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ── Review ── */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-lg border border-border divide-y divide-border">
                <div className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1 px-4 py-3">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">
                    {t('planReviewPlan')}
                  </span>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-foreground">
                        {watchName}
                      </p>
                      <StatusBadge
                        variant={
                          watchStatus === 'ACTIVE'
                            ? 'success'
                            : watchStatus === 'INACTIVE'
                              ? 'warning'
                              : 'muted'
                        }
                        label={String(watchStatus).toLowerCase()}
                        dot
                      />
                      {form.watch('label') && (
                        <span className={`inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wide ${
                          form.watch('label') === 'PRO'
                            ? 'bg-primary/10 text-primary'
                            : form.watch('label') === 'ENTERPRISE'
                              ? 'bg-amber-500/10 text-amber-600'
                              : 'bg-muted text-muted-foreground'
                        }`}>
                          {form.watch('label')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {watchOrgType === ORG_TYPES.PHARMACY
                        ? t('pharmacyType')
                        : t('supplierType')}
                      {' · '}
                      {t('planDisplayOrderLabel')}: {String(watchDisplayOrder)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1 px-4 py-3">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">
                    {t('reviewDescription')}
                  </span>
                  <p className="text-sm text-foreground whitespace-pre-wrap line-clamp-3">
                    {String(watchDescription ?? '').trim() || t('planReviewNoDescription')}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                  {t('planReviewPricing')}
                </h3>
                <div className="rounded-lg border border-border divide-y divide-border">
                  {reviewInterval(monthly, t('planBillingMonthly'), t('planPerMonth'), false)}
                  {reviewInterval(
                    { ...yearly, amount: effectiveYearly },
                    t('planBillingYearly'),
                    t('planPerYear'),
                    annualDiscount > 0,
                  )}
                  {!monthly.enabled && !yearly.enabled && (
                    <div className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1 px-4 py-3">
                      <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">
                        {t('planReviewPricing')}
                      </span>
                      <p className="text-sm text-muted-foreground">
                        {t('planReviewNoPrices')}
                      </p>
                    </div>
                  )}
                  <div className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1 px-4 py-3">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">
                      {t('planProviderLabel')}
                    </span>
                    <p className="text-sm text-foreground">
                      {providerOptions.find((o) => o.value === effectiveProviderId)?.label ||
                        t('planProviderNone')}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                  {t('planReviewTrial')}
                </h3>
                <div className="rounded-lg border border-border">
                  <div className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1 px-4 py-3">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">
                      {t('trialDurationLabel')}
                    </span>
                    {allowTrial ? (
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-foreground">
                          {watchTrialDuration}{' '}
                          {trialUnitOptions.find(
                            (o) => o.value === watchTrialDurationUnit,
                          )?.label ?? t('durationUnitDay')}
                        </p>
                        <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-primary">
                          {t('planDefaultTrialBadge')}
                        </span>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {t('planReviewNotAllowed')}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border shrink-0">
          <div className="flex items-center justify-between">
            <div>
              {step > 0 ? (
                <Button
                  variant="outline"
                  onClick={() => setStep((p) => p - 1)}
                  leftIcon={<ChevronLeft size={15} />}
                >
                  {tCommon('back')}
                </Button>
              ) : (
                <Button variant="outline" onClick={onClose}>
                  {tCommon('cancel')}
                </Button>
              )}
            </div>
            <div>
              {step < 3 ? (
                <Button
                  variant="primary"
                  onClick={() => void handleNext()}
                  rightIcon={<ChevronRight size={15} />}
                >
                  {tCommon('next')}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={() => void handleSubmit()}
                  isLoading={isSubmitting}
                >
                  {mode === 'create' ? tCommon('create') : t('saveLabel')}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}