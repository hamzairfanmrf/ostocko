'use client';

import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { DetailModal } from '@/components/shared/DetailModal';
import { Button } from '@/components/shared/Button';
import { FilterSelect } from '@/components/shared/FilterSelect';
import { useBillingProviders, useSyncPlan } from '@/hooks';
import type { Plan } from '@/types/billing';

interface SyncPlanDialogProps {
  plan: Plan;
  onClose: () => void;
}

export function SyncPlanDialog({ plan, onClose }: SyncPlanDialogProps) {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');

  const { data: providers = [] } = useBillingProviders();
  const syncMutation = useSyncPlan(plan.id);

  const activeProviders = providers.filter((provider) => provider.status === 'ACTIVE');

  const [providerId, setProviderId] = useState('');

  // Derive the default selection during render (React-recommended pattern for
  // adjusting state when props/async data arrive). Guarded so it runs once.
  if (providerId === '' && activeProviders.length > 0) {
    const previouslySynced = plan.providers.find(
      (mapping) => mapping.syncStatus === 'SYNCED',
    );
    setProviderId(previouslySynced?.providerId ?? activeProviders[0].id);
  }

  const handleSync = () => {
    if (!providerId) return;
    syncMutation.mutate(
      { providerId },
      {
        onSuccess: () => onClose(),
      },
    );
  };

  return (
    <DetailModal
      isOpen
      onClose={onClose}
      title={t('syncPlanTitle')}
      actions={
        <>
          <Button variant="outline" onClick={onClose}>
            {tCommon('cancel')}
          </Button>
          <Button
            leftIcon={<RefreshCw size={16} />}
            isLoading={syncMutation.isPending}
            disabled={!providerId}
            onClick={handleSync}
          >
            {t('syncToProvider')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {t('syncPlanDesc', {
            plan: plan.name,
          })}
        </p>
        <div>
          <span className="text-xs text-muted-foreground block mb-1.5">
            {t('selectProvider')}
          </span>
          <FilterSelect
            value={providerId}
            onChange={setProviderId}
            options={activeProviders.map((provider) => ({
              value: provider.id,
              label: `${provider.name} (${provider.providerKey})`,
            }))}
            placeholder={tCommon('select')}
            className="w-full"
            disabled={activeProviders.length === 0}
          />
          {activeProviders.length === 0 && (
            <p className="text-xs text-destructive mt-2">{t('noActiveProviders')}</p>
          )}
        </div>
      </div>
    </DetailModal>
  );
}
