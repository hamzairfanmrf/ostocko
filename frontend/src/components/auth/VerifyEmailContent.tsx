'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle, XCircle } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { ROUTES } from '@/constants/routes';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { useVerifyEmail } from '@/hooks';
import { useTranslations } from 'next-intl';
import { useGetApiErrorMessage } from '@/lib/errors';

export function VerifyEmailContent() {
  const t = useTranslations('verifyEmail');
  const getApiErrorMessage = useGetApiErrorMessage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const verifyQuery = useVerifyEmail(token);

  if (!token) {
    return (
      <div className="flex flex-col items-center gap-4 text-center py-8">
        <div className="w-16 h-16 rounded-full flex items-center justify-center bg-destructive-subtle">
          <XCircle size={32} className="text-destructive" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold text-foreground">{t('failedTitle')}</h1>
          <p className="text-base text-muted-foreground">{t('noTokenProvided')}</p>
        </div>
        <Button onClick={() => router.push(ROUTES.PORTAL_LOGIN)}>{t('goToSignIn')}</Button>
      </div>
    );
  }

  if (verifyQuery.isPending) {
    return (
      <div className="flex flex-col items-center gap-4 py-12">
        <LoadingSpinner size="lg" />
        <p className="text-base text-muted-foreground">{t('verifying')}</p>
      </div>
    );
  }

  if (verifyQuery.isSuccess) {
    return (
      <div className="flex flex-col items-center gap-4 text-center py-8">
        <div className="w-16 h-16 rounded-full flex items-center justify-center bg-success-subtle">
          <CheckCircle size={32} className="text-success" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold text-foreground">{t('successTitle')}</h1>
          <p className="text-base text-muted-foreground">{t('successDesc')}</p>
        </div>
        <Button onClick={() => router.push(ROUTES.PORTAL_LOGIN)} size="lg" fullWidth>
          {t('signIn')}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-6 text-center py-8">
      <div className="w-16 h-16 rounded-full flex items-center justify-center bg-destructive-subtle">
        <XCircle size={32} className="text-destructive" />
      </div>
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-semibold text-foreground">{t('failedTitle')}</h1>
        <p className="text-base text-muted-foreground">{t('failedDesc')}</p>
        {verifyQuery.error && (
          <p className="text-sm text-destructive mt-2">
            {getApiErrorMessage(verifyQuery.error)}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-3 w-full max-w-sm">
        <Button variant="outline" onClick={() => router.push(ROUTES.PORTAL_LOGIN)} size="lg" fullWidth>
          {t('goToSignIn')}
        </Button>
      </div>
    </div>
  );
}
