'use client';

import { useEffect, useState } from 'react';
import { X, Download, FileText, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from './Button';
import { Card, CardFooter } from './Card';

/** Truncate a file name to the first `max` characters, keeping a short extension. */
export function truncateFileName(name: string, max = 30): string {
  if (name.length <= max) return name;
  const extIndex = name.lastIndexOf('.');
  const ext =
    extIndex > 0 && name.length - extIndex <= 6 ? name.slice(extIndex) : '';
  const baseMax = Math.max(0, max - ext.length - 1);
  return `${name.slice(0, baseMax)}…${ext}`;
}

const MIME_BY_EXT: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

/**
 * Resolve a usable MIME type for previewing: prefer the declared type, but
 * never trust a generic octet-stream when the file name tells us more.
 */
function resolveMimeType(mimeType: string | null, fileName: string): string {
  if (mimeType && mimeType !== 'application/octet-stream') return mimeType;
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

/**
 * Full-screen preview modal for protected files. Fetches the file through the
 * authenticated API and renders images directly or PDFs via the browser's
 * built-in viewer. Download action lives in the footer.
 */
export function FilePreviewModal({
  isOpen,
  onClose,
  title,
  fileName,
  mimeType,
  fetchUrl,
  fetchBlob,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  fileName: string;
  mimeType: string | null;
  /** Authenticated API path resolved with the auth cookie. */
  fetchUrl: string;
  /** Optional custom loader for cases where a plain path isn't enough. */
  fetchBlob?: (url: string) => Promise<Blob>;
}) {
  const t = useTranslations('filePreview');
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let createdUrl: string | null = null;
    let cancelled = false;

    const load = async () => {
      try {
        const blob = fetchBlob
          ? await fetchBlob(fetchUrl)
          : await (await import('@/lib/api')).api.getBlob(fetchUrl);
        if (cancelled) return;
        // Re-type the blob from the declared MIME (falling back to the file
        // extension) so the browser's native viewer renders PDFs and images
        // even when the server streamed the file as octet-stream.
        const typedBlob = new Blob([blob], {
          type: resolveMimeType(mimeType, fileName),
        });
        createdUrl = URL.createObjectURL(typedBlob);
        setObjectUrl(createdUrl);
        setError(null);
      } catch {
        if (!cancelled) {
          setObjectUrl(null);
          setError(t('loadError'));
        }
      }
    };

    load();

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [isOpen, fetchUrl, fetchBlob, mimeType, fileName, t]);

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isImage = mimeType?.startsWith('image/') ?? false;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <Card className="flex flex-col w-full max-w-4xl h-[85vh]">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground truncate">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground flex-shrink-0"
            aria-label={t('close')}
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 min-h-0 p-4 overflow-auto bg-muted/30">
          {error ? (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-muted-foreground">
              <FileText size={32} />
              <p className="text-sm">{error}</p>
            </div>
          ) : objectUrl ? (
            isImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={objectUrl}
                alt={fileName}
                className="mx-auto max-w-full max-h-full object-contain rounded-lg"
              />
            ) : (
              <iframe
                src={objectUrl}
                title={fileName}
                className="w-full h-full rounded-lg border border-border bg-white"
              />
            )
          ) : (
            <div className="flex items-center justify-center h-full">
              <Loader2 size={24} className="animate-spin text-muted-foreground" />
            </div>
          )}
        </div>

        <CardFooter>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground truncate">
              {truncateFileName(fileName)}
            </p>
            {objectUrl && (
              <a href={objectUrl} download={fileName}>
                <Button size="sm">
                  <Download size={14} />
                  {t('download')}
                </Button>
              </a>
            )}
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}