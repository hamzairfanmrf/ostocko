import { PricingSection } from '@/components/marketing/PricingSection';
import { MarketingFAQ } from '@/components/marketing/MarketingFAQ';
import { MarketingFeatures } from '@/components/marketing/MarketingFeatures';
import { getPublicBranding } from '@/lib/server/getPublicBranding';
import type { Metadata } from 'next';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getPublicBranding();
  return {
    title: `Pricing — ${branding.platformName}`,
    description: 'Plans and pricing for pharmacies, suppliers and enterprise teams.',
  };
}

export default function PricingPage() {
  return (
    <div className="bg-white dark:bg-background">
      <PricingSection />
      <MarketingFeatures />
      <MarketingFAQ />
    </div>
  );
}
