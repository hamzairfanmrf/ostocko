'use client';
import { useRef, useState } from 'react';
import { FileSpreadsheet, Trash2, Upload } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { Link, useRouter } from '@/i18n/routing';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent, CardHeader } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { EmptyState } from '@/components/shared/EmptyState';
import { Pagination } from '@/components/shared/Pagination';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { MarketplaceAccessGuard } from '@/components/verification/MarketplaceAccessGuard';
import { useFormatters } from '@/hooks/useFormatters';
import { useAuth } from '@/lib/auth';
import { useCreatePriceCheck, useDeletePriceCheck, usePriceCheckCapabilities, usePriceChecks, type PriceCheckSummary } from '@/hooks/useSourcing';

const ACCEPT = '.xlsx,.xls,.xlsm,.ods,.csv,.tsv,.pdf,.jpg,.jpeg,.png,.webp';

export default function PriceChecksPage() {
  const t = useTranslations('priceChecks');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const { can } = useAuth();
  const { formatCurrency } = useFormatters();
  const [page, setPage] = useState(1);
  const [mode, setMode] = useState<'file' | 'paste'>('file');
  const [text, setText] = useState('');
  const [dragging, setDragging] = useState(false);
  const [toDelete, setToDelete] = useState<PriceCheckSummary | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const { data, isLoading, isError, refetch } = usePriceChecks(page);
  const { mutate: create, isPending } = useCreatePriceCheck();
  const { mutate: remove, isPending: isDeleting } = useDeletePriceCheck();
  const canCreate = can('rfq.create');
  const { data: capabilities } = usePriceCheckCapabilities();
  const scansUnavailable = capabilities ? !capabilities.scansAndPhotos : false;

  const submit = (input: { file?: File; text?: string }) =>
    create(input, { onSuccess: (created) => created && router.push(`/app/price-checks/${created.id}`) });

  const rows = data?.data ?? [];

  return (
    <MarketplaceAccessGuard>
      <PageContainer>
        <PageHeader title={t('title')} description={t('description')} breadcrumb={[{ label: t('title') }]} />

        {canCreate && (
          <Card className="mb-6">
            <CardHeader
              title={t('newCheck')}
              subtitle={t('newCheckHint')}
              action={
                <div className="flex items-center rounded-md border border-border overflow-hidden text-xs">
                  {(['file', 'paste'] as const).map((m) => (
                    <button key={m} type="button" onClick={() => setMode(m)} className={`px-3 py-1.5 transition-colors ${mode === m ? 'bg-muted text-foreground font-medium' : 'text-muted-foreground hover:text-foreground'}`}>
                      {t(m === 'file' ? 'modeFile' : 'modePaste')}
                    </button>
                  ))}
                </div>
              }
            />
            <CardContent>
              {mode === 'file' ? (
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f && !isPending) submit({ file: f }); }}
                  className={`flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors ${dragging ? 'border-primary bg-primary/5' : 'border-border'}`}
                >
                  <FileSpreadsheet size={28} className="text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium text-foreground">{t('dropTitle')}</p>
                    <p className="text-xs text-muted-foreground mt-1">{t('dropHint')}</p>
                    {scansUnavailable && <p className="text-xs text-warning mt-1">{t('scansUnavailable')}</p>}
                  </div>
                  <input ref={fileInput} type="file" accept={ACCEPT} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) submit({ file: f }); }} />
                  <Button variant="primary" size="sm" leftIcon={<Upload size={15} />} isLoading={isPending} onClick={() => fileInput.current?.click()}>
                    {t('chooseFile')}
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    rows={7}
                    placeholder={t('pastePlaceholder')}
                    className="w-full rounded-input border border-border bg-transparent px-3 py-2 text-sm font-mono outline-none focus:ring-2 focus:ring-ring placeholder:text-muted-foreground"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-muted-foreground">{t('pasteHint')}</p>
                    <Button variant="primary" size="sm" isLoading={isPending} disabled={!text.trim()} onClick={() => submit({ text })}>
                      {t('compare')}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader title={t('history')} />
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-6 space-y-3">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-10 rounded bg-muted animate-pulse" />)}</div>
            ) : isError ? (
              <EmptyState icon={FileSpreadsheet} title={t('failedToLoad')} variant="error" cta={{ label: tCommon('tryAgain'), onClick: () => refetch() }} />
            ) : rows.length === 0 ? (
              <EmptyState icon={FileSpreadsheet} title={t('emptyTitle')} description={t('emptyDesc')} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th className="px-4 py-2.5 font-medium">{t('colName')}</th>
                      <th className="px-4 py-2.5 font-medium">{t('colDate')}</th>
                      <th className="px-4 py-2.5 font-medium text-right">{t('colMatched')}</th>
                      <th className="px-4 py-2.5 font-medium text-right">{t('colCurrentTotal')}</th>
                      <th className="px-4 py-2.5 font-medium text-right">{t('colSavings')}</th>
                      <th className="px-4 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} className="border-b border-border last:border-0 hover:bg-muted/40">
                        <td className="px-4 py-3">
                          <Link href={`/app/price-checks/${r.id}`} className="font-medium text-foreground hover:underline">{r.name}</Link>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{new Date(r.createdAt).toLocaleDateString(locale)}</td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {r.status === 'PROCESSING' ? <span className="text-info">{t('statusProcessing')}</span> : r.status === 'FAILED' ? <span className="text-destructive">{t('statusFailed')}</span> : <>{r.matchedCount} / {r.lineCount}</>}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">{formatCurrency(r.currentTotal, r.currency)}</td>
                        <td className={`px-4 py-3 text-right tabular-nums whitespace-nowrap font-medium ${r.potentialSavings > 0 ? 'text-success' : 'text-muted-foreground'}`}>
                          {r.potentialSavings > 0 ? formatCurrency(r.potentialSavings, r.currency) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canCreate && (
                            <button type="button" aria-label={tCommon('delete')} onClick={() => setToDelete(r)} className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-muted">
                              <Trash2 size={15} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
        {(data?.meta?.totalPages ?? 1) > 1 && (
          <div className="pt-4">
            <Pagination currentPage={page} totalPages={data?.meta?.totalPages ?? 1} pageSize={20} totalItems={data?.meta?.total} onPageChange={setPage} />
          </div>
        )}

        <ConfirmDialog isOpen={!!toDelete} onClose={() => setToDelete(null)} onConfirm={() => toDelete && remove(toDelete.id, { onSuccess: () => setToDelete(null) })} title={t('deleteTitle')} message={t('deleteMessage', { name: toDelete?.name ?? '' })} confirmLabel={tCommon('delete')} variant="danger" isLoading={isDeleting} />
      </PageContainer>
    </MarketplaceAccessGuard>
  );
}
