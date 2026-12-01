'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter, useSearchParams } from 'next/navigation';
import { Link } from '@/i18n/routing';
import { Lock, Eye, EyeOff, CheckCircle, AlertCircle } from 'lucide-react';
import { toast } from '@/lib/toast';
import { useGetApiErrorMessage } from '@/lib/errors';
import { resetPasswordSchema, type ResetPasswordFormData } from '@/schemas/auth';
import { FormInput } from '@/components/shared/FormInput';
import { Button } from '@/components/shared/Button';
import { ROUTES } from '@/constants/routes';
import { useResetPassword } from '@/hooks';
import { useTranslations } from 'next-intl';

export function ResetPasswordForm() {
  const t = useTranslations('auth');
  const getApiErrorMessage = useGetApiErrorMessage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [resetSuccess, setResetSuccess] = useState(false);

  const resetMutation = useResetPassword();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
  });

  const onSubmit = (data: ResetPasswordFormData) => {
    if (!token) {
      toast.error(t('invalidResetLink'));
      return;
    }

    resetMutation.mutate(
      { token, password: data.password },
      {
        onSuccess: () => {
          setResetSuccess(true);
        },
        onError: (err: unknown) => {
          toast.error(getApiErrorMessage(err));
        },
      }
    );
  };

  if (!token) {
    return (
      <div className="space-y-8 text-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full flex items-center justify-center bg-destructive-subtle">
            <AlertCircle size={32} className="text-destructive" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold text-foreground">
              {t('invalidResetLink')}
            </h1>
            <p className="text-base text-muted-foreground">
              {t('resetLinkInvalid')}
            </p>
          </div>
        </div>
        <div className="space-y-3">
          <Link href={ROUTES.RESET_PASSWORD}>
            <Button variant="outline" fullWidth size="lg">
              {t('requestNewLink')}
            </Button>
          </Link>
          <Link href={ROUTES.PORTAL_LOGIN}>
            <Button fullWidth size="lg">
              {t('backToSignIn')}
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (resetSuccess) {
    return (
      <div className="space-y-8 text-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full flex items-center justify-center bg-success-subtle">
            <CheckCircle size={32} className="text-success" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold text-foreground">
              {t('passwordResetTitle')}
            </h1>
            <p className="text-base text-muted-foreground">
              {t('passwordResetSuccess')}
            </p>
          </div>
        </div>
        <Button fullWidth size="lg" onClick={() => router.push(ROUTES.PORTAL_LOGIN)}>
          {t('signIn')}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-2xl font-semibold text-foreground tracking-tight">
          {t('setNewPassword')}
        </h1>
        <p className="text-base text-muted-foreground">
          {t('enterNewPassword')}
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <FormInput variant="subtle"
          label={t('newPasswordLabel')}
          type={showPassword ? 'text' : 'password'}
          placeholder={t('passwordPlaceholder')}
          autoComplete="new-password"
          leftIcon={<Lock size={16} />}
          rightElement={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="text-muted-foreground hover:text-foreground transition-colors"
              tabIndex={-1}
              aria-label={showPassword ? t('hidePassword') : t('showPassword')}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          }
          error={errors.password?.message}
          helperText={t('passwordHelperText')}
          {...register('password')}
        />

        <FormInput variant="subtle"
          label={t('confirmNewPassword')}
          type={showConfirm ? 'text' : 'password'}
          placeholder={t('repeatPasswordPlaceholder')}
          autoComplete="new-password"
          leftIcon={<Lock size={16} />}
          rightElement={
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              className="text-muted-foreground hover:text-foreground transition-colors"
              tabIndex={-1}
              aria-label={showConfirm ? t('hidePassword') : t('showPassword')}
            >
              {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          }
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <Button type="submit" fullWidth size="lg" isLoading={resetMutation.isPending}>
          {t('resetPasswordButton')}
        </Button>
      </form>

      <div className="text-center">
        <Link href={ROUTES.PORTAL_LOGIN} className="text-sm text-muted-foreground hover:underline">
          {t('backToSignIn')}
        </Link>
      </div>
    </div>
  );
}
