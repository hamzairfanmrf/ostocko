'use client';

import { useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { X } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { FormTextarea } from '@/components/shared/FormTextarea';
import {
  usePlatformSettings,
  useUpdatePlatformSettings,
  type PlatformSettingsEntity,
} from '@/hooks';
import { legalPrivacySchema, legalTermsSchema } from '@/schemas/settings';

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in out)) out[key] = issue.message;
  }
  return out;
}

function formatUpdatedAt(value?: string | null) {
  if (!value) return null;
  try {
    return new Date(value).toLocaleString();
  } catch {
    return value;
  }
}

// ── Privacy Policy Sheet ────────────────────────────────────────────────────

export function PrivacyPolicySheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const t = useTranslations('admin');
  const { data: fetchedSettings, isLoading: loading } = usePlatformSettings();
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[640px] bg-card shadow-2xl flex flex-col max-w-full">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">Privacy Policy</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md hover:bg-muted text-muted-foreground">
            <X size={15} />
          </button>
        </div>
        {loading || !fetchedSettings ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-muted-foreground">{t('loadingSettings')}</p>
          </div>
        ) : (
          <PrivacyForm settings={fetchedSettings} onClose={onClose} />
        )}
      </div>
    </div>
  );
}

function PrivacyForm({ settings: fetchedSettings, onClose }: { settings: PlatformSettingsEntity; onClose: () => void }) {
  const tCommon = useTranslations('common');
  const update = useUpdatePlatformSettings();
  const [localEdits, setLocalEdits] = useState<Partial<PlatformSettingsEntity>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const settings = { ...fetchedSettings, ...localEdits } as PlatformSettingsEntity;

  const patch = useCallback((p: Partial<PlatformSettingsEntity>) => {
    setLocalEdits((prev) => ({ ...prev, ...p }));
    const key = Object.keys(p)[0];
    if (key && key in errors) setErrors((prev) => { const n = { ...prev }; delete n[key]; return n; });
  }, [errors]);

  const handleSave = () => {
    const result = legalPrivacySchema.safeParse({ privacyPolicy: settings.privacyPolicy ?? null });
    if (!result.success) { setErrors(fieldErrors(result.error.issues)); return; }
    setErrors({});
    update.mutate(settings, { onSuccess: () => { setLocalEdits({}); onClose(); } });
  };

  return (
    <>
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-4">
        <p className="text-xs text-muted-foreground">
          Markdown or HTML supported. Shown at <span className="font-medium">/legal/privacy</span> (public).
          {formatUpdatedAt(fetchedSettings.privacyPolicyUpdatedAt) && (
            <span className="ml-2">Last updated: {formatUpdatedAt(fetchedSettings.privacyPolicyUpdatedAt)}</span>
          )}
        </p>
        <FormTextarea
          label="Privacy Policy content"
          rows={22}
          value={settings.privacyPolicy ?? ''}
          error={errors.privacyPolicy}
          placeholder="# Privacy Policy&#10;&#10;Your privacy policy content here...&#10;&#10;Supports markdown."
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => patch({ privacyPolicy: e.target.value || null })}
        />
        <p className="text-xs text-muted-foreground">{(settings.privacyPolicy?.length ?? 0).toLocaleString()} / 100,000 characters. Leave empty and save to clear.</p>
      </div>
      <div className="px-6 py-4 border-t border-border shrink-0 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose}>{tCommon('cancel')}</Button>
        <Button isLoading={update.isPending} onClick={handleSave}>{tCommon('saveChanges')}</Button>
      </div>
    </>
  );
}

// ── Terms of Service Sheet ──────────────────────────────────────────────────

export function TermsOfServiceSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const t = useTranslations('admin');
  const { data: fetchedSettings, isLoading: loading } = usePlatformSettings();
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[640px] bg-card shadow-2xl flex flex-col max-w-full">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">Terms of Service</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md hover:bg-muted text-muted-foreground">
            <X size={15} />
          </button>
        </div>
        {loading || !fetchedSettings ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-muted-foreground">{t('loadingSettings')}</p>
          </div>
        ) : (
          <TermsForm settings={fetchedSettings} onClose={onClose} />
        )}
      </div>
    </div>
  );
}

function TermsForm({ settings: fetchedSettings, onClose }: { settings: PlatformSettingsEntity; onClose: () => void }) {
  const tCommon = useTranslations('common');
  const update = useUpdatePlatformSettings();
  const [localEdits, setLocalEdits] = useState<Partial<PlatformSettingsEntity>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const settings = { ...fetchedSettings, ...localEdits } as PlatformSettingsEntity;

  const patch = useCallback((p: Partial<PlatformSettingsEntity>) => {
    setLocalEdits((prev) => ({ ...prev, ...p }));
    const key = Object.keys(p)[0];
    if (key && key in errors) setErrors((prev) => { const n = { ...prev }; delete n[key]; return n; });
  }, [errors]);

  const handleSave = () => {
    const result = legalTermsSchema.safeParse({ termsOfService: settings.termsOfService ?? null });
    if (!result.success) { setErrors(fieldErrors(result.error.issues)); return; }
    setErrors({});
    update.mutate(settings, { onSuccess: () => { setLocalEdits({}); onClose(); } });
  };

  return (
    <>
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-4">
        <p className="text-xs text-muted-foreground">
          Markdown or HTML supported. Shown at <span className="font-medium">/legal/terms</span> (public).
          {formatUpdatedAt(fetchedSettings.termsOfServiceUpdatedAt) && (
            <span className="ml-2">Last updated: {formatUpdatedAt(fetchedSettings.termsOfServiceUpdatedAt)}</span>
          )}
        </p>
        <FormTextarea
          label="Terms of Service content"
          rows={22}
          value={settings.termsOfService ?? ''}
          error={errors.termsOfService}
          placeholder="# Terms of Service&#10;&#10;Your terms content here...&#10;&#10;Supports markdown."
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => patch({ termsOfService: e.target.value || null })}
        />
        <p className="text-xs text-muted-foreground">{(settings.termsOfService?.length ?? 0).toLocaleString()} / 100,000 characters. Leave empty and save to clear.</p>
      </div>
      <div className="px-6 py-4 border-t border-border shrink-0 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose}>{tCommon('cancel')}</Button>
        <Button isLoading={update.isPending} onClick={handleSave}>{tCommon('saveChanges')}</Button>
      </div>
    </>
  );
}
