'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import {
  FormSheet,
  FormInput,
  FormTextarea,
} from '@/components/shared';
import { updateRfqMetaSchema, type UpdateRfqMetaFormData } from '@/schemas/rfq';
import { useUpdateRfqMeta } from '@/hooks/useRFQs';
import type { Rfq } from '@/types/rfq';

interface RfqMetaEditSheetProps {
  rfq: Rfq;
  onClose: () => void;
}

export function RfqMetaEditSheet({ rfq, onClose }: RfqMetaEditSheetProps) {
  const t = useTranslations('procurement');
  const updateMeta = useUpdateRfqMeta();

  const { register, handleSubmit, reset, formState: { errors } } =
    useForm<UpdateRfqMetaFormData>({
      resolver: zodResolver(updateRfqMetaSchema),
      defaultValues: {
        title: rfq.title,
        description: rfq.description ?? '',
        deadline: rfq.deadline ? new Date(rfq.deadline).toISOString().split('T')[0] : '',
        requiredDeliveryDate: rfq.requiredDeliveryDate ? new Date(rfq.requiredDeliveryDate).toISOString().split('T')[0] : '',
        maxQuotations: rfq.maxQuotations ?? undefined,
      },
    });

  // Re-sync if rfq object updates while sheet is open
  useEffect(() => {
    reset({
      title: rfq.title,
      description: rfq.description ?? '',
      deadline: rfq.deadline ? new Date(rfq.deadline).toISOString().split('T')[0] : '',
      requiredDeliveryDate: rfq.requiredDeliveryDate ? new Date(rfq.requiredDeliveryDate).toISOString().split('T')[0] : '',
      maxQuotations: rfq.maxQuotations ?? undefined,
    });
  }, [rfq, reset]);

  const onSubmit = handleSubmit((data) => {
    const payload = {
      title: data.title,
      description: data.description || undefined,
      deadline: data.deadline ? new Date(data.deadline).toISOString() : undefined,
      requiredDeliveryDate: data.requiredDeliveryDate ? new Date(data.requiredDeliveryDate).toISOString() : undefined,
      maxQuotations: data.maxQuotations || undefined,
    };

    updateMeta.mutate(
      { id: rfq.id, data: payload },
      {
        onSuccess: () => {
          onClose();
        },
      }
    );
  });

  const isUrgent = rfq.type === 'URGENT';

  return (
    <FormSheet
      title={t('editRequestDetails')}
      onClose={onClose}
      onSubmit={onSubmit}
      isSubmitting={updateMeta.isPending}
      submitLabel={updateMeta.isPending ? t('saving') : t('save')}
      width="w-[520px]"
    >
      <FormInput
        label={t('requestTitle')}
        error={errors.title?.message}
        {...register('title')}
      />

      <FormTextarea
        label={t('description')}
        placeholder={t('descriptionPlaceholder')}
        rows={3}
        error={errors.description?.message}
        {...register('description')}
      />

      {!isUrgent && (
        <div className="grid grid-cols-2 gap-4">
          <FormInput
            type="date"
            label={t('responseDeadline')}
            error={errors.deadline?.message}
            {...register('deadline')}
          />
          <FormInput
            type="date"
            label={t('requiredDeliveryDate')}
            error={errors.requiredDeliveryDate?.message}
            {...register('requiredDeliveryDate')}
          />
        </div>
      )}

      {isUrgent && (
        <FormInput
          label={t('maxQuotations')}
          type="number"
          min={1}
          error={errors.maxQuotations?.message}
          {...register('maxQuotations', { setValueAs: (v) => (v === '' || v == null ? undefined : Number(v)) })}
        />
      )}
    </FormSheet>
  );
}
