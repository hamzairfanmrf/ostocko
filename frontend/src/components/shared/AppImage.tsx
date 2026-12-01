'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Loader2 } from 'lucide-react';
import { toAbsoluteUrl } from '@/lib/url';
import { cn } from '@/lib/utils';
import { ImagePreviewDialog } from './ImagePreviewDialog';

interface AppImageProps {
  src?: string | null;
  alt: string;
  fallback: string;
  width?: number;
  height?: number;
  size?: number;
  className?: string;
  imageClassName?: string;
  preview?: boolean;
  unoptimized?: boolean;
}

/**
 * Unified image display with:
 * - toAbsoluteUrl resolution
 * - fallback on error / missing src
 * - loading skeleton
 * - click-to-preview (dialog)
 * Single source of truth for all image display. Style via className.
 */
export function AppImage({
  src,
  alt,
  fallback,
  width,
  height,
  size,
  className,
  imageClassName = 'object-cover',
  preview = false,
  unoptimized = true,
}: AppImageProps) {
  const resolved = toAbsoluteUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [isImgLoading, setIsImgLoading] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);

  const displaySrc = resolved && resolved !== failedSrc ? resolved : fallback;
  const isFallback = displaySrc === fallback;
  const canPreview = preview && resolved && !isFallback && resolved !== failedSrc;

  const useFill = size !== undefined || (!width && !height);
  const style = size ? { width: size, height: size } : width && height ? { width, height } : undefined;
  const dims = size ? { width: size, height: size } : { width, height };

  return (
    <>
      <span
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-muted',
          canPreview && 'cursor-zoom-in',
          className,
        )}
        style={style}
        onClick={() => {
          if (canPreview) setPreviewOpen(true);
        }}
        role={canPreview ? 'button' : undefined}
        tabIndex={canPreview ? 0 : undefined}
        onKeyDown={(e) => {
          if (canPreview && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setPreviewOpen(true);
          }
        }}
        aria-label={canPreview ? `Preview ${alt}` : undefined}
      >
        {isImgLoading && (
          <span className="absolute inset-0 flex items-center justify-center bg-muted">
            <Loader2 size={16} className="animate-spin text-muted-foreground" />
          </span>
        )}
        <Image
          src={displaySrc}
          alt={alt}
          fill={useFill}
          width={!useFill ? dims.width : undefined}
          height={!useFill ? dims.height : undefined}
          className={cn(imageClassName, isImgLoading && 'opacity-0')}
          unoptimized={unoptimized}
          onLoad={() => setIsImgLoading(false)}
          onError={() => {
            setFailedSrc(resolved);
            setIsImgLoading(false);
          }}
        />
      </span>

      {canPreview && (
        <ImagePreviewDialog isOpen={previewOpen} onClose={() => setPreviewOpen(false)} src={resolved} alt={alt} />
      )}
    </>
  );
}
