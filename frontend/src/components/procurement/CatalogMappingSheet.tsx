'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { X, ChevronLeft, ChevronRight, Package, AlertCircle, Search, Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/shared/Button';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { DataTable } from '@/components/shared/DataTable';
import type { ColumnDef } from '@tanstack/react-table';
import type { RfqItem } from '@/types/rfq';
import type { Supplier } from '@/hooks/useSuppliers';
import { useExternalSupplierCatalogs } from '@/hooks/useCatalogImports';
import type { CatalogImport, CatalogProduct } from '@/hooks/useCatalogImports';
import { api } from '@/lib/api';
import { useFormatters } from '@/hooks/useFormatters';

export interface CatalogMappingItem {
  rfqItemId: string;
  catalogProductId: string;
  catalogId: string;
  rfqItemName: string;
  catalogProductName: string;
  unitPrice: number;
  discountPercent?: number | null;
  quantity?: number | null;
  promoQuantity?: number | null;
  freeQuantity?: number | null;
  manufacturer?: string | null;
  currency?: string | null;
}

export interface CatalogMapping {
  externalSupplierId: string;
  externalSupplierName: string;
  catalogIds: string[];
  mappedItems: CatalogMappingItem[];
}

interface CatalogMappingSheetProps {
  isOpen: boolean;
  onClose: () => void;
  rfqItems: RfqItem[];
  onConfirm: (mapping: CatalogMapping) => void;
  supplier: Supplier;
  existingMapping?: CatalogMapping;
}

