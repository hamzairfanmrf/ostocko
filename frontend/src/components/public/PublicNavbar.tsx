'use client';

import { Link } from '@/i18n/routing';
import { useTranslations } from 'next-intl';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { ROUTES } from '@/constants/routes';
import { PlatformLogo } from '@/components/shared/PlatformLogo';

export function PublicNavbar() {
  const t = useTranslations('public');

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60">
      <div className="container mx-auto flex h-16 items-center justify-between px-6">
        {/* Logo */}
        <PlatformLogo href="/billing/pricing" variant="primary" size={32} iconSize={16} textClassName="text-base font-semibold text-foreground" />

        {/* Navigation Links */}
        <nav className="hidden md:flex items-center gap-1">
          <Link
            href="/billing/pricing"
            className="px-4 py-2 text-sm font-medium text-foreground hover:text-primary transition-colors rounded-lg"
          >
            {t('navHome')}
          </Link>
          <Link
            href="#"
            className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors rounded-lg cursor-not-allowed opacity-60"
          >
            {t('navFeatures')}
          </Link>
          <Link
            href="/billing/pricing"
            className="px-4 py-2 text-sm font-medium text-foreground hover:text-primary transition-colors rounded-lg"
          >
            {t('navPricing')}
          </Link>
          <Link
            href="#"
            className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors rounded-lg cursor-not-allowed opacity-60"
          >
            {t('navAbout')}
          </Link>
        </nav>

        {/* Right Side Actions */}
        <div className="flex items-center gap-2">
          <Link
            href={ROUTES.DASHBOARD}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors rounded-btn"
          >
            {t('navDashboard')}
          </Link>
          <div className="w-px h-5 bg-border mx-1" />
          <ThemeToggle />
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}
