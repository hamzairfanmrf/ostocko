'use client';

import { DEFAULT_AVATAR } from '@/constants/assets';
import { cn } from '@/lib/utils';
import { AppImage } from './AppImage';

interface UserAvatarProps {
  src?: string | null;
  alt?: string;
  className?: string;
  size?: number;
  preview?: boolean;
}

/**
 * Unified avatar display. Wraps AppImage so all avatar states
 * (loading, error, preview) are consistent.
 */
export function UserAvatar({ src, alt = 'Avatar', className, size, preview = true }: UserAvatarProps) {
  // If caller already supplies sizing via className (w-7 h-7 etc.), don't force size
  if (size) {
    return (
      <AppImage
        src={src}
        alt={alt}
        fallback={DEFAULT_AVATAR}
        size={size}
        className={cn('rounded-full border border-border', className)}
        imageClassName="object-cover"
        preview={preview}
      />
    );
  }
  // Fill mode — outer size controlled by caller className, AppImage fills
  return (
    <span className={cn('relative inline-flex overflow-hidden', className)}>
      <AppImage
        src={src}
        alt={alt}
        fallback={DEFAULT_AVATAR}
        className="h-full w-full rounded-full border-0"
        imageClassName="object-cover"
        preview={preview}
      />
    </span>
  );
}
