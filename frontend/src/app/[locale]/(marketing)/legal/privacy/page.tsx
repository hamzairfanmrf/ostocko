import { getTranslations } from 'next-intl/server';
import { api } from '@/lib/api';
import { MarkdownContent } from '@/components/shared/MarkdownContent';

interface LegalContent {
  content: string | null;
  updatedAt: string | null;
}

async function getPrivacyPolicy(): Promise<LegalContent> {
  try {
    const response = await api.get<LegalContent>('/api/legal/privacy');
    return response.data;
  } catch {
    return { content: null, updatedAt: null };
  }
}

export default async function PrivacyPolicyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'marketing.legal' });
  const { content, updatedAt } = await getPrivacyPolicy();

  return (
    <div className="mx-auto max-w-[900px] px-6 lg:px-8 py-12">
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight text-foreground">
            {t('privacyTitle')}
          </h1>
          {updatedAt && (
            <p className="mt-2 text-sm text-muted-foreground">
              {t('lastUpdated', { date: new Date(updatedAt).toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' }) })}
            </p>
          )}
        </div>

        {content ? (
          <MarkdownContent content={content} />
        ) : (
          <div className="p-8 rounded-xl bg-card text-center">
            <p className="text-muted-foreground">
              {t('notAvailablePrivacy')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
