'use client';

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useTranslations } from 'next-intl';
import { usePublicBranding } from '@/hooks/usePublicBranding';

const FAQ_KEYS = [
  { q: 'q1', a: 'a1' },
  { q: 'q2', a: 'a2' },
  { q: 'q3', a: 'a3' },
  { q: 'q4', a: 'a4' },
  { q: 'q5', a: 'a5' },
  { q: 'q6', a: 'a6' },
] as const;

export function MarketingFAQ() {
  const t = useTranslations('marketing.faq');
  const { data: branding } = usePublicBranding();
  const platformName = branding?.platformName ?? 'Platform';
  return (
    <section className="mx-auto max-w-[800px] px-6 lg:px-8 pb-8">
      <div className="text-center">
        <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-foreground">{t('title')}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <Accordion type="single" collapsible defaultValue="item-0" className="mt-8 bg-card rounded-xl">
        {FAQ_KEYS.map((item, i) => (
          <AccordionItem key={item.q} value={`item-${i}`} className='border-b-1'>
            <AccordionTrigger>{t(item.q, { platformName })}</AccordionTrigger>
            <AccordionContent>{t(item.a, { platformName })}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
