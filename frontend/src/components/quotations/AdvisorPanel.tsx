'use client';

import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { api } from '@/lib/api';
import { Button } from '@/components/shared/Button';
import { MarkdownContent } from '@/components/shared/MarkdownContent';

interface AdvisorSummary {
  available: boolean;
  summary: string | null;
  generatedAt: string;
}

/**
 * Optional AI purchasing advice. Hidden entirely when the AI gateway isn't
 * configured on the backend. The advice explains the recommendation engine's
 * plan — it never changes what the engine recommends.
 */
export function AdvisorPanel({ rfqId }: { rfqId: string }) {
  const t = useTranslations('comparison.advisor');
  const locale = useLocale();
  const [summary, setSummary] = useState<string | null>(null);

  const status = useQuery({
    queryKey: ['advisor', 'status'],
    queryFn: async () => (await api.get<{ available: boolean }>('/api/advisor/status')).data,
    staleTime: 5 * 60_000,
  });

  const ask = useMutation({
    mutationFn: async () =>
      (
        await api.post<AdvisorSummary>(
          `/api/rfqs/${rfqId}/comparison/advisor?locale=${locale === 'fr' ? 'fr' : 'en'}`,
          {},
        )
      ).data,
    onSuccess: (data) => setSummary(data.summary),
  });

  if (!status.data?.available) return null;

  return (
    <div className="mb-6 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-primary" />
          <div>
            <div className="text-sm font-semibold text-foreground">{t('title')}</div>
            <div className="text-[11px] text-muted-foreground">{t('subtitle')}</div>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={() => ask.mutate()} isLoading={ask.isPending}>
          {summary ? t('refresh') : t('ask')}
        </Button>
      </div>
      {ask.isError && <p className="mt-3 text-sm text-destructive">{t('error')}</p>}
      {summary && (
        <div className="mt-3 border-t border-border pt-3 text-sm">
          <MarkdownContent content={summary} className="prose-sm" />
          <p className="mt-2 text-[11px] text-muted-foreground">{t('disclaimer')}</p>
        </div>
      )}
    </div>
  );
}
