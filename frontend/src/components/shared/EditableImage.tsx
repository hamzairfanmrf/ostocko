'use client';

import { useState } from 'react';
import { Camera, Loader2, Pencil } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toAbsoluteUrl } from '@/lib/url';
import { AppImage } from './AppImage';
import { ImagePreviewDialog } from './ImagePreviewDialog';
import { useImageUpload } from '@/hooks/useImageUpload';
import { IMAGE_UPLOAD } from '@/lib/image-upload';

interface EditableImageProps {
  value: string | null;
  onChange: (url: string | null) => void;
  endpoint: string;
  alt: string;
  fallback: string;
  size?: number;
  width?: number;
  height?: number;
  variant?: 'circle' | 'rounded' | 'square' | 'banner';
  accept?: string;
  maxSizeBytes?: number;
  preview?: boolean;
  disabled?: boolean;
  className?: string;
  imageClassName?: string;
  placeholderHint?: string;
  compact?: boolean;
  noBorder?: boolean;
}

/**
 * SaaS-grade editable image.
 * - Click image → preview dialog
 * - Small corner button → change (file picker)
 * - Uploading → spinner overlay (blocks interaction)
 * - Loading → AppImage skeleton
 * - Fully wired via useImageUpload (validation, toast, api.upload)
 * Unifies: OrgLogoPicker, avatar, product, platform logo, favicon, og-image.
 */
export function EditableImage({
  value,
  onChange,
  endpoint,
  alt,
  fallback,
  size,
  width,
  height,
  variant = 'circle',
  accept = IMAGE_UPLOAD.ACCEPT_IMAGE,
  maxSizeBytes,
  preview = true,
  disabled,
  className,
  imageClassName,
  placeholderHint,
  compact,
  noBorder,
}: EditableImageProps) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const resolved = toAbsoluteUrl(value);
  const canPreview = preview && !!resolved;

  const { inputRef, uploading, handleInputChange, trigger } = useImageUpload({
    endpoint,
    onSuccess: onChange,
    maxSizeBytes,
  });

  const shapeMap: Record<string, string> = {
    circle: 'rounded-full',
    rounded: 'rounded-xl',
    square: 'rounded-lg',
    banner: 'rounded-lg',
  };

  const shapeClass = shapeMap[variant] ?? shapeMap.circle;
  const hasFixedSize = !!size || (!!width && !!height);
  const fixedStyle = size ? { width: size, height: size } : width && height ? { width, height } : undefined;

  return (
    <>
      <div className={cn('relative inline-flex shrink-0', className)} style={fixedStyle}>
        {/* Clickable image area — opens preview */}
        <button
          type="button"
          onClick={() => {
            if (canPreview) setPreviewOpen(true);
          }}
          disabled={uploading || disabled}
          aria-label={canPreview ? `Preview ${alt}` : alt}
          className={cn(
            'relative overflow-hidden p-0',
            !value ? 'bg-muted' : 'bg-transparent',
            compact ? 'rounded-none' : shapeClass,
            noBorder ? 'border-0' : compact ? 'border-0' : !value ? 'border-2 border-dashed border-border hover:border-primary/50' : 'border border-border',
            canPreview && 'cursor-zoom-in',
            (uploading || disabled) && 'cursor-default',
            hasFixedSize ? '' : 'h-full w-full',
          )}
          style={fixedStyle}
        >
          <AppImage
            src={value}
            alt={alt}
            fallback={fallback}
            size={size}
            width={width}
            height={height}
            imageClassName={cn('object-cover', imageClassName)}
            preview={false}
            className={cn('h-full w-full border-0 bg-transparent', shapeClass)}
          />

          {/* Placeholder hint when no value */}
          {!value && placeholderHint && !uploading && (
            <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 bg-muted/80 p-2 text-center">
              <Camera size={18} className="text-muted-foreground" />
              <span className="text-[11px] leading-tight text-muted-foreground">{placeholderHint}</span>
            </span>
          )}

          {/* Uploading overlay — blocks all */}
          {uploading && (
            <span className="absolute inset-0 z-10 flex items-center justify-center bg-black/50 backdrop-blur-[1px]">
              <Loader2 size={20} className="animate-spin text-white" />
            </span>
          )}

          {/* Loading is handled inside AppImage skeleton */}
        </button>

        {/* Small change button — overlay corner, always accessible */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            trigger();
          }}
          disabled={uploading || disabled}
          aria-label={`Change ${alt}`}
          className={cn(
            compact
              ? 'absolute -bottom-0.5 -right-0.5 z-20 flex h-4 w-4 items-center justify-center rounded-full border border-border bg-card shadow-md transition hover:bg-accent'
              : 'absolute -bottom-1 -right-1 z-20 flex h-7 w-7 items-center justify-center rounded-full border border-border bg-card shadow-md transition hover:bg-accent',
            !compact && variant !== 'circle' ? 'bottom-1 right-1' : '',
            compact && variant !== 'circle' ? 'bottom-0.5 right-0.5' : '',
            (uploading || disabled) && 'opacity-50 cursor-not-allowed',
          )}
        >
          {uploading ? <Loader2 size={compact ? 8 : 12} className="animate-spin" /> : <Pencil size={compact ? 8 : 12} className="text-foreground" />}
        </button>

        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={handleInputChange}
          disabled={uploading || disabled}
        />
      </div>

      {canPreview && (
        <ImagePreviewDialog isOpen={previewOpen} onClose={() => setPreviewOpen(false)} src={resolved} alt={alt} />
      )}
    </>
  );
}
