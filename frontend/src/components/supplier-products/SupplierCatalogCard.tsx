'use client';

import { useState, useRef } from 'react';
import { MoreHorizontal, FileText, Eye, Download } from 'lucide-react';
import { AppImage } from '@/components/shared/AppImage';
import { DEFAULT_IMAGE } from '@/constants/assets';
import { FilePreviewModal } from '@/components/shared/FilePreviewModal';
import { useContextMenu, ContextMenuContent, type ContextMenuItem } from '@/components/shared/ContextMenu';

type CatalogLike = {
  id: string;
  name: string;
  fileName?: string | null;
  fileUrl?: string | null;
  mimeType?: string | null;
  createdAt: string;
  _count?: { products: number } | { products?: number };
  status?: string;
};

type Props = {
  catalog: CatalogLike;
  onView?: (catalog: CatalogLike) => void;
  onDownload?: (catalog: CatalogLike) => void;
  onEdit?: (catalog: CatalogLike) => void;
  onDelete?: (catalog: CatalogLike) => void;
};

function isImageMime(mime?: string | null) {
  return !!mime && mime.startsWith('image/');
}

export function SupplierCatalogCard({ catalog, onView, onDownload, onEdit, onDelete }: Props) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const { position, close, triggerProps, setPosition } = useContextMenu();
  const hasMenu = !!(onView || onDownload || onEdit || onDelete || catalog.fileUrl);
  const imageUrl = catalog.fileUrl && isImageMime(catalog.mimeType) ? catalog.fileUrl : null;
  const count = (catalog._count as { products?: number })?.products ?? 0;
  const fileName = catalog.fileName || catalog.name;

  const items: ContextMenuItem[] = [];
  if (onView) items.push({ label: 'View', onClick: () => onView(catalog) });
  if (catalog.fileUrl) items.push({ label: 'Preview', onClick: () => setPreviewOpen(true) });
  if (catalog.fileUrl) {
    if (onDownload) items.push({ label: 'Download', onClick: () => onDownload(catalog) });
    else items.push({ label: 'Download', onClick: () => window.open(catalog.fileUrl!, '_blank') });
  }
  if (onEdit) items.push({ label: 'Edit', onClick: () => onEdit(catalog) });
  if (onDelete) items.push({ label: 'Delete', onClick: () => onDelete(catalog), destructive: true });

  const handleCardClick = () => {
    if (onView) onView(catalog);
  };

  const handlePreviewClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (catalog.fileUrl) setPreviewOpen(true);
  };

  return (
    <>
      <div
        {...(hasMenu ? triggerProps : {})}
        onClick={handleCardClick}
        className={`relative rounded-lg border bg-card overflow-hidden hover:shadow-sm transition-shadow flex flex-row gap-0 group ${onView ? 'cursor-pointer' : ''} border-border`}
      >
        <div
          onClick={handlePreviewClick}
          className={`h-auto w-24 sm:w-28 shrink-0 rounded-none border-r border-border flex items-center justify-center bg-muted/20 overflow-hidden ${catalog.fileUrl ? 'cursor-pointer hover:bg-muted/40' : ''}`}
        >
          {imageUrl ? (
            <AppImage
              src={imageUrl}
              alt={catalog.name}
              fallback={DEFAULT_IMAGE}
              preview={false}
              className="h-full w-full rounded-none border-0"
              imageClassName="object-cover"
            />
          ) : catalog.fileUrl ? (
            <div className="flex flex-col items-center justify-center gap-1 p-2 text-muted-foreground">
              <FileText size={22} className="shrink-0" />
              <span className="text-[10px] uppercase tracking-wide">
                {(catalog.mimeType?.includes('pdf') ? 'PDF' : catalog.mimeType?.split('/')[1] || 'FILE')}
              </span>
            </div>
          ) : (
            <FileText size={22} className="text-muted-foreground" />
          )}
        </div>

        {hasMenu && (
          <button
            ref={menuButtonRef}
            type="button"
            aria-label="Actions"
            onClick={(e) => {
              e.stopPropagation();
              const rect = menuButtonRef.current?.getBoundingClientRect();
              if (rect) {
                const menuWidth = 160;
                const x = Math.max(8, rect.right - menuWidth);
                setPosition({ x, y: rect.bottom + 4 });
              }
            }}
            className="absolute top-1.5 right-1.5 p-1.5 rounded-md bg-background/90 backdrop-blur border border-border shadow-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors md:hidden"
          >
            <MoreHorizontal size={14} />
          </button>
        )}
        {position && hasMenu && <ContextMenuContent items={items} position={position} onClose={close} />}

        <div className="p-3 flex flex-col gap-2 flex-1 min-w-0">
          <div className="min-w-0 pr-6">
            <h4 className="font-medium text-sm text-foreground truncate">{catalog.name}</h4>
            <p className="text-xs text-muted-foreground truncate">{fileName || 'No file'}</p>
          </div>
          <div className="flex items-center justify-between gap-2 mt-auto pt-2 border-t border-border/50">
            <span className="text-xs text-muted-foreground">{count} products</span>
            <span className="text-xs text-muted-foreground">{new Date(catalog.createdAt).toLocaleDateString()}</span>
          </div>
          {catalog.fileUrl && (
            <div className="flex items-center gap-2 mt-1">
              <button
                onClick={handlePreviewClick}
                className="text-xs text-primary hover:underline flex items-center gap-1"
              >
                <Eye size={12} /> Preview
              </button>
              <span className="text-muted-foreground text-xs">·</span>
              <a
                href={catalog.fileUrl}
                download={fileName || undefined}
                onClick={(e) => e.stopPropagation()}
                className="text-xs text-primary hover:underline flex items-center gap-1"
              >
                <Download size={12} /> Download
              </a>
            </div>
          )}
        </div>
      </div>

      {previewOpen && catalog.fileUrl && (
        <FilePreviewModal
          isOpen={previewOpen}
          onClose={() => setPreviewOpen(false)}
          title={catalog.name}
          fileName={fileName || catalog.name}
          mimeType={catalog.mimeType || null}
          fetchUrl={catalog.fileUrl}
        />
      )}
    </>
  );
}
