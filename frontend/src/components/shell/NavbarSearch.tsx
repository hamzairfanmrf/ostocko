'use client';

import { useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/routing';
import { FormInput } from '@/components/shared/FormInput';

/**
 * List routes (pathname without locale) that consume the `?search=` query
 * param and therefore get the navbar search bar. Detail pages keep their
 * inline sub-list searches, so they are intentionally excluded.
 */
export const SEARCHABLE_PATHS = new Set<string>([
  '/app/procurement',
  '/app/procurement/urgent',
  '/app/suppliers',
  '/app/purchase-orders',
  '/app/quotations',
  '/app/catalog-imports',
  '/app/supplier-products',
  '/app/supplier-catalogs',
  '/app/notifications',
  '/app/organization/users',
  '/app/organization/invitations',
  '/app/organization/organization-invites',
  '/admin/users',
  '/admin/platform-users',
  '/admin/organizations',
  '/admin/subscriptions',
  '/admin/billing/plans',
  '/admin/billing/providers',
  '/admin/verification',
]);

interface NavbarSearchProps {
  search: string;
  onSearchChange: (value: string) => void;
  onMobileOpen: () => void;
}

/** Desktop inline input + mobile toggle button rendered inside the top navbar. */
export function NavbarSearch({ search, onSearchChange, onMobileOpen }: NavbarSearchProps) {
  const t = useTranslations('common');
  const pathname = usePathname();

  const isSearchable = SEARCHABLE_PATHS.has(pathname);

  if (!isSearchable) return null;

  return (
    <>
      {/* Desktop: inline input, right-aligned */}
      <div className="hidden md:block w-64 xl:w-72">
        <div className="relative w-full">
          <FormInput
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t('searchPlaceholder')}
            leftIcon={<Search size={16} />}
            className="!py-2"
          />
        </div>
      </div>

      {/* Mobile: toggle button */}
      <button
        type="button"
        className="md:hidden p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
        onClick={onMobileOpen}
        aria-label={t('search')}
      >
        <Search size={20} />
      </button>
    </>
  );
}

interface MobileSearchBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  onClose: () => void;
}

/** Mobile expanded ghost search bar — renders in flow just below the navbar. */
export function MobileSearchBar({ search, onSearchChange, onClose }: MobileSearchBarProps) {
  const t = useTranslations('common');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div className="md:hidden flex items-center gap-1 bg-card border-t border-border">
      <div className="relative flex-1">
        <FormInput
          ref={inputRef}
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t('searchPlaceholder')}
          leftIcon={<Search size={16} />}
          variant="subtle"
          className="!py-3 bg-transparent border-transparent shadow-none"
        />
      </div>
      <button
        type="button"
        onClick={onClose}
        className="flex items-center justify-center p-2.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
        aria-label={t('close')}
      >
        <X size={20} />
      </button>
    </div>
  );
}
