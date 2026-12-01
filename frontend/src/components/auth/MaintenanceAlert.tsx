'use client';

import { Wrench } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePublicPlatformSettings } from '@/hooks';

export function MaintenanceAlert() {
  const { data: settings } = usePublicPlatformSettings();
  const t = useTranslations('auth');

  if (!settings?.maintenanceMode) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-warning/10 flex items-center justify-center shrink-0">
          <Wrench size={20} className="text-warning" />
        </div>
        <div>
          <h1 className="text-foreground font-display text-2xl font-semibold tracking-tight">
            {t('underMaintenanceTitle')}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {settings.platformName}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-warning/20 bg-warning/5 p-5">
        <p className="text-sm text-foreground leading-relaxed">
          {settings.maintenanceMessage || t('maintenanceFallback')}
        </p>
      </div>

      <p className="text-xs text-muted-foreground">
        {t('adminMaintenanceHint')}
      </p>
    </div>
  );
}
