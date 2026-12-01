'use client';

import { Phone } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { ROUTES } from '@/constants/routes';
import { PublicNavbar } from './PublicNavbar';
import { PlatformLogo } from '@/components/shared/PlatformLogo';

interface PublicLayoutProps {
  children: React.ReactNode;
  supportPhone?: string | null;
  platformName?: string;
}

export function PublicLayout({ children, supportPhone, platformName }: PublicLayoutProps) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <PublicNavbar />
      <main className="flex-1 overflow-y-auto">{children}</main>
      <footer className="border-t border-border bg-card">
        <div className="container mx-auto px-6 py-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <PlatformLogo size={28} iconSize={14} showText={false} variant="primary" href={null} />
              <span className="text-sm text-muted-foreground">
                © 2026 {platformName || 'Platform'}. All rights reserved.
              </span>
            </div>
            <div className="flex items-center gap-6 text-sm text-muted-foreground">
              {supportPhone && (
                <span className="flex items-center gap-1.5">
                  <Phone size={13} />
                  {supportPhone}
                </span>
              )}
              <Link href={ROUTES.LEGAL_PRIVACY} className="hover:text-foreground transition-colors">
                Privacy
              </Link>
              <Link href={ROUTES.LEGAL_TERMS} className="hover:text-foreground transition-colors">
                Terms
              </Link>
              <a href="#" className="hover:text-foreground transition-colors">
                Support
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
