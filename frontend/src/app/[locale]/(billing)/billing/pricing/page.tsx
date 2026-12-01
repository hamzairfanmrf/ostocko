import type { Metadata } from 'next';
import { PricingPage } from '@/components/billing/PricingPage';
import { getPublicBranding } from '@/lib/server/getPublicBranding';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getPublicBranding();
  return { title: `Choose Your Plan — ${branding.platformName}` };
}

export default function PricingRoute() {
  return <PricingPage />;
}
