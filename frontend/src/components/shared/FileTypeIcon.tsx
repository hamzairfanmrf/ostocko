'use client';

import { FileText } from 'lucide-react';

const IMAGE_MIME_RE = /^image\//;

export function isImageMime(mimeType: string | null): boolean {
  return !!mimeType && IMAGE_MIME_RE.test(mimeType);
}

export function isPdfMime(mimeType: string | null): boolean {
  return mimeType === 'application/pdf';
}

function isPdfFile(fileName: string, mimeType: string | null): boolean {
  return isPdfMime(mimeType) || fileName.toLowerCase().endsWith('.pdf');
}

/**
 * File-type thumbnail badge for document cards. Image thumbnails are rendered
 * by the caller with an actual <img>; this renders a recognizable "PDF" badge
 * for PDFs and a generic document icon for everything else.
 */
export function FileTypeIcon({
  fileName,
  mimeType,
  size = 'md',
}: {
  fileName: string;
  mimeType: string | null;
  size?: 'sm' | 'md';
}) {
  if (isPdfFile(fileName, mimeType)) {
    return (
      <span className="flex w-full h-full flex-col items-center justify-center gap-0.5 rounded-lg bg-destructive/10 text-destructive">
        <FileText size={size === 'sm' ? 14 : 18} />
        <span className="text-[9px] font-bold uppercase tracking-wider">
          PDF
        </span>
      </span>
    );
  }
  return (
    <span className="flex w-full h-full items-center justify-center text-muted-foreground">
      <FileText size={size === 'sm' ? 16 : 22} />
    </span>
  );
}
