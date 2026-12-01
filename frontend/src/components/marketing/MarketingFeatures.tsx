'use client';

import { Scale, Users, ShoppingCart, UploadCloud, Boxes, Clock, Bell, FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';

const FEATURES_META = [
  { key: 'rfq', icon: FileText, vector: '/vectors/marketing/rfq-document-ready.svg', accent: 'bg-[#EDEBFF]' },
  { key: 'quotation', icon: FileText, vector: '/vectors/marketing/quotation-customer-survey.svg', accent: 'bg-[#FFF1E6]' },
  { key: 'quotationComparison', icon: Scale, vector: '/vectors/marketing/quotation-comparison-analytics.svg', accent: 'bg-[#FFF7D6]' },
  { key: 'supplierManagement', icon: Users, vector: '/vectors/marketing/supplier-management-teamwork.svg', accent: 'bg-[#E6F7F0]' },
  { key: 'purchaseOrders', icon: ShoppingCart, vector: '/vectors/marketing/purchase-orders-logistics.svg', accent: 'bg-[#EDEBFF]' },
  { key: 'catalogImport', icon: UploadCloud, vector: '/vectors/marketing/catalog-import-data-at-work.svg', accent: 'bg-[#FFF1E6]' },
  { key: 'supplierProducts', icon: Boxes, vector: '/vectors/marketing/supplier-products-product-demo.svg', accent: 'bg-[#E6F7F0]' },
  { key: 'urgentOrder', icon: Clock, vector: '/vectors/marketing/urgent-order-time-management.svg', accent: 'bg-[#FFF7D6]' },
  { key: 'urgentOrderQuotation', icon: Bell, vector: '/vectors/marketing/urgent-quotation-new-notification.svg', accent: 'bg-[#EDEBFF]' },
] as const;

export function MarketingFeatures() {
  const t = useTranslations('marketing.features');
  return (
    <section className="mx-auto max-w-[1100px] px-6 lg:px-8 py-8">
      <div className="flex flex-col">
        {FEATURES_META.map((f, i) => {
          const reversed = i % 2 === 1;
          const title = t(`${f.key}Title`);
          const desc = t(`${f.key}Desc`);
          return (
            <div
              key={f.key}
              className={`grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center py-10 lg:py-12 ${reversed ? 'lg:[&>*:first-child]:order-2 lg:[&>*:last-child]:order-1' : ''}`}
            >
              {/* Text — translated via messages/<locale>.json marketing.features */}
              <div className={reversed ? 'lg:pl-6' : 'lg:pr-6'}>
                <h3 className="font-display text-2xl lg:text-3xl font-bold leading-tight text-foreground">{title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{desc}</p>
              </div>

              {/* Vector — Undraw SVG downloaded to public/vectors/marketing */}
              <div className="flex justify-center lg:justify-center">
                <div className={`w-full max-w-[420px] aspect-[4/3] rounded-2xl border border-border ${f.accent} flex items-center justify-center p-6 overflow-hidden`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.vector} alt={`${title} illustration`} className="w-full h-full object-contain" loading="lazy" />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
