'use client';

import { useMemo, useState, useEffect, useRef } from 'react';
import { Search, Building2, MapPin, AlertCircle, ChevronRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { EmptyState } from '@/components/shared/EmptyState';
import { FormInput } from '@/components/shared/FormInput';
import type { Supplier } from '@/hooks/useSuppliers';
import type { RfqItem } from '@/types/rfq';
import type { CatalogMapping } from './CatalogMappingSheet';
import { CatalogMappingSheet } from './CatalogMappingSheet';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useSuppliers, useRecentSuppliers } from '@/hooks/useSuppliers';

interface SupplierListProps {
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  externalSupplierIds: string[];
  onExternalChange: (ids: string[]) => void;
  catalogMappings: CatalogMapping[];
  onCatalogMappingsChange: (mappings: CatalogMapping[]) => void;
  rfqItems: RfqItem[];
  error?: string;
  disabledIds?: Set<string>;
}

const DEBOUNCE_MS = 300;

export function SupplierList({
  selectedIds,
  onChange,
  externalSupplierIds,
  onExternalChange,
  catalogMappings,
  onCatalogMappingsChange,
  rfqItems,
  error,
  disabledIds,
}: SupplierListProps) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [tab, setTab] = useState<'MY' | 'RECENT' | 'SELECT'>('MY');
  const [mappingSheetOpen, setMappingSheetOpen] = useState(false);
  const [mappingSupplier, setMappingSupplier] = useState<Supplier | null>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const t = useTranslations('procurement');
  const tUrgent = useTranslations('urgent');

  // Debounce search
  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      setDebouncedSearch(search);
    }, DEBOUNCE_MS);
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [search]);

  const { data: mySuppliers = [], isLoading: isLoadingMy } = useSuppliers();
  const { data: recentSuppliers = [], isLoading: isLoadingRecent } = useRecentSuppliers(10);

  // Fetch all suppliers with search
  const { data: suppliersData, isLoading, isError } = useQuery<Supplier[]>({
    queryKey: [...queryKeys.organizations.suppliersList({ search: debouncedSearch })],
    queryFn: async () => {
      const params = new URLSearchParams({
        limit: '1000',
        sortBy: 'name',
        order: 'asc',
      });
      if (debouncedSearch) params.set('search', debouncedSearch);
      const response = await api.get<Supplier[]>(`/api/suppliers?${params}`);
      const raw = response.data as unknown;
      if (Array.isArray(raw)) return raw;
      if (raw && typeof raw === 'object' && 'data' in (raw as object)) {
        return (raw as { data: Supplier[] }).data ?? [];
      }
      return [];
    },
    staleTime: 30_000,
  });

  // Fetch catalogs for external suppliers to filter out suppliers with no COMPLETED catalogs
  const { data: catalogsData } = useQuery({
    queryKey: [...queryKeys.catalogImports.list({ status: 'COMPLETED' })],
    queryFn: async () => {
      const params = new URLSearchParams({ status: 'COMPLETED', limit: '1000' });
      const response = await api.get(`/api/catalog-imports?${params}`);
      const raw = response.data as unknown;
      if (Array.isArray(raw)) return raw;
      if (raw && typeof raw === 'object' && 'data' in (raw as object)) {
        return (raw as { data: { externalSupplierId: string }[] }).data ?? [];
      }
      return [];
    },
    staleTime: 30_000,
  });

  const currentList = useMemo(() => {
    const supplierIdsWithCatalogs = new Set(
      (catalogsData ?? []).map((c: { externalSupplierId: string }) => c.externalSupplierId).filter(Boolean)
    );
    const rawList = tab === 'MY' ? mySuppliers : tab === 'RECENT' ? recentSuppliers : (suppliersData ?? []);

    let list = rawList.filter((s) => s.type === 'PLATFORM' || supplierIdsWithCatalogs.has(s.id));
    if (debouncedSearch && tab !== 'SELECT') {
      const q = debouncedSearch.toLowerCase();
      list = list.filter((s) => 
        s.name.toLowerCase().includes(q) ||
        (s.email ?? '').toLowerCase().includes(q) ||
        (s.city ?? '').toLowerCase().includes(q) ||
        (s.country ?? '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [catalogsData, mySuppliers, recentSuppliers, suppliersData, debouncedSearch, tab]);

  const toggle = (id: string) => {
    if (disabledIds?.has(id)) return;
    const supplier = currentList.find((s) => s.id === id);
    if (!supplier) return;

    if (supplier.type === 'PLATFORM') {
      onChange(selectedIds.includes(id) ? selectedIds.filter((sid) => sid !== id) : [...selectedIds, id]);
    } else {
      onExternalChange(externalSupplierIds.includes(id) ? externalSupplierIds.filter((sid) => sid !== id) : [...externalSupplierIds, id]);
      // Open mapping sheet when selecting an external supplier
      if (!externalSupplierIds.includes(id)) {
        setMappingSupplier(supplier);
        setMappingSheetOpen(true);
      }
    }
  };

  const handleOpenMapping = (supplier: Supplier, e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabledIds?.has(supplier.id)) return;
    setMappingSupplier(supplier);
    setMappingSheetOpen(true);
  };

  const handleConfirmMapping = (mapping: CatalogMapping) => {
    const existing = catalogMappings.filter((m) => m.externalSupplierId !== mapping.externalSupplierId);
    onCatalogMappingsChange([...existing, mapping]);
  };

  if (isLoading || isLoadingMy || isLoadingRecent) {
    return (
      <div className="flex items-center justify-center py-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  const hasNoSuppliersAtAll = !suppliersData || suppliersData.length === 0;

  if (isError) {
    return (
      <EmptyState
        icon={AlertCircle}
        title={t('failedToLoad')}
        description={t('failedToLoadDesc')}
      />
    );
  }

  return (
    <>
      <div className="space-y-4">
        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-border">
          <button
            type="button"
            onClick={() => setTab('MY')}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'MY'
                ? 'text-primary border-b-2 border-primary'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {tUrgent('supplierMy')}
          </button>
          <button
            type="button"
            onClick={() => setTab('RECENT')}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'RECENT'
                ? 'text-primary border-b-2 border-primary'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {tUrgent('supplierRecent')}
          </button>
          <button
            type="button"
            onClick={() => setTab('SELECT')}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'SELECT'
                ? 'text-primary border-b-2 border-primary'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {tUrgent('supplierSelect')}
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {t('suppliersSelected', { count: selectedIds.length + externalSupplierIds.length })}
          </p>
          <div className="w-full sm:w-64">
            <FormInput
              type="search"
              placeholder={t('searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault();
              }}
              disabled={hasNoSuppliersAtAll && !debouncedSearch}
              leftIcon={<Search size={16} />}
            />
          </div>
        </div>

        {error && <p className="text-destructive text-sm">{error}</p>}

        <div className="border border-border rounded-card divide-y divide-border">
          {hasNoSuppliersAtAll ? (
            <div className="p-12 text-center">
              <Building2 size={48} className="mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold text-foreground mb-2">{t('noSuppliersAvailable')}</h3>
              <p className="text-sm text-muted-foreground">
                {t('noSuppliersAvailableDesc')}
              </p>
            </div>
          ) : currentList.length === 0 ? (
            <div className="p-12 text-center">
              <Search size={48} className="mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold text-foreground mb-2">{t('noResultsFound')}</h3>
              <p className="text-sm text-muted-foreground">
                {debouncedSearch
                  ? t('noSuppliersMatch', { query: debouncedSearch })
                  : t('noSuppliersInCategory')}
              </p>
            </div>
          ) : (
            currentList.map((supplier) => {
              const isSelected = supplier.type === 'PLATFORM' ? selectedIds.includes(supplier.id) : externalSupplierIds.includes(supplier.id);
              const isDisabled = disabledIds?.has(supplier.id) ?? false;
              const mapping = supplier.type === 'EXTERNAL' ? catalogMappings.find((m) => m.externalSupplierId === supplier.id) : null;

              return (
                <div
                  key={supplier.id}
                  onClick={supplier.type === 'EXTERNAL' ? (e) => handleOpenMapping(supplier, e) : undefined}
                  className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                    isDisabled ? '' : 'hover:bg-muted'
                  } ${
                    isSelected ? 'bg-primary/5' : ''
                  } ${supplier.type === 'EXTERNAL' && !isDisabled ? 'cursor-pointer' : ''}`}
                >
                  <label
                    className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={isDisabled}
                      onChange={() => toggle(supplier.id)}
                      className="w-4 h-4 rounded-sm border border-input accent-primary focus:ring-2 focus:ring-ring disabled:opacity-60"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{supplier.name}</p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="truncate">{supplier.email}</span>
                        {isDisabled && (
                          <span className="text-primary shrink-0">{t('alreadyInvited')}</span>
                        )}
                        {mapping && (
                          <>
                            <span>•</span>
                            <span className="text-primary shrink-0">
                              {t('itemMapped', { count: mapping.mappedItems.length })}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    {(supplier.city || supplier.country) && (
                      <div className="hidden sm:flex items-center gap-1 text-xs text-muted-foreground shrink-0">
                        <MapPin size={12} />
                        <span>{[supplier.city, supplier.country].filter(Boolean).join(', ')}</span>
                      </div>
                    )}
                  </label>
                  {supplier.type === 'EXTERNAL' && !isDisabled && (
                    <ChevronRight size={16} className="text-muted-foreground shrink-0" />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {mappingSupplier && (
        <CatalogMappingSheet
          isOpen={mappingSheetOpen}
          onClose={() => {
            setMappingSheetOpen(false);
            setMappingSupplier(null);
          }}
          rfqItems={rfqItems}
          supplier={mappingSupplier}
          onConfirm={handleConfirmMapping}
          existingMapping={catalogMappings.find((m) => m.externalSupplierId === mappingSupplier.id)}
        />
      )}
    </>
  );
}
