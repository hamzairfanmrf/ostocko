'use client';

import { useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { X } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import {
  usePlatformSettings,
  useUpdatePlatformSettings,
  type PlatformSettingsEntity,
} from '@/hooks';
import { logoSchema } from '@/schemas/settings';
import { EditableImage } from '@/components/shared/EditableImage';
import {
  PUBLIC_LOGO_FULL_DARK,
  PUBLIC_LOGO_FULL_LIGHT,
  PUBLIC_LOGO_ICON_DARK,
  PUBLIC_LOGO_ICON_LIGHT,
} from '@/constants/assets';
import { UPLOAD_ENDPOINTS, IMAGE_UPLOAD } from '@/lib/image-upload';

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in out)) out[key] = issue.message;
  }
  return out;
}

interface LogoSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LogoSheet({ isOpen, onClose }: LogoSheetProps) {
  const t = useTranslations('admin');
  const { data: fetchedSettings, isLoading: loading } = usePlatformSettings();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[640px] bg-card shadow-2xl flex flex-col max-w-full">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">{t('logosTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"
          >
            <X size={15} />
          </button>
        </div>

        {loading || !fetchedSettings ? (
          <div className="flex-1 overflow-y-auto px-6 py-6 flex items-center justify-center">
            <p className="text-muted-foreground">{t('loadingSettings')}</p>
          </div>
        ) : (
          <LogoForm settings={fetchedSettings} onClose={onClose} />
        )}
      </div>
    </div>
  );
}

function LogoForm({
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

  const patch = useCallback(
    (p: Partial<PlatformSettingsEntity>) => {
      setLocalEdits((prev) => ({ ...prev, ...p }));
      const key = Object.keys(p)[0];
      if (key && key in errors) {
        setErrors((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    },
    [errors],
  );

  const handleSave = () => {
    const result = logoSchema.safeParse({
      logoUrl: settings.logoUrl,
      logoLightUrl: (settings as unknown as { logoLightUrl?: string | null }).logoLightUrl,
      logoDarkUrl: (settings as unknown as { logoDarkUrl?: string | null }).logoDarkUrl,
      logoIconUrl: (settings as unknown as { logoIconUrl?: string | null }).logoIconUrl,
      logoIconDarkUrl: (settings as unknown as { logoIconDarkUrl?: string | null }).logoIconDarkUrl,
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
        {/* Light theme row: [icon] [full] */}
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
            {t('lightBackground')}
          </p>
          <div className="grid grid-cols-[96px_1fr] gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">{t('iconLight')}</span>
              <div className="rounded-lg bg-white p-3 flex items-center justify-center min-h-[72px]">
                <EditableImage
                  value={(settings as unknown as { logoIconUrl?: string | null }).logoIconUrl ?? PUBLIC_LOGO_ICON_LIGHT}
                  onChange={(url) => patch({ logoIconUrl: url } as Partial<PlatformSettingsEntity>)}
                  endpoint={UPLOAD_ENDPOINTS.platformLogo}
                  alt="Icon — light"
                  fallback={PUBLIC_LOGO_ICON_LIGHT}
                  variant="square"
                  accept={IMAGE_UPLOAD.ACCEPT_IMAGE_WITH_SVG}
                  preview
                  noBorder
                  className="h-16 w-16 border-0 bg-transparent shadow-none"
                  imageClassName="object-contain"
                />
              </div>
              {errors.logoIconUrl && <p className="text-destructive text-xs">{errors.logoIconUrl}</p>}
              <p className="text-[11px] text-muted-foreground">{t('collapsedSidebarMobile')}</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">{t('fullLogoHorizontal')}</span>
              <div className="rounded-lg bg-white p-3 flex items-center justify-center min-h-[72px]">
                <EditableImage
                  value={(settings as unknown as { logoLightUrl?: string | null }).logoLightUrl ?? settings.logoUrl ?? PUBLIC_LOGO_FULL_LIGHT}
                  onChange={(url) => patch({ logoLightUrl: url } as Partial<PlatformSettingsEntity>)}
                  endpoint={UPLOAD_ENDPOINTS.platformLogo}
                  alt="Full logo — light"
                  fallback={PUBLIC_LOGO_FULL_LIGHT}
                  variant="banner"
                  accept={IMAGE_UPLOAD.ACCEPT_IMAGE_WITH_SVG}
                  preview
                  noBorder
                  className="h-16 w-full max-w-[280px] border-0 bg-transparent shadow-none"
                  imageClassName="object-contain"
                />
              </div>
              {errors.logoLightUrl && <p className="text-destructive text-xs">{errors.logoLightUrl}</p>}
              <p className="text-[11px] text-muted-foreground">{t('usedOnLight')}</p>
            </div>
          </div>
        </div>

        {/* Dark theme row: [icon] [full] */}
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
            {t('darkBackground')}
          </p>
          <div className="grid grid-cols-[96px_1fr] gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">{t('iconDarkOptional')}</span>
              <div className="rounded-lg bg-zinc-900 p-3 flex items-center justify-center min-h-[72px]">
                <EditableImage
                  value={(settings as unknown as { logoIconDarkUrl?: string | null }).logoIconDarkUrl ?? PUBLIC_LOGO_ICON_DARK}
                  onChange={(url) => patch({ logoIconDarkUrl: url } as Partial<PlatformSettingsEntity>)}
                  endpoint={UPLOAD_ENDPOINTS.platformLogo}
                  alt="Icon — dark"
                  fallback={PUBLIC_LOGO_ICON_DARK}
                  variant="square"
                  accept={IMAGE_UPLOAD.ACCEPT_IMAGE_WITH_SVG}
                  preview
                  noBorder
                  className="h-16 w-16 border-0 bg-transparent shadow-none"
                  imageClassName="object-contain"
                />
              </div>
              {errors.logoIconDarkUrl && <p className="text-destructive text-xs">{errors.logoIconDarkUrl}</p>}
              <p className="text-[11px] text-muted-foreground">{t('darkVariantFallback')}</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">{t('fullLogoHorizontal')}</span>
              <div className="rounded-lg bg-zinc-900 p-3 flex items-center justify-center min-h-[72px]">
                <EditableImage
                  value={(settings as unknown as { logoDarkUrl?: string | null }).logoDarkUrl ?? PUBLIC_LOGO_FULL_DARK}
                  onChange={(url) => patch({ logoDarkUrl: url } as Partial<PlatformSettingsEntity>)}
                  endpoint={UPLOAD_ENDPOINTS.platformLogo}
                  alt="Full logo — dark"
                  fallback={PUBLIC_LOGO_FULL_DARK}
                  variant="banner"
                  accept={IMAGE_UPLOAD.ACCEPT_IMAGE_WITH_SVG}
                  preview
                  noBorder
                  className="h-16 w-full max-w-[280px] border-0 bg-transparent shadow-none"
                  imageClassName="object-contain"
                />
              </div>
              {errors.logoDarkUrl && <p className="text-destructive text-xs">{errors.logoDarkUrl}</p>}
              <p className="text-[11px] text-muted-foreground">{t('usedOnDark')}</p>
            </div>
          </div>
        </div>

        {settings.logoUrl && !(settings as unknown as { logoLightUrl?: string | null }).logoLightUrl && (
          <div className="rounded-lg border border-warning/30 bg-warning/5 p-3">
            <p className="text-xs text-muted-foreground">
              {t.rich('legacyLogoWarning', {
                code: (chunks) => <code className="font-mono">{chunks}</code>,
              })}
            </p>
          </div>
        )}
      </div>

      <div className="px-6 py-4 border-t border-border shrink-0 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose}>
          {tCommon('cancel')}
        </Button>
        <Button isLoading={updateSettingsMutation.isPending} onClick={handleSave}>
          {tCommon('saveChanges')}
        </Button>
      </div>
    </>
  );
}
