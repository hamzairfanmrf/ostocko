'use client';

import { useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { X, Mail, Reply, Settings2, Trash2, Plus } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import {
  usePlatformSettings,
  useUpdatePlatformSettings,
  type PlatformSettingsEntity,
} from '@/hooks';
import { mailSchema } from '@/schemas/settings';

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in out)) out[key] = issue.message;
  }
  return out;
}

interface MailSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MailSheet({ isOpen, onClose }: MailSheetProps) {
  const t = useTranslations('admin');
  const { data: fetchedSettings, isLoading: loading } = usePlatformSettings();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[480px] bg-card shadow-2xl flex flex-col max-w-full">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">{t('mailEmailDelivery')}</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md hover:bg-muted text-muted-foreground">
            <X size={15} />
          </button>
        </div>

        {loading || !fetchedSettings ? (
          <div className="flex-1 overflow-y-auto px-6 py-6 flex items-center justify-center">
            <p className="text-muted-foreground">{t('loadingSettings')}</p>
          </div>
        ) : (
          <MailForm settings={fetchedSettings} onClose={onClose} />
        )}
      </div>
    </div>
  );
}

function MailForm({
  settings: fetchedSettings,
  onClose,
}: {
  settings: PlatformSettingsEntity;
  onClose: () => void;
}) {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');
  const updateSettingsMutation = useUpdatePlatformSettings();

  const [localEdits, setLocalEdits] = useState<Partial<PlatformSettingsEntity>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const settings = { ...fetchedSettings, ...localEdits };

  const patch = useCallback((p: Partial<PlatformSettingsEntity>) => {
    setLocalEdits((prev) => ({ ...prev, ...p }));
    const key = Object.keys(p)[0];
    if (key && key in errors) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }, [errors]);

  const handleSave = () => {
    const result = mailSchema.safeParse({
      mailFromAddress: settings.mailFromAddress,
      mailFromName: settings.mailFromName,
      mailReplyToAddress: settings.mailReplyToAddress,
      mailReplyToName: settings.mailReplyToName,
      mailHeaders: settings.mailHeaders,
    });
    if (!result.success) {
      setErrors(fieldErrors(result.error.issues));
      return;
    }
    setErrors({});
    updateSettingsMutation.mutate(settings, {
      onSuccess: () => {
        setLocalEdits({});
        onClose();
      },
    });
  };

  // Helpers for header key-value editing
  const headers = (settings.mailHeaders as Record<string, string>) || {};
  const headerEntries = Object.entries(headers);
  const setHeaders = (next: Record<string, string>) => {
    patch({ mailHeaders: Object.keys(next).length ? next : null } as Partial<PlatformSettingsEntity>);
  };
  const updateHeader = (oldKey: string, newKey: string, value: string) => {
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(headers)) {
      if (k === oldKey) {
        if (newKey.trim()) next[newKey.trim()] = value;
      } else {
        next[k] = v;
      }
    }
    setHeaders(next);
  };
  const removeHeader = (key: string) => {
    const next = { ...headers };
    delete next[key];
    setHeaders(next);
  };
  const addHeader = () => {
    const base = 'X-Custom-Header';
    let key = base;
    let i = 1;
    while (headers[key]) key = `${base}-${i++}`;
    setHeaders({ ...headers, [key]: '' });
  };

  return (
    <>
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">{t('mailSenderIdentity')}</p>
          <div className="space-y-4">
            <FormInput
              label={t('mailFromAddressLabel')}
              type="email"
              leftIcon={<Mail size={15} />}
              placeholder="noreply@example.com"
              value={settings.mailFromAddress || ''}
              error={errors.mailFromAddress}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => patch({ mailFromAddress: e.target.value || null })}
            />
            <FormInput
              label={t('mailFromNameLabel')}
              placeholder={settings.platformName || 'Platform'}
              value={settings.mailFromName || ''}
              error={errors.mailFromName}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => patch({ mailFromName: e.target.value || null })}
            />
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">{t('mailReplyToRecommended')}</p>
          <p className="text-xs text-muted-foreground mb-3">{t('mailReplyToHint')}</p>
          <div className="space-y-4">
            <FormInput
              label={t('mailReplyToAddressLabel')}
              type="email"
              leftIcon={<Reply size={15} />}
              placeholder="support@example.com"
              value={settings.mailReplyToAddress || ''}
              error={errors.mailReplyToAddress}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => patch({ mailReplyToAddress: e.target.value || null })}
            />
            <FormInput
              label={t('mailReplyToNameLabel')}
              placeholder={`${settings.platformName || 'Platform'} Support`}
              value={settings.mailReplyToName || ''}
              error={errors.mailReplyToName}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => patch({ mailReplyToName: e.target.value || null })}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('mailAdditionalHeaders')}</p>
            <button type="button" onClick={addHeader} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"><Plus size={12} />{t('mailAddHeader')}</button>
          </div>
          <p className="text-xs text-muted-foreground mb-3">{t('mailHeadersHint')}</p>
          {headerEntries.length === 0 ? (
            <p className="text-xs text-muted-foreground border border-dashed border-border rounded-input p-3 text-center">{t('mailNoCustomHeaders')}</p>
          ) : (
            <div className="space-y-2">
              {headerEntries.map(([k, v]) => (
                <div key={k} className="flex gap-2 items-start">
                  <input
                    className="flex-1 h-9 rounded-input border border-border bg-card px-3 text-sm"
                    placeholder={t('mailHeaderNamePlaceholder')}
                    value={k}
                    onChange={(e) => updateHeader(k, e.target.value, v)}
                  />
                  <input
                    className="flex-1 h-9 rounded-input border border-border bg-card px-3 text-sm"
                    placeholder={t('mailHeaderValuePlaceholder')}
                    value={v}
                    onChange={(e) => updateHeader(k, k, e.target.value)}
                  />
                  <button type="button" onClick={() => removeHeader(k)} className="p-2 rounded-md hover:bg-muted text-muted-foreground shrink-0"><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
          )}
          {errors.mailHeaders && <p className="text-xs text-destructive mt-1">{errors.mailHeaders}</p>}
        </div>

        <div className="rounded-lg border border-border bg-muted/30 p-3">
          <p className="text-xs font-medium flex items-center gap-1.5"><Settings2 size={12} /> {t('mailDeliverabilityDefaults')}</p>
          <p className="text-xs text-muted-foreground mt-1">{t('mailDeliverabilityDesc')}</p>
        </div>
      </div>

      <div className="px-6 py-4 border-t border-border shrink-0 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose}>{tCommon('cancel')}</Button>
        <Button isLoading={updateSettingsMutation.isPending} onClick={handleSave}>{tCommon('saveChanges')}</Button>
      </div>
    </>
  );
}
