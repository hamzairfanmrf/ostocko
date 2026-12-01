'use client';

import { useState, useMemo } from 'react';
import { FormInput } from '@/components/shared/FormInput';
import { PhoneInput } from '@/components/shared/PhoneInput';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useUpdateProfile } from '@/hooks';
import { toast } from '@/lib/toast';
import { useTranslations } from 'next-intl';
import { ROUTES } from '@/constants/routes';
import { Link } from '@/i18n/routing';
import { profileSchema, type ProfileInput } from '@/schemas/profile';
import { EditableImage } from '@/components/shared/EditableImage';
import { DEFAULT_AVATAR } from '@/constants/assets';
import { IMAGE_UPLOAD, UPLOAD_ENDPOINTS } from '@/lib/image-upload';

export function ProfileView() {
  const t = useTranslations('profile');
  const tCommon = useTranslations('common');
  const tRoles = useTranslations('roles');
  const tUploads = useTranslations('uploads');
  const { user, refresh } = useAuth();
  const updateProfileMutation = useUpdateProfile();



  const [formData, setFormData] = useState<ProfileInput>({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    phone: user?.phone || '',
  });

  const [errors, setErrors] = useState<Partial<Record<keyof ProfileInput, string>>>({});

  const handleAvatarChange = async (url: string | null) => {
    if (!url) return;
    try {
      await updateProfileMutation.mutateAsync({
        firstName: user?.firstName ?? '',
        lastName: user?.lastName ?? '',
        phone: formData.phone || undefined,
        avatarUrl: url,
      });
      await refresh();
    } catch {
      toast.error(tUploads('failed'));
    }
  };

  const dirty = useMemo(
    () =>
      formData.firstName !== (user?.firstName ?? '') ||
      formData.lastName !== (user?.lastName ?? '') ||
      formData.phone !== (user?.phone ?? ''),
    [formData.firstName, formData.lastName, formData.phone, user?.firstName, user?.lastName, user?.phone],
  );

  const validate = (): boolean => {
    const result = profileSchema.safeParse(formData);
    if (!result.success) {
      const fieldErrors: Partial<Record<keyof ProfileInput, string>> = {};
      result.error.issues.forEach((err) => {
        if (err.path[0]) {
          fieldErrors[err.path[0] as keyof ProfileInput] = err.message;
        }
      });
      setErrors(fieldErrors);
      return false;
    }
    setErrors({});
    return true;
  };

  const handleChange = (field: keyof ProfileInput) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, [field]: e.target.value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handlePhoneChange = (value: string) => {
    setFormData((prev) => ({ ...prev, phone: value }));
    if (errors.phone) {
      setErrors((prev) => ({ ...prev, phone: undefined }));
    }
  };

  const handleSave = async () => {
    if (!dirty) return;
    if (!validate()) return;

    try {
      await updateProfileMutation.mutateAsync(formData);
      await refresh();
    } catch (error) {
      const { logger } = await import('@/lib/logger');
      logger.error('Failed to update profile', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const formatDate = (date: string | Date | null | undefined) => {
    if (!date) return tCommon('never');
    try {
      const dateObj = typeof date === 'string' ? new Date(date) : date;
      if (isNaN(dateObj.getTime())) return tCommon('never');
      return dateObj.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return tCommon('never');
    }
  };

  if (!user) {
    return <p className="text-muted-foreground">{t('loading')}</p>;
  }

  const displayName = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email;

  return (
    <Card className="overflow-hidden">
      {/* ── Identity header (unified SaaS: spinner overlay, preview on click, change via corner button) ── */}
      <div className="px-6 py-6 flex flex-col sm:flex-row items-center gap-5">
        <EditableImage
          value={user.avatarUrl ?? null}
          onChange={handleAvatarChange}
          endpoint={UPLOAD_ENDPOINTS.avatar}
          alt={displayName}
          fallback={DEFAULT_AVATAR}
          size={80}
          variant="circle"
          accept={IMAGE_UPLOAD.ACCEPT_IMAGE}
          preview
        />
        <div className="flex-1 min-w-0 text-center sm:text-left">
          <h1 className="text-2xl font-bold text-foreground truncate">{displayName}</h1>
          {user.createdAt && (
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-1.5">
              <span className="text-sm text-muted-foreground">
                {t('memberSinceLabel')}: {formatDate(user.createdAt)}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ── Divider ── */}
      <div className="border-t border-border" />

      {/* ── Body: editable details (left) + account info (right) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-border">
        {/* Editable details */}
        <div className="lg:col-span-2">
          <div className="px-6 py-5">
            <div className="mb-4">
              <h2 className="text-base font-semibold text-foreground">{t('personalInfo')}</h2>
              <p className="text-sm text-muted-foreground mt-0.5 font-normal">{t('personalInfoDesc')}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormInput
                label={t('firstNameLabel')}
                value={formData.firstName}
                onChange={handleChange('firstName')}
                onBlur={validate}
                error={errors.firstName}
              />
              <FormInput
                label={t('lastNameLabel')}
                value={formData.lastName}
                onChange={handleChange('lastName')}
                onBlur={validate}
                error={errors.lastName}
              />
              <PhoneInput
                label={t('phoneLabel')}
                value={formData.phone ?? ''}
                onChange={handlePhoneChange}
                onBlur={validate}
                error={errors.phone}
              />
            </div>
          </div>
        </div>

        {/* Account info */}
        <div className="lg:col-span-1">
          <div className="px-6 py-5">
            <h2 className="text-base font-semibold text-foreground mb-3">{t('accountInfo')}</h2>
            <div className="divide-y divide-border">
              <InfoRow label={t('emailLabel')}>
                {user.email}
              </InfoRow>
              {user.role && (
                <InfoRow label={t('roleLabel')}>
                  {tRoles(user.role.name)}
                </InfoRow>
              )}
              {user.organization && (
                <InfoRow
                  label={t('organizationLabel')}
                  rightElement={<ChevronRight size={22} className="text-muted-foreground shrink-0" />}
                >
                  <Link
                    href={ROUTES.SETTINGS_ORGANIZATION}
                    className="text-primary hover:underline truncate"
                  >
                    {user.organization.name}
                  </Link>
                </InfoRow>
              )}
              <InfoRow label={t('accountStatusLabel')}>
                <span
                  className={`status-badge inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                    user.isActive ? 'badge-success' : 'badge-destructive'
                  }`}
                >
                  {user.isActive ? t('active') : t('inactive')}
                </span>
              </InfoRow>
              <InfoRow label={t('memberSinceLabel')}>
                {formatDate(user.createdAt)}
              </InfoRow>
            </div>
          </div>
        </div>
      </div>

      {/* ── Footer ── */}
      <div className="px-6 py-4 border-t border-border flex justify-end">
        <Button
          variant="primary"
          isLoading={updateProfileMutation.isPending}
          disabled={!dirty}
          onClick={handleSave}
        >
          {tCommon('saveChanges')}
        </Button>
      </div>
    </Card>
  );
}

function InfoRow({
  label,
  children,
  rightElement,
}: {
  label: string;
  children: React.ReactNode;
  rightElement?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className="text-sm font-medium text-foreground truncate">{children}</div>
      </div>
      {rightElement}
    </div>
  );
}
