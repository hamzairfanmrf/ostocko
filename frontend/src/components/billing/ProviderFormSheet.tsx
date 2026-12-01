'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { FormSelectField } from '@/components/shared/FormSelectField';
import { useUpdateBillingProvider } from '@/hooks';
import { updateProviderSchema, type UpdateProviderInput } from '@/schemas';
import { PROVIDER_KEYS, type BillingProvider } from '@/types/billing';

interface ProviderFormSheetProps {
  isOpen: boolean;
  provider: BillingProvider | null;
  onClose: () => void;
}

// Local styled switch used for the default-provider toggle.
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

export function ProviderFormSheet({
  isOpen,
  provider,
  onClose,
}: ProviderFormSheetProps) {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');

  const updateMutation = useUpdateBillingProvider();

  const form = useForm<UpdateProviderInput>({
    resolver: zodResolver(updateProviderSchema),
    defaultValues: {
      name: provider?.name ?? '',
      description: provider?.description ?? '',
      status: provider?.status ?? 'ACTIVE',
      isDefault: provider?.isDefault ?? false,
      providerKey:
        (provider?.providerKey as UpdateProviderInput['providerKey']) ??
        PROVIDER_KEYS[0],
      environment: provider?.environment ?? 'sandbox',
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    form.reset({
      name: provider?.name ?? '',
      description: provider?.description ?? '',
      status: provider?.status ?? 'ACTIVE',
      isDefault: provider?.isDefault ?? false,
      providerKey:
        (provider?.providerKey as UpdateProviderInput['providerKey']) ??
        PROVIDER_KEYS[0],
      environment: provider?.environment ?? 'sandbox',
    });
  }, [isOpen, provider, form]);

  if (!isOpen) return null;

  const errors = form.formState.errors;

  // eslint-disable-next-line react-hooks/incompatible-library
  const watchIsDefault = form.watch('isDefault');

  const handleSubmit = (data: UpdateProviderInput) => {
    if (!provider) return;
    const payload: Record<string, unknown> = {};
    if (data.name !== undefined && data.name !== provider.name) {
      payload.name = data.name.trim();
    }
    if (data.description !== undefined && data.description !== (provider.description ?? '')) {
      payload.description = data.description.trim();
    }
    if (data.status !== undefined && data.status !== provider.status) {
      payload.status = data.status;
    }
    if (data.isDefault !== undefined && data.isDefault !== provider.isDefault) {
      payload.isDefault = data.isDefault;
    }
    if (data.providerKey !== undefined && data.providerKey !== provider.providerKey) {
      payload.providerKey = data.providerKey;
    }
    if (data.environment !== undefined && data.environment !== provider.environment) {
      payload.environment = data.environment;
    }
    if (Object.keys(payload).length === 0) {
      onClose();
      return;
    }
    updateMutation.mutate(
      { id: provider.id, data: payload as UpdateProviderInput },
      { onSuccess: onClose },
    );
  };

  const statusOptions = [
    { value: 'ACTIVE', label: t('activeStatus') },
    { value: 'INACTIVE', label: t('inactiveStatus') },
  ];

  const providerKeyOptions = PROVIDER_KEYS.map((value) => ({
    value,
    label: value,
  }));

  const environmentOptions = [
    { value: 'sandbox', label: t('environmentSandbox') },
    { value: 'production', label: t('environmentProduction') },
  ];

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[520px] bg-card shadow-2xl flex flex-col max-w-full">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">
            {t('editProviderTitle')}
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
        <div className="flex-1 overflow-y-auto px-6 py-6">
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <FormInput
                label={t('providerNameLabel')}
                placeholder={t('providerNamePlaceholder')}
                error={errors.name?.message}
                {...form.register('name')}
              />
              <FormSelectField
                label={t('providerKeyLabel')}
                name="providerKey"
                control={form.control}
                error={errors.providerKey}
                options={providerKeyOptions}
              />
              <FormSelectField
                label={t('providerStatusLabel')}
                name="status"
                control={form.control}
                error={errors.status}
                options={statusOptions}
              />
              <FormSelectField
                label={t('providerEnvironmentLabel')}
                name="environment"
                control={form.control}
                error={errors.environment}
                options={environmentOptions}
                hint={provider?.configured ? undefined : t('providerNotConfigured')}
              />
            </div>

            <FormTextarea
              label={t('providerDescriptionLabel')}
              placeholder={t('providerDescriptionPlaceholder')}
              error={errors.description?.message}
              rows={3}
              {...form.register('description')}
            />

            <div className="flex items-center gap-3">
              <Switch
                checked={!!watchIsDefault}
                onChange={(next) => form.setValue('isDefault', next)}
                disabled={!!provider?.isDefault}
              />
              <span className="text-sm font-medium text-foreground">
                {t('providerDefaultLabel')}
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <Button variant="outline" onClick={onClose}>
                {tCommon('cancel')}
              </Button>
            </div>
            <div>
              <Button
                variant="primary"
                onClick={() => void form.handleSubmit(handleSubmit)()}
                isLoading={updateMutation.isPending}
              >
                {t('saveLabel')}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
