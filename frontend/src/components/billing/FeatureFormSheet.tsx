'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useForm, type FieldError } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { FormSelectField } from '@/components/shared/FormSelectField';
import { useUpdateFeature } from '@/hooks';
import {
  updateFeatureSchema,
  type UpdateFeatureFormValues,
  type UpdateFeatureInput,
} from '@/schemas';
import type { Feature } from '@/types/billing';

function Switch({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? 'bg-primary' : 'bg-muted-foreground/30'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

interface FeatureFormSheetProps {
  isOpen: boolean;
  feature: Feature | null;
  onClose: () => void;
}

export function FeatureFormSheet({
  isOpen,
  feature,
  onClose,
}: FeatureFormSheetProps) {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');

  const updateMutation = useUpdateFeature();

  const form = useForm<UpdateFeatureFormValues>({
    resolver: zodResolver(updateFeatureSchema),
    defaultValues: {
      name: '',
      description: '',
      status: 'ACTIVE',
      supportsLimit: false,
    },
  });

  useEffect(() => {
    if (!isOpen || !feature) return;
    form.reset({
      name: feature.name,
      description: feature.description ?? '',
      status: feature.status,
      supportsLimit: feature.supportsLimit,
    });
  }, [isOpen, feature, form]);

  const errors = form.formState.errors as Record<string, FieldError | undefined>;
  // eslint-disable-next-line react-hooks/incompatible-library
  const watchSupportsLimit = !!form.watch('supportsLimit');

  if (!isOpen) return null;

  const statusOptions = [
    { value: 'ACTIVE', label: t('activeStatus') },
    { value: 'INACTIVE', label: t('inactiveStatus') },
  ];



  const handleSubmit = (data: UpdateFeatureFormValues) => {
    if (!feature) return;
    const payload = {
      ...data,
    };
    updateMutation.mutate(
      { id: feature.id, data: payload as UpdateFeatureInput },
      { onSuccess: onClose },
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[560px] bg-card shadow-2xl flex flex-col max-w-full">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">
            {t('editFeatureTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <form
          id="feature-form-sheet"
          onSubmit={form.handleSubmit(handleSubmit)}
          className="flex-1 overflow-y-auto px-6 py-6 space-y-5"
        >
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground block">
              {t('featureKeyLabel')}
            </label>
            <div className="px-3 py-2 rounded-input border border-input bg-card text-sm font-mono text-muted-foreground">
              {feature?.key}
            </div>
            <p className="text-xs text-muted-foreground">{t('featureKeyHint')}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <FormInput
              label={t('featureNameLabel')}
              placeholder={t('featureNamePlaceholder')}
              error={errors.name?.message}
              {...form.register('name')}
            />
            <FormSelectField
              label={t('featureStatusLabel')}
              name="status"
              control={form.control}
              error={errors.status}
              options={statusOptions}
            />
          </div>

          <FormTextarea
            label={t('featureDescriptionLabel')}
            placeholder={t('featureDescriptionPlaceholder')}
            error={errors.description?.message}
            rows={3}
            {...form.register('description')}
          />

          <div className="flex items-center gap-3">
            <Switch
              checked={watchSupportsLimit}
              onChange={(next) => {
                form.setValue('supportsLimit', next);
              }}
            />
            <span className="text-sm font-medium text-foreground">
              {t('featureSupportsLimitLabel')}
            </span>
          </div>


        </form>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border shrink-0">
          <div className="flex items-center justify-between">
            <Button variant="outline" onClick={onClose}>
              {tCommon('cancel')}
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="feature-form-sheet"
              isLoading={updateMutation.isPending}
            >
              {t('saveLabel')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
