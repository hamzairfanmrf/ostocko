'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import {
  X, Upload, FileText, FileSpreadsheet, FileImage, File,
  ChevronDown, ChevronLeft, ChevronRight, AlertCircle, Plus, Search, Check,
} from 'lucide-react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useForm, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { PhoneInput } from '@/components/shared/PhoneInput';
import { GeoFields } from '@/components/shared';
import type { Supplier } from '@/hooks/useSuppliers';
import { useCreateCatalogImport, useCatalogCapabilities } from '@/hooks/useCatalogImports';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { createExternalSupplierSchema, type CreateExternalSupplierInput } from '@/schemas/supplier';
import { toast } from '@/lib/toast';

interface SupplierPage {
  data: Supplier[];
  meta: { page: number; limit: number; total: number; totalPages: number } | undefined;
}

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MAX_FILES = 20;
const PAGE_SIZE = 20;
const DEBOUNCE_MS = 300;
const ACCEPTED_EXTENSIONS = '.jpg,.jpeg,.png,.gif,.webp,.tiff,.bmp,.pdf,.csv,.xls,.xlsx';

interface ImportCatalogSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

function getFileIcon(file: File) {
  const type = file.type;
  if (type.startsWith('image/')) return FileImage;
  if (type === 'application/pdf') return FileText;
  if (type.includes('spreadsheet') || type.includes('excel') || type === 'text/csv') return FileSpreadsheet;
  return File;
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ─── Supplier picker ──────────────────────────────────────────────────────────

interface SupplierPickerProps {
  selected: Supplier | null;
  onSelect: (s: Supplier) => void;
  error?: string;
  isOpen: boolean;
  defaultOpen?: boolean;
  t: (key: string, params?: Record<string, string | number | Date>) => string;
}

function SupplierPicker({ selected, onSelect, error, isOpen, defaultOpen, t }: SupplierPickerProps) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  const [inputValue, setInputValue] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const sentinelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounce search input
  const handleSearchChange = (value: string) => {
    setInputValue(value);
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => setDebouncedSearch(value), DEBOUNCE_MS);
  };

  useEffect(() => () => { if (debounceTimer.current) clearTimeout(debounceTimer.current); }, []);

  // Server-side paginated search
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
  } = useInfiniteQuery<SupplierPage>({
    queryKey: [...queryKeys.organizations.suppliersList({ type: 'EXTERNAL', search: debouncedSearch })],
    queryFn: async ({ pageParam = 1 }) => {
      const params = new URLSearchParams({
        type: 'EXTERNAL',
        limit: String(PAGE_SIZE),
        page: String(pageParam),
        sortBy: 'name',
        order: 'asc',
      });
      if (debouncedSearch) params.set('search', debouncedSearch);
      const res = await api.get<Supplier[]>(`/api/suppliers?${params.toString()}`);
      return { data: (res.data as unknown as { data: Supplier[] })?.data ?? (res.data as Supplier[]) ?? [], meta: res.meta };
    },
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta && last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
    staleTime: 60_000,
    enabled: isOpen && open,
  });

  const suppliers = data?.pages.flatMap((p) => p.data) ?? [];
  const total = data?.pages[0]?.meta?.total ?? 0;

  // Infinite scroll sentinel
  useEffect(() => {
    if (!sentinelRef.current || !hasNextPage || isFetchingNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) void fetchNextPage(); },
      { threshold: 0.1 },
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, suppliers.length]);

  // Close on outside click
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

  // Focus input when dropdown opens
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  const handleSelect = (s: Supplier) => {
    onSelect(s);
    setInputValue('');
    setDebouncedSearch('');
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Trigger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={[
          'w-full rounded-input bg-card',
          'border',
          'text-foreground transition-all duration-fast',
          'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0',
          'pl-4 pr-4 py-3 text-base',
          'flex items-center justify-between cursor-pointer',
          error
            ? 'border-destructive focus:ring-destructive'
            : 'border-border',
        ].join(' ')}
      >
        {selected ? (
          <span className="text-foreground truncate">{selected.name}</span>
        ) : (
          <span className="text-muted-foreground">{t('selectSupplier')}</span>
        )}
        <ChevronDown size={16} className={`text-muted-foreground shrink-0 ml-2 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute z-[110] mt-1 w-full rounded-input border border-border bg-card shadow-lg">
          {/* Search input */}
          <div className="flex items-center gap-1.5 border-b border-border px-3">
            <Search size={14} className="text-muted-foreground shrink-0" />
            <input
              ref={inputRef}
              type="text"
              placeholder={t('searchSuppliersPlaceholder')}
              value={inputValue}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="flex-1 bg-transparent py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none"
            />
            {inputValue && (
              <button type="button" onClick={() => handleSearchChange('')} className="p-0.5 rounded text-muted-foreground hover:text-foreground">
                <X size={13} />
              </button>
            )}
          </div>

          {/* List */}
          <div className="max-h-[260px] overflow-y-auto p-1">
            {isLoading ? (
              <div className="py-6 text-center text-sm text-muted-foreground">{t('loading')}</div>
            ) : isError ? (
              <div className="py-6 text-center text-sm text-destructive">{t('failedToLoadSuppliers')}</div>
            ) : suppliers.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">{t('noSuppliersFound')}</div>
            ) : (
              <>
                {suppliers.map((s) => {
                  const isSelected = selected?.id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleSelect(s)}
                      className={`relative flex w-full items-start text-left rounded-input py-2 pl-8 pr-3 text-sm transition-colors hover:bg-muted ${isSelected ? 'bg-muted' : ''}`}
                    >
                      <span className="absolute left-2 flex h-5 w-3.5 items-center justify-center">
                        {isSelected && <Check size={14} className="text-foreground" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-foreground truncate">{s.name}</p>
                        {(s.email || s.city || s.country) && (
                          <p className="text-xs text-muted-foreground truncate">
                            {[s.email, s.city, s.country].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}

                {/* Infinite scroll sentinel */}
                {hasNextPage && (
                  <div ref={sentinelRef} className="py-2 text-center text-xs text-muted-foreground">
                    {isFetchingNextPage ? t('loadingMore') : ''}
                  </div>
                )}

                {/* End of results */}
                {!hasNextPage && suppliers.length > 0 && suppliers.length >= PAGE_SIZE && (
                  <div className="py-2 text-center text-xs text-muted-foreground border-t border-border mt-1">
                    {t('suppliersTotal', { total })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main sheet ───────────────────────────────────────────────────────────────

export function ImportCatalogSheet({ isOpen, onClose }: ImportCatalogSheetProps) {
  const tCommon = useTranslations('common');
  const t = useTranslations('catalogImports');
  const { data: capabilities } = useCatalogCapabilities();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const today = new Date();
  const day = today.getDate();
  const monthName = today.toLocaleDateString('en-US', { month: 'short' });
  const defaultCatalogName = `Catalog-${day}-${monthName}-${today.getFullYear()}`;

  // Steps: 0 = Supplier + Source, 1 = Confirm
  const [step, setStep] = useState(0);
  const [importName, setImportName] = useState(defaultCatalogName);
  const [sourceType, setSourceType] = useState<'FILE' | 'TEXT'>('FILE');
  const [rawText, setRawText] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<string[]>([]);
  const [errors, setErrors] = useState<{ name?: string; files?: string; text?: string; supplier?: string }>({});

  const [supplierMode, setSupplierMode] = useState<'select' | 'create'>('select');
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [contactOpen, setContactOpen] = useState(false);

  const { mutate: createImport, isPending: isImporting } = useCreateCatalogImport();

  const createSupplierForm = useForm<CreateExternalSupplierInput>({
    resolver: zodResolver(createExternalSupplierSchema),
  });

  const watchedSupplier = useWatch({ control: createSupplierForm.control });
  const setSupplierValue = createSupplierForm.setValue;

  const { mutate: createSupplier, isPending: isCreatingSupplier } = useMutation({
    mutationFn: async (data: CreateExternalSupplierInput) => {
      const response = await api.post<Supplier>('/api/external-suppliers', data);
      return response.data as Supplier;
    },
    onSuccess: (supplier) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.organizations.suppliers() });
      toast.success(t('externalSupplierCreated'));
      setSelectedSupplier(supplier);
      setSupplierMode('select');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const handleFilesSelected = useCallback((incomingFiles: FileList | File[] | null) => {
    const fileArray = Array.from(incomingFiles ?? []);
    if (fileArray.length === 0) return;

    setErrors((prev) => ({ ...prev, files: undefined }));

    const validFiles: File[] = [];
    const previews: string[] = [];
    let duplicateCount = 0;
    let sizeErrorCount = 0;

    for (const file of fileArray) {
      if (file.size > MAX_FILE_SIZE) {
        sizeErrorCount++;
        continue;
      }
      const isDuplicate = selectedFiles.some(
        (f) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified,
      );
      if (isDuplicate) {
        duplicateCount++;
        continue;
      }
      const totalAfter = selectedFiles.length + validFiles.length;
      if (totalAfter >= MAX_FILES) break;
      validFiles.push(file);
      previews.push(file.type.startsWith('image/') ? URL.createObjectURL(file) : '');
    }

    if (sizeErrorCount > 0) {
      setErrors((prev) => ({ ...prev, files: t('fileSizeError', { name: `${sizeErrorCount} file(s)` }) }));
    }
    void duplicateCount;

    if (validFiles.length > 0) {
      setImportName((prev) => {
        if (prev && prev !== defaultCatalogName) return prev;
        const first = validFiles[0];
        const base = first.name.replace(/\.[^.]+$/, '').replace(/[_-]/g, ' ');
        const label = base.charAt(0).toUpperCase() + base.slice(1).substring(0, 40);
        const d = new Date();
        return `${label}-${d.getDate()}-${d.toLocaleDateString('en-US', { month: 'short' })}-${d.getFullYear()}`;
      });
    }

    setSelectedFiles((prev) => [...prev, ...validFiles]);
    setFilePreviews((prev) => [...prev, ...previews]);
  }, [selectedFiles, t, defaultCatalogName]);

  const removeFile = useCallback((index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
    setFilePreviews((prev) => {
      const url = prev[index];
      if (url) URL.revokeObjectURL(url);
      return prev.filter((_, i) => i !== index);
    });
    setErrors((prev) => ({ ...prev, files: undefined }));
  }, []);

  const validateStep0 = () => {
    const newErrors: typeof errors = {};
    if (!selectedSupplier) newErrors.supplier = t('pleaseSelectSupplier');
    if (!importName.trim()) newErrors.name = t('catalogNameRequired');
    else if (importName.trim().length < 3) newErrors.name = t('nameMinLength');
    else if (importName.trim().length > 32) newErrors.name = t('nameMaxLength');
    if (sourceType === 'FILE' && selectedFiles.length === 0) newErrors.files = t('pleaseSelectAtLeastOneFile');
    if (sourceType === 'TEXT') {
      if (!rawText.trim()) {
        newErrors.text = t('pleaseEnterCatalogText');
      } else if (rawText.trim().length < 50) {
        newErrors.text = t('catalogTextMinLength');
      } else {
        const words = rawText.trim().match(/\b[a-zA-Z]{3,}\b/g);
        if (!words || words.length < 3) {
          newErrors.text = t('catalogTextInvalid');
        }
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => { if (step === 0 && validateStep0()) setStep(1); };
  const handleBack = () => { if (step > 0) setStep((p) => p - 1); };

  const handleSubmit = () => {
    if (!selectedSupplier) return;
    const formData = new FormData();
    formData.append('name', importName.trim());
    formData.append('sourceType', sourceType);
    formData.append('externalSupplierId', selectedSupplier.id);
    if (sourceType === 'FILE') {
      selectedFiles.forEach((file) => formData.append('file', file));
    } else {
      formData.append('rawText', rawText.trim());
    }
    createImport(formData, { onSuccess: () => { handleReset(); onClose(); } });
  };

  const handleReset = () => {
    setStep(0);
    setImportName('');
    setSourceType('FILE');
    setRawText('');
    setSelectedFiles([]);
    setSupplierMode('select');
    setSelectedSupplier(null);
    setContactOpen(false);
    setErrors({});
    filePreviews.forEach((url) => { if (url) URL.revokeObjectURL(url); });
    setFilePreviews([]);
    createSupplierForm.reset();
  };

  const handleClose = () => { handleReset(); onClose(); };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={handleClose} />
      <div className="relative ml-auto h-[100dvh] w-full max-w-[560px] sm:w-[560px] bg-card shadow-2xl flex flex-col max-w-full">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">{t('importCatalog')}</h2>
          <button type="button" onClick={handleClose} className="p-1.5 rounded-md hover:bg-muted text-muted-foreground">
            <X size={15} />
          </button>
        </div>

        {/* Step label */}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">

          {/* ── Step 0: select mode ── */}
          {step === 0 && supplierMode === 'select' && (
            <div className="space-y-5">

              {/* Supplier */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-foreground">{t('supplierLabel')}</label>
                  <button
                    type="button"
                    onClick={() => { setSupplierMode('create'); createSupplierForm.reset(); setContactOpen(false); }}
                    className="flex items-center gap-1 text-xs text-primary font-medium hover:underline"
                  >
                    <Plus size={13} /> {t('newSupplier')}
                  </button>
                </div>
                <SupplierPicker
                  selected={selectedSupplier}
                  onSelect={(s) => { setSelectedSupplier(s); setErrors((p) => ({ ...p, supplier: undefined })); }}
                  error={errors.supplier}
                  isOpen={isOpen && step === 0 && supplierMode === 'select'}
                  defaultOpen
                  t={t}
                />
                {errors.supplier && (
                  <p className="text-xs text-destructive flex items-center gap-1">
                    <AlertCircle size={12} /> {errors.supplier}
                  </p>
                )}
              </div>

              {/* Catalog name */}
              <FormInput
                label={t('catalogName')}
                placeholder={t('catalogNamePlaceholder')}
                value={importName}
                onChange={(e) => { setImportName(e.target.value); setErrors((p) => ({ ...p, name: undefined })); }}
                error={errors.name}
              />

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-foreground">
                    {sourceType === 'FILE' ? t('uploadFiles') : t('catalogText')}
                  </label>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={sourceType === 'TEXT'}
                    onClick={() => setSourceType(sourceType === 'FILE' ? 'TEXT' : 'FILE')}
                    className="flex items-center gap-2 text-xs text-muted-foreground"
                  >
                    <span>{t('file')}</span>
                    <span
                      className={`relative inline-block w-9 h-5 rounded-full transition-colors ${
                        sourceType === 'TEXT' ? 'bg-primary' : 'bg-muted-foreground/30'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                          sourceType === 'TEXT' ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </span>
                    <span>{t('text')}</span>
                  </button>
                </div>

                {sourceType === 'FILE' && (
                  <>
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => { e.preventDefault(); handleFilesSelected(e.dataTransfer.files); }}
                      className="border-2 border-dashed border-border rounded-lg p-8 text-center cursor-pointer hover:border-primary transition-colors"
                    >
                      <Upload className="mx-auto mb-3 text-muted-foreground" size={32} />
                      <p className="text-sm text-foreground font-medium mb-1">{t('dropOrClick')}</p>
                      <p className="text-xs text-muted-foreground">{t('filesSelected', { count: selectedFiles.length })}</p>
                      <p className="text-xs text-muted-foreground mt-2">{t('supportedFormats')}</p>
                      {capabilities && !capabilities.pictures && (
                        <p className="text-xs text-warning mt-2">{t('picturesUnavailable')}</p>
                      )}
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept={ACCEPTED_EXTENSIONS}
                      className="hidden"
                      onChange={(e) => handleFilesSelected(e.target.files)}
                    />
                    {errors.files && (
                      <p className="text-xs text-destructive flex items-center gap-1">
                        <AlertCircle size={12} /> {errors.files}
                      </p>
                    )}

                    {selectedFiles.length > 0 && (
                      <div className="space-y-1.5">
                        {selectedFiles.map((file, i) => {
                          const Icon = getFileIcon(file);
                          const preview = filePreviews[i];
                          return (
                            <div key={`${file.name}-${i}`} className="flex items-center gap-2.5 py-1.5">
                              <div className="w-8 h-8 shrink-0 flex items-center justify-center rounded bg-muted relative">
                                {preview ? <Image src={preview} alt={file.name} fill unoptimized className="object-cover rounded" /> : <Icon size={18} className="text-muted-foreground" />}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm text-foreground truncate">{file.name}</p>
                                <p className="text-xs text-muted-foreground">{file.type || t('unknown')} · {formatFileSize(file.size)}</p>
                              </div>
                              <button type="button" onClick={() => removeFile(i)} className="p-0.5 hover:text-foreground text-muted-foreground shrink-0">
                                <X size={13} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {sourceType === 'TEXT' && (
                  <>
                    <FormTextarea
                      value={rawText}
                      onChange={(e) => { setRawText(e.target.value); setErrors((p) => ({ ...p, text: undefined })); }}
                      placeholder={t('catalogText')}
                      rows={8}
                      error={errors.text}
                    />
                    <p className="text-xs text-muted-foreground mt-1.5">{t('textHint')}</p>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ── Step 0: create mode ── */}
          {step === 0 && supplierMode === 'create' && (
            <div className="space-y-5">
              <button
                type="button"
                onClick={() => setSupplierMode('select')}
                className="text-sm text-primary font-medium hover:underline flex items-center gap-1"
              >
                <ChevronLeft size={14} /> {t('backToSelection')}
              </button>

              <form id="create-supplier-form" onSubmit={createSupplierForm.handleSubmit((data) => createSupplier(data))} className="space-y-5">
                <FormInput label={t('name')} placeholder={t('namePlaceholder')} error={createSupplierForm.formState.errors.name?.message} {...createSupplierForm.register('name')} />
                <div className="grid grid-cols-2 gap-4">
                  <FormInput label={t('email')} type="email" placeholder={t('emailPlaceholder')} error={createSupplierForm.formState.errors.email?.message} {...createSupplierForm.register('email')} />
                  <Controller
                    name="phone"
                    control={createSupplierForm.control}
                    render={({ field }) => (
                      <PhoneInput
                        id="phone"
                        label={t('phone')}
                        value={field.value ?? ''}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        error={createSupplierForm.formState.errors.phone?.message}
                        placeholder={t('phonePlaceholder')}
                      />
                    )}
                  />
                </div>
                <FormInput label={t('address')} placeholder={t('addressPlaceholder')} error={createSupplierForm.formState.errors.address?.message} {...createSupplierForm.register('address')} />
                <GeoFields
                  country={watchedSupplier.country ?? ''}
                  state={watchedSupplier.state ?? ''}
                  city={watchedSupplier.city ?? ''}
                  municipality={watchedSupplier.municipality ?? ''}
                  onCountryChange={(c) => {
                    setSupplierValue('country', c, { shouldValidate: true });
                    setSupplierValue('state', '', { shouldValidate: true });
                    setSupplierValue('city', '', { shouldValidate: true });
                    setSupplierValue('municipality', '', { shouldValidate: true });
                  }}
                  onStateChange={(s) => {
                    setSupplierValue('state', s, { shouldValidate: true });
                    setSupplierValue('city', '', { shouldValidate: true });
                    setSupplierValue('municipality', '', { shouldValidate: true });
                  }}
                  onCityChange={(c) => {
                    setSupplierValue('city', c, { shouldValidate: true });
                  }}
                  onMunicipalityChange={(m) => {
                    setSupplierValue('municipality', m, { shouldValidate: true });
                  }}
                  countryLabel={t('country')}
                  stateLabel="State / Region"
                  cityLabel={t('city')}
                  countryError={createSupplierForm.formState.errors.country?.message}
                  stateError={createSupplierForm.formState.errors.state?.message}
                  cityError={createSupplierForm.formState.errors.city?.message}
                  municipalityError={createSupplierForm.formState.errors.municipality?.message}
                  columns={1}
                />
                <FormInput label={t('pinCode')} placeholder={t('pinCodePlaceholder')} error={createSupplierForm.formState.errors.pinCode?.message} {...createSupplierForm.register('pinCode')} />
                <FormInput label={t('taxId')} placeholder={t('taxIdPlaceholder')} error={createSupplierForm.formState.errors.taxId?.message} {...createSupplierForm.register('taxId')} />
                <FormInput label={t('website')} type="url" placeholder={t('websitePlaceholder')} error={createSupplierForm.formState.errors.website?.message} {...createSupplierForm.register('website')} />
                <div>
                  <button type="button" onClick={() => setContactOpen(!contactOpen)} className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                    <ChevronRight size={15} className={contactOpen ? 'rotate-90 transition-transform' : 'transition-transform'} />
                    {t('contactPerson')}
                  </button>
                  {contactOpen && (
                    <div className="mt-4 space-y-4">
                      <FormInput label={t('name')} placeholder={t('contactNamePlaceholder')} error={createSupplierForm.formState.errors.contactPerson?.message} {...createSupplierForm.register('contactPerson')} />
                      <div className="grid grid-cols-2 gap-4">
                        <FormInput label={t('email')} type="email" placeholder={t('contactEmailPlaceholder')} error={createSupplierForm.formState.errors.contactEmail?.message} {...createSupplierForm.register('contactEmail')} />
                        <Controller
                          name="contactPhone"
                          control={createSupplierForm.control}
                          render={({ field }) => (
                            <PhoneInput
                              id="contactPhone"
                              label={t('phone')}
                              value={field.value ?? ''}
                              onChange={field.onChange}
                              onBlur={field.onBlur}
                              error={createSupplierForm.formState.errors.contactPhone?.message}
                              placeholder={t('contactPhonePlaceholder')}
                            />
                          )}
                        />
                      </div>
                    </div>
                  )}
                </div>
                <Button variant="primary" type="submit" form="create-supplier-form" isLoading={isCreatingSupplier} fullWidth>
                  {t('createAndSelect')}
                </Button>
              </form>
            </div>
          )}

          {/* ── Step 1: confirm ── */}
          {step === 1 && (
            <div className="space-y-4">

              {/* Single card with all info — account-book style */}
              <div className="rounded-lg border border-border divide-y divide-border">
                {selectedSupplier && (
                  <div className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1 px-4 py-3">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">{t('confirmSupplier')}</span>
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-foreground">{selectedSupplier.name}</p>
                      {selectedSupplier.email && <p className="text-xs text-muted-foreground">{selectedSupplier.email}</p>}
                      {selectedSupplier.phone && <p className="text-xs text-muted-foreground">{selectedSupplier.phone}</p>}
                      {(selectedSupplier.city || selectedSupplier.country) && (
                        <p className="text-xs text-muted-foreground">
                          {[selectedSupplier.city, selectedSupplier.country].filter(Boolean).join(', ')}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1 px-4 py-3">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">{t('confirmCatalog')}</span>
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-sm font-semibold text-foreground truncate">{importName}</p>
                    <span className="shrink-0 text-xs font-medium text-foreground bg-muted px-2.5 py-1 rounded-full">
                      {sourceType === 'FILE' ? t('fileUpload') : t('textEntry')}
                    </span>
                  </div>
                </div>

                {sourceType === 'TEXT' && rawText.trim() && (
                  <div className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1 px-4 py-3">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider pt-0.5">{t('confirmCatalogText')}</span>
                    <div>
                      <p className="text-sm text-foreground whitespace-pre-wrap line-clamp-6">{rawText}</p>
                      {rawText.length > 500 && (
                        <p className="text-xs text-muted-foreground mt-1">{t('confirmCharacters', { count: rawText.length })}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Files listed without card */}
              {sourceType === 'FILE' && selectedFiles.length > 0 && (
                <div className="space-y-2">
                  {selectedFiles.map((file, i) => {
                    const Icon = getFileIcon(file);
                    const preview = filePreviews[i];
                    return (
                      <div key={`${file.name}-${i}`} className="flex items-center gap-3 py-1.5">
                        <div className="w-8 h-8 shrink-0 flex items-center justify-center rounded-md bg-muted relative">
                          {preview
                            ? <Image src={preview} alt={file.name} fill unoptimized className="object-cover rounded-md" />
                            : <Icon size={16} className="text-muted-foreground" />
                          }
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-foreground truncate">{file.name}</p>
                          <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border shrink-0">
          <div className="flex items-center justify-between">
            <div>
              {step > 0
                ? <Button variant="outline" onClick={handleBack} leftIcon={<ChevronLeft size={15} />}>{tCommon('back')}</Button>
                : <Button variant="outline" onClick={handleClose}>{tCommon('cancel')}</Button>
              }
            </div>
            <div>
              {step === 0 && supplierMode === 'select' && (
                <Button variant="primary" onClick={handleNext} rightIcon={<ChevronRight size={15} />}>{tCommon('next')}</Button>
              )}
              {step === 1 && (
                <Button variant="primary" onClick={handleSubmit} isLoading={isImporting}>
                  {isImporting ? t('importing') : t('importCatalog')}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
