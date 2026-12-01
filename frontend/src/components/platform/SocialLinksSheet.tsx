'use client';

import { useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { X, Link2 } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import {
  usePlatformSettings,
  useUpdatePlatformSettings,
  type PlatformSettingsEntity,
} from '@/hooks';
import { socialLinksSchema } from '@/schemas/settings';

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in out)) out[key] = issue.message;
  }
  return out;
}

function normalizeUrl(v: string): string | null {
  const t = v.trim();
  if (!t) return null;
  return t;
}

export function SocialLinksSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const t = useTranslations('admin');
  const { data: fetchedSettings, isLoading: loading } = usePlatformSettings();
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[480px] bg-card shadow-2xl flex flex-col max-w-full">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">Social Links</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md hover:bg-muted text-muted-foreground">
            <X size={15} />
          </button>
        </div>
        {loading || !fetchedSettings ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-muted-foreground">{t('loadingSettings')}</p>
          </div>
        ) : (
          <SocialForm settings={fetchedSettings} onClose={onClose} />
        )}
      </div>
    </div>
  );
}

function SocialForm({ settings: fetchedSettings, onClose }: { settings: PlatformSettingsEntity; onClose: () => void }) {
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
    const payload = {
      socialLinkedinUrl: normalizeUrl(settings.socialLinkedinUrl ?? ''),
      socialTwitterUrl: normalizeUrl(settings.socialTwitterUrl ?? ''),
      socialFacebookUrl: normalizeUrl(settings.socialFacebookUrl ?? ''),
      socialInstagramUrl: normalizeUrl(settings.socialInstagramUrl ?? ''),
    };
    const result = socialLinksSchema.safeParse(payload);
    if (!result.success) { setErrors(fieldErrors(result.error.issues)); return; }
    setErrors({});
    const toSave: PlatformSettingsEntity = { ...settings, ...payload } as PlatformSettingsEntity;
    update.mutate(toSave, { onSuccess: () => { setLocalEdits({}); onClose(); } });
  };

  return (
    <>
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
        <p className="text-xs text-muted-foreground">Shown in the footer. Leave empty to hide an icon. Use full URLs including https://</p>
        <div className="space-y-4">
          <FormInput
            label="LinkedIn URL"
            placeholder="https://linkedin.com/company/your-company"
            leftIcon={<Link2 size={15} />}
            value={settings.socialLinkedinUrl ?? ''}
            error={errors.socialLinkedinUrl}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => patch({ socialLinkedinUrl: e.target.value })}
          />
          <FormInput
            label="Twitter / X URL"
            placeholder="https://x.com/your-handle"
            leftIcon={<Link2 size={15} />}
            value={settings.socialTwitterUrl ?? ''}
            error={errors.socialTwitterUrl}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => patch({ socialTwitterUrl: e.target.value })}
          />
          <FormInput
            label="Facebook URL"
            placeholder="https://facebook.com/your-page"
            leftIcon={<Link2 size={15} />}
            value={settings.socialFacebookUrl ?? ''}
            error={errors.socialFacebookUrl}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => patch({ socialFacebookUrl: e.target.value })}
          />
          <FormInput
            label="Instagram URL"
            placeholder="https://instagram.com/your-handle"
            leftIcon={<Link2 size={15} />}
            value={settings.socialInstagramUrl ?? ''}
            error={errors.socialInstagramUrl}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => patch({ socialInstagramUrl: e.target.value })}
          />
        </div>
      </div>
      <div className="px-6 py-4 border-t border-border shrink-0 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose}>{tCommon('cancel')}</Button>
        <Button isLoading={update.isPending} onClick={handleSave}>{tCommon('saveChanges')}</Button>
      </div>
    </>
  );
}
