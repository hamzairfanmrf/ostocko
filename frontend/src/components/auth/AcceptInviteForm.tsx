'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter, useSearchParams } from 'next/navigation';
import { Link } from '@/i18n/routing';
import { Eye, EyeOff, Lock, User, Mail, AlertCircle, CheckCircle } from 'lucide-react';
import { acceptInviteSchema, type AcceptInviteFormData } from '@/schemas/auth';
import { FormInput } from '@/components/shared/FormInput';
import { Button } from '@/components/shared/Button';
import { ROUTES } from '@/constants/routes';
import { toast } from '@/lib/toast';
import { useGetApiErrorMessage } from '@/lib/errors';
import { useValidateInvite, useAcceptInvite } from '@/hooks';
import { useTranslations } from 'next-intl';

export function AcceptInviteForm() {
  const t = useTranslations('auth');
  const getApiErrorMessage = useGetApiErrorMessage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const validateQuery = useValidateInvite(token);
  const acceptMutation = useAcceptInvite();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AcceptInviteFormData>({
    resolver: zodResolver(acceptInviteSchema),
    mode: 'onBlur',
    defaultValues: { firstName: '', lastName: '', password: '', confirmPassword: '' },
  });

  const onSubmit = (data: AcceptInviteFormData) => {
    acceptMutation.mutate(
      { token, firstName: data.firstName, lastName: data.lastName, password: data.password },
      {
        onSuccess: () => {
          toast.success(t('accountCreatedSuccess'));
          router.push(ROUTES.PORTAL_LOGIN);
        },
        onError: (e: unknown) => {
          toast.error(getApiErrorMessage(e));
        },
      }
    );
  };

  const validating = validateQuery.isPending;
  const valid = validateQuery.data;
  const error = validateQuery.isError
    ? getApiErrorMessage(validateQuery.error)
    : (!token ? t('invalidToken') : '');

  if (validating) {
    return (
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin border-muted border-t-primary" />
        <p className="text-base text-muted-foreground">{t('validatingInvitation')}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <div className="w-16 h-16 rounded-full flex items-center justify-center bg-destructive-subtle">
          <AlertCircle size={32} className="text-destructive" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold text-foreground">
            {t('invalidInvitation')}
          </h1>
          <p className="text-base text-muted-foreground">{error}</p>
        </div>
        <Link href={ROUTES.PORTAL_LOGIN} className="text-primary hover:underline text-sm">{t('goToSignIn')}</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
          {t('acceptInvitationTitle')}
        </h1>
        <p className="text-base text-muted-foreground">
          {t('invitedToJoin')} <strong className="text-foreground">{valid?.orgName}</strong>
        </p>
      </div>

      <div className="rounded-card border p-4 flex items-center gap-3 border-border bg-info-subtle">
        <Mail size={16} className="text-info" />
        <span className="text-sm text-foreground">{valid?.email}</span>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <FormInput variant="subtle" label={t('firstName')} placeholder={t('firstNamePlaceholder')} leftIcon={<User size={16} />} error={errors.firstName?.message} {...register('firstName')} />
          <FormInput variant="subtle" label={t('lastName')} placeholder={t('lastNamePlaceholder')} error={errors.lastName?.message} {...register('lastName')} />
        </div>
        <FormInput variant="subtle" label={t('passwordLabel')} type={showPassword ? 'text' : 'password'} placeholder={t('passwordPlaceholder')} leftIcon={<Lock size={16} />}
          rightElement={<button type="button" onClick={() => setShowPassword((v) => !v)} className="text-muted-foreground hover:text-foreground transition-colors" tabIndex={-1} aria-label={showPassword ? t('hidePassword') : t('showPassword')}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>}
          error={errors.password?.message} helperText={t('passwordHelperText')} {...register('password')} />
        <FormInput variant="subtle" label={t('confirmPasswordLabel')} type={showConfirm ? 'text' : 'password'} placeholder={t('repeatPasswordPlaceholder')} leftIcon={<Lock size={16} />}
          rightElement={<button type="button" onClick={() => setShowConfirm((v) => !v)} className="text-muted-foreground hover:text-foreground transition-colors" tabIndex={-1} aria-label={showConfirm ? t('hidePassword') : t('showPassword')}>{showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}</button>}
          error={errors.confirmPassword?.message} {...register('confirmPassword')} />
        <Button type="submit" fullWidth size="lg" isLoading={acceptMutation.isPending} leftIcon={<CheckCircle size={16} />}>{t('acceptAndCreate')}</Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {t('alreadyHaveAccount')}{' '}
        <Link href={ROUTES.PORTAL_LOGIN} className="text-primary font-medium hover:underline">{t('signIn')}</Link>
      </p>
    </div>
  );
}
