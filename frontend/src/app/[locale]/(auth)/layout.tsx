import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { AuthLeftPanel } from '@/components/auth/AuthLeftPanel';
import { getPublicBranding } from '@/lib/server/getPublicBranding';
import { PlatformLogo } from '@/components/shared/PlatformLogo';

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const branding = await getPublicBranding();
  const platformName = branding.platformName;
  return (
    <div className="h-screen h-dvh flex overflow-hidden">
      <AuthLeftPanel />

      {/* Right panel — form, exactly 50%, scrolls independently */}
      <div className="w-full lg:w-1/2 flex flex-col overflow-hidden bg-background">
        {/* Mobile header — gradient with logo on it */}
        <div
          className="lg:hidden h-[20dvh] min-h-[140px] max-h-[220px] relative flex-shrink-0 overflow-hidden flex items-center justify-center"
          style={{
            background: `linear-gradient(165deg, oklch(0.08 0.01 228) 0%, oklch(0.18 0.06 272) 45%, oklch(0.38 0.13 275) 80%, oklch(0.52 0.15 285) 100%)`,
          }}
        >
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: `radial-gradient(ellipse 400px 280px at 20% 30%, oklch(0.6 0.16 275 / 0.22), transparent 65%),
                                radial-gradient(ellipse 350px 220px at 85% 80%, oklch(0.65 0.14 285 / 0.16), transparent 65%)`,
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none opacity-[0.03]"
            style={{
              backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
            }}
          />
          {/* Language picker on gradient for mobile */}
          <div className="absolute top-3 right-3 z-10">
            <LanguageSwitcher variant="onDark" />
          </div>
          {/* Logo centered on gradient */}
          <div className="relative z-10">
            <PlatformLogo
              logoUrl={branding.logoUrl}
              logoLightUrl={branding.logoLightUrl}
              logoDarkUrl={branding.logoDarkUrl}
              logoIconUrl={branding.logoIconUrl}
              logoIconDarkUrl={branding.logoIconDarkUrl}
              platformName={platformName}
              variant="glass"
              theme="dark"
              alwaysDarkFallback
              display="full"
              size={32}
              iconSize={16}
              textClassName="text-white text-xl font-bold tracking-tight"
              href={null}
            />
          </div>
        </div>

        {/* Top bar with language switcher - desktop only */}
        <div className="hidden lg:flex justify-end px-6 pt-4 shrink-0">
          <LanguageSwitcher />
        </div>

        <div className="flex flex-col items-center flex-1 overflow-y-auto overflow-x-hidden p-6 sm:p-10 lg:p-16 lg:justify-center">
          <div className="w-full max-w-[420px]">{children}</div>
        </div>
      </div>
    </div>
  );
}
