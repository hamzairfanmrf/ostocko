import { FileText, Scale, ShieldCheck } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { getPublicBranding } from '@/lib/server/getPublicBranding';
import { PlatformLogo } from '@/components/shared/PlatformLogo';

export async function AuthLeftPanel() {
  const t = await getTranslations('auth');
  const branding = await getPublicBranding();
  const platformName = branding.platformName;
  return (
    <div
      className="hidden lg:flex w-1/2 flex-col justify-between p-12 relative overflow-hidden flex-shrink-0"
      style={{
        background: `linear-gradient(165deg, oklch(0.08 0.01 228) 0%, oklch(0.14 0.03 265) 22%, oklch(0.22 0.07 272) 42%, oklch(0.32 0.11 275) 64%, oklch(0.45 0.15 275) 88%, oklch(0.58 0.14 285) 100%)`,
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: `radial-gradient(ellipse 700px 500px at 15% 25%, oklch(0.55 0.18 275 / 0.18), transparent 60%),
                            radial-gradient(ellipse 600px 400px at 90% 85%, oklch(0.62 0.15 285 / 0.14), transparent 60%),
                            radial-gradient(ellipse 500px 300px at 50% 0%, oklch(0.7 0.12 250 / 0.08), transparent 60%)`,
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
        }}
      />

      <div className="relative z-10 space-y-8">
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
            {
              title: t('featureInsightsTitle'),
              desc: t('featureInsightsDesc'),
              icon: FileText,
            },
            {
              title: t('featureOptimizeTitle'),
              desc: t('featureOptimizeDesc'),
              icon: Scale,
            },
            {
              title: t('featureReduceTitle'),
              desc: t('featureReduceDesc'),
              icon: ShieldCheck,
            },
          ].map((feature) => (
            <div key={feature.title} className="space-y-4">
              <div className="w-12 h-12 rounded-full bg-white/10 backdrop-blur flex items-center justify-center">
                <feature.icon size={20} className="text-white/80" strokeWidth={1.75} />
              </div>
              <div className='spacep-y-1'>
                <div className="text-white text-sm font-semibold leading-tight">{feature.title}</div>
              <div className="text-gray-400 text-xs leading-relaxed">{feature.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
