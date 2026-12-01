'use client';

import { useState } from 'react';
import { usePathname } from '@/i18n/routing';
import { Menu } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/lib/auth';
import { useRouteSearch } from '@/hooks/useRouteSearch';
import { NotificationDropdown } from './NotificationDropdown';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { NavbarSearch, MobileSearchBar } from './NavbarSearch';

interface TopNavProps {
  unreadCount?: number;
  onMenuClick?: () => void;
}

// Detail pages carry a long alphanumeric id (cuid) as a segment — never show
// the raw id in the breadcrumb.
const ID_SEGMENT = /^[a-zA-Z0-9]{20,}$/;

function humanize(segment: string): string {
  return segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, ' ');
}

export function TopNav({ onMenuClick }: TopNavProps) {
  const pathname = usePathname();
  const t = useTranslations();
  const { user } = useAuth();
  const { search, setSearch } = useRouteSearch();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const segments = pathname.split('/').filter(Boolean).filter((s) => s !== 'app' && s !== 'admin');
  const tCrumb = useTranslations('breadcrumbs');
  /** Translated label for a pathname segment (falls back to the segment itself). */
  const segmentToLabel = (segment: string): string => {
    if (ID_SEGMENT.test(segment)) return tCrumb('details');
    return tCrumb.has(segment as never) ? tCrumb(segment as never) : humanize(segment);
  };
  const pageTitle = segmentToLabel(segments.length > 0 ? segments[segments.length - 1] : 'dashboard');
  const parentSegment = segments.length > 1 ? segmentToLabel(segments[0]) : null;

  return (
    <>
      <header className="flex items-center justify-between px-5 flex-shrink-0 h-[60px] bg-transparent gap-4">
        {/* Left: mobile hamburger + breadcrumb */}
        <div className="flex items-center gap-3">
          <button
            onClick={onMenuClick}
            className="lg:hidden p-1.5 -ml-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            aria-label={t('common.openMenu')}
          >
            <Menu size={20} />
          </button>

          {/* Breadcrumb — desktop */}
          <div className="hidden lg:flex items-center gap-1.5">
            {parentSegment && (
              <>
                <span className="text-sm text-muted-foreground font-normal">{parentSegment}</span>
                <svg className="w-3 h-3 text-muted-foreground opacity-40" fill="none" viewBox="0 0 6 10">
                  <path d="M1 1l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </>
            )}
            <span className="text-sm font-semibold text-foreground">{pageTitle}</span>
          </div>
        </div>

        {/* Right: search + language + notifications + greeting */}
        <div className="flex items-center gap-3 ml-auto">
          <NavbarSearch
            search={search}
            onSearchChange={setSearch}
            onMobileOpen={() => setMobileSearchOpen(true)}
          />

          <LanguageSwitcher />

          <NotificationDropdown />

          {user && (
            <div className="hidden sm:flex items-center pl-2 border-l border-border">
              <span className="text-sm text-muted-foreground font-normal">
                {t('common.welcome')},{' '}
                <span className="font-semibold text-foreground">
                  {user.firstName ?? user.name?.split(' ')[0] ?? t('common.user')}
                </span>
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Mobile search bar — in flow below the navbar, never overlapping content */}
      {mobileSearchOpen && (
        <MobileSearchBar
          search={search}
          onSearchChange={setSearch}
          onClose={() => setMobileSearchOpen(false)}
        />
      )}
    </>
  );
}
