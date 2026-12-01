// @ts-nocheck
'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/routing';
import type { ColumnDef } from '@tanstack/react-table';
import {
  AlertTriangle,
  Calendar,
  CreditCard,
  History,
  Loader2,
} from 'lucide-react';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { DataTable, ActionMenuCell } from '@/components/shared/DataTable';
import { SearchInput } from '@/components/shared/SearchInput';
import { Pagination } from '@/components/shared/Pagination';
import { EmptyState } from '@/components/shared/EmptyState';
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton';
import { formatCurrency } from '@/lib/utils';
import { toPascalSuffix } from '@/lib/formatters';
import { ROUTES } from '@/constants/routes';
import { useListState } from '@/hooks/useListState';
import {
  useOrgLatestSubscription,
  useOrgBillingStatus,
  useOrgScheduledChanges,
  useOrgSubscriptionHistory,
  useResumeSubscription,
  useAbandonCheckout,
} from '@/hooks';
import { CancelSubscriptionDialog } from './CancelSubscriptionDialog';
import type {
  SubscriptionHistoryResponse,
  SubscriptionStatus,
} from '@/types/billing';

type StatusVariant = 'success' | 'warning' | 'destructive' | 'info' | 'muted';

const STATUS_VARIANTS: Record<SubscriptionStatus, StatusVariant> = {
  TRIALING: 'info',
  ACTIVE: 'success',
  PAST_DUE: 'warning',
  PAUSED: 'muted',
  CANCELED: 'destructive',
};

