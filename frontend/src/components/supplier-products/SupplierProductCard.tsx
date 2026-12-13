'use client';

import { useRef } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { AppImage } from '@/components/shared/AppImage';
import { DEFAULT_IMAGE } from '@/constants/assets';
import { CurrencyValue } from '@/components/shared/CurrencyValue';
import { useContextMenu, ContextMenuContent, type ContextMenuItem } from '@/components/shared/ContextMenu';
import type { SupplierProduct } from '@/hooks/useSupplierProducts';

type Props = {
  product: SupplierProduct;
  selected?: boolean;
  onToggle?: (p: SupplierProduct) => void;
  selectable?: boolean;
  onEdit?: (p: SupplierProduct) => void;
  onDelete?: (p: SupplierProduct) => void;
  compact?: boolean;
};

export function SupplierProductCard({ product, selected, onToggle, selectable, onEdit, onDelete }: Props) {
  const imageUrl =
    (product as unknown as { productImageUrl?: string | null; imageUrl?: string | null }).productImageUrl ??
    (product as unknown as { imageUrl?: string | null }).imageUrl ??
    null;
  const checked = !!selected;
  const hasMenu = !!(onEdit || onDelete);
  const { position, close, triggerProps, setPosition } = useContextMenu();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const items: ContextMenuItem[] = [];
  if (onEdit) items.push({ label: 'Edit', onClick: () => onEdit(product) });
  if (onDelete) items.push({ label: 'Delete', onClick: () => onDelete(product), destructive: true });

  // Wholesaler listings: the UG rate (free units) and expiry are what matter.
  const ugRaw = (product as unknown as { ugPercent?: number | string | null }).ugPercent;
  const ugPercent = ugRaw != null ? Number(ugRaw) : null;
  const expiry = (product as unknown as { expiryDate?: string | null }).expiryDate ?? null;

  return (
    <div
      {...(hasMenu ? triggerProps : {})}
      onClick={() => {
        if (selectable && onToggle) onToggle(product);
        else if (onEdit) onEdit(product);
      }}
      className={`relative rounded-lg border bg-card overflow-hidden hover:shadow-sm transition-shadow flex flex-row gap-0 ${checked ? 'border-primary ring-1 ring-primary/20' : 'border-border'} ${selectable || onEdit ? 'cursor-pointer' : ''}`}
    >
      <AppImage
        src={imageUrl}
        alt={product.productName}
        fallback={DEFAULT_IMAGE}
        preview={!!imageUrl}
        className="h-auto w-24 sm:w-28 shrink-0 rounded-none border-r border-border"
        imageClassName="object-cover"
      />
      {selectable && onToggle && (
        <input
          type="checkbox"
          aria-label={`Select ${product.productName}`}
          checked={checked}
          onChange={() => onToggle(product)}
          onClick={(e) => e.stopPropagation()}
          className="absolute top-2 left-2 h-4 w-4 rounded border-border accent-primary cursor-pointer shadow-sm bg-background/90"
        />
      )}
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
          <h4 className="font-medium text-sm text-foreground truncate">{product.productName}</h4>
          <p className="text-xs text-muted-foreground truncate">{(product as unknown as { manufacturer?: string | null }).manufacturer || 'No manufacturer'}</p>
        </div>
        <div className="flex items-center justify-between gap-2 mt-auto pt-2 border-t border-border/50">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-foreground">
              {(product as unknown as { unitPrice?: number | null }).unitPrice == null ? (
                '—'
              ) : (
                <CurrencyValue
                  value={(product as unknown as { unitPrice: number }).unitPrice}
                  originalCurrency={(product as unknown as { currency?: string | null }).currency ?? 'USD'}
                />
              )}
            </span>
            {ugPercent != null && (
              <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-primary/10 text-primary whitespace-nowrap" title="Unités gratuites">
                UG {ugPercent}%
              </span>
            )}
            {(product as unknown as { discountPercent?: number | null }).discountPercent != null &&
              (product as unknown as { discountPercent: number }).discountPercent > 0 && (
                <span className="text-xs font-medium px-1.5 py-0.5 rounded bg-success/10 text-success">
                  -{(product as unknown as { discountPercent: number }).discountPercent}%
                </span>
              )}
          </div>
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {(product as unknown as { quantity?: number | null }).quantity != null
              ? `${(product as unknown as { quantity: number }).quantity} units`
              : expiry
                ? `Exp. ${expiry.slice(5, 7)}/${expiry.slice(0, 4)}`
                : '—'}
          </span>
        </div>
        {(product as unknown as { description?: string | null }).description && (
          <p className="text-xs text-muted-foreground line-clamp-2">{(product as unknown as { description: string }).description}</p>
        )}
      </div>
    </div>
  );
}
