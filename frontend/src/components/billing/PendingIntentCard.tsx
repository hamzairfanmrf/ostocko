'use client';

import { useTranslations } from 'next-intl';
import { RefreshCw } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { useAdminPendingIntents, useAdminReconcileIntent } from '@/hooks';

interface PendingIntentCardProps {
  organizationId: string;
}

export function PendingIntentCard({ organizationId }: PendingIntentCardProps) {
  const t = useTranslations('admin');
  const { data: intents = [], isLoading } = useAdminPendingIntents();
  const reconcileMutation = useAdminReconcileIntent();

  if (isLoading) return null;

  const orgIntents = intents.filter((intent) => intent.organizationId === organizationId);
  if (orgIntents.length === 0) return null;

  return (
    <Card>
      <CardHeader
        title={t('pendingIntentsTitle')}
        subtitle={t('pendingIntentsDesc')}
      />
      <CardContent className="p-0">
        <div className="divide-y divide-border">
          {orgIntents.map((intent) => (
            <div
              key={intent.id}
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-6 py-4"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground truncate">
                  {intent.planName}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {intent.providerName}
                  {intent.expiresAt && (
                    <>
                      {' · '}
                      {t('expiresAt')}: {new Date(intent.expiresAt).toLocaleString()}
                    </>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="inline-flex items-center rounded-full bg-warning/10 text-warning text-xs font-medium px-2.5 py-1">
                  {t('statusPending')}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={reconcileMutation.isPending}
                  onClick={() => reconcileMutation.mutate({ intentId: intent.id })}
                >
                  <RefreshCw size={14} className="mr-1.5" />
                  {t('reconcileIntent')}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}