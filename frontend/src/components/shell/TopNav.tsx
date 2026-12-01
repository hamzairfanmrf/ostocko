'use client';

import { useState } from 'react';
import { usePathname } from '@/i18n/routing';
import { Menu } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/lib/auth';
import { useRouteSearch } from '@/hooks/useRouteSearch';
import { NotificationDropdown } from './NotificationDropdown';
import { NavbarSearch, MobileSearchBar } from './NavbarSearch';

interface TopNavProps {
  unreadCount?: number;
  onMenuClick?: () => void;
}

/** Maps a pathname segment to a display label */
function segmentToLabel(segment: string): string {
  const map: Record<string, string> = {
    dashboard: 'Dashboard',
    procurement: 'Procurement',
    quotations: 'Quotations',
    'purchase-orders': 'Purchase Orders',
    suppliers: 'Suppliers',
    'catalog-imports': 'Catalog Imports',
    organization: 'Organization',
    users: 'Users',
    invitations: 'Invitations',
    billing: 'Billing',
    profile: 'Profile',
    notifications: 'Notifications',
    admin: 'Admin',
    settings: 'Settings',
  };
  if (map[segment]) return map[segment];
  // Detail pages carry a long alphanumeric id (cuid) as the last segment —
  // never show the raw id in the breadcrumb.
  if (/^[a-zA-Z0-9]{20,}$/.test(segment)) return 'Details';
  return segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, ' ');
}

export function TopNav({ onMenuClick }: TopNavProps) {
  const pathname = usePathname();
  const t = useTranslations();
  const { user } = useAuth();
  const { search, setSearch } = useRouteSearch();
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const segments = pathname.split('/').filter(Boolean).filter((s) => s !== 'app' && s !== 'admin');
  const pageTitle = segments.length > 0 ? segmentToLabel(segments[segments.length - 1]) : 'Dashboard';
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

        {/* Right: search + notifications + greeting */}
        <div className="flex items-center gap-3 ml-auto">
          <NavbarSearch
            search={search}
            onSearchChange={setSearch}
            onMobileOpen={() => setMobileSearchOpen(true)}
          />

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
