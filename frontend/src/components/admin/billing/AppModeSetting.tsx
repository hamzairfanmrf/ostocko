'use client';

import { useTranslations } from 'next-intl';
import { Switch } from '@/components/shared/Switch';

export function AppModeSetting({
  mode,
  disabled = false,
  onChange,
  providerName,
  providerEnvironment,
}: {
  mode: 'sandbox' | 'production' | undefined;
  disabled?: boolean;
  onChange: (mode: 'sandbox' | 'production') => void;
  providerName?: string | null;
  providerEnvironment?: string | null;
}) {
  const t = useTranslations('admin');
  const isProduction = mode === 'production';
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-medium text-foreground">{t('appModeSwitchLabel')}</p>
        <div className="flex items-center gap-3">
          <span className={`text-sm ${isProduction ? 'text-muted-foreground' : 'font-medium text-foreground'}`}>{t('environmentSandbox')}</span>
          <Switch checked={isProduction} disabled={disabled} onChange={(on) => onChange(on ? 'production' : 'sandbox')} aria-label={t('appModeSwitchLabel')} />
          <span className={`text-sm ${isProduction ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>{t('appModeLive')}</span>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {providerName ? t('appModeActiveProvider', { provider: providerName, environment: providerEnvironment ?? '' }) : t('appModeActiveProviderNone')}
      </p>
    </div>
  );
}
