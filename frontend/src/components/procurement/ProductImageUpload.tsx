'use client';

import { DEFAULT_IMAGE } from '@/constants/assets';
import { IMAGE_UPLOAD, UPLOAD_ENDPOINTS } from '@/lib/image-upload';
import { EditableImage } from '@/components/shared/EditableImage';
import { X } from 'lucide-react';

interface ProductImageUploadProps {
  value: string | null;
  onChange: (url: string | null) => void;
  disabled?: boolean;
  className?: string;
  compact?: boolean;
}

/**
 * Product image — unified editable image with preview + remove.
 * Uses same spinner/loading/preview logic as org/logo/avatar.
 */
export function ProductImageUpload({ value, onChange, disabled, className, compact }: ProductImageUploadProps) {
  if (value) {
    return (
      <div className="relative inline-flex">
        <EditableImage
          value={value}
          onChange={onChange}
          endpoint={UPLOAD_ENDPOINTS.productImage}
          alt="Product image"
          fallback={DEFAULT_IMAGE}
          variant="square"
          width={compact ? 44 : 48}
          height={compact ? 44 : 48}
          accept={IMAGE_UPLOAD.ACCEPT_IMAGE}
          preview
          disabled={disabled}
          compact={compact}
          className={className || (compact ? 'h-11 w-11 rounded-none border-0' : 'h-12 w-12 rounded-input border border-border')}
          imageClassName="object-cover"
        />
        {!disabled && (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label="Remove image"
            className="absolute -right-1 -top-1 z-20 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-card shadow hover:bg-destructive hover:text-destructive-foreground"
          >
            <X size={10} />
          </button>
        )}
      </div>
    );
  }

  // Empty — show unified Upload placeholder that still uses same hook/styles
  return (
    <EditableImage
      value={null}
      onChange={onChange}
      endpoint={UPLOAD_ENDPOINTS.productImage}
      alt="Product image"
      fallback={DEFAULT_IMAGE}
      variant="square"
      width={compact ? 44 : 48}
      height={compact ? 44 : 48}
      accept={IMAGE_UPLOAD.ACCEPT_IMAGE}
      preview={false}
      disabled={disabled}
      compact={compact}
      className={className || (compact ? 'h-11 w-11 rounded-none border-0' : 'h-12 w-12 rounded-input border border-dashed')}
      placeholderHint={compact ? undefined : 'Upload'}
    />
  );
}
