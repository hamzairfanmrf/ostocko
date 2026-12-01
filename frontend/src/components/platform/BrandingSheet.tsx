'use client';

import { useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { X } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { FormTextarea } from '@/components/shared/FormTextarea';
import {
  usePlatformSettings,
  useUpdatePlatformSettings,
  type PlatformSettingsEntity,
} from '@/hooks';
import { brandingSchema } from '@/schemas/settings';
import { EditableImage } from '@/components/shared/EditableImage';
import { DEFAULT_ORG_LOGO, PUBLIC_FAVICON } from '@/constants/assets';
import { IMAGE_UPLOAD, UPLOAD_ENDPOINTS } from '@/lib/image-upload';

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in out)) out[key] = issue.message;
  }
  return out;
}

interface BrandingSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export function BrandingSheet({ isOpen, onClose }: BrandingSheetProps) {
  const t = useTranslations('admin');
  const { data: fetchedSettings, isLoading: loading } = usePlatformSettings();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[560px] bg-card shadow-2xl flex flex-col max-w-full">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">Branding &amp; SEO</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md hover:bg-muted text-muted-foreground">
            <X size={15} />
          </button>
        </div>

        {loading || !fetchedSettings ? (
          <div className="flex-1 overflow-y-auto px-6 py-6 flex items-center justify-center">
            <p className="text-muted-foreground">{t('loadingSettings')}</p>
          </div>
        ) : (
          <BrandingForm settings={fetchedSettings} onClose={onClose} />
        )}
      </div>
    </div>
  );
}

function BrandingForm({
  settings: fetchedSettings,
  onClose,
}: {
  settings: PlatformSettingsEntity;
  onClose: () => void;
}) {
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
    const result = brandingSchema.safeParse({
      logoUrl: settings.logoUrl,
      faviconUrl: settings.faviconUrl,
      ogImageUrl: settings.ogImageUrl,
      seoTitle: settings.seoTitle,
      seoDescription: settings.seoDescription,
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

  return (
    <>
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
        {/* Favicon & OG Image — unified EditableImage: spinner overlay, preview on click, change via corner button */}
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Assets</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">Favicon</span>
              <EditableImage
                value={settings.faviconUrl ?? null}
                onChange={(url) => patch({ faviconUrl: url })}
                endpoint={UPLOAD_ENDPOINTS.favicon}
                alt="Favicon"
                fallback={PUBLIC_FAVICON}
                variant="square"
                accept={IMAGE_UPLOAD.ACCEPT_FAVICON}
                preview
                className="h-24 w-full"
                imageClassName="object-contain p-2"
                placeholderHint="32×32 .ico / .png"
              />
              {errors.faviconUrl && <p className="text-destructive text-xs">{errors.faviconUrl}</p>}
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">Open Graph Image</span>
              <EditableImage
                value={settings.ogImageUrl ?? null}
                onChange={(url) => patch({ ogImageUrl: url })}
                endpoint={UPLOAD_ENDPOINTS.ogImage}
                alt="Open Graph image"
                fallback={DEFAULT_ORG_LOGO}
                variant="banner"
                accept={IMAGE_UPLOAD.ACCEPT_IMAGE}
                preview
                className="h-24 w-full"
                imageClassName="object-cover"
                placeholderHint="1200×630 recommended"
              />
              {errors.ogImageUrl && <p className="text-destructive text-xs">{errors.ogImageUrl}</p>}
            </div>
          </div>
        </div>

        {/* SEO */}
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Search Engine Optimization</p>
          <div className="space-y-4">
            <FormInput
              label="SEO Title"
              placeholder={`${settings.platformName || 'Platform'} — Pharmaceutical Procurement Platform`}
              value={settings.seoTitle || ''}
              error={errors.seoTitle}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => patch({ seoTitle: e.target.value })}
            />
            <FormTextarea
              label="SEO Description"
              rows={3}
              placeholder="A brief description of the platform for search engines..."
              value={settings.seoDescription || ''}
              error={errors.seoDescription}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => patch({ seoDescription: e.target.value })}
            />
          </div>
        </div>
      </div>

      <div className="px-6 py-4 border-t border-border shrink-0 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose}>{tCommon('cancel')}</Button>
        <Button isLoading={updateSettingsMutation.isPending} onClick={handleSave}>{tCommon('saveChanges')}</Button>
      </div>
    </>
  );
}
