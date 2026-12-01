export const IMAGE_UPLOAD = {
  MAX_SIZE_BYTES: 5 * 1024 * 1024,
  ACCEPT_IMAGE: 'image/png,image/jpeg,image/webp',
  ACCEPT_IMAGE_WITH_SVG: 'image/png,image/jpeg,image/webp,image/svg+xml',
  ACCEPT_FAVICON: 'image/png,image/x-icon,image/vnd.microsoft.icon,image/svg+xml,.ico,.png',
} as const;

export const UPLOAD_ENDPOINTS = {
  orgLogo: '/api/uploads/org-logo',
  avatar: '/api/uploads/avatar',
  productImage: '/api/uploads/product-image',
  platformLogo: '/api/uploads/platform-logo',
  favicon: '/api/uploads/favicon',
  ogImage: '/api/uploads/og-image',
} as const;

export type UploadEndpoint = (typeof UPLOAD_ENDPOINTS)[keyof typeof UPLOAD_ENDPOINTS];

export function validateImageFile(file: File, maxBytes = IMAGE_UPLOAD.MAX_SIZE_BYTES): string | null {
  if (!file.type.startsWith('image/')) {
    return 'invalidType';
  }
  if (file.size > maxBytes) {
    return 'tooLarge';
  }
  return null;
}