export function ManageSubscriptionPage() {
  const t = useTranslations('manageSubscription');
  const tPricing = useTranslations('pricing');
  const tNav = useTranslations('navigation');
  const router = useRouter();

  const { data: subscription, isLoading: loadingSubscription } =
    useOrgLatestSubscription();
  const { data: billingStatus, isLoading: loadingStatus } =
    useOrgBillingStatus();
  const pendingCheckout = billingStatus?.pendingCheckout ?? null;
  const { data: scheduledChanges = [], isLoading: loadingChanges } =
    useOrgScheduledChanges();
  const {
    page,
    pageSize,
    search,
    debouncedSearch,
    setPage,
    setPageSize,
    setSearch,
  } = useListState(20);
  const { data: historyRes, isLoading: loadingHistory } =
    useOrgSubscriptionHistory({
      page,
      limit: pageSize,
      search: debouncedSearch || undefined,
    });
  const resumeMutation = useResumeSubscription();
  const abandonMutation = useAbandonCheckout();

  const [showCancel, setShowCancel] = useState(false);

  const isLoading =
    loadingSubscription || loadingChanges || loadingHistory || loadingStatus;

  const history = historyRes?.data ?? [];
  const historyMeta = historyRes?.meta;
  const historyTotal = historyMeta?.total ?? history.length;

  const historyColumns: ColumnDef<SubscriptionHistoryResponse>[] = [
    {
      id: 'event',
      header: t('historyEventColumn'),
      cell: ({ row }) => {
        const entry = row.original;
        const label = t(`event${toPascalSuffix(entry.eventType)}` as 'eventSubscribed');
        const subtitle = historySubtitle(entry, t);
        return (
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">{label}</p>
            {subtitle && (
              <p className="text-xs text-muted-foreground truncate">
                {subtitle}
              </p>
            )}
          </div>
        );
      },
    },
    {
      id: 'amount',
      header: t('historyAmountColumn'),
      cell: ({ row }) => {
        const entry = row.original;
        if (entry.amount === null || !entry.currency) {
          return <span className="text-sm text-muted-foreground">—</span>;
        }
        return (
          <span className="text-sm font-medium text-foreground tabular-nums">
            {formatCurrency(entry.amount / 100, entry.currency)}
          </span>
        );
      },
    },
    {
      id: 'occurredAt',
      header: t('historyDateColumn'),
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {formatDateTime(row.original.occurredAt)}
        </span>
      ),
    },
  ];

  const pendingCancel = useMemo(
    () =>
      scheduledChanges.find(
        (change) => change.changeType === 'CANCEL' && change.status === 'PENDING',
      ),
    [scheduledChanges],
  );

  if (isLoading) {
    return (
      <PageContainer>
        <PageHeader title={t('title')} />
        <div className="space-y-6">
          <LoadingSkeleton className="h-44 w-full" />
          <LoadingSkeleton className="h-44 w-full" />
        </div>
      </PageContainer>
    );
  }

  if (!subscription) {
    return (
      <PageContainer>
        <PageHeader title={t('title')} description={t('subtitle')} />
        {pendingCheckout ? (
          <div className="space-y-6">
            <div className="rounded-card border border-primary/30 bg-card">
              <CardContent>
                <div className="flex flex-col items-center text-center px-6 py-12">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                    <Loader2
                      size={28}
                      className="text-primary animate-spin"
                    />
                  </div>
                  <h3 className="text-xl font-semibold text-foreground mt-6">
                    {t('activatingTitle', { plan: pendingCheckout.planName })}
                  </h3>
                  <p className="text-sm text-muted-foreground mt-2 max-w-md">
                    {t('activatingDesc')}
                  </p>
                  <div className="flex flex-col sm:flex-row items-center gap-3 mt-8">
                    <Button
                      variant="outline"
                      isLoading={abandonMutation.isPending}
                      onClick={() => abandonMutation.mutate()}
                    >
                      {t('activatingCancel')}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </div>
            <Card>
              <CardHeader title={t('historyTitle')} />
              <CardContent className="p-0">
                <EmptyState
                  icon={History}
                  title={t('historyEmptyTitle')}
                  description={t('historyEmpty')}
                />
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card>
            <CardContent>
              <EmptyState
                icon={CreditCard}
                title={t('noSubscriptionTitle')}
                description={t('noSubscriptionDesc')}
                cta={{
                  label: t('viewPlans'),
                  onClick: () => router.push(ROUTES.BILLING_PRICING),
                }}
              />
            </CardContent>
          </Card>
        )}
      </PageContainer>
    );
  }

  const status = subscription.status as SubscriptionStatus;
  const statusKey =
    `status${toPascalSuffix(status)}` as const;

  const handleResume = () => {
    resumeMutation.mutate({ effectiveFrom: 'immediately' });
  };

  return (
    <PageContainer>
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        breadcrumb={[
          { label: tNav('account'), href: ROUTES.SETTINGS_ORGANIZATION },
          { label: t('title') },
        ]}
        actions={
          <ActionMenuCell
            actions={[
              { label: t('menuChangePlan'), onClick: () => router.push(ROUTES.BILLING_PRICING) },
              ...(pendingCancel
                ? [{ label: t('menuResume'), onClick: handleResume }]
                : []),
              ...(status !== 'CANCELED'
                ? [
                    {
                      label: t('menuCancel'),
                      onClick: () => setShowCancel(true),
                      destructive: true,
                    },
                  ]
                : []),
            ]}
          />
        }
      />

      <div className="space-y-6">
        {/* ── Plan info card ── */}
        <Card>
          <CardHeader
            title={t('currentPlan')}
            subtitle={subscription.planName}
            action={
              <StatusBadge
                variant={STATUS_VARIANTS[status]}
                label={t(statusKey)}
              />
            }
          />
          <CardContent>
            <div className="flex flex-col gap-6">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-10 gap-y-4">
                  <div>
                    <p className="text-3xl font-bold text-foreground tabular-nums">
                      {formatCurrency(
                        subscription.amount / 100,
                        subscription.currency,
                      )}
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">
                      /{intervalLabel(subscription.billingInterval, subscription.billingIntervalCount, tPricing)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">
                      {status === 'TRIALING'
                        ? t('trialEndsOn')
                        : status === 'CANCELED'
                          ? t('cancelledOn')
                          : t('renewsOn')}
                    </p>
                    <p className="text-foreground font-medium mt-0.5">
                      {formatDate(
                        status === 'TRIALING'
                          ? subscription.trialEnd ?? subscription.nextBilledAt
                          : status === 'CANCELED'
                            ? subscription.canceledAt ??
                              subscription.currentPeriodEnd ??
                              subscription.nextBilledAt
                            : subscription.currentPeriodEnd ??
                                subscription.nextBilledAt,
                      )}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">
                      {t('subscriptionId')}
                    </p>
                    <p className="text-foreground font-medium truncate mt-0.5">
                      {subscription.providerSubscriptionId}
                    </p>
                  </div>
                </div>
                {pendingCancel && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-warning/10 text-warning">
                    <Calendar size={12} />
                    {t('changeTypeCancel')} · {formatDate(pendingCancel.effectiveAt)}
                  </span>
                )}
              </div>

              {pendingCancel && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-warning/30 bg-warning/5 p-4">
                  <div className="flex items-start gap-3">
                    <AlertTriangle
                      size={18}
                      className="text-warning flex-shrink-0 mt-0.5"
                    />
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {t('changeTypeCancel')}
                      </p>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        {t('effectiveDate')}: {formatDate(pendingCancel.effectiveAt)}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    isLoading={resumeMutation.isPending}
                    onClick={handleResume}
                  >
                    {t('resumeNow')}
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* ── History / log card ── */}
        <Card>
          <CardHeader
            title={t('historyTitle')}
            subtitle={
              historyTotal > 0
                ? `${historyTotal} ${t('historyCount')}`
                : undefined
            }
            action={
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder={t('historySearchPlaceholder')}
              />
            }
          />
          <CardContent className="p-0">
            <DataTable
              columns={historyColumns}
              data={history}
              isLoading={loadingHistory}
              renderSubComponent={(entry) => <HistoryDetails entry={entry} />}
              getRowCanExpand={() => true}
              emptyState={
                <EmptyState
                  icon={History}
                  title={t('historyEmptyTitle')}
                  description={
                    search ? t('historyNoResults') : t('historyEmpty')
                  }
                />
              }
            />
            <div className="px-6 pb-6">
              <Pagination
                currentPage={page}
                totalPages={historyMeta?.totalPages ?? 1}
                pageSize={pageSize}
                totalItems={historyMeta?.total}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                disabled={loadingHistory}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <CancelSubscriptionDialog
        isOpen={showCancel}
        onClose={() => setShowCancel(false)}
        subscription={subscription}
        pendingCancel={!!pendingCancel}
      />
    </PageContainer>
  );
}

