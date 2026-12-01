'use client';

import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from './Button';
import { logger } from '@/lib/logger';
import { useRouter } from '@/i18n/routing';

interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
  title?: string;
  description?: string;
}

export function RouteError({
  error,
  reset,
  title,
  description,
}: RouteErrorProps) {
  const tCommon = useTranslations('common');
  const router = useRouter();
  const displayTitle = title ?? tCommon('somethingWentWrong');

  useEffect(() => {
    // Log to error tracking service
    logger.error('Route error caught', {
      message: error.message,
      stack: error.stack,
      digest: error.digest,
    });
  }, [error]);

  return (
    <div className="flex items-center justify-center min-h-[400px] p-6">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="w-20 h-20 rounded-full bg-destructive-subtle flex items-center justify-center mx-auto">
          <AlertTriangle size={48} className="text-destructive" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold text-foreground">{displayTitle}</h2>
          <p className="text-base text-muted-foreground">
            {description || error.message || tCommon('unexpectedErrorDesc')}
          </p>
          {process.env.NODE_ENV === 'development' && error.digest && (
            <p className="text-xs text-muted-foreground mt-2">{tCommon('errorId')}: {error.digest}</p>
          )}
        </div>
        <div className="flex gap-3 justify-center">
          <Button variant="outline" onClick={() => router.push('/app/dashboard')}>
            {tCommon('goToDashboard')}
          </Button>
          <Button variant="primary" onClick={reset}>
            {tCommon('tryAgain')}
          </Button>
        </div>
      </div>
    </div>
  );
}
