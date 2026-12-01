'use client';

import { useState } from 'react';
import { DEFAULT_IMAGE } from '@/constants/assets';
import { IMAGE_UPLOAD } from '@/lib/image-upload';
import { AppImage } from '@/components/shared/AppImage';
import { Button } from '@/components/shared/Button';
import { useImageUpload } from '@/hooks/useImageUpload';
import { useTranslations } from 'next-intl';
import { Loader2, X } from 'lucide-react';

interface ImageUploadFieldProps {
  endpoint: string;
  value: string | null;
  onChange: (url: string | null) => void;
  label?: string;
  alt?: string;
  shape?: 'circle' | 'square';
  error?: string;
}

export function ImageUploadField({
  endpoint,
  value,
  onChange,
  label,
  alt,
  shape = 'square',
  error,
}: ImageUploadFieldProps) {
  const t = useTranslations('uploads');
  const [localError, setLocalError] = useState<string | undefined>();

  const { inputRef, uploading, handleInputChange, trigger } = useImageUpload({
    endpoint,
    onSuccess: (url) => {
      setLocalError(undefined);
      onChange(url);
    },
  });

  const wrapperShape = shape === 'circle' ? 'rounded-full' : 'rounded-lg';

  return (
    <div className="flex flex-col gap-2">
      {label && (
        <span className="text-sm font-medium text-foreground">{label}</span>
      )}

      <div className="flex items-center gap-4">
        <div className={`relative h-20 w-20 shrink-0 overflow-hidden border border-border bg-muted ${wrapperShape}`}>
          <AppImage
            src={value}
            alt={alt ?? ''}
            fallback={DEFAULT_IMAGE}
            width={80}
            height={80}
            className={`h-full w-full border-0 ${wrapperShape}`}
            imageClassName="object-cover"
            preview={false}
          />
          {uploading && (
            <span className="absolute inset-0 z-10 flex items-center justify-center bg-black/40">
              <Loader2 size={18} className="animate-spin text-white" />
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={IMAGE_UPLOAD.ACCEPT_IMAGE}
            className="hidden"
            onChange={handleInputChange}
            disabled={uploading}
          />
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={trigger}
              disabled={uploading}
              leftIcon={
                uploading ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : undefined
              }
            >
              {uploading ? t('uploading') : value ? t('changeImage') : t('uploadImage')}
            </Button>
            {value && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onChange(null)}
                disabled={uploading}
              >
                <X size={14} />
                {t('remove')}
              </Button>
            )}
          </div>
        </div>
      </div>

      {(error || localError) && (
        <p className="text-xs text-destructive">
          {error ?? localError}
        </p>
      )}
    </div>
  );
}
