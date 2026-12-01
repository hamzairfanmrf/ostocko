'use client';

import { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from '@/i18n/routing';
import { Link } from '@/i18n/routing';
import { useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Building2, Store, ChevronRight, ChevronLeft, AlertCircle, CheckCircle } from 'lucide-react';
import { toast } from '@/lib/toast';
import { useGetApiErrorMessage } from '@/lib/errors';
import { registerSchema, type RegisterFormData } from '@/schemas/auth';
import { FormInput } from '@/components/shared/FormInput';
import { Button } from '@/components/shared/Button';
import { OrgTypePicker } from '@/components/shared/OrgTypePicker';
import { InlineNotice } from '@/components/shared/InlineNotice';
import { ROUTES } from '@/constants/routes';
import { useRegister, useValidateOrgInvite } from '@/hooks';
import { usePublicPlatformSettings } from '@/hooks/usePublicSettings';
import { useTranslations } from 'next-intl';

const STEP_FIELDS: (keyof RegisterFormData)[][] = [
  ['firstName', 'lastName', 'email', 'password', 'confirmPassword'],
  ['orgName', 'orgType'],
  [],
];

export function RegisterForm() {
  const t = useTranslations('auth');
  const getApiErrorMessage = useGetApiErrorMessage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [step, setStep] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const stepsContainerRef = useRef<HTMLDivElement>(null);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);

  const registerMutation = useRegister();
  const { data: settings, isLoading: settingsLoading } = usePublicPlatformSettings();
  const validateOrgInvite = useValidateOrgInvite(token);

  const invitedType = validateOrgInvite.data?.organizationType ?? null;
  const isInvited = !!token && !!validateOrgInvite.data;
  const inviteValidating = !!token && validateOrgInvite.isPending;
  const inviteError = !!token && validateOrgInvite.isError;

  const STEPS = [t('stepAccount'), t('stepOrganization'), t('stepConfirm')] as const;

  const {
    register,
    trigger,
    watch,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    mode: 'onBlur',
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      password: '',
      confirmPassword: '',
      orgName: '',
      orgType: 'PHARMACY',
      orgPhone: '',
      orgAddress: '',
      orgState: '',
      orgCity: '',
      orgMunicipality: '',
      orgCountry: '',
      orgPinCode: '',
      orgWebsite: '',
      contactPerson: '',
      contactEmail: '',
      contactPhone: '',
    },
  });

  // eslint-disable-next-line react-hooks/incompatible-library
  const watchedValues = watch();

  // Prefill email + lock org type when arriving from an organization invite
  useEffect(() => {
    if (validateOrgInvite.data) {
      setValue('email', validateOrgInvite.data.email, { shouldValidate: true });
      setValue('orgType', validateOrgInvite.data.organizationType as 'PHARMACY' | 'SUPPLIER', { shouldValidate: true });
    }
  }, [validateOrgInvite.data, setValue]);

  // Auto-scroll stepper to active step on small screens
  useEffect(() => {
    const el = stepRefs.current[step];
    const container = stepsContainerRef.current;
    if (el && container) {
      const containerRect = container.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      if (elRect.left < containerRect.left || elRect.right > containerRect.right) {
        el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }
  }, [step]);

  const nextStep = async () => {
    const valid = await trigger(STEP_FIELDS[step]);
    if (valid) setStep((s) => s + 1);
  };

  const handleCreateAccount = () => {
    const data = getValues();

    registerMutation.mutate(
      {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        password: data.password,
        orgName: data.orgName,
        orgType: data.orgType,
        inviteToken: token || undefined,
      },
      {
        onSuccess: () => {
          const target = (ROUTES as unknown as { CONFIRM_EMAIL_WITH_EMAIL: (e: string) => string }).CONFIRM_EMAIL_WITH_EMAIL(data.email);
          router.push(target);
        },
        onError: (err: unknown) => {
          toast.error(getApiErrorMessage(err));
        },
      }
    );
  };

  const platformName = settings?.platformName ?? 'Platform';

  return (
    <div className="space-y-6 w-full max-w-full">
      <div className="space-y-0">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
          {t('createYourAccount')}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t('getStarted', { platformName })}
        </p>
      </div>

      {/* Organization invite: validating */}
      {inviteValidating && (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <div className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin border-muted border-t-primary" />
          <p className="text-base text-muted-foreground">{t('validatingInvitation')}</p>
        </div>
      )}

      {/* Organization invite: invalid / expired */}
      {inviteError && !inviteValidating && (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <div className="w-16 h-16 rounded-full flex items-center justify-center bg-destructive-subtle">
            <AlertCircle size={32} className="text-destructive" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold text-foreground">
              {t('invalidInvitation')}
            </h1>
            <p className="text-base text-muted-foreground">
              {validateOrgInvite.error instanceof Error ? validateOrgInvite.error.message : t('invalidToken')}
            </p>
          </div>
          <Link href={ROUTES.PORTAL_LOGIN} className="text-primary hover:underline text-sm">{t('goToSignIn')}</Link>
        </div>
      )}

      {/* Maintenance Mode Alert */}
      {settings?.maintenanceMode && (
        <div className="rounded-lg border border-orange-200 bg-orange-50 dark:border-orange-800 dark:bg-orange-950 p-4">
          <div className="flex gap-3">
            <AlertCircle className="h-5 w-5 text-orange-600 dark:text-orange-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-orange-900 dark:text-orange-100 mb-1">
                {t('platformUnderMaintenance')}
              </h3>
              <p className="text-sm text-orange-700 dark:text-orange-300">
                {settings.maintenanceMessage || 'The platform is currently under maintenance. Please try again later.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Registration Disabled Alert */}
      {!settingsLoading && settings && !settings.allowSelfRegistration && !settings.maintenanceMode && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950 p-4">
          <div className="flex gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-100 mb-1">
                {t('registrationDisabled')}
              </h3>
              <p className="text-sm text-amber-700 dark:text-amber-300">
                {t('selfRegistrationDisabled')}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Only show form if registration is allowed and not in maintenance */}
      {!settingsLoading && settings && settings.allowSelfRegistration && !settings.maintenanceMode && !inviteValidating && !inviteError && (
        <>
          {isInvited && (
            <div className="rounded-card border border-border bg-info-subtle p-4 flex items-start gap-3">
              <CheckCircle size={18} className="text-info flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">
                  {t('inviteWelcome', { platformName })}
                </p>
                {validateOrgInvite.data?.invitedByOrgName && (
                  <p className="text-sm text-foreground mt-0.5 font-medium">
                    {t('inviteInvitedBy', { name: validateOrgInvite.data.invitedByOrgName })}
                  </p>
                )}
                <p className="text-sm text-muted-foreground mt-0.5">
                  {t('inviteOrgLocked', { type: t(invitedType === 'SUPPLIER' ? 'supplierTypeLabel' : 'pharmacyTypeLabel') })}
                </p>
              </div>
            </div>
          )}

          <div ref={stepsContainerRef} className="flex items-center gap-1 sm:gap-0 w-full max-w-full overflow-x-auto scrollbar-hide flex-nowrap min-w-0 pb-1 -mx-1 px-1 scroll-smooth">
        {STEPS.map((label, i) => (
          <div key={label} ref={(el) => { stepRefs.current[i] = el; }} className="flex items-center shrink-0 min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-200 text-xs font-semibold ${i <= step ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}
              >
                {i < step ? (
                  <svg width="12" height="10" viewBox="0 0 12 10" fill="none">
                    <path d="M1 5l3 3 7-7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  i + 1
                )}
              </div>
              <span
                className={`text-xs truncate max-w-[72px] sm:max-w-none ${i === step ? 'text-foreground font-medium' : 'text-muted-foreground font-normal'}`}
              >
                {label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`mx-1.5 sm:mx-3 h-px w-4 sm:w-8 shrink-0 transition-colors duration-200 ${i < step ? 'bg-primary' : 'bg-border'}`} />
            )}
          </div>
        ))}
      </div>

      {step === 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormInput variant="subtle" label={t('firstName')} placeholder={t('firstNamePlaceholder')} autoComplete="given-name" error={errors.firstName?.message} {...register('firstName')} />
            <FormInput variant="subtle" label={t('lastName')} placeholder={t('lastNamePlaceholder')} autoComplete="family-name" error={errors.lastName?.message} {...register('lastName')} />
          </div>
          <FormInput variant="subtle" label={t('workEmail')} type="email" placeholder={t('emailPlaceholder')} autoComplete="email" error={errors.email?.message} disabled={isInvited} {...register('email')} />
          <FormInput variant="subtle" label={t('passwordLabel')} type={showPassword ? 'text' : 'password'} placeholder={t('passwordPlaceholder')} autoComplete="new-password" rightElement={<button type="button" onClick={() => setShowPassword((v) => !v)} className="text-muted-foreground hover:text-foreground transition-colors" tabIndex={-1} aria-label={showPassword ? t('hidePassword') : t('showPassword')}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>} error={errors.password?.message} helperText={t('passwordHelperText')} {...register('password')} />
          <FormInput variant="subtle" label={t('confirmPasswordLabel')} type={showConfirm ? 'text' : 'password'} placeholder={t('repeatPasswordPlaceholder')} autoComplete="new-password" rightElement={<button type="button" onClick={() => setShowConfirm((v) => !v)} className="text-muted-foreground hover:text-foreground transition-colors" tabIndex={-1} aria-label={showConfirm ? t('hidePassword') : t('showPassword')}>{showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}</button>} error={errors.confirmPassword?.message} {...register('confirmPassword')} />
          <Button type="button" fullWidth size="lg" onClick={nextStep} rightIcon={<ChevronRight size={16} />}>{t('next')}</Button>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <FormInput variant="subtle" label={t('organizationName')} placeholder={t('organizationNamePlaceholder')} error={errors.orgName?.message} {...register('orgName')} />
          
          <div>
            <label className="block text-sm font-medium mb-3 text-foreground">
              {t('organization')}
            </label>
            {isInvited ? (
              <div className="rounded-card border border-border bg-muted/40 p-4 flex items-center gap-3">
                <CheckCircle size={18} className="text-info flex-shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {watchedValues.orgType === 'PHARMACY' ? t('pharmacyTypeLabel') : t('supplierTypeLabel')}
                  </p>
                  <p className="text-xs text-muted-foreground">{t('inviteTypeLocked')}</p>
                </div>
              </div>
            ) : (
              <OrgTypePicker
                options={[
                  {
                    type: 'PHARMACY',
                    icon: Building2,
                    title: t('pharmacyOption'),
                    desc: t('pharmacyDesc'),
                  },
                  {
                    type: 'SUPPLIER',
                    icon: Store,
                    title: t('supplierOption'),
                    desc: t('supplierDesc'),
                  },
                ]}
                value={watchedValues.orgType}
                onChange={(type) =>
                  setValue('orgType', type as 'PHARMACY' | 'SUPPLIER', {
                    shouldValidate: true,
                  })
                }
                error={errors.orgType?.message}
              />
            )}
            {errors.orgType && (
              <p className="mt-2 text-xs text-destructive">{errors.orgType.message}</p>
            )}
            {!isInvited && (
              <div className="mt-3">
                <InlineNotice variant="warning" message={t('orgTypeCannotChange')} />
              </div>
            )}
          </div>
          
          <div className="flex gap-3 w-full">
            <Button type="button" variant="outline" size="lg" className="shrink-0" onClick={() => setStep(0)} leftIcon={<ChevronLeft size={16} />}>{t('back')}</Button>
            <Button type="button" fullWidth size="lg" className="min-w-0 whitespace-nowrap" onClick={nextStep} rightIcon={<ChevronRight size={16} />}>{t('next')}</Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4 w-full max-w-full">
          <div className="rounded-card border border-border bg-card p-4 sm:p-5 space-y-3 w-full max-w-full overflow-hidden">
            <p className="text-sm font-semibold text-foreground">{t('reviewYourDetails')}</p>
            <div className="space-y-0 divide-y divide-border">
              {[
                { label: t('nameLabel2'), value: `${watchedValues.firstName} ${watchedValues.lastName}` },
                { label: t('emailAddress'), value: watchedValues.email },
                { label: t('organizationLabel'), value: watchedValues.orgName },
                { label: t('typeLabel'), value: watchedValues.orgType === 'PHARMACY' ? t('pharmacyTypeLabel') : t('supplierTypeLabel') },
              ].map((item) => (
                <div key={item.label} className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-1 sm:gap-4 py-3 sm:py-2.5 min-w-0">
                  <span className="text-sm text-muted-foreground shrink-0">{item.label}</span>
                  <span className="text-sm font-medium text-foreground break-all sm:text-right min-w-0 text-left">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
          <InlineNotice variant="info" message={t('profileCompletionHint')} />
          <p className="text-center text-xs text-muted-foreground break-words px-2">
            {t('termsText')}{' '}
            <Link href={ROUTES.LEGAL_TERMS} target="_blank" className="text-primary hover:underline whitespace-nowrap">{t('termsOfService')}</Link> {t('and')}{' '}
            <Link href={ROUTES.LEGAL_PRIVACY} target="_blank" className="text-primary hover:underline whitespace-nowrap">{t('privacyPolicy')}</Link>
          </p>
          <div className="flex gap-3 w-full">
            <Button type="button" variant="outline" size="lg" className="shrink-0" onClick={() => setStep(1)} leftIcon={<ChevronLeft size={16} />}>{t('back')}</Button>
            <Button type="button" fullWidth size="lg" className="min-w-0 whitespace-nowrap text-sm sm:text-base" isLoading={registerMutation.isPending} onClick={handleCreateAccount}>{t('createAccount')}</Button>
          </div>
        </div>
      )}

      <p className="text-center text-sm text-muted-foreground">
        {t('alreadyHaveAccount')}{' '}
        <Link href={ROUTES.PORTAL_LOGIN} className="text-primary font-medium hover:underline">{t('signIn')}</Link>
      </p>
        </>
      )}
    </div>
  );
}
