'use client';

import { useRef, useState, useCallback } from 'react';
import { api } from '@/lib/api';
import { toast } from '@/lib/toast';
import { validateImageFile, IMAGE_UPLOAD } from '@/lib/image-upload';
import { useTranslations } from 'next-intl';

interface UseImageUploadOptions {
  endpoint: string;
  onSuccess: (url: string) => void;
  maxSizeBytes?: number;
}

export function useImageUpload({ endpoint, onSuccess, maxSizeBytes = IMAGE_UPLOAD.MAX_SIZE_BYTES }: UseImageUploadOptions) {
  const t = useTranslations('uploads');
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const upload = useCallback(
    async (file?: File) => {
      if (!file) return;
      const errKey = validateImageFile(file, maxSizeBytes);
      if (errKey) {
        toast.error(errKey === 'invalidType' ? t('invalidType') : t('tooLarge'));
        if (inputRef.current) inputRef.current.value = '';
        return;
      }
      const formData = new FormData();
      formData.append('file', file);
      setUploading(true);
      try {
        const result = await api.upload<{ url: string }>(endpoint, formData);
        onSuccess(result.data.url);
      } catch {
        toast.error(t('failed'));
      } finally {
        setUploading(false);
        if (inputRef.current) inputRef.current.value = '';
      }
    },
    [endpoint, onSuccess, maxSizeBytes, t],
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      upload(e.target.files?.[0]);
    },
    [upload],
  );

  const trigger = useCallback(() => inputRef.current?.click(), []);

  return { inputRef, uploading, upload, handleInputChange, trigger };
}
