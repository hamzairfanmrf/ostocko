'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from '@/i18n/routing';
import { Link } from '@/i18n/routing';
import { Eye, EyeOff, Mail, Lock } from 'lucide-react';
import { toast } from '@/lib/toast';
import { ApiError } from '@/lib/api';
import { TwoFactorStep, RecoveryCodes, type TwoFactorChallenge } from './TwoFactorStep';
import { useGetApiErrorMessage } from '@/lib/errors';
import { loginSchema, type LoginFormData } from '@/schemas/auth';
import { FormInput } from '@/components/shared/FormInput';
import { Button } from '@/components/shared/Button';
import { ROUTES } from '@/constants/routes';
import { useAuth, isOrganizationSuspended } from '@/lib/auth';
import { useTranslations } from 'next-intl';
import { usePublicPlatformSettings } from '@/hooks';
import { MaintenanceAlert } from './MaintenanceAlert';
import { Separator } from '@radix-ui/react-select';

type Variant = 'admin' | 'portal';

interface AuthFormProps {
  variant: Variant;
}

type LoginResult = Awaited<ReturnType<ReturnType<typeof useAuth>['login']>>;

export function AuthForm({ variant }: AuthFormProps) {
  const t = useTranslations('auth');
  const getApiErrorMessage = useGetApiErrorMessage();
  const router = useRouter();
  const { isAuthenticated, isLoading, login, user } = useAuth();
  const { data: publicSettings } = usePublicPlatformSettings();
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Two-step sign-in (platform admins): the credentials are kept in memory
  // only while the code is being entered.
  const [challenge, setChallenge] = useState<TwoFactorChallenge | null>(null);
  const [credentials, setCredentials] = useState<LoginFormData | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  // Keeps the "already signed in → dashboard" redirect from skipping the
  // recovery-codes screen right after setup.
  const [holdRedirect, setHoldRedirect] = useState(false);

  const isAdmin = variant === 'admin';
  const userType = isAdmin ? 'PLATFORM' : 'ORGANIZATION';

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  useEffect(() => {
    if (!isLoading && isAuthenticated && !holdRedirect) {
      if (user && isOrganizationSuspended(user)) {
        router.replace(ROUTES.SUSPENDED);
      } else if (isAdmin) {
        router.replace(ROUTES.ADMIN_DASHBOARD);
      } else {
        router.replace(ROUTES.DASHBOARD);
      }
    }
  }, [isLoading, isAuthenticated, user, router, isAdmin, holdRedirect]);

  if (publicSettings?.maintenanceMode) {
    return <MaintenanceAlert />;
  }

  const goToApp = (result: LoginResult) => {
    if (result?.suspended) {
      router.push(ROUTES.SUSPENDED);
      return;
    }
    if (isAdmin) {
      if (result?.userType === 'PLATFORM') {
        router.push(ROUTES.ADMIN_DASHBOARD);
      } else {
        toast.error(t('invalidEmailOrPassword'));
      }
    } else if (result?.userType === 'ORGANIZATION') {
      router.push(result.isFirstLogin ? ROUTES.BILLING_PRICING : ROUTES.DASHBOARD);
    } else {
      toast.error(t('invalidEmailOrPassword'));
    }
  };

  const signIn = async (data: LoginFormData, totpCode?: string) => {
    setIsSubmitting(true);
    // Set before the request: the network round-trip gives React time to
    // apply it before the session appears.
    setHoldRedirect(challenge?.mode === 'setup');
    try {
      const result = await login(data.email, data.password, userType, totpCode);
      if (result?.recoveryCodes?.length) {
        // Setup just completed: show the recovery codes before moving on.
        setRecoveryCodes(result.recoveryCodes);
        return;
      }
      setHoldRedirect(false);
      goToApp(result);
    } catch (err: unknown) {
      setHoldRedirect(false);
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === 'TWO_FACTOR_SETUP_REQUIRED' || code === 'TWO_FACTOR_REQUIRED') {
        const details = (err as ApiError).details as { secret?: string; otpauthUrl?: string } | undefined;
        setCredentials(data);
        setChallenge({ mode: code === 'TWO_FACTOR_SETUP_REQUIRED' ? 'setup' : 'code', secret: details?.secret, otpauthUrl: details?.otpauthUrl });
      } else if (code === 'EMAIL_NOT_VERIFIED') {
        toast.error('You need to verify your account. Please check your email.');
        const target = (ROUTES as unknown as { CONFIRM_EMAIL_WITH_EMAIL: (e: string) => string }).CONFIRM_EMAIL_WITH_EMAIL(data.email);
        router.push(target);
      } else {
        toast.error(getApiErrorMessage(err));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const onSubmit = (data: LoginFormData) => signIn(data);

  if (recoveryCodes) {
    return (
      <RecoveryCodes
        codes={recoveryCodes}
        onDone={() => {
          setHoldRedirect(false);
          router.push(isAdmin ? ROUTES.ADMIN_DASHBOARD : ROUTES.DASHBOARD);
        }}
      />
    );
  }

  if (challenge && credentials) {
    return (
      <TwoFactorStep
        challenge={challenge}
        isSubmitting={isSubmitting}
        onSubmit={(code) => signIn(credentials, code)}
        onBack={() => { setChallenge(null); setCredentials(null); }}
      />
    );
  }

  const title = isAdmin ? t('adminLogin') : t('welcomeBack');
  const platformName = publicSettings?.platformName ?? 'Platform';
  const subtitle = isAdmin ? t('adminSignInSubtitle', { platformName }) : t('signInToOrganization');
  const emailPlaceholder = isAdmin ? t('adminEmailPlaceholder') : t('emailPlaceholder');
  const footerLinkHref = isAdmin ? ROUTES.PORTAL_LOGIN : ROUTES.ADMIN_LOGIN;
  const footerLinkLabel = isAdmin ? t('organizationSignInPrompt') : t('portalAdminSignIn');

  return (
    <div className="space-y-8">
      <div className="space-y-0">
        <h1 className="text-foreground font-display text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <FormInput
          variant="subtle"
          label={isAdmin ? t('emailLabel') : t('emailAddress')}
          type="email"
          placeholder={emailPlaceholder}
          autoComplete="email"
          leftIcon={<Mail size={16} />}
          error={errors.email?.message}
          {...register('email')}
        />

        <FormInput
          variant="subtle"
          label={t('passwordLabel')}
          type={showPassword ? 'text' : 'password'}
          placeholder={t('enterYourPassword')}
          autoComplete="current-password"
          leftIcon={<Lock size={16} />}
          rightElement={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1"
              tabIndex={-1}
              aria-label={showPassword ? t('hidePassword') : t('showPassword')}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          }
          error={errors.password?.message}
          {...register('password')}
        />

        <div className="flex items-center justify-between">
          <Link href={ROUTES.RESET_PASSWORD} className="text-sm text-primary hover:underline">
            {t('forgotPasswordQuestion')}
          </Link>
        </div>

        <Button type="submit" fullWidth isLoading={isSubmitting} size="lg">
          {t('signIn')}
        </Button>
      </form>

      {!isAdmin && (
        <div className="relative flex justify-center gap-1 bg-background text-muted-foreground text-xs">
          <span>{t('newToPlatform')}</span>
          <Link href={ROUTES.REGISTER} className="text-primary underline">
            {t('createAnAccount')}
          </Link>
        </div>
      )}

      {!isAdmin && <Separator className="bg-border/30 h-px" />}

      <div className="text-center">
        <Link href={footerLinkHref} className="text-sm text-muted-foreground hover:underline">
          {footerLinkLabel}
        </Link>
      </div>
    </div>
  );
}
