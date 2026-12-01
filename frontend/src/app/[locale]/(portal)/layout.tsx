import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { getPublicBranding } from '@/lib/server/getPublicBranding';
import { PlatformLogo } from '@/components/shared/PlatformLogo';

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const branding = await getPublicBranding();
  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Portal header — same height and style as TopNav */}
      <header className="flex items-center justify-between px-6 border-b flex-shrink-0 h-[60px] bg-card border-border">
        {/* Logo */}
        <div className="flex items-center gap-2.5">
          <PlatformLogo
            logoUrl={branding.logoUrl}
            logoLightUrl={branding.logoLightUrl}
            logoDarkUrl={branding.logoDarkUrl}
            logoIconUrl={branding.logoIconUrl}
            logoIconDarkUrl={branding.logoIconDarkUrl}
            platformName={branding.platformName}
            variant="primary"
            theme="auto"
            display="full"
            size={28}
            iconSize={14}
            textClassName="text-sm font-semibold text-foreground"
            href={null}
          />
          <span className="hidden sm:inline text-xs text-muted-foreground ml-2">
            Supplier Portal
          </span>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <div className="w-px h-5 mx-1 bg-border" />
          <LanguageSwitcher />
        </div>
      </header>

      {/* Page content */}
      <main className="flex-1 overflow-y-auto">
        {children}
      </main>
    </div>
  );
}
