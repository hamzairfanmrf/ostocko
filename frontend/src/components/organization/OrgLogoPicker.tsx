'use client';

import { DEFAULT_ORG_LOGO } from '@/constants/assets';
import { IMAGE_UPLOAD, UPLOAD_ENDPOINTS } from '@/lib/image-upload';
import { EditableImage } from '@/components/shared/EditableImage';

interface OrgLogoPickerProps {
  value: string | null;
  onChange: (url: string) => void;
  alt: string;
}

/**
 * Org logo picker — SaaS-grade editable image.
 * Delegates to EditableImage so upload spinner, loading, preview and
 * change-button are unified with avatar / product / branding.
 */
export function OrgLogoPicker({ value, onChange, alt }: OrgLogoPickerProps) {
  return (
    <EditableImage
      value={value}
      onChange={onChange as (url: string | null) => void}
      endpoint={UPLOAD_ENDPOINTS.orgLogo}
      alt={alt}
      fallback={DEFAULT_ORG_LOGO}
      size={80}
      variant="circle"
      accept={IMAGE_UPLOAD.ACCEPT_IMAGE}
      preview
    />
  );
}