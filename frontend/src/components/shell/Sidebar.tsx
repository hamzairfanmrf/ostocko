'use client';

import React from 'react';
import { usePathname } from '@/i18n/routing';
import { useAuth } from '@/lib/auth';
import { useTranslations } from 'next-intl';
import { useProfileGuard } from '@/hooks/useProfileGuard';
import { usePublicBranding } from '@/hooks/usePublicBranding';
import { pharmacyNav, supplierNav, canAccess } from '@/config/appNav';
import type { NavSection } from '@/config/appNav';
import { SidebarNavItem } from './SidebarNavItem';
import { SidebarFooter } from './SidebarFooter';
import { useSidebarState } from '@/hooks/useSidebarState';
import { PlatformLogo } from '@/components/shared/PlatformLogo';

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  variant?: 'app' | 'admin';
  sections?: NavSection[];
  title?: string;
}

export function Sidebar({ collapsed: propCollapsed, onToggle, mobileOpen = false, onMobileClose, variant = 'app', sections: customSections, title }: SidebarProps) {
  const pathname = usePathname();
  const { user, can } = useAuth();
  const { data: branding } = usePublicBranding();
  const brandingName = branding?.platformName ?? title ?? 'Platform';
  const t = useTranslations() as unknown as (k: string) => string;
  const { profileComplete, isLoading: isProfileLoading } = useProfileGuard();

  const baseSections = customSections || (user?.organization?.type === 'SUPPLIER' ? supplierNav : pharmacyNav);
  const { expandedItems, isMobile, toggleExpand } = useSidebarState(baseSections);
  const collapsed = propCollapsed && !isMobile;

  if (!user) return null;

  return (
    <aside className={`flex flex-col h-full transition-all duration-slow ease-in-out bg-sidebar fixed inset-y-0 left-0 z-50 w-[260px] ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:relative lg:translate-x-0 lg:z-auto ${collapsed ? 'lg:w-[72px]' : 'lg:w-[260px]'} lg:shrink-0`}>
      <div className={`flex items-center px-3 h-[64px] flex-shrink-0 overflow-hidden ${collapsed ? 'justify-center' : 'justify-start'}`}>
        {collapsed ? (
          <PlatformLogo
            platformName={brandingName}
            theme="dark"
            alwaysDarkFallback
            display="icon"
            variant="transparent"
            size={32}
            iconSize={17}
            showText={false}
            href={null}
            className="w-8 h-8 overflow-hidden flex items-center justify-center shrink-0 bg-transparent border-0"
          />
        ) : (
          <PlatformLogo
            platformName={brandingName}
            theme="dark"
            alwaysDarkFallback
            display="full"
            variant="transparent"
            size={36}
            iconSize={17}
            showText={false}
            href={null}
            className="w-full justify-center"
          />
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3">
        {baseSections.map((section, sectionIndex) => {
          const visibleItems = variant === 'admin' ? section.items : section.items.filter((item) => canAccess(item, can));
          if (visibleItems.length === 0) return null;
          return (
            <div key={section.labelKey} className={sectionIndex > 0 && !collapsed ? 'mt-5' : ''}>
              {!collapsed && <p className="px-2 mb-1.5 uppercase text-[10.5px] font-semibold text-sidebar-muted tracking-[0.10em]">{t(section.labelKey)}</p>}
              <ul className="space-y-0.5">
                {visibleItems.map((item) => (
                  <SidebarNavItem
                    key={item.labelKey}
                    item={item}
                    collapsed={collapsed}
                    isMobile={isMobile}
                    onMobileClose={onMobileClose}
                    variant={variant}
                    can={can}
                    pathname={pathname}
                    expandedItems={expandedItems}
                    toggleExpand={toggleExpand}
                    isProfileLoading={isProfileLoading}
                    isProfileComplete={profileComplete}
                  />
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <SidebarFooter collapsed={collapsed} onToggle={onToggle} isMobile={isMobile} onMobileClose={onMobileClose} />
    </aside>
  );
}

export type { NavItem, NavSection } from '@/config/appNav';
