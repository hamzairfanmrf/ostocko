'use client';

import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Mail, Store, Building2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  createOrganizationInviteSchema,
  type CreateOrganizationInviteInput,
} from '@/schemas/invitation';
import { useCreateOrgInvite } from '@/hooks/useOrgInvites';
import { FormSheet } from '@/components/shared/FormSheet';
import { FormInput } from '@/components/shared/FormInput';
import { OrgTypePicker } from '@/components/shared/OrgTypePicker';
import { InlineNotice } from '@/components/shared/InlineNotice';

interface InviteOrganizationSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

export function InviteOrganizationSheet({
  isOpen,
  onClose,
}: InviteOrganizationSheetProps) {
  const t = useTranslations('organizationInvites');
  const { mutate: createInvite, isPending } = useCreateOrgInvite();

  const {
    register,
    control,
    setValue,
    reset,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateOrganizationInviteInput>({
    resolver: zodResolver(createOrganizationInviteSchema),
    defaultValues: { email: '', organizationType: 'SUPPLIER' },
  });

  const watchedType = useWatch({ control, name: 'organizationType' });

  const onSubmit = (data: CreateOrganizationInviteInput) => {
    createInvite(data, {
      onSuccess: () => {
        reset({ email: '', organizationType: 'SUPPLIER' });
        onClose();
      },
    });
  };

  if (!isOpen) return null;

  return (
    <FormSheet
      title={t('title')}
      onClose={onClose}
      onSubmit={handleSubmit(onSubmit)}
      isSubmitting={isPending}
      submitLabel={t('sendInvite')}
    >
      <div className="space-y-5">
        <InlineNotice
          className="-mx-6 -mt-6"
          message={t('description')}
        />

        <FormInput
          label={t('emailLabel')}
          type="email"
          placeholder={t('emailPlaceholder')}
          leftIcon={<Mail size={16} />}
          error={errors.email?.message}
          {...register('email')}
        />

        <div>
          <span className="block text-sm font-medium mb-3 text-foreground">
            {t('typeLabel')}
          </span>
          <OrgTypePicker
            options={[
              {
                type: 'SUPPLIER',
                icon: Store,
                title: t('supplierOption'),
                desc: t('supplierDesc'),
              },
              {
                type: 'PHARMACY',
                icon: Building2,
                title: t('pharmacyOption'),
                desc: t('pharmacyDesc'),
              },
            ]}
            value={watchedType}
            onChange={(type) =>
              setValue(
                'organizationType',
                type as 'SUPPLIER' | 'PHARMACY',
                { shouldValidate: true },
              )
            }
            error={errors.organizationType?.message}
          />
        </div>
      </div>
    </FormSheet>
  );
}
