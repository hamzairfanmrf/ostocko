/* eslint-disable react-hooks/set-state-in-effect */
'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams, useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Loader2, Mail } from 'lucide-react';
import { toast } from '@/lib/toast';
import { useGetApiErrorMessage } from '@/lib/errors';
import { Button } from '@/components/shared/Button';
import { ROUTES } from '@/constants/routes';
import { useResendVerification, useResendCooldown } from '@/hooks';

export function ConfirmEmailForm() {
  const t = useTranslations('auth');
  const getApiErrorMessage = useGetApiErrorMessage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const params = useParams() as { email?: string | string[] };

  const paramEmail = (() => {
    const raw = params?.email;
    if (Array.isArray(raw)) return raw[0] ? decodeURIComponent(raw[0]) : '';
    if (typeof raw === 'string' && raw) return decodeURIComponent(raw);
    return '';
  })();

  const queryEmail = searchParams.get('email') ?? '';
  const email = paramEmail || queryEmail || '';

  const [hasRedirectedLegacy, setHasRedirectedLegacy] = useState(false);

  // If legacy ?email= is used, silently migrate to clean path URL
  useEffect(() => {
    if (!hasRedirectedLegacy && !paramEmail && queryEmail) {
      setHasRedirectedLegacy(true);
      const clean = (ROUTES as unknown as { CONFIRM_EMAIL_WITH_EMAIL: (e: string) => string }).CONFIRM_EMAIL_WITH_EMAIL(queryEmail);
      router.replace(clean);
    }
  }, [paramEmail, queryEmail, hasRedirectedLegacy, router]);

  const resendMutation = useResendVerification();
  const { secondsLeft, isActive: isCooldown, start: startCooldown } = useResendCooldown(60);

  const handleResend = () => {
    if (!email) {
      toast.error(t('invalidEmailOrPassword'));
      return;
    }
    resendMutation.mutate(email, {
      onSuccess: (data) => {
        toast.success(t('verificationResent'));
        startCooldown(data.retryAfterSeconds);
      },
      onError: (error: Error) => toast.error(getApiErrorMessage(error)),
    });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="w-16 h-16 rounded-full flex items-center justify-center bg-info-subtle">
          <Mail size={32} className="text-info" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold text-foreground tracking-tight">
            {t('checkYourEmail')}
          </h1>
          <p className="text-base text-muted-foreground">
            You need to verify your account. {t('sentVerificationLink')}
            {email && <span className="text-foreground font-medium">{email}</span>}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('clickLinkToVerify')}
          </p>
        </div>
      </div>

      <Button fullWidth size="lg" onClick={() => router.push(ROUTES.PORTAL_LOGIN)}>
        {t('goToSignIn')}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        {t('didntReceiveEmail')}
        <button
          onClick={handleResend}
          disabled={resendMutation.isPending || isCooldown || !email}
          className="inline-flex items-center gap-1 bg-transparent border-0 cursor-pointer text-primary hover:underline disabled:opacity-60 disabled:cursor-not-allowed ml-1"
        >
          {resendMutation.isPending ? (
            <Loader2 size={12} className="animate-spin" />
          ) : null}
          {isCooldown
            ? t('resendIn', { seconds: secondsLeft })
            : t('tryAgain')}
        </button>
        .
      </p>
    </div>
  );
}
