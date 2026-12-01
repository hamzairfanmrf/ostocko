'use client';

import { Webhook } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { DetailModal } from '@/components/shared/DetailModal';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { EmptyState } from '@/components/shared/EmptyState';
import { formatDateTime } from '@/lib/date';
import { useProviderEvents } from '@/hooks';
import type {
  BillingProvider,
  ProviderEvent,
  ProviderEventStatus,
} from '@/types/billing';

type AdminT = ReturnType<typeof useTranslations<'admin'>>;

interface ProviderEventsModalProps {
  provider: BillingProvider | null;
  onClose: () => void;
}

export function ProviderEventsModal({
  provider,
  onClose,
}: ProviderEventsModalProps) {
  const t = useTranslations('admin');

  const { data: events = [], isLoading } = useProviderEvents(provider?.id ?? '');

  return (
    <DetailModal
      isOpen={!!provider}
      onClose={onClose}
      title={t('providerEventsTitle')}
      size="lg"
    >
      <div className="space-y-4">
        {provider && (
          <p className="text-sm text-muted-foreground">
            {t('providerEventsDesc', {
              provider: provider.name,
              count: events.length,
            })}
          </p>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <LoadingSpinner />
          </div>
        ) : events.length === 0 ? (
          <EmptyState
            icon={Webhook}
            title={t('noProviderEvents')}
            description={t('noProviderEventsDesc')}
          />
        ) : (
          <ul className="space-y-3">
            {events.map((event) => (
              <EventRow key={event.id} event={event} t={t} />
            ))}
          </ul>
        )}
      </div>
    </DetailModal>
  );
}

function EventRow({
  event,
  t,
}: {
  event: ProviderEvent;
  t: AdminT;
}) {
  const badge = eventStatusBadge(event.status, t);

  return (
    <li className="border border-border rounded-lg p-4 space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-muted">
            <Webhook size={16} className="text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground truncate">
              {event.eventType}
            </p>
            <p className="text-xs font-mono text-muted-foreground truncate">
              {event.providerEventId}
            </p>
          </div>
        </div>
        {badge}
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs text-muted-foreground">
        <span>
          {t('providerEventReceived')}: {formatDateTime(event.receivedAt)}
        </span>
        <span>
          {t('providerEventProcessed')}:{' '}
          {event.processedAt ? formatDateTime(event.processedAt) : '—'}
        </span>
      </div>

      {event.error && (
        <p className="text-xs text-destructive">{t('providerEventError')}: {event.error}</p>
      )}

      <details className="group">
        <summary className="text-xs font-medium cursor-pointer select-none text-muted-foreground hover:text-foreground">
          {t('providerEventPayload')}
        </summary>
        <pre className="mt-2 text-xs leading-relaxed p-3 rounded-md bg-muted overflow-x-auto text-foreground/80">
          {JSON.stringify(event.payload, null, 2)}
        </pre>
      </details>
    </li>
  );
}

function eventStatusBadge(status: ProviderEventStatus, t: AdminT) {
  switch (status) {
    case 'PROCESSED':
      return <StatusBadge variant="success" label={t('eventStatusProcessed')} dot />;
    case 'PROCESSING':
      return (
        <StatusBadge
          variant="info"
          label={t('eventStatusProcessing')}
          dot
          loading
        />
      );
    case 'FAILED':
      return <StatusBadge variant="destructive" label={t('eventStatusFailed')} dot />;
    case 'IGNORED':
      return <StatusBadge variant="warning" label={t('eventStatusIgnored')} dot />;
    default:
      return <StatusBadge variant="muted" label={t('eventStatusReceived')} dot />;
  }
}
