'use client';

import { createPortal } from 'react-dom';
import { Link, usePathname, useRouter } from '@/i18n/routing';
import { ChevronLeft, ChevronRight, LogOut, Sun, Moon } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { useTheme } from 'next-themes';
import { useSyncExternalStore, useTransition, useState, useRef, useEffect } from 'react';
import { UserAvatar } from '@/components/shared/UserAvatar';
import { CurrencySelector } from '@/components/shared/CurrencySelector';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/lib/auth';
import React from 'react';

const languages = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
];

export function SidebarFooter({
  collapsed,
  onToggle,
  isMobile,
  onMobileClose,
}: {
  collapsed: boolean;
  onToggle: () => void;
  isMobile: boolean;
  onMobileClose?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const t = useTranslations() as unknown as (k: string) => string;
  const tRoles = useTranslations('roles');
  const locale = useLocale();
  const { theme, setTheme } = useTheme();
  const themeReady = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const profileRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [popoverAnchor, setPopoverAnchor] = useState<{ left: number; bottom: number } | null>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      const insideProfile = profileRef.current?.contains(target);
      const insidePopover = popoverRef.current?.contains(target);
      if (!insideProfile && !insidePopover) {
        const inPortal = target instanceof Element && !!target.closest('[data-radix-popover-content], [data-radix-popper-content-wrapper], [data-radix-select-content]');
        if (!inPortal) setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!user) return null;

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    const isAdminPath = pathname.includes('/admin');
    router.push(isAdminPath ? ROUTES.ADMIN_LOGIN : ROUTES.PORTAL_LOGIN);
  };

  const handleLanguageChange = (newLocale: string) => {
    startTransition(() => {
      router.replace(pathname, { locale: newLocale });
      setProfileOpen(false);
    });
  };

  return (
    <div className="border-t flex-shrink-0 border-sidebar-border p-2.5 space-y-1">
      {collapsed ? (
        <div className="flex justify-center">
          <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="w-8 h-8 flex items-center justify-center rounded-full text-sidebar-muted hover:text-sidebar-foreground hover:bg-sidebar-hover-bg transition-colors" aria-label="Toggle theme">
            {themeReady && theme === 'dark' ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between px-1.5 py-0.5">
          <span className="text-[13px] font-medium text-sidebar-muted">{themeReady && theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
          <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="w-7 h-7 flex items-center justify-center rounded-full text-sidebar-muted hover:text-sidebar-foreground hover:bg-sidebar-hover-bg transition-colors" aria-label="Toggle theme">
            {themeReady && theme === 'dark' ? <Sun size={15} strokeWidth={1.75} /> : <Moon size={15} strokeWidth={1.75} />}
          </button>
        </div>
      )}

      {collapsed ? (
        <div className="flex justify-center">
          <button onClick={handleLogout} className="w-8 h-8 flex items-center justify-center rounded-full text-sidebar-muted hover:text-destructive hover:bg-destructive/10 transition-colors" title={t('common.logout')}>
            <LogOut size={16} strokeWidth={1.75} />
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between px-1.5 py-0.5">
          <span className="text-[13px] font-medium text-sidebar-muted">{t('common.logout')}</span>
          <button onClick={handleLogout} className="w-7 h-7 flex items-center justify-center rounded-full text-sidebar-muted hover:text-destructive hover:bg-destructive/10 transition-colors" aria-label={t('common.logout')}>
            <LogOut size={15} strokeWidth={1.75} />
          </button>
        </div>
      )}

      {collapsed && (
        <div className="flex justify-center">
          <button onClick={onToggle} className="hidden lg:flex w-8 h-8 rounded-full items-center justify-center text-sidebar-muted hover:text-sidebar-foreground hover:bg-sidebar-hover-bg transition-colors" aria-label={t('common.expand')}>
            <ChevronRight size={15} />
          </button>
        </div>
      )}

      <div className="flex items-center gap-1" ref={profileRef}>
        <button
          onClick={() => {
            const next = !profileOpen;
            setProfileOpen(next);
            if (next) {
              const rect = profileRef.current?.getBoundingClientRect();
              if (rect) setPopoverAnchor({ left: rect.left, bottom: window.innerHeight - rect.top + 8 });
            }
          }}
          className={`flex-1 flex items-center rounded-lg p-1.5 gap-2.5 transition-colors duration-fast hover:bg-sidebar-hover-bg ${collapsed ? 'justify-center' : ''}`}
          title={collapsed ? (user.name ?? 'Profile') : undefined}
        >
          <div className="w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center bg-primary text-white text-xs font-bold leading-none overflow-hidden">
            <UserAvatar src={user.avatarUrl} alt={user.name ?? 'Avatar'} className="w-full h-full object-cover" />
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0 text-left">
              <p className="text-[13px] font-semibold text-sidebar-foreground truncate leading-tight">{user.name ?? t('common.user')}</p>
              <p className="text-[11px] text-sidebar-muted truncate leading-tight">{user.role?.name ? tRoles(user.role.name) : user.email}</p>
            </div>
          )}
        </button>

        {!collapsed && (
          <button
            onClick={() => (isMobile && onMobileClose ? onMobileClose() : onToggle())}
            className="hidden lg:flex w-7 h-7 rounded-full flex-shrink-0 items-center justify-center text-sidebar-muted hover:text-sidebar-foreground hover:bg-sidebar-hover-bg transition-colors"
            aria-label={t('common.collapse')}
          >
            <ChevronLeft size={15} />
          </button>
        )}

        {profileOpen && popoverAnchor && createPortal(
          <div ref={popoverRef} style={{ left: popoverAnchor.left, bottom: popoverAnchor.bottom }} className="fixed w-[22rem] rounded-card bg-popover border border-border shadow-xl z-[999]">
            <Link href={pathname.includes('/admin') ? ROUTES.ADMIN_PROFILE : ROUTES.PROFILE} onClick={() => setProfileOpen(false)} className="flex items-center gap-3 px-4 py-4 border-b border-border bg-muted/40 transition-colors hover:bg-muted/70">
              <div className="w-11 h-11 rounded-full flex-shrink-0 flex items-center justify-center bg-primary text-white text-sm font-bold overflow-hidden">
                <UserAvatar src={user.avatarUrl} alt={user.name ?? 'Avatar'} className="w-full h-full object-cover" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground truncate">{user.name}</p>
                <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                {user.role && <span className="inline-flex items-center mt-1 px-1.5 py-0.5 rounded-sm bg-primary-subtle text-primary text-[10px] font-semibold tracking-wide uppercase">{tRoles(user.role.name)}</span>}
              </div>
              <ChevronRight size={15} className="text-muted-foreground flex-shrink-0" />
            </Link>
            <div className="flex items-center justify-between gap-3 p-2.5">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{t('language.language')}</span>
              <Select value={locale} onValueChange={handleLanguageChange} disabled={isPending}>
                <SelectTrigger size="sm" className="w-auto min-w-[7.5rem]"><SelectValue placeholder={t('language.language')} /></SelectTrigger>
                <SelectContent align="end" className="z-[1000]">{languages.map((lang) => (<SelectItem key={lang.code} value={lang.code}>{lang.label}</SelectItem>))}</SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border p-2.5">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Currency</span>
              <div className="w-48 shrink-0"><CurrencySelector size="sm" /></div>
            </div>
          </div>,
          document.body,
        )}
      </div>
    </div>
  );
}
