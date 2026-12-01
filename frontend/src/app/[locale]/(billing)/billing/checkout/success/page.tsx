import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { getPublicBranding } from '@/lib/server/getPublicBranding';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getPublicBranding();
  return { title: `Checkout complete — ${branding.platformName}` };
}

export default function CheckoutSuccessRoute() {
  // Redirect to organization page with success parameter
  redirect('/app/organization?subscriptionSuccess=true');
}