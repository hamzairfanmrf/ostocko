// @ts-nocheck
'use client';

import type { ColumnDef } from '@tanstack/react-table';
import { History } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { DataTable } from '@/components/shared/DataTable';
import { EmptyState } from '@/components/shared/EmptyState';
import { formatDateTime } from '@/lib/date';
import { formatCurrency } from '@/lib/utils';
import { toPascalSuffix } from '@/lib/formatters';
import type { SubscriptionHistoryResponse } from '@/types/billing';

interface HistoryCardProps {
  history: SubscriptionHistoryResponse[];
  t: (key: string) => string;
}

export function HistoryCard({ history, t }: HistoryCardProps) {
  const tm = useTranslations('manageSubscription');

  const columns: ColumnDef<SubscriptionHistoryResponse>[] = [
    {
      id: 'event',
      header: tm('historyEventColumn') as string,
      cell: ({ row }) => {
        const entry = row.original;
        const label = tm(`event${toPascalSuffix(entry.eventType)}` as 'eventSubscribed');
        const subtitle = historySubtitle(entry, tm);
        return (
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">{label}</p>
            {subtitle && (
              <p className="text-xs text-muted-foreground truncate">{subtitle}</p>
            )}
          </div>
        );
      },
    },
    {
      id: 'amount',
      header: tm('historyAmountColumn') as string,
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
      header: tm('historyDateColumn') as string,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {formatDateTime(row.original.occurredAt)}
        </span>
      ),
    },
  ];

  return (
    <Card>
      <CardHeader
        title={t('subscriptionHistory')}
        subtitle={
          history.length > 0 ? `${history.length} ${tm('historyCount')}` : undefined
        }
      />
      <CardContent className="p-0">
        <DataTable
          columns={columns}
          data={history}
          isLoading={false}
          renderSubComponent={(entry) => <HistoryDetails entry={entry} />}
          getRowCanExpand={() => true}
          emptyState={
            <EmptyState
              icon={History}
              title={tm('historyEmptyTitle')}
              description={tm('historyEmpty')}
            />
          }
        />
      </CardContent>
    </Card>
  );
}

function HistoryDetails({ entry }: { entry: SubscriptionHistoryResponse }) {
  const tm = useTranslations('manageSubscription');

  const fromLabel = entry.fromStatus
    ? tm(`status${toPascalSuffix(entry.fromStatus)}` as 'statusActive')
    : null;
  const toLabel = tm(`status${toPascalSuffix(entry.toStatus)}` as 'statusActive');

  const details: { label: string; value: string | null }[] = [
    { label: tm('historyDetailWho'), value: entry.billingEmail },
    {
      label: tm('historyDetailStatusChange'),
      value: fromLabel ? `${fromLabel} → ${toLabel}` : toLabel,
    },
    {
      label: tm('historyDetailBillingPeriod'),
      value: periodLabel(entry.currentPeriodStart, entry.currentPeriodEnd),
    },
    { label: tm('historyDetailNextCharge'), value: formatDateOnly(entry.nextBilledAt) },
    { label: tm('historyDetailProviderEvent'), value: entry.providerEventId },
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
  const s = start ? formatDateOnly(start) : '…';
  const e = end ? formatDateOnly(end) : '…';
  return `${s} → ${e}`;
}

function formatDateOnly(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString();
}

function historySubtitle(
  entry: SubscriptionHistoryResponse,
  tm: ReturnType<typeof useTranslations<'manageSubscription'>>,
): string | null {
  const nextCharge = entry.nextBilledAt
    ? formatDateOnly(entry.nextBilledAt)
    : null;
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
      if (nextCharge) {
        return tm('nextChargeOn', { date: nextCharge });
      }
      return null;
    case 'RENEWED':
      if (nextCharge) {
        return tm('nextChargeOn', { date: nextCharge });
      }
      return entry.toPlanName ?? null;
    default:
      return null;
  }
}