'use client';

import Image from 'next/image';
import { Link } from '@/i18n/routing';
import { Button } from "../shared";
import { useTranslations } from 'next-intl';
import { usePublicBranding } from '@/hooks/usePublicBranding';

export function MarketingCTA() {
    const t = useTranslations('marketing.cta');
    const { data: branding } = usePublicBranding();
    const platformName = branding?.platformName ?? 'Platform';
    return (
        <section className="mx-auto max-w-[1280px] px-6 lg:px-8 pt-12 pb-14">
            <div className="relative overflow-hidden px-6 lg:px-8 py-8 flex items-center justify-between flex-wrap-reverse gap-y-4 gap-x-15">
                <div className='lg:max-w-[60%]'>
                    <div className="inline-flex items-center rounded-full bg-primary px-2.5 py-1 text-[11px] font-medium text-muted">{t('badge')}</div>
                    <h3 className="mt-2 font-display text-2xl lg:text-3xl font-bold leading-tight text-foreground">
                        {t('titleLine1')}
                        <br />
                        {t('titleLine2')}
                    </h3>
                    <p className="mt-2 max-w-[420px] text-xs leading-relaxed text-muted-foreground">
                        {t('subtitle', { platformName })}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                        <Link href="/register">
                            <Button size="sm" className="rounded-lg px-4 bg-primary">{t('createAccount')}</Button>
                        </Link>
                        <Link href="/login">
                            <Button variant="outline" size="sm" className="rounded-lg px-4 bg-card">
                                {t('loginToAccount')}
                            </Button>
                        </Link>
                    </div>
                </div>
                <div className="w-full lg:w-[280px] shrink-0 items-center justify-center">
                    <Image
                        src="/images/marketting-cta-globe.png"
                        alt={t('alt')}
                        width={340}
                        height={220}
                        className="w-full h-full object-contain opacity-80"
                    />
                </div>
            </div>
        </section>
    )
}
