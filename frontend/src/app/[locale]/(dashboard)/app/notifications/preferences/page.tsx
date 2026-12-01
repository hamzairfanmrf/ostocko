'use client';

import { useMemo, useState } from 'react';
import { Bell } from 'lucide-react';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/shared/Button';
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton';
import { Switch } from '@/components/shared/Switch';
import { useTranslations } from 'next-intl';
import {
  useEmailPreferences,
  useUpdateEmailPreferences,
} from '@/hooks/useNotifications';
import { toast } from '@/lib/toast';

export default function NotificationPreferencesPage() {
  const t = useTranslations('notifications');
  const tCommon = useTranslations('common');
  const tNav = useTranslations('navigation');

  const { data: preferences, isLoading, isError, refetch } = useEmailPreferences();
  const updatePrefs = useUpdateEmailPreferences();

  const [dirty, setDirty] = useState<Record<string, boolean>>({});

  const handleToggle = (type: string, enabled: boolean) => {
    setDirty((current) => ({ ...current, [type]: enabled }));
  };

  const handleSave = () => {
    const items = Object.entries(dirty).map(([type, enabled]) => ({ type, enabled }));
    if (items.length === 0) return;

    updatePrefs.mutate(items, {
      onSuccess: () => {
        setDirty({});
        toast.success(t('preferencesSaved'));
      },
    });
  };

  const sorted = useMemo(
    () =>
      (preferences ?? [])
        .slice()
        .sort((a, b) => t(`types.${a.type}`).localeCompare(t(`types.${b.type}`))),
    [preferences, t],
  );

  return (
    <PageContainer>
      <PageHeader
        title={t('preferencesTitle')}
        backHref="/app/notifications"
        breadcrumb={[
          { label: t('title'), href: '/app/notifications' },
          { label: tNav('notificationPreferences') },
        ]}
        actions={
          Object.keys(dirty).length > 0 ? (
            <Button
              size="sm"
              onClick={handleSave}
              disabled={updatePrefs.isPending}
            >
              {tCommon('save')}
            </Button>
          ) : undefined
        }
      />

      <p className="text-sm text-muted-foreground mb-6">{t('preferencesDesc')}</p>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="rounded-card border border-border p-4">
              <LoadingSkeleton className="h-5 w-48 mb-2" />
              <LoadingSkeleton className="h-4 w-72" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Bell className="text-destructive mb-4" size={48} />
          <h3 className="text-lg font-semibold text-foreground mb-2">
            {t('failedToLoad')}
          </h3>
          <Button variant="outline" onClick={() => refetch()}>
            {t('retry')}
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          {sorted.map((pref) => {
            const enabled = dirty[pref.type] ?? pref.enabled;
            return (
              <div
                key={pref.type}
                className="flex items-center justify-between gap-4 rounded-card border border-border p-4"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {t(`types.${pref.type}`)}
                  </p>
                </div>
                <Switch
                  checked={enabled}
                  onChange={(next) => handleToggle(pref.type, next)}
                  disabled={updatePrefs.isPending}
                  aria-label={t(`types.${pref.type}`)}
                />
              </div>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
