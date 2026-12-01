'use client';

import { DEFAULT_ORG_LOGO } from '@/constants/assets';
import { cn } from '@/lib/utils';
import { AppImage } from './AppImage';

interface OrgAvatarProps {
  name: string;
  logoUrl?: string | null;
  size?: number;
  className?: string;
  preview?: boolean;
}

/**
 * Thin wrapper around AppImage for org logos.
 * Keeps existing API but delegates to unified logic (loading, error, preview).
 */
export function OrgAvatar({ name, logoUrl, size = 40, className, preview = true }: OrgAvatarProps) {
  return (
    <AppImage
      src={logoUrl}
      alt={name}
      fallback={DEFAULT_ORG_LOGO}
      size={size}
      className={cn('rounded-full border border-border bg-muted', className)}
      imageClassName="object-cover"
      preview={preview}
    />
  );
}
