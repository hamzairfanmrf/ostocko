import Image from 'next/image';
import { Link } from '@/i18n/routing';
import { Check, ShoppingCart } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { MarketingFAQ } from '@/components/marketing/MarketingFAQ';
import { MarketingCTA } from '@/components/marketing/MarketingCTA';
import { getLocale, getTranslations } from 'next-intl/server';
import { getPublicBranding } from '@/lib/server/getPublicBranding';

export default async function ForPharmacyPage() {
  const locale = await getLocale();
  const t = await getTranslations('marketing.forPharmacy');
  const branding = await getPublicBranding();
  const platformName = branding.platformName;
  const dashboardSrc = locale === 'fr' ? '/images/dashboard-pharmacy-fr.png' : '/images/dashboard-pharmacy-en.png';
  const bullets = [t('bullet1'), t('bullet2'), t('bullet3'), t('bullet4')];
  const benefits = [
    { title: t('benefitBetterPricingTitle'), description: t('benefitBetterPricingDesc') },
    { title: t('benefitVerifiedSuppliersTitle'), description: t('benefitVerifiedSuppliersDesc') },
    { title: t('benefitSaveTimeTitle'), description: t('benefitSaveTimeDesc') },
    { title: t('benefitDiscoveryTitle'), description: t('benefitDiscoveryDesc') },
    { title: t('benefitStreamlinedTitle'), description: t('benefitStreamlinedDesc') },
    { title: t('benefitQualityTitle'), description: t('benefitQualityDesc') },
  ];
  const steps = [
    { step: '1', title: t('step1Title'), description: t('step1Desc') },
    { step: '2', title: t('step2Title'), description: t('step2Desc') },
    { step: '3', title: t('step3Title'), description: t('step3Desc') },
    { step: '4', title: t('step4Title'), description: t('step4Desc') },
  ];
  return (
    <>
      {/* Hero */}
      <section className="mx-auto max-w-[1280px] px-6 lg:px-8 pt-10 pb-8">
        <div className="grid lg:grid-cols-[1.05fr_0.95fr] gap-10 items-center">
          <div>
            <div className="inline-flex items-center rounded-full border border-border/60 px-3.5 py-1.5 text-xs font-medium text-foreground shadow-sm">
              {t('badge')}
            </div>

            <h1 className="mt-5 font-display text-3xl lg:text-[54px] font-extrabold lg:leading-14 tracking-tight text-foreground">
              {t('titleLine1')}
              <br />
              <span className="text-primary">{t('titleLine2')}</span>
            </h1>

            <p className="mt-4 max-w-[520px] text-sm leading-relaxed text-muted-foreground">
              {t('subtitle', { platformName })}
            </p>

            <ul className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
              {bullets.map((item) => (
                <li key={item} className="flex items-center gap-2 text-foreground">
                  <span className="w-5 h-5 rounded-full bg-success flex items-center justify-center shrink-0">
                    <Check size={12} className="text-white" strokeWidth={2.5} />
                  </span>
                  <span className="font-medium">{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/register">
                <Button size="lg" className="rounded-full px-7 bg-primary gap-2">
                  <ShoppingCart size={16} /> {t('startBuying')}
                </Button>
              </Link>
              <Link href="/pricing">
                <Button variant="outline" size="lg" className="rounded-full px-7 bg-card/80 backdrop-blur-md border-border/60 shadow-sm gap-2">
                  {t('viewPricing')}
                </Button>
              </Link>
            </div>
          </div>

          <div className="hidden lg:block relative h-[480px] lg:h-[620px] overflow-visible">
            <Image
              src="/images/marketting-hero-vector.png"
              alt={t('heroAlt')}
              width={700}
              height={560}
              className="w-full h-full object-contain"
              priority
            />
          </div>
        </div>
      </section>

      {/* Why Join */}
      <section id="why-join" className="mx-auto max-w-[1280px] px-6 lg:px-8 py-12">
        <div className="text-center mb-10">
          <h2 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-foreground">
            {t('whyTitle', { platformName })}
          </h2>
          <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
            {t('whySubtitle')}
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {benefits.map((benefit) => (
            <div key={benefit.title} className="p-6 rounded-xl bg-card">
              <h3 className="font-semibold text-lg text-foreground mb-2">{benefit.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{benefit.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-[1280px] px-6 lg:px-8 py-12">
        <div className="text-center mb-10">
          <h2 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-foreground">
            {t('howTitle')}
          </h2>
          <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
            {t('howSubtitle')}
          </p>
        </div>

        <div className="grid md:grid-cols-4 gap-6">
          {steps.map((item) => (
            <div key={item.step}>
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-full bg-primary flex items-center justify-center text-white text-2xl font-bold mb-4">
                  {item.step}
                </div>
                <h3 className="font-semibold text-lg text-foreground mb-2">{item.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{item.description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Dashboard Preview — pharmacy dashboard, locale-aware */}
      <section className="mx-auto max-w-[1280px] px-6 lg:px-8 py-12">
        <div className="text-center mb-8">
          <h2 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-foreground">
            {t('dashboardTitle')}
          </h2>
          <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
            {t('dashboardSubtitle')}
          </p>
        </div>
        <Image
          src={dashboardSrc}
          alt={t('dashboardAlt')}
          width={1280}
          height={800}
          className="w-full h-auto rounded-2xl shadow-[0_20px_60px_-20px_rgba(80,60,180,0.18)] border-[0.5px] border-primary"
        />
      </section>

      <MarketingCTA />
      <MarketingFAQ />
    </>
  );
}
