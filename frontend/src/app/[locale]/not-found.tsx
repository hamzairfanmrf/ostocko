'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/routing';
import { SearchX, ArrowLeft, LayoutDashboard } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { usePublicBranding } from '@/hooks/usePublicBranding';
import { PlatformLogo } from '@/components/shared/PlatformLogo';

export default function NotFound() {
  const t = useTranslations('auth');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const { data: branding } = usePublicBranding();
  const platformName = branding?.platformName ?? 'Platform';

  return (
    <div className="h-screen h-dvh flex overflow-hidden">
      {/* Left panel — branding, same as auth layout */}
      <div
        className="hidden lg:flex w-1/2 flex-col justify-between p-12 relative overflow-hidden flex-shrink-0"
        style={{ background: 'oklch(0.08 0.010 228)' }}
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: `radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.08) 0%, transparent 55%),
                              radial-gradient(ellipse at 85% 15%, rgba(59, 130, 246, 0.06) 0%, transparent 45%)`,
          }}
        />
        <div className="absolute inset-0 flex items-center justify-center opacity-40">
          <div className="relative w-full h-full max-w-2xl max-h-2xl">
            <Image src="/auth-vector.png" alt={platformName} fill className="object-contain" priority />
          </div>
        </div>

        <div className="relative z-10 space-y-8">
          <PlatformLogo
            platformName={platformName}
            logoUrl={branding?.logoUrl ?? null}
            logoLightUrl={branding?.logoLightUrl ?? null}
            logoDarkUrl={branding?.logoDarkUrl ?? null}
            logoIconUrl={branding?.logoIconUrl ?? null}
            logoIconDarkUrl={branding?.logoIconDarkUrl ?? null}
            variant="glass"
            theme="dark"
            display="full"
            size={32}
            iconSize={16}
            textClassName="text-white text-xl font-bold"
            href={null}
          />
          <div className="space-y-4 mt-8">
            <h1 className="text-white text-4xl font-bold leading-tight">
              {t('brandingTitle1')}
              <br />
              {t('brandingTitle2')}
            </h1>
            <div className="w-16 h-1 rounded-full bg-primary" />
            <p className="text-gray-300 text-base w-1/2">{t('brandingDescription')}</p>
          </div>
        </div>

        <div className="relative z-10">
          <div className="grid grid-cols-3 gap-6">
            {[
              { title: t('featureInsightsTitle'), desc: t('featureInsightsDesc') },
              { title: t('featureOptimizeTitle'), desc: t('featureOptimizeDesc') },
              { title: t('featureReduceTitle'), desc: t('featureReduceDesc') },
            ].map((f) => (
              <div key={f.title}>
                <div className="text-white text-sm font-semibold">{f.title}</div>
                <div className="text-gray-400 text-sm leading-relaxed">{f.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right panel — 404 content */}
      <div className="w-full lg:w-1/2 flex flex-col overflow-y-auto bg-background">
        <div className="flex justify-end px-6 pt-4">
          <LanguageSwitcher />
        </div>

        <div className="flex flex-col items-center justify-center flex-1 p-6 sm:p-10 lg:p-16">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-2 mb-8">
            <PlatformLogo
              platformName={platformName}
              logoUrl={branding?.logoUrl ?? null}
              logoLightUrl={branding?.logoLightUrl ?? null}
              logoDarkUrl={branding?.logoDarkUrl ?? null}
              logoIconUrl={branding?.logoIconUrl ?? null}
              logoIconDarkUrl={branding?.logoIconDarkUrl ?? null}
              variant="primary"
              theme="auto"
              display="full"
              size={32}
              iconSize={16}
              textClassName="text-lg font-semibold text-foreground"
              href={null}
            />
          </div>

          <div className="w-full max-w-[420px] text-center space-y-6">
            <div className="w-20 h-20 rounded-full bg-primary-subtle flex items-center justify-center mx-auto">
              <SearchX size={40} className="text-primary" />
            </div>

            <div className="space-y-3">
              <h1 className="font-display text-6xl font-bold tracking-tight text-foreground">404</h1>
              <h2 className="text-xl font-semibold text-foreground">Page not found</h2>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-sm mx-auto">
                The page you&apos;re looking for doesn&apos;t exist or has been moved. Check the URL or head back to your workspace.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
              <Link href="/app/dashboard">
                <Button leftIcon={<LayoutDashboard size={16} />} className="w-full sm:w-auto">
                  {tCommon('goToDashboard')}
                </Button>
              </Link>
              <Button variant="outline" leftIcon={<ArrowLeft size={16} />} onClick={() => router.back()}>
                Go back
              </Button>
            </div>

            <p className="text-xs text-muted-foreground pt-4">
              Error code: 404 • If you believe this is an error, contact support.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
