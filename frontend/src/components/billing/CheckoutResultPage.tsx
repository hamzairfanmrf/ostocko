'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/routing';
import { CheckCircle2, XCircle, ShieldCheck } from 'lucide-react';
import { PageContainer } from '@/components/shared/PageContainer';
import { Button } from '@/components/shared/Button';
import { ROUTES } from '@/constants/routes';

interface CheckoutResultPageProps {
  variant: 'success' | 'cancel';
}

export function CheckoutResultPage({ variant }: CheckoutResultPageProps) {
  const t = useTranslations('checkout');
  const router = useRouter();

  const isSuccess = variant === 'success';

  return (
    <PageContainer className="max-w-xl">
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <div
          className={`w-16 h-16 rounded-full flex items-center justify-center ${
            isSuccess
              ? 'bg-success/10'
              : 'bg-warning/10'
          }`}
        >
          {isSuccess ? (
            <CheckCircle2
              size={32}
              className="text-success"
              aria-hidden
            />
          ) : (
            <XCircle
              size={32}
              className="text-warning"
              aria-hidden
            />
          )}
        </div>

        <h1 className="text-xl sm:text-2xl font-semibold text-foreground">
          {isSuccess ? t('successTitle') : t('cancelTitle')}
        </h1>
        <p className="text-sm text-muted-foreground max-w-md">
          {isSuccess ? t('successDesc') : t('cancelDesc')}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {isSuccess ? (
            <Button onClick={() => router.push(ROUTES.DASHBOARD)}>
              {t('successGoToDashboard')}
            </Button>
          ) : (
            <>
              <Button onClick={() => router.push(ROUTES.BILLING_PRICING)}>
                {t('cancelBackToPricing')}
              </Button>
              <Button variant="outline" onClick={() => router.push(ROUTES.DASHBOARD)}>
                {t('successGoToDashboard')}
              </Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck size={14} aria-hidden />
          <span>{t('secureNote')}</span>
        </div>
      </div>
    </PageContainer>
  );
}