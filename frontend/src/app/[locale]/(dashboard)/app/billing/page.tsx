import type { Metadata } from 'next';
import { ManageSubscriptionPage } from '@/components/billing/ManageSubscriptionPage';
import { getPublicBranding } from '@/lib/server/getPublicBranding';

export async function generateMetadata(): Promise<Metadata> {
  const branding = await getPublicBranding();
  return { title: `Manage Subscription — ${branding.platformName}` };
}

export default function ManageSubscriptionRoute() {
  return <ManageSubscriptionPage />;
}
