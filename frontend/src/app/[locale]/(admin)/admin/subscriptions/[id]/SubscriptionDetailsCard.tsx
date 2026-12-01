import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { formatDate } from '@/lib/date';
import { minorUnitsToMajor } from '@/hooks/useBilling';

interface SubscriptionDetailsCardProps {
  subscription: {
    id: string;
    status: string;
    billingSource: string;
    providerStatus: string | null;
    providerSubscriptionId: string | null;
    currency: string;
    amount: number;
    billingInterval: string;
    billingIntervalCount: number;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    startedAt: string | null;
    nextBilledAt: string | null;
    canceledAt: string | null;
    trialStart: string | null;
    trialEnd: string | null;
    createdAt: string;
    provider: {
      name: string;
      providerKey: string;
      environment: string;
    } | null;
  };
  t: (key: string) => string;
}

function Field({
  label,
  children,
  span = 1,
}: {
  label: string;
  children: React.ReactNode;
  span?: 1 | 2;
}) {
  return (
    <div className={span === 2 ? 'sm:col-span-2' : undefined}>
      <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
        {label}
      </div>
      <div className="text-sm text-foreground mt-0.5 break-words min-w-0">
        {children}
      </div>
    </div>
  );
}

export function SubscriptionDetailsCard({ subscription, t }: SubscriptionDetailsCardProps) {
  const amount = minorUnitsToMajor(subscription.amount);
  const period =
    subscription.billingIntervalCount > 1
      ? `${subscription.billingIntervalCount} ${subscription.billingInterval}s`
      : subscription.billingInterval;
  const isManual = subscription.billingSource === 'MANUAL';

  return (
    <Card>
      <CardHeader title={t('subscriptionDetails')} />
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-6">
          <Field label={t('subscriptionId')} span={2}>
            {subscription.providerSubscriptionId ? (
              <span className="font-mono text-xs">
                {subscription.providerSubscriptionId}
              </span>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </Field>

          <Field label={t('amountColumn')}>
            <span className="font-medium">
              {subscription.currency} {amount}
            </span>{' '}
            <span className="text-muted-foreground">/ {period}</span>
          </Field>

          <Field label={t('providerColumn')}>
            {isManual ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="text-muted-foreground">—</span>
                <span className="inline-block rounded-full bg-warning/10 text-warning text-[10px] font-semibold px-2 py-0.5 uppercase tracking-wide">
                  {t('sourceManual')}
                </span>
              </span>
            ) : (
              subscription.provider?.name ?? '—'
            )}
            {!isManual && (
              <span className="text-muted-foreground">
                {' '}
                ({subscription.provider?.environment})
              </span>
            )}
          </Field>

          {subscription.currentPeriodStart && subscription.currentPeriodEnd && (
            <Field label={t('currentPeriod')} span={2}>
              {formatDate(subscription.currentPeriodStart)} -{' '}
              {formatDate(subscription.currentPeriodEnd)}
            </Field>
          )}

          {subscription.nextBilledAt && (
            <Field label={t('nextBillingColumn')}>
              {formatDate(subscription.nextBilledAt)}
            </Field>
          )}

          {subscription.trialStart && subscription.trialEnd && (
            <Field label={t('trialPeriod')}>
              {formatDate(subscription.trialStart)} - {formatDate(subscription.trialEnd)}
            </Field>
          )}

          {subscription.canceledAt && (
            <Field label={t('canceledAt')}>
              {formatDate(subscription.canceledAt)}
            </Field>
          )}

          <Field label={t('createdAt')}>{formatDate(subscription.createdAt)}</Field>
        </div>
      </CardContent>
    </Card>
  );
}