function HistoryDetails({ entry }: { entry: SubscriptionHistoryResponse }) {
  const t = useTranslations('manageSubscription');

  const fromLabel = entry.fromStatus
    ? t(
        `status${entry.fromStatus[0]}${entry.fromStatus
          .slice(1)
          .toLowerCase()}` as 'statusActive',
      )
    : null;
  const toLabel = t(
    `status${entry.toStatus[0]}${entry.toStatus
      .slice(1)
      .toLowerCase()}` as 'statusActive',
  );

  const details: { label: string; value: string | null }[] = [
    { label: t('historyDetailWho'), value: entry.billingEmail },
    {
      label: t('historyDetailStatusChange'),
      value: fromLabel ? `${fromLabel} → ${toLabel}` : toLabel,
    },
    {
      label: t('historyDetailBillingPeriod'),
      value: periodLabel(entry.currentPeriodStart, entry.currentPeriodEnd),
    },
    { label: t('historyDetailNextCharge'), value: formatDate(entry.nextBilledAt) },
    { label: t('historyDetailProviderEvent'), value: entry.providerEventId },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4">
      {details.map((detail) => (
        <div key={detail.label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{detail.label}</dt>
          <dd className="text-sm font-medium text-foreground truncate mt-0.5">
            {detail.value ?? '—'}
          </dd>
        </div>
      ))}
    </div>
  );
}

function periodLabel(start: string | null, end: string | null): string | null {
  if (!start && !end) return null;
  const s = start ? formatDate(start) : '…';
  const e = end ? formatDate(end) : '…';
  return `${s} → ${e}`;
}

function historySubtitle(
  entry: SubscriptionHistoryResponse,
  t: ReturnType<typeof useTranslations<'manageSubscription'>>,
): string | null {
  switch (entry.eventType) {
    case 'PLAN_CHANGED': {
      if (
        entry.fromPlanName &&
        entry.toPlanName &&
        entry.fromPlanName !== entry.toPlanName
      ) {
        return `${entry.fromPlanName} → ${entry.toPlanName}`;
      }
      if (entry.toPlanName) return entry.toPlanName;
      return null;
    }
    case 'SUBSCRIBED':
    case 'TRIAL_STARTED':
    case 'TRIAL_ENDED':
      if (entry.toPlanName) return entry.toPlanName;
      if (entry.nextBilledAt) {
        return t('nextChargeOn', { date: formatDate(entry.nextBilledAt) });
      }
      return null;
    case 'RENEWED':
      if (entry.nextBilledAt) {
        return t('nextChargeOn', { date: formatDate(entry.nextBilledAt) });
      }
      return entry.toPlanName ?? null;
    default:
      return null;
  }
}

function intervalLabel(
  interval: string,
  count: number,
  tPricing: ReturnType<typeof useTranslations<'pricing'>>,
): string {
  const normalized = interval.toLowerCase();
  const cap = normalized.charAt(0).toUpperCase() + normalized.slice(1);
  if (count > 1) {
    const key = `everyCount${cap}` as 'everyCountDay' | 'everyCountMonth' | 'everyCountYear';
    try {
      return tPricing(key, { count });
    } catch {
      return `every ${count} ${normalized}s`;
    }
  }
  const key = `perInterval${cap}` as 'perIntervalDay' | 'perIntervalMonth' | 'perIntervalYear';
  try {
    // perInterval* returns "per month" etc; we need just "month" part? Strip "per " prefix for slash display
    const val = tPricing(key);
    return val.replace(/^per\s+/i, '').trim() || normalized;
  } catch {
    return normalized;
  }
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString();
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
}
