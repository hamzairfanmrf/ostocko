'use client';

import React from 'react';
import { Link } from '@/i18n/routing';
import { ChevronDown, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { NavItem } from '@/config/appNav';
import { canAccess } from '@/config/appNav';

interface SidebarNavItemProps {
  item: NavItem;
  collapsed: boolean;
  isMobile: boolean;
  onMobileClose?: () => void;
  variant: 'app' | 'admin';
  can: (perm: string) => boolean;
  pathname: string;
  expandedItems: Set<string>;
  toggleExpand: (key: string) => void;
  isProfileLoading: boolean;
  isProfileComplete: boolean;
}

export function SidebarNavItem({
  item,
  collapsed,
  isMobile,
  onMobileClose,
  variant,
  can,
  pathname,
  expandedItems,
  toggleExpand,
  isProfileLoading,
  isProfileComplete,
}: SidebarNavItemProps) {
  const t = useTranslations() as unknown as (key: string) => string;
  const isActive = (it: NavItem) => {
    if (!it.href) return false;
    if (it.exactMatch) return pathname === it.href;
    return pathname === it.href || pathname.startsWith(it.href + '/');
  };
  const isChildActive = (it: NavItem) =>
    !!it.children?.some((c) => c.href && (c.exactMatch ? pathname === c.href : pathname === c.href || pathname.startsWith(c.href + '/')));

  const hasChildren = !!item.children?.length;
  const active = isActive(item);
  const expanded = expandedItems.has(item.labelKey);
  const childIsActive = isChildActive(item);
  const label = t(item.labelKey);
  const highlighted = active || childIsActive;
  const isLocked = variant === 'app' && !!item.requiresProfile && !isProfileLoading && !isProfileComplete;

  if (hasChildren && item.children) {
    const visibleChildren = variant === 'admin' ? item.children : item.children.filter((c) => canAccess(c, can));
    if (visibleChildren.length === 0) return null;
    const ParentElement = (item.href ? Link : 'button') as React.ElementType;
    const parentProps: Record<string, unknown> = item.href
      ? { href: item.href, onClick: () => isMobile && onMobileClose?.() }
      : { onClick: () => toggleExpand(item.labelKey) };

    return (
      <li key={item.labelKey} className="relative group/parent">
        <ParentElement
          {...parentProps}
          className={`group/link flex items-center w-full rounded-xl px-1.5 py-0.5 transition-colors duration-fast ${collapsed ? 'justify-center' : 'gap-2.5'}`}
          title={collapsed ? label : undefined}
        >
          <span className={`grid place-items-center w-8 h-8 rounded-lg transition-colors duration-fast ${highlighted ? 'bg-sidebar-active-bg text-sidebar-active-text' : 'text-sidebar-muted group-hover/link:text-sidebar-foreground group-hover/link:bg-sidebar-hover-bg'}`}>
            <item.icon size={17} strokeWidth={1.75} className="shrink-0 transition-transform duration-300 ease-out group-hover/link:scale-110" />
          </span>
          {!collapsed && (
            <>
              <span className={`flex-1 text-left truncate text-[13.5px] font-semibold transition-colors duration-fast ${highlighted ? 'text-sidebar-active-text' : 'text-sidebar-foreground group-hover/link:text-sidebar-foreground'}`}>{label}</span>
              <button
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleExpand(item.labelKey); }}
                className={`flex items-center justify-center w-6 h-6 rounded-md transition-colors duration-fast ${highlighted ? 'text-sidebar-active-text' : 'text-sidebar-muted hover:text-sidebar-foreground'}`}
                aria-label={expanded ? 'Collapse' : 'Expand'}
                type="button"
              >
                <ChevronDown size={13} className={`shrink-0 transition-transform duration-200 ${expanded ? 'rotate-0' : '-rotate-90'}`} />
              </button>
            </>
          )}
        </ParentElement>

        {expanded && !collapsed && (
          <ul className="mt-0.5 space-y-0.5 ml-4 pl-3 border-l border-sidebar-border">
            {visibleChildren.map((child) => {
              const childActive = child.href && (child.exactMatch ? pathname === child.href : pathname === child.href || pathname.startsWith(child.href + '/'));
              const childLabel = t(child.labelKey);
              const isChildLocked = variant === 'app' && !!child.requiresProfile && !isProfileLoading && !isProfileComplete;
              return (
                <li key={child.href ?? child.labelKey}>
                  {isChildLocked ? (
                    <span aria-disabled="true" className="flex items-center gap-2 rounded-lg px-2 py-1 ml-1 cursor-not-allowed select-none opacity-50">
                      <child.icon size={14} strokeWidth={1.75} className="shrink-0 text-sidebar-muted opacity-40" />
                      <span className="truncate text-[13px] font-medium text-sidebar-muted">{childLabel}</span>
                      <Lock size={10} className="ml-auto text-sidebar-muted shrink-0" />
                    </span>
                  ) : (
                    <Link href={child.href ?? '#'} onClick={() => isMobile && onMobileClose?.()} className={`group/child flex items-center gap-2 rounded-lg px-2 py-1 ml-1 transition-colors duration-fast ${childActive ? 'bg-sidebar-active-bg' : 'hover:bg-sidebar-hover-bg'}`}>
                      <child.icon size={14} strokeWidth={1.75} className={`shrink-0 ${childActive ? 'text-sidebar-active-text' : 'text-sidebar-muted group-hover/child:text-sidebar-foreground'}`} />
                      <span className={`truncate text-[13px] transition-colors duration-fast ${childActive ? 'font-semibold text-sidebar-active-text' : 'font-medium text-sidebar-muted group-hover/child:text-sidebar-foreground'}`}>{childLabel}</span>
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {collapsed && (
          <div className="hidden lg:group-hover/parent:block absolute left-full top-0 ml-2 w-56 rounded-card border border-border bg-popover shadow-lg z-50">
            <div className="px-4 py-3 border-b border-border"><div className={`text-sm font-semibold ${highlighted ? 'text-primary' : 'text-foreground'}`}>{label}</div></div>
            <div className="p-2 space-y-1">
              {visibleChildren.map((child) => {
                const childActive = child.href && (child.exactMatch ? pathname === child.href : pathname === child.href || pathname.startsWith(child.href + '/'));
                const childLabel = t(child.labelKey);
                const isChildLocked = variant === 'app' && !!child.requiresProfile && !isProfileLoading && !isProfileComplete;
                return isChildLocked ? (
                  <span key={child.href ?? child.labelKey} aria-disabled="true" className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium cursor-not-allowed select-none opacity-50"><child.icon size={15} strokeWidth={1.75} className="text-muted-foreground opacity-40" />{childLabel}<Lock size={12} className="ml-auto text-muted-foreground shrink-0" /></span>
                ) : (
                  <Link key={child.href ?? child.labelKey} href={child.href ?? '#'} className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${childActive ? 'bg-primary-subtle text-primary' : 'text-foreground hover:bg-accent'}`}><child.icon size={15} strokeWidth={1.75} className={childActive ? 'text-primary' : 'text-muted-foreground'} />{childLabel}</Link>
                );
              })}
            </div>
          </div>
        )}
      </li>
    );
  }

  return (
    <li key={item.href}>
      {isLocked ? (
        <span aria-disabled="true" title={collapsed ? `${label} — complete profile to unlock` : undefined} className={`group/single flex items-center w-full rounded-xl px-1.5 py-0.5 transition-colors duration-fast cursor-not-allowed select-none ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
          <span className="grid place-items-center w-8 h-8 rounded-lg text-sidebar-muted/60 relative">
            <item.icon size={17} strokeWidth={1.75} className="shrink-0 opacity-40" />
            <Lock size={9} className="absolute bottom-0.5 right-0.5 text-sidebar-muted" />
          </span>
          {!collapsed && <span className="truncate text-[13.5px] font-semibold text-sidebar-muted opacity-50">{label}</span>}
        </span>
      ) : (
        <Link href={item.href ?? '#'} onClick={() => isMobile && onMobileClose?.()} title={collapsed ? label : undefined} className={`group/single flex items-center w-full rounded-xl px-1.5 py-0.5 transition-colors duration-fast ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
          <span className={`grid place-items-center w-8 h-8 rounded-lg transition-colors duration-fast ${active ? 'bg-sidebar-active-bg text-sidebar-active-text' : 'text-sidebar-muted group-hover/single:text-sidebar-foreground group-hover/single:bg-sidebar-hover-bg'}`}>
            <item.icon size={17} strokeWidth={1.75} className="shrink-0 transition-transform duration-300 ease-out group-hover/single:scale-110" />
          </span>
          {!collapsed && <span className={`truncate text-[13.5px] font-semibold transition-colors duration-fast ${active ? 'text-sidebar-active-text' : 'text-sidebar-foreground group-hover/single:text-sidebar-foreground'}`}>{label}</span>}
        </Link>
      )}
    </li>
  );
}
