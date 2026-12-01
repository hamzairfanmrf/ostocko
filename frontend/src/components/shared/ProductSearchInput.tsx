'use client';

import { useState, useEffect, useRef } from 'react';
import { Check, Search, X } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { useProductSearch } from '@/hooks/useProductSearch';
import { useDebounce } from '@/hooks/useDebounce';
import { cn } from '@/lib/utils';

interface ProductSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelect?: (hit: import('@/hooks/useProductSearch').ProductSearchHit) => void;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
  embedded?: boolean;
}

export function ProductSearchInput({ value, onChange, onSelect, placeholder = 'e.g. Amoxicillin 500mg', disabled = false, error, embedded = false }: ProductSearchInputProps) {
  const [open, setOpen] = useState(false);
  const [internal, setInternal] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setInternal(value); }, [value]);

  const debounced = useDebounce(internal, 200);
  const { data: hits = [], isLoading } = useProductSearch(debounced, open);

  const showDropdown = open && internal.trim().length >= 1;

  if (embedded) {
    return (
      <Popover.Root open={showDropdown} onOpenChange={setOpen}>
        <div className="relative flex-1 min-w-0">
          <Popover.Anchor asChild>
            <input
              ref={inputRef}
              value={internal}
              onChange={(e) => {
                const v = e.target.value;
                setInternal(v);
                onChange(v);
                if (v.trim().length >= 1) setOpen(true);
                else setOpen(false);
              }}
              onFocus={() => { if (internal.trim().length >= 1) setOpen(true); }}
              placeholder={placeholder}
              disabled={disabled}
              className="w-full min-w-0 bg-transparent px-4 h-11 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-60"
              autoComplete="off"
            />
          </Popover.Anchor>
          <Popover.Portal>
            <Popover.Content
              align="start"
              sideOffset={4}
              onOpenAutoFocus={(e) => e.preventDefault()}
              className="z-[100] w-[var(--radix-popover-trigger-width)] rounded-card border border-border bg-popover text-popover-foreground shadow-lg overflow-hidden"
            >
              <div className="max-h-72 overflow-y-auto">
                {isLoading ? (
                  <div className="p-3 space-y-2">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="h-12 bg-muted animate-pulse rounded" />
                    ))}
                  </div>
                ) : hits.length === 0 ? (
                  <div className="p-4 text-center">
                    <p className="text-sm text-muted-foreground">No supplier lists this product</p>
                  </div>
                ) : (
                  <div className="py-1">
                    {hits.map((hit) => {
                      const isSelected = internal === hit.productName;
                      return (
                        <button
                          key={`${hit.type}-${hit.id}`}
                          type="button"
                          onClick={() => {
                            setInternal(hit.productName);
                            onChange(hit.productName);
                            onSelect?.(hit);
                            setOpen(false);
                          }}
                          className={cn('flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-accent transition-colors', isSelected && 'bg-accent')}
                        >
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">{hit.productName}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {hit.manufacturer ? `${hit.manufacturer} · ` : ''}{hit.type === 'PLATFORM' ? hit.organizationName : hit.externalSupplierName}
                              {hit.type === 'EXTERNAL' && hit.catalogName ? ` · ${hit.catalogName}` : ''}
                            </p>
                          </div>
                          {isSelected ? <Check size={16} className="text-primary shrink-0" /> : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </Popover.Content>
          </Popover.Portal>
        </div>
      </Popover.Root>
    );
  }

  return (
    <Popover.Root open={showDropdown} onOpenChange={setOpen}>
      <div className="relative flex-1">
        <Popover.Anchor asChild>
          <div className={cn('flex items-stretch rounded-input border bg-card overflow-hidden transition-all', error ? 'border-destructive focus-within:ring-2 focus-within:ring-destructive' : 'border-border focus-within:ring-2 focus-within:ring-ring', disabled && 'opacity-60 bg-muted')}>
            <Search size={14} className="ml-3 self-center text-muted-foreground shrink-0" />
            <input
              ref={inputRef}
              value={internal}
              onChange={(e) => {
                const v = e.target.value;
                setInternal(v);
                onChange(v);
                if (v.trim().length >= 1) setOpen(true);
                else setOpen(false);
              }}
              onFocus={() => { if (internal.trim().length >= 1) setOpen(true); }}
              placeholder={placeholder}
              disabled={disabled}
              className="w-full min-w-0 bg-transparent px-3 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              autoComplete="off"
            />
            {internal && !disabled && (
              <button type="button" onClick={() => { setInternal(''); onChange(''); setOpen(false); }} className="mr-2 self-center p-1 rounded hover:bg-muted text-muted-foreground">
                <X size={14} />
              </button>
            )}
          </div>
        </Popover.Anchor>

        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={4}
            onOpenAutoFocus={(e) => e.preventDefault()}
            className="z-[100] w-[var(--radix-popover-trigger-width)] rounded-card border border-border bg-popover text-popover-foreground shadow-lg overflow-hidden"
          >
            <div className="max-h-72 overflow-y-auto">
              {isLoading ? (
                <div className="p-3 space-y-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="h-12 bg-muted animate-pulse rounded" />
                  ))}
                </div>
              ) : hits.length === 0 ? (
                <div className="p-4 text-center">
                  <p className="text-sm text-muted-foreground">No supplier lists this product</p>
                </div>
              ) : (
                <div className="py-1">
                  {hits.map((hit) => {
                    const isSelected = internal === hit.productName;
                    return (
                      <button
                        key={`${hit.type}-${hit.id}`}
                        type="button"
                        onClick={() => {
                          setInternal(hit.productName);
                          onChange(hit.productName);
                          onSelect?.(hit);
                          setOpen(false);
                        }}
                        className={cn('flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-accent transition-colors', isSelected && 'bg-accent')}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{hit.productName}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {hit.manufacturer ? `${hit.manufacturer} · ` : ''}{hit.type === 'PLATFORM' ? hit.organizationName : hit.externalSupplierName}
                            {hit.type === 'EXTERNAL' && hit.catalogName ? ` · ${hit.catalogName}` : ''}
                          </p>
                        </div>
                        {isSelected ? <Check size={16} className="text-primary shrink-0" /> : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </div>
    </Popover.Root>
  );
}
