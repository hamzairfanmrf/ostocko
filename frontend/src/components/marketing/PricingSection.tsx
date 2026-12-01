'use client';

import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePublicPricingPlans } from '@/hooks/useBilling';
import { formatCurrency } from '@/lib/utils';
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton';
import { EmptyState } from '@/components/shared/EmptyState';
import type { OrgPricingPlanResponse } from '@/types/billing';
import { useTranslations } from 'next-intl';

type BillingCycle = 'monthly' | 'yearly';

function isEnterprise(plan: OrgPricingPlanResponse) {
  return plan.label === 'ENTERPRISE';
}

function isPopular(plan: OrgPricingPlanResponse, index: number) {
  // Prefer explicit PRO label; fallback to middle tier for determinism.
  return plan.label === 'PRO' || index === 1;
}

type OrgType = 'PHARMACY' | 'SUPPLIER';

export function PricingSection({ initialOrgType = 'PHARMACY' as OrgType }: { initialOrgType?: OrgType }) {
  const t = useTranslations('marketing.pricing');
  const searchParams = useSearchParams();
  const typeParam = searchParams.get('type');
  
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [orgType, setOrgType] = useState<OrgType>(() => {
    // Initialize from URL parameter if present
    if (typeParam === 'supplier') return 'SUPPLIER';
    if (typeParam === 'pharmacy') return 'PHARMACY';
    return initialOrgType;
  });

  // Update orgType when URL parameter changes
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (typeParam === 'supplier') setOrgType('SUPPLIER');
    else if (typeParam === 'pharmacy') setOrgType('PHARMACY');
  }, [typeParam]);

  const { data: plans, isLoading, isError } = usePublicPricingPlans(orgType);

  const sorted = [...(plans ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);

  // Dynamic "Save X%" — computed from actual monthly vs yearly prices across visible plans.
  // Formula per plan: 1 - yearly / (monthly*12). Take max saving for header badge.
  const maxYearlySaving = useMemo(() => {
    let max = 0;
    for (const plan of sorted) {
      const m = plan.prices.find((p) => p.billingInterval === 'month')?.amount;
      const y = plan.prices.find((p) => p.billingInterval === 'year')?.amount;
      if (m && y && m > 0 && y < m * 12) {
        const pct = Math.round((1 - y / (m * 12)) * 100);
        if (pct > max) max = pct;
      }
    }
    return max;
  }, [sorted]);

  const saveLabel = maxYearlySaving > 0 ? t('saveYearly', { percent: maxYearlySaving }) : t('saveYearlyFallback');

  function formatMajor(amountMinor: number | null, currency: string) {
    if (amountMinor == null) return t('priceCustom');
    if (amountMinor === 0) return t('priceFree');
    return formatCurrency(amountMinor / 100, currency);
  }

  return (
    <section className="w-full text-foreground py-16 lg:py-20">
      <div className="mx-auto max-w-[1220px] px-6 lg:px-8">
        <div className="text-center max-w-[640px] mx-auto">
          <h1 className="font-display text-[34px] lg:text-[44px] font-semibold tracking-tight leading-none text-foreground">
            {t('title')}
          </h1>
          <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">
            {t('subtitle')}
          </p>

          {/* Org type toggle — PHARMACY vs SUPPLIER */}
          <div className="mt-7 flex justify-center">
            <div className="inline-flex items-center p-1 rounded-full bg-muted border border-border">
              <button
                onClick={() => setOrgType('PHARMACY')}
                aria-pressed={orgType === 'PHARMACY'}
                className={cn(
                  'px-5 py-1.5 rounded-full text-xs font-semibold transition-colors',
                  orgType === 'PHARMACY' ? 'bg-card text-card-foreground shadow-xs border border-border' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t('pharmacy')}
              </button>
              <button
                onClick={() => setOrgType('SUPPLIER')}
                aria-pressed={orgType === 'SUPPLIER'}
                className={cn(
                  'px-5 py-1.5 rounded-full text-xs font-semibold transition-colors',
                  orgType === 'SUPPLIER' ? 'bg-card text-card-foreground shadow-xs border border-border' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t('supplier')}
              </button>
            </div>
          </div>

          <div className="mt-5 flex justify-center">
            <div className="inline-flex items-center p-1 rounded-full bg-muted border border-border">
              <button
                onClick={() => setCycle('monthly')}
                aria-pressed={cycle === 'monthly'}
                className={cn(
                  'px-4 py-1.5 rounded-full text-xs font-semibold transition-colors',
                  cycle === 'monthly' ? 'bg-card text-card-foreground shadow-xs border border-border' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t('monthly')}
              </button>
              <button
                onClick={() => setCycle('yearly')}
                aria-pressed={cycle === 'yearly'}
                className={cn(
                  'px-4 py-1.5 rounded-full text-xs font-semibold transition-colors inline-flex items-center gap-2',
                  cycle === 'yearly' ? 'bg-card text-card-foreground shadow-xs border border-border' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t('yearly')}
                <span className="rounded-full bg-primary text-primary-foreground px-2 py-0.5 text-[10px] font-bold leading-none">{saveLabel}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-10">
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
              <LoadingSkeleton className="h-[360px] rounded-2xl" />
              <LoadingSkeleton className="h-[360px] rounded-2xl" />
              <LoadingSkeleton className="h-[360px] rounded-2xl" />
              <LoadingSkeleton className="h-[360px] rounded-2xl" />
            </div>
          ) : isError ? (
            <EmptyState title={t('unavailableTitle')} description={t('unavailableDesc')} />
          ) : sorted.length === 0 ? (
            <EmptyState title={t('noPlansTitle')} description={t('noPlansDesc')} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
              {sorted.map((plan, idx) => (
                <PricingCard key={plan.id} plan={plan} index={idx} cycle={cycle} formatMajor={formatMajor} />
              ))}
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          {cycle === 'yearly' ? t('yearlyHint') : t('monthlyHint')}
        </p>
      </div>
    </section>
  );
}

function PricingCard({ plan, index, cycle, formatMajor }: { plan: OrgPricingPlanResponse; index: number; cycle: BillingCycle; formatMajor: (amountMinor: number | null, currency: string) => string }) {
  const t = useTranslations('marketing.pricing');
  const popular = isPopular(plan, index);
  const enterprise = isEnterprise(plan);

  const monthlyPrice = plan.prices.find((p) => p.billingInterval === 'month') ?? plan.prices[0] ?? null;
  const yearlyPrice = plan.prices.find((p) => p.billingInterval === 'year') ?? null;

  // Choose price based on toggle; fall back to available price if missing interval.
  const activePrice = cycle === 'yearly' ? yearlyPrice ?? monthlyPrice : monthlyPrice;
  const currency = activePrice?.currency ?? 'USD';
  const amountMinor = activePrice?.amount ?? null;
  // Enterprise may have no price or high tier — show Custom if no active price.
  const priceLabel = plan.prices.length === 0 ? t('priceCustom') : formatMajor(amountMinor, currency);

  if (enterprise) {
    // Light inverted card inside dark section — override CSS vars to light tokens
    // from src/app/globals.css:10-50 so token classes resolve to light.
    const lightVars = {
      '--color-card': 'oklch(1 0 0)',
      '--color-card-foreground': 'oklch(0.16 0.008 270)',
      '--color-foreground': 'oklch(0.16 0.008 270)',
      '--color-muted': 'oklch(0.945 0.004 270)',
      '--color-muted-foreground': 'oklch(0.52 0.008 270)',
      '--color-border': 'oklch(0.915 0.005 270)',
      '--color-primary': 'oklch(0.4 0.17 275)',
      '--color-primary-foreground': 'oklch(0.98 0.004 275)',
    } as React.CSSProperties;

    return (
      <div style={lightVars} className="relative flex flex-col rounded-2xl bg-card text-card-foreground p-6 border border-border overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage: 'linear-gradient(to right, var(--color-border) 1px, transparent 1px), linear-gradient(to bottom, var(--color-border) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />
        <div className="relative">
          <div className="text-[15px] font-medium tracking-tight">{plan.name}</div>
          <div className="mt-6">
            <div className="text-[30px] font-semibold tracking-tight leading-none">{priceLabel}</div>
            <div className="mt-1 text-xs text-transparent select-none">-</div>
          </div>
          <div className="mt-5 text-xs font-medium text-muted-foreground">{plan.description ?? t('enterpriseDesc')}</div>
          <ul className="mt-3 space-y-2.5">
            {plan.features.length === 0 ? (
              <li className="text-[13px] text-muted-foreground">{t('contactSalesDetails')}</li>
            ) : (
              plan.features.map((f) => (
                <li key={f.featureKey} className="flex items-start gap-2 text-[13px] leading-snug text-card-foreground">
                  <span className="mt-0.5 w-4 h-4 rounded-full border border-border flex items-center justify-center shrink-0 bg-muted">
                    <Check size={10} strokeWidth={2.5} className="text-muted-foreground" />
                  </span>
                  {f.limit == null ? `Unlimited ${f.featureName}` : `${f.limit} ${f.featureName}`}
                </li>
              ))
            )}
          </ul>
          <button className="mt-8 w-full h-9 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-[var(--color-primary-hover)] transition-colors">
            {t('contactUs')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'relative flex flex-col rounded-2xl p-6 border',
        popular ? 'bg-card border-primary/60 shadow-[0_0_0_1px_color-mix(in_oklab,var(--color-primary)_15%,transparent),0_8px_32px_color-mix(in_oklab,var(--color-primary)_12%,transparent)]' : 'bg-card border-border',
      )}
    >
      {popular && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-2xl opacity-30"
          style={{ background: 'radial-gradient(520px 220px at 50% 0%, color-mix(in oklab, var(--color-primary) 22%, transparent), transparent 70%)' }}
        />
      )}
      <div className="relative">
        <div className="flex items-start flex-col gap-2">
          {popular && (
            <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 border border-destructive/20 px-2 py-0.5 text-[10px] font-bold tracking-wide text-destructive">
              <span aria-hidden>🔥</span> {t('mostPopular')}
            </span>
          )}
          <span className="text-[15px] font-medium tracking-tight text-card-foreground">{plan.name}</span>
        </div>
        <div className="mt-6">
          <div className="text-[30px] font-semibold tracking-tight leading-none text-card-foreground min-h-[30px]">
            <span className="inline-block transition-opacity duration-200" key={`${plan.id}-${cycle}`}>
              {priceLabel}
            </span>
          </div>
          <div className="mt-1 text-xs text-transparent select-none">-</div>
        </div>
        <div className="mt-5 text-xs font-medium text-muted-foreground">{plan.description ?? ''}</div>
        <ul className="mt-3 space-y-2.5">
          {plan.features.length === 0 ? (
            <li className="text-[13px] text-muted-foreground">{t('noEntitlements')}</li>
          ) : (
            plan.features.map((f) => (
              <li key={f.featureKey} className="flex items-start gap-2 text-[13px] leading-snug text-muted-foreground">
                <span className="mt-0.5 w-4 h-4 rounded-full border border-border flex items-center justify-center shrink-0 bg-muted">
                  <Check size={10} strokeWidth={2.5} className="text-muted-foreground" />
                </span>
                {f.limit == null ? `Unlimited ${f.featureName}` : `${f.limit} ${f.featureName}`}
              </li>
            ))
          )}
        </ul>
        <button className="mt-8 w-full h-9 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-[var(--color-primary-hover)] transition-colors border border-transparent">
          {t('getStarted')}
        </button>
      </div>
    </div>
  );
}
