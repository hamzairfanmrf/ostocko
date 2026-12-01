import type { Metadata } from 'next';
import { CheckoutResultPage } from '@/components/billing/CheckoutResultPage';
import { getPublicBranding } from '@/lib/server/getPublicBranding';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getPublicBranding();
  return { title: `Checkout cancelled — ${branding.platformName}` };
}

export default function CheckoutCancelRoute() {
  return <CheckoutResultPage variant="cancel" />;
}