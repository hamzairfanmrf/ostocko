import { MarketingHeader } from '@/components/marketing/MarketingHeader';
import { MarketingFooter } from '@/components/marketing/MarketingFooter';
import { getPublicBranding } from '@/lib/server/getPublicBranding';

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  await getPublicBranding();
  return (
    <div className="flex min-h-screen flex-col bg-white dark:bg-background">
      <MarketingHeader />
      <main className="flex-1">{children}</main>
      <MarketingFooter />
    </div>
  );
}
