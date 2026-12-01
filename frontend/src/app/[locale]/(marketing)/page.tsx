import Image from 'next/image';
import { Link } from '@/i18n/routing';
import { Check, ShoppingCart, Store } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { MarketingFAQ } from '@/components/marketing/MarketingFAQ';
import { MarketingFeatures } from '@/components/marketing/MarketingFeatures';
import { MarketingCTA } from '@/components/marketing/MarketingCTA';
import { getLocale, getTranslations } from 'next-intl/server';
import { getPublicBranding } from '@/lib/server/getPublicBranding';

export default async function MarketingLandingPage() {
  const locale = await getLocale();
  const t = await getTranslations('marketing.landing');
  const branding = await getPublicBranding();
  const platformName = branding.platformName;
  const bullets = [t('bulletVerified'), t('bulletSecure'), t('bulletComparison'), t('bulletInsights')];
  const dashboardSrc = locale === 'fr' ? '/images/dashboard-home-fr.png' : '/images/dashboard-home-en.png';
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
              <span className="text-foreground">{t('titleLine2Prefix')}</span>
              <span className="text-primary">{t('titleLine2Accent')}</span>
            </h1>

            <p className="mt-4 max-w-[520px] text-sm leading-relaxed text-muted-foreground">
              {t('subtitle')}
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
              <Link href="/register">
                <Button variant="outline" size="lg" className="rounded-full px-7 bg-card/80 backdrop-blur-md border-border/60 shadow-sm gap-2">
                  <Store size={16} /> {t('startSelling')}
                </Button>
              </Link>
            </div>
          </div>

          <div className="hidden lg:block relative h-[480px] lg:h-[620px] overflow-visible">
            <Image
              src="/images/marketting-hero-vector.png"
              alt={t('heroAlt', { platformName })}
              width={700}
              height={560}
              className="w-full h-full object-contain"
              priority
            />
          </div>
        </div>
      </section>

      {/* Dashboard preview — locale + role aware */}
      <section className="mx-auto max-w-[1280px] px-6 lg:px-8 pb-12 ">
        <Image
          src={dashboardSrc}
          alt={t('dashboardAlt', { platformName })}
          width={1280}
          height={800}
          className="w-full h-auto rounded-2xl shadow-[0_20px_60px_-20px_rgba(80,60,180,0.18)] border-[0.5px] border-primary"
          priority
        />

        {/* Trusted by — no border/rounded card */}
        <div className="mt-10">
          <p className="text-center text-sm font-medium text-muted-foreground">{t('trustedBy')}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center lg:justify-between gap-6 lg:gap-8 opacity-60">
            <span className="text-[18px] font-black tracking-tight text-foreground">medlife</span>
            <span className="flex items-center gap-1.5 text-sm font-bold text-[#0B5C8C]">
              <span className="w-6 h-6 rounded bg-[#0B5C8C] text-white flex items-center justify-center text-[10px]">✚</span> Apollo<span className="font-normal text-[10px] leading-none">PHARMACY</span>
            </span>
            <span className="text-sm font-bold text-[#0EA5A0]">life<span className="text-[#F59E0B]">care</span></span>
            <span className="text-sm font-bold text-[#0EA5A0] flex items-center gap-1"><span className="w-5 h-5 rounded-full border-2 border-[#0EA5A0] flex items-center justify-center text-[10px]">⚕</span> PharmEasy</span>
            <span className="text-xl font-black tracking-tighter text-foreground">1mg</span>
            <span className="text-sm font-semibold text-[#0EA5A0]">net<span className="text-[#F59E0B]">meds</span><span className="text-[10px]">.com</span></span>
            <span className="hidden lg:block text-xs font-semibold text-muted-foreground">Wellness Forever</span>
          </div>
        </div>
      </section>

      <MarketingFeatures />

      {/* CTA — Ready to get started? — flat, no border/shadow/highlight */}
      <MarketingCTA />

      <MarketingFAQ />
    </>
  );
}