export function CatalogMappingSheet({
  isOpen,
  onClose,
  rfqItems,
  onConfirm,
  supplier,
  existingMapping,
}: CatalogMappingSheetProps) {
  const t = useTranslations('catalogMapping');
  const tCommon = useTranslations('common');
  const [step, setStep] = useState(existingMapping ? 2 : 0);
  const [selectedCatalogIds, setSelectedCatalogIds] = useState<string[]>(existingMapping?.catalogIds ?? []);
  const [localMappings, setLocalMappings] = useState<CatalogMappingItem[]>(existingMapping?.mappedItems ?? []);

  const { data: catalogs, isLoading: catalogsLoading } = useExternalSupplierCatalogs(supplier.id);

  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : 'unset';
    return () => { document.body.style.overflow = 'unset'; };
  }, [isOpen]);

  const handleReset = () => {
    setStep(0);
    setSelectedCatalogIds(existingMapping?.catalogIds ?? []);
    setLocalMappings(existingMapping?.mappedItems ?? []);
  };

  const handleClose = () => {
    handleReset();
    onClose();
  };

  const handleNext = () => {
    if (step === 0 && selectedCatalogIds.length > 0) setStep(1);
    else if (step === 1) setStep(2);
  };

  const handleBack = () => {
    if (step > 0) setStep(step - 1);
  };

  const handleConfirm = () => {
    onConfirm({
      externalSupplierId: supplier.id,
      externalSupplierName: supplier.name,
      catalogIds: selectedCatalogIds,
      mappedItems: localMappings,
    });
    handleClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={handleClose} />
      <div className="relative ml-auto h-full w-full bg-card shadow-2xl flex flex-col sm:w-[650px]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h2 className="text-sm font-semibold text-foreground">{t('title')}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{supplier.name}</p>
          </div>
          <button type="button" onClick={handleClose} className="p-1.5 rounded-md hover:bg-muted text-muted-foreground">
            <X size={15} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {step === 0 && <CatalogSelectionStep t={t} catalogs={catalogs ?? []} isLoading={catalogsLoading} selectedIds={selectedCatalogIds} onChange={setSelectedCatalogIds} />}
          {step === 1 && <ProductMappingStep t={t} rfqItems={rfqItems} selectedCatalogIds={selectedCatalogIds} mappings={localMappings} onChange={setLocalMappings} />}
          {step === 2 && <ReviewStep t={t} supplier={supplier} catalogs={catalogs ?? []} selectedCatalogIds={selectedCatalogIds} mappings={localMappings} rfqItems={rfqItems} />}
        </div>

        <div className="flex flex-col-reverse gap-3 px-4 py-4 border-t border-border sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex">
            {step > 0 ? (
              <Button type="button" variant="outline" onClick={handleBack} leftIcon={<ChevronLeft size={15} />} className="w-full sm:w-auto">{tCommon('back')}</Button>
            ) : (
              <Button type="button" variant="outline" onClick={handleClose} className="w-full sm:w-auto">{tCommon('cancel')}</Button>
            )}
          </div>
          <div className="flex">
            {step < 2 ? (
              <Button type="button" variant="primary" onClick={handleNext} disabled={step === 0 && selectedCatalogIds.length === 0} rightIcon={<ChevronRight size={15} />} className="w-full sm:w-auto">
                {tCommon('next')}
              </Button>
            ) : (
              <Button type="button" variant="primary" onClick={handleConfirm} className="w-full sm:w-auto">{t('saveMapping')}</Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Step 0: Catalog Selection ───────────────────────────────────────────────

interface CatalogSelectionStepProps {
  t: (key: string, params?: Record<string, string | number | Date>) => string;
  catalogs: CatalogImport[];
  isLoading: boolean;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}

function CatalogSelectionStep({ t, catalogs, isLoading, selectedIds, onChange }: CatalogSelectionStepProps) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => setDebouncedSearch(search), 300);
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [search]);

  const filtered = useMemo(() => {
    if (!debouncedSearch.trim()) return catalogs;
    const q = debouncedSearch.toLowerCase();
    return catalogs.filter((c) => c.name.toLowerCase().includes(q));
  }, [catalogs, debouncedSearch]);

  const toggle = (id: string) => {
    onChange(selectedIds.includes(id) ? selectedIds.filter((i) => i !== id) : [...selectedIds, id]);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (catalogs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Package size={32} className="text-muted-foreground opacity-50 mb-3" />
        <p className="text-sm font-medium text-foreground mb-1">{t('noCatalogsTitle')}</p>
        <p className="text-xs text-muted-foreground max-w-sm">{t('noCatalogsDesc')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">{t('catalogSelected', { count: selectedIds.length })}</p>
        <div className="relative w-full sm:w-auto">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            type="search"
            placeholder={t('searchCatalogs')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault();
            }}
            className="w-full sm:w-64 pl-9 pr-4 py-2 rounded-input border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0 text-foreground placeholder:text-muted-foreground"
          />
        </div>
      </div>

      <div className="border border-border rounded-card divide-y divide-border">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground">{t('noCatalogsMatch')}</div>
        ) : (
          filtered.map((catalog) => {
            const isSelected = selectedIds.includes(catalog.id);
            return (
              <label key={catalog.id} className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors hover:bg-muted ${isSelected ? 'bg-primary/5' : ''}`}>
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggle(catalog.id)}
                  className="w-4 h-4 rounded-sm border border-input accent-primary focus:ring-2 focus:ring-ring"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{catalog.name}</p>
                  <p className="text-xs text-muted-foreground">{t('products', { count: catalog._count?.products ?? 0 })}</p>
                </div>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}

// ─── Step 1: Product Mapping ─────────────────────────────────────────────────

interface ProductMappingStepProps {
  t: (key: string, params?: Record<string, string | number | Date>) => string;
  rfqItems: RfqItem[];
  selectedCatalogIds: string[];
  mappings: CatalogMappingItem[];
  onChange: (mappings: CatalogMappingItem[]) => void;
}

function ProductMappingStep({ t, rfqItems, selectedCatalogIds, mappings, onChange }: ProductMappingStepProps) {
  const [allProducts, setAllProducts] = useState<CatalogProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  // Fetch all products from selected catalogs
  useEffect(() => {
    if (selectedCatalogIds.length === 0) return;

    const fetchProducts = async () => {
      setLoadingProducts(true);
      try {
        console.log('Fetching products for catalog IDs:', selectedCatalogIds);
        const results = await Promise.all(
          selectedCatalogIds.map(async (catalogId) => {
            const params = new URLSearchParams({ limit: '1000' });
            const response = await api.get<CatalogProduct[]>(
              `/api/catalog-imports/${catalogId}/products?${params}`
            );
            
            // The api client already unwraps the response
            // response.data IS the products array directly
            console.log(`Response for catalog ${catalogId}:`, response);
            console.log(`Products for catalog ${catalogId}:`, response.data);
            
            if (Array.isArray(response.data)) {
              console.log(`Found ${response.data.length} products in catalog ${catalogId}`);
              return response.data as CatalogProduct[];
            }
            
            console.log('Response.data is not an array, returning empty');
            return [];
          })
        );
        const combined = results.flat();
        console.log('Total combined products:', combined.length, combined);
        setAllProducts(combined);
      } catch (error) {
        console.error('Failed to load catalog products:', error);
        setAllProducts([]);
      } finally {
        setLoadingProducts(false);
      }
    };

    void fetchProducts();
  }, [selectedCatalogIds]);

  const handleMap = (rfqItemId: string, product: CatalogProduct | null) => {
    const rfqItem = rfqItems.find((item) => item.id === rfqItemId);
    if (!rfqItem) return;

    if (!product) {
      onChange(mappings.filter((m) => m.rfqItemId !== rfqItemId));
    } else {
      const newMapping: CatalogMappingItem = {
        rfqItemId: rfqItem.id,
        catalogProductId: product.id,
        catalogId: product.catalogId,
        rfqItemName: rfqItem.productName,
        catalogProductName: product.productName,
        unitPrice: product.unitPrice ?? 0,
        discountPercent: product.discountPercent,
        quantity: product.quantity,
        promoQuantity: product.promoQuantity,
        freeQuantity: product.freeQuantity,
        manufacturer: product.manufacturer,
        currency: product.currency,
      };
      const existing = mappings.filter((m) => m.rfqItemId !== rfqItemId);
      onChange([...existing, newMapping]);
    }
  };

  const mappedItems = rfqItems.filter((item) => mappings.some((m) => m.rfqItemId === item.id));
  const unmappedItems = rfqItems.filter((item) => !mappings.some((m) => m.rfqItemId === item.id));

  if (loadingProducts) {
    return (
      <div className="flex items-center justify-center py-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (allProducts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Package size={32} className="text-muted-foreground opacity-50 mb-3" />
        <p className="text-sm font-medium text-foreground mb-1">{t('noProductsFound')}</p>
        <p className="text-xs text-muted-foreground">
          {selectedCatalogIds.length === 0 
            ? t('noCatalogsSelected', {}) || 'No catalogs selected'
            : t('catalogSelected', { count: selectedCatalogIds.length })}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Mapped items */}
      {mappedItems.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('mappedItems', { count: mappedItems.length })}</p>
          {mappedItems.map((item) => {
            const currentMapping = mappings.find((m) => m.rfqItemId === item.id);
            return (
              <div key={item.id} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,200px)_auto_1fr] sm:gap-3 sm:items-center">
                <div className="flex items-center px-3 py-3 rounded-lg border border-input bg-card text-sm text-foreground truncate">
                  <span className="truncate">{item.productName}</span>
                  <span className="shrink-0 text-xs text-muted-foreground ml-1.5">· {t('qty', { count: item.quantity })}</span>
                </div>

                <span className="hidden text-2xl text-muted-foreground/50 select-none font-light sm:block">→</span>

                <ProductPicker
                  t={t}
                  products={allProducts}
                  selected={currentMapping ? allProducts.find((p) => p.id === currentMapping.catalogProductId) ?? null : null}
                  onSelect={(product) => handleMap(item.id, product)}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Unmapped items */}
      {unmappedItems.length > 0 && (
        <div className="space-y-3 pt-3 border-t border-border">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('unmappedItems', { count: unmappedItems.length })}</p>
          {unmappedItems.map((item) => {
            const currentMapping = mappings.find((m) => m.rfqItemId === item.id);
            return (
              <div key={item.id} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,200px)_auto_1fr] sm:gap-3 sm:items-center">
                <div className="flex items-center px-3 py-3 rounded-lg border border-input bg-card text-sm text-foreground truncate">
                  <span className="truncate">{item.productName}</span>
                  <span className="shrink-0 text-xs text-muted-foreground ml-1.5">· {t('qty', { count: item.quantity })}</span>
                </div>

                <span className="hidden text-2xl text-muted-foreground/30 select-none font-light sm:block">→</span>

                <ProductPicker
                  t={t}
                  products={allProducts}
                  selected={currentMapping ? allProducts.find((p) => p.id === currentMapping.catalogProductId) ?? null : null}
                  onSelect={(product) => handleMap(item.id, product)}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Product Picker ───────────────────────────────────────────────────────────

interface ProductPickerProps {
  t: (key: string, params?: Record<string, string | number | Date>) => string;
  products: CatalogProduct[];
  selected: CatalogProduct | null;
  onSelect: (product: CatalogProduct | null) => void;
}

function ProductPicker({ t, products, selected, onSelect }: ProductPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { formatCurrency } = useFormatters();

  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => setDebouncedSearch(search), 300);
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [search]);

  const filtered = useMemo(() => {
    if (!debouncedSearch.trim()) return products;
    const q = debouncedSearch.toLowerCase();
    return products.filter((p) => p.productName.toLowerCase().includes(q) || (p.manufacturer ?? '').toLowerCase().includes(q));
  }, [products, debouncedSearch]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  const handleSelect = (p: CatalogProduct) => {
    onSelect(p);
    setSearch('');
    setOpen(false);
  };

  const handleClear = () => {
    onSelect(null);
    setSearch('');
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full rounded-lg bg-card text-foreground shadow-xs transition-all hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0 px-4 py-3 text-sm flex items-center justify-between cursor-pointer"
      >
        {selected ? (
          <span className="truncate text-left font-normal">{selected.productName}</span>
        ) : (
          <span className="text-muted-foreground font-normal">{t('selectProduct')}</span>
        )}
        <ChevronRight size={20} className="text-muted-foreground/50 shrink-0 ml-3" />
      </button>

      {open && (
        <div         className="absolute z-[110] mt-2 w-full rounded-lg border border-border bg-card shadow-xl">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <Search size={16} className="text-muted-foreground shrink-0" />
            <input
              ref={inputRef}
              type="text"
              placeholder={t('searchProducts')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
            />
            {selected && (
              <button type="button" onClick={handleClear} className="p-1 rounded text-muted-foreground hover:text-destructive" title={t('clearSelection')}>
                <X size={14} />
              </button>
            )}
            {search && !selected && (
              <button type="button" onClick={() => setSearch('')} className="p-1 rounded text-muted-foreground hover:text-foreground">
                <X size={14} />
              </button>
            )}
          </div>

          <div className="max-h-[280px] overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">{t('noProductsMatch')}</div>
            ) : (
              filtered.map((p) => {
                const isSelected = selected?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelect(p)}
                    className={`relative flex w-full items-start text-left rounded-xl py-2.5 pl-9 pr-3 text-sm transition-colors hover:bg-muted ${isSelected ? 'bg-muted' : ''}`}
                  >
                    <span className="absolute left-2.5 flex h-5 w-4 items-center justify-center">
                      {isSelected && <Check size={16} className="text-foreground" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-foreground truncate">{p.productName}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {formatCurrency(p.unitPrice ?? 0, p.currency)} {p.manufacturer ? `· ${p.manufacturer}` : ''}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Step 2: Review ───────────────────────────────────────────────────────────

interface ReviewStepProps {
  t: (key: string, params?: Record<string, string | number | Date>) => string;
  supplier: Supplier;
  catalogs: CatalogImport[];
  selectedCatalogIds: string[];
  mappings: CatalogMappingItem[];
  rfqItems: RfqItem[];
}

function ReviewStep({ t, supplier, catalogs, selectedCatalogIds, mappings, rfqItems }: ReviewStepProps) {
  const selectedCatalogs = catalogs.filter((c) => selectedCatalogIds.includes(c.id));
  const unmappedItems = rfqItems.filter((item) => !mappings.some((m) => m.rfqItemId === item.id));
  const { formatCurrency } = useFormatters();

  const mappingColumns: ColumnDef<CatalogMappingItem>[] = [
    { accessorKey: 'rfqItemName', header: t('rfqItem') },
    { accessorKey: 'catalogProductName', header: t('catalogProduct') },
    {
      accessorKey: 'unitPrice',
      header: t('unitPrice'),
      cell: ({ row }) => (
        <span className="font-mono text-foreground">
          {formatCurrency(row.original.unitPrice ?? 0, row.original.currency)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Single card — account-book style */}
      <div className="rounded-lg border border-border divide-y divide-border">
        {/* Supplier */}
        <div className="grid grid-cols-1 gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[140px_1fr]">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">{t('supplier')}</span>
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-foreground">{supplier.name}</p>
            {supplier.email && <p className="text-xs text-muted-foreground">{supplier.email}</p>}
          </div>
        </div>

        {/* Catalogs */}
        <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 px-4 py-3 sm:grid-cols-[140px_1fr]">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">{t('selectedCatalogs', { count: selectedCatalogs.length })}</span>
          <div className="space-y-1.5">
            {selectedCatalogs.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between">
                <p className="text-sm text-foreground">{cat.name}</p>
                <span className="text-xs text-muted-foreground shrink-0 ml-3">{t('products', { count: cat._count?.products ?? 0 })}</span>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Mapped Items — table */}
      {mappings.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">{t('mappedItems', { count: mappings.length })}</p>
          <DataTable columns={mappingColumns} data={mappings} />
        </div>
      )}

      {/* Unmapped Items — no card */}
      {unmappedItems.length > 0 && (
        <div className="flex items-start gap-2">
          <AlertCircle size={14} className="text-amber-600 mt-0.5 shrink-0" />
          <div className="flex-1 space-y-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('unmappedItems', { count: unmappedItems.length })}</p>
            {unmappedItems.map((item) => (
              <div key={item.id} className="flex items-center justify-between py-1">
                <p className="text-sm text-foreground truncate">{item.productName}</p>
                <span className="text-xs text-muted-foreground italic shrink-0 ml-3">{t('notMapped')}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
