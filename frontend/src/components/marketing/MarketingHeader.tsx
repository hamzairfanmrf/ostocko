'use client';

import { useState, useRef, useEffect } from 'react';
import { Link } from '@/i18n/routing';
import { ChevronDown, Menu, X, Package, ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/shared/Button';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { useAuth } from '@/lib/auth';
import { useTopProducts } from '@/hooks/usePublicProducts';
import { ROUTES } from '@/constants/routes';
import { PlatformLogo } from '@/components/shared/PlatformLogo';

export function MarketingHeader() {
  const t = useTranslations('marketing.header');
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/50 bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-[68px] max-w-[1280px] items-center justify-between px-6 lg:px-8">
        {/* Logo */}
        <PlatformLogo href="/" variant="primary" size={32} iconSize={16} textClassName="text-[15px] font-bold tracking-tight text-foreground" />

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1">
          <Link href="/for-pharmacy" className="px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
            {t('pharmacy')}
          </Link>
          <Link href="/for-suppliers" className="px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
            {t('suppliers')}
          </Link>
          <ProductsDropdown label={t('products')} />
          <Link href="/pricing" className="px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
            {t('pricing')}
          </Link>
        </nav>

        {/* Right actions */}
        <div className="flex items-center gap-2">
          {/* Desktop actions */}
          <div className="hidden lg:flex items-center gap-2">
            <ThemeToggle />
            <div className="w-px h-5 bg-border mx-1" />
            <Link href="/portal/login">
              <Button variant="outline" size="sm" className="rounded-full px-5 border-primary/20 text-primary hover:bg-primary/5">
                {t('logIn')}
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm" className="rounded-full px-5 bg-primary hover:bg-primary-hover">
                {t('signUp')}
              </Button>
            </Link>
          </div>

          {/* Mobile inline actions — theme always visible */}
          <div className="flex lg:hidden items-center">
            <ThemeToggle />
          </div>

          {/* Mobile toggle */}
          <button onClick={() => setMobileOpen(!mobileOpen)} className="lg:hidden p-2 rounded-lg hover:bg-muted" aria-label="Toggle menu">
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-border bg-card">
          <nav className="flex flex-col p-4 gap-1">
            <Link href="/for-pharmacy" onClick={() => setMobileOpen(false)} className="px-3 py-2.5 text-sm font-medium rounded-lg hover:bg-muted">{t('forPharmacy')}</Link>
            <Link href="/for-suppliers" onClick={() => setMobileOpen(false)} className="px-3 py-2.5 text-sm font-medium rounded-lg hover:bg-muted">{t('forSuppliers')}</Link>
            <MobileProductsDropdown onNavigate={() => setMobileOpen(false)} />
            <Link href="/pricing" onClick={() => setMobileOpen(false)} className="px-3 py-2.5 text-sm font-medium rounded-lg hover:bg-muted">{t('pricing')}</Link>
            <div className="flex gap-2 pt-3 mt-2 border-t border-border">
              <Link href="/portal/login" className="flex-1"><Button variant="outline" fullWidth>{t('logIn')}</Button></Link>
              <Link href="/register" className="flex-1"><Button fullWidth>{t('signUp')}</Button></Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

function ProductsDropdown({ label }: { label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { data: products, isLoading, isError } = useTopProducts(10);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    if (open) {
      document.addEventListener('mousedown', onClickOutside);
      document.addEventListener('keydown', onEsc);
      return () => {
        document.removeEventListener('mousedown', onClickOutside);
        document.removeEventListener('keydown', onEsc);
      };
    }
  }, [open]);

  const handleProductClick = (p: { organizationId: string | null; id: string }) => {
    setOpen(false);
    if (!isAuthenticated && !authLoading) {
      router.push(ROUTES.REGISTER);
      return;
    }
    if (p.organizationId) {
      router.push(ROUTES.ORGANIZATION_PROFILE(p.organizationId));
    } else {
      router.push(ROUTES.SUPPLIERS);
    }
  };

  const handleViewAll = () => {
    setOpen(false);
    if (!isAuthenticated && !authLoading) {
      router.push(ROUTES.REGISTER);
    } else {
      router.push(ROUTES.SUPPLIERS);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
      >
        {label} <ChevronDown size={14} className={`opacity-60 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          onMouseLeave={() => setOpen(false)}
          className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-[520px] max-w-[90vw] rounded-xl border border-border bg-card shadow-xl overflow-hidden z-50"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
            <p className="text-sm font-semibold text-foreground">Top 10 selling products</p>
            <button onClick={handleViewAll} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover">
              View all <ArrowRight size={12} />
            </button>
          </div>

          <div className="max-h-[420px] overflow-y-auto p-2">
            {isLoading ? (
              <div className="grid gap-1">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex gap-3 p-3 animate-pulse">
                    <div className="w-10 h-10 rounded-md bg-muted shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-3/4 bg-muted rounded" />
                      <div className="h-2 w-1/2 bg-muted rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : isError ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">Unable to load products.</p>
            ) : !products || products.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">No products yet.</p>
            ) : (
              <div className="grid gap-1">
                {products.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleProductClick(p)}
                    className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-muted text-left transition-colors w-full"
                  >
                    <div className="w-10 h-10 rounded-md bg-muted border border-border flex items-center justify-center shrink-0 overflow-hidden">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.imageUrl} alt={p.productName} className="w-full h-full object-cover" />
                      ) : (
                        <Package size={16} className="text-muted-foreground" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{p.productName}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {[p.manufacturer, p.organizationName].filter(Boolean).join(' · ') || '—'}
                      </p>
                    </div>
                    {p.unitPrice != null && (
                      <span className="text-xs font-semibold text-foreground shrink-0">
                        {p.unitPrice.toLocaleString()} {p.currency ?? ''}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!isAuthenticated && !authLoading && (
            <div className="px-3 py-2.5 border-t border-border bg-muted/20 flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">Log in to view supplier details</p>
              <button
                onClick={() => {
                  setOpen(false);
                  router.push(ROUTES.PORTAL_LOGIN);
                }}
                className="text-xs font-medium text-primary hover:underline"
              >
                Log in
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function MobileProductsDropdown({ onNavigate }: { onNavigate: () => void }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { data: products, isLoading } = useTopProducts(10);

  const handleClick = (p: { organizationId: string | null; id: string }) => {
    onNavigate();
    if (!isAuthenticated && !authLoading) {
      router.push(ROUTES.REGISTER);
      return;
    }
    if (p.organizationId) router.push(ROUTES.ORGANIZATION_PROFILE(p.organizationId));
    else router.push(ROUTES.SUPPLIERS);
  };

  return (
    <div className="rounded-lg">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg hover:bg-muted"
      >
        <span>Products</span>
        <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="mt-1 ml-2 pl-2 border-l border-border space-y-1">
          {isLoading ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">Loading…</p>
          ) : !products || products.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">No products yet.</p>
          ) : (
            products.map((p) => (
              <button
                key={p.id}
                onClick={() => handleClick(p)}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-muted text-left"
              >
                <div className="w-8 h-8 rounded-md bg-muted border border-border flex items-center justify-center shrink-0 overflow-hidden">
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imageUrl} alt={p.productName} className="w-full h-full object-cover" />
                  ) : (
                    <Package size={14} className="text-muted-foreground" />
                  )}
                </div>
                <span className="text-sm truncate flex-1">{p.productName}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
