'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from '@/i18n/routing';
import { Mail, ArrowLeft, CheckCircle } from 'lucide-react';
import { toast } from '@/lib/toast';
import { useGetApiErrorMessage } from '@/lib/errors';
import { forgotPasswordSchema, type ForgotPasswordFormData } from '@/schemas/auth';
import { FormInput } from '@/components/shared/FormInput';
import { Button } from '@/components/shared/Button';
import { ROUTES } from '@/constants/routes';
import { useForgotPassword } from '@/hooks';
import { useTranslations } from 'next-intl';

export function ForgotPasswordForm() {
  const t = useTranslations('auth');
  const getApiErrorMessage = useGetApiErrorMessage();
  const [emailSent, setEmailSent] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState('');

  const forgotMutation = useForgotPassword();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = (data: ForgotPasswordFormData) => {
    forgotMutation.mutate(
      { email: data.email },
      {
        onSuccess: () => {
          setSubmittedEmail(data.email);
          setEmailSent(true);
        },
        onError: (err: unknown) => {
          toast.error(getApiErrorMessage(err));
        },
      }
    );
  };

  if (emailSent) {
    return (
      <div className="space-y-8 text-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full flex items-center justify-center bg-primary-subtle">
            <CheckCircle size={32} className="text-primary" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold text-foreground">
              {t('checkYourEmail')}
            </h1>
            <p className="text-base text-muted-foreground">
              {t('resetLinkSent')}
            </p>
            <p className="text-sm text-muted-foreground font-medium">
              {submittedEmail}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {t('didntReceiveEmail')}
          </p>
          <Button
            variant="outline"
            fullWidth
            size="lg"
            onClick={() => setEmailSent(false)}
          >
            {t('tryAnotherEmail')}
          </Button>
        </div>

        <Link href={ROUTES.PORTAL_LOGIN} className="flex items-center justify-center gap-2 hover:underline text-sm text-muted-foreground">
          <ArrowLeft size={14} />
          {t('backToSignIn')}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-semibold text-foreground tracking-tight">
          {t('forgotPasswordTitle')}
        </h1>
        <p className="text-base text-muted-foreground">
          {t('forgotPasswordSubtitle')}
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <FormInput variant="subtle"
          label={t('emailAddress')}
          type="email"
          placeholder={t('emailPlaceholder')}
          autoComplete="email"
          leftIcon={<Mail size={16} />}
          error={errors.email?.message}
          {...register('email')}
        />
        <Button type="submit" fullWidth size="lg" isLoading={forgotMutation.isPending}>
          {t('sendResetLink')}
        </Button>
      </form>

      <Link href={ROUTES.PORTAL_LOGIN} className="flex items-center justify-center gap-2 hover:underline text-sm text-muted-foreground">
        <ArrowLeft size={14} />
        {t('backToSignIn')}
      </Link>
    </div>
  );
}
