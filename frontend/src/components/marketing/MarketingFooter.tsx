import { Link } from '@/i18n/routing';
import { getTranslations } from 'next-intl/server';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { getPublicBranding } from '@/lib/server/getPublicBranding';
import { PlatformLogo } from '@/components/shared/PlatformLogo';

function LinkedinIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" {...props}>
      <path d="M16 8a6 6 0 016 6v7h-4v-7a2 2 0 00-2-2 2 2 0 00-2 2v7h-4v-7a6 6 0 016-6zM2 9h4v12H2zM4 6a2 2 0 100-4 2 2 0 000 4z" />
    </svg>
  );
}
function TwitterIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" {...props}>
      <path d="M23 3a10.9 10.9 0 01-3.14 1.53 4.48 4.48 0 00-7.86 3v1A10.66 10.66 0 013 4s-4 9 5 13a11.64 11.64 0 01-7 2c9 5 20 0 20-11.5a4.5 4.5 0 00-.08-.83A7.72 7.72 0 0023 3z" />
    </svg>
  );
}
function FacebookIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" {...props}>
      <path d="M18 2h-3a5 5 0 00-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 011-1h3z" />
    </svg>
  );
}
function InstagramIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" {...props}>
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 1.17.054 1.805.249 2.227.415a3.9 3.9 0 011.415.923 3.9 3.9 0 01.923 1.415c.166.422.361 1.057.415 2.227.058 1.266.07 1.646.07 4.85s-.012 3.584-.07 4.85c-.054 1.17-.249 1.805-.415 2.227a3.9 3.9 0 01-.923 1.415 3.9 3.9 0 01-1.415.923c-.422.166-1.057.361-2.227.415-1.266.058-1.646.07-4.85.07s-3.584-.012-4.85-.07c-1.17-.054-1.805-.249-2.227-.415a3.9 3.9 0 01-1.415-.923 3.9 3.9 0 01-.923-1.415c-.166-.422-.361-1.057-.415-2.227-.058-1.266-.07-1.646-.07-4.85s.012-3.584.07-4.85c.054-1.17.249-1.805.415-2.227a3.9 3.9 0 01.923-1.415 3.9 3.9 0 011.415-.923c.422-.166 1.057-.361 2.227-.415 1.266-.058 1.646-.07 4.85-.07zM12 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zm0 10.162a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 11-2.88 0 1.44 1.44 0 012.88 0z" />
    </svg>
  );
}

export async function MarketingFooter() {
  const t = await getTranslations('marketing.footer');
  const branding = await getPublicBranding();
  const hasSocial = !!(branding.socialLinkedinUrl || branding.socialTwitterUrl || branding.socialFacebookUrl || branding.socialInstagramUrl);
  return (
    <footer className="border-t border-border bg-white dark:bg-card">
      <div className="mx-auto max-w-[1280px] px-6 lg:px-8 pt-8 pb-8">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-8">
          {/* Brand */}
          <div className="col-span-2 lg:col-span-1">
            <PlatformLogo
              logoUrl={branding.logoUrl}
              logoLightUrl={branding.logoLightUrl}
              logoDarkUrl={branding.logoDarkUrl}
              logoIconUrl={branding.logoIconUrl}
              logoIconDarkUrl={branding.logoIconDarkUrl}
              platformName={branding.platformName}
              href="/"
              variant="primary"
              theme="auto"
              display="full"
              size={32}
              iconSize={16}
              textClassName="text-[15px] font-bold tracking-tight text-foreground"
              containerClassName=""
            />
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground max-w-[220px]">
              {t('tagline')}
            </p>
            {hasSocial ? (
              <div className="mt-4 flex items-center gap-3 text-muted-foreground">
                {branding.socialLinkedinUrl && (
                  <a href={branding.socialLinkedinUrl} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" className="w-7 h-7 rounded bg-[#0A66C2] text-white flex items-center justify-center hover:opacity-90 transition-opacity"><LinkedinIcon /></a>
                )}
                {branding.socialTwitterUrl && (
                  <a href={branding.socialTwitterUrl} target="_blank" rel="noopener noreferrer" aria-label="Twitter" className="w-7 h-7 rounded bg-[#1DA1F2] text-white flex items-center justify-center hover:opacity-90 transition-opacity"><TwitterIcon /></a>
                )}
                {branding.socialFacebookUrl && (
                  <a href={branding.socialFacebookUrl} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className="w-7 h-7 rounded bg-[#1877F2] text-white flex items-center justify-center hover:opacity-90 transition-opacity"><FacebookIcon /></a>
                )}
                {branding.socialInstagramUrl && (
                  <a href={branding.socialInstagramUrl} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="w-7 h-7 rounded bg-gradient-to-br from-[#F58529] via-[#DD2A7B] to-[#515BD4] text-white flex items-center justify-center hover:opacity-90 transition-opacity"><InstagramIcon /></a>
                )}
              </div>
            ) : null}
          </div>

          {/* Platform */}
          <div>
            <div className="text-sm font-semibold text-foreground mb-3">{t('platform')}</div>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link href="/for-suppliers" className="hover:text-foreground">{t('suppliers')}</Link></li>
              <li><Link href="/pricing" className="hover:text-foreground">{t('pricing')}</Link></li>
            </ul>
          </div>

          {/* For Suppliers */}
          <div>
            <div className="text-sm font-semibold text-foreground mb-3">{t('forSuppliers')}</div>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link href="/for-suppliers" className="hover:text-foreground">{t('overview')}</Link></li>
              <li><Link href="/for-suppliers#why-join" className="hover:text-foreground">{t('whyJoin')}</Link></li>
              <li><Link href="/for-suppliers#how-it-works" className="hover:text-foreground">{t('howItWorks')}</Link></li>
              <li><Link href="/pricing?type=supplier" className="hover:text-foreground">{t('pricing')}</Link></li>
            </ul>
          </div>

          {/* For Pharmacies */}
          <div>
            <div className="text-sm font-semibold text-foreground mb-3">{t('forPharmacies')}</div>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link href="/for-pharmacy" className="hover:text-foreground">{t('overview')}</Link></li>
              <li><Link href="/for-pharmacy#why-join" className="hover:text-foreground">{t('whyJoin')}</Link></li>
              <li><Link href="/for-pharmacy#how-it-works" className="hover:text-foreground">{t('howItWorks')}</Link></li>
              <li><Link href="/pricing?type=pharmacy" className="hover:text-foreground">{t('pricing')}</Link></li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <div className="text-sm font-semibold text-foreground mb-3">{t('legal')}</div>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link href="/legal/terms" className="hover:text-foreground">{t('terms')}</Link></li>
              <li><Link href="/legal/privacy" className="hover:text-foreground">{t('privacy')}</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-4 border-t border-border pt-4 text-xs text-muted-foreground">
          <span>{t('copyright', { year: '2026', platformName: branding.platformName })}</span>
          <div className="flex items-center gap-2">
        <LanguageSwitcher />
          </div>
        </div>
      </div>
    </footer>
  );
}
