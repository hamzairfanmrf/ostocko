'use client';

import { useState } from 'react';
import { X, ChevronDown, ChevronRight } from 'lucide-react';
import { useForm, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import {
  createExternalSupplierSchema,
  type CreateExternalSupplierInput,
} from '@/schemas/supplier';
import {
  useCreateExternalSupplier,
  useUpdateExternalSupplier,
  type Supplier,
} from '@/hooks/useSuppliers';
import { FormInput } from '@/components/shared/FormInput';
import { PhoneInput } from '@/components/shared/PhoneInput';
import { GeoFields } from '@/components/shared';
import { Button } from '@/components/shared/Button';

type Mode = 'create' | 'edit';

interface ExternalSupplierSheetProps {
  mode: Mode;
  isOpen: boolean;
  onClose: () => void;
  supplier?: Supplier;
}

export function ExternalSupplierSheet({ mode, isOpen, onClose, supplier }: ExternalSupplierSheetProps) {
  const t = useTranslations('suppliers');
  const tCommon = useTranslations('common');
  const createMutation = useCreateExternalSupplier();
  const updateMutation = useUpdateExternalSupplier();

  const isEdit = mode === 'edit';
  const isPending = isEdit ? updateMutation.isPending : createMutation.isPending;

  const [contactOpen, setContactOpen] = useState(() => {
    if (isEdit && supplier) {
      return !!(supplier.contactPerson || supplier.contactEmail || supplier.contactPhone);
    }
    return false;
  });

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
    reset,
  } = useForm<CreateExternalSupplierInput>({
    resolver: zodResolver(createExternalSupplierSchema),
    defaultValues: isEdit && supplier
      ? {
          name: supplier.name,
          email: supplier.email ?? '',
          phone: supplier.phone ?? '',
          address: supplier.address ?? '',
          city: supplier.city ?? '',
          municipality: supplier.municipality ?? '',
          state: supplier.state ?? '',
          country: supplier.country ?? '',
          pinCode: supplier.pinCode ?? '',
          taxId: supplier.taxId ?? '',
          website: supplier.website ?? '',
          contactPerson: supplier.contactPerson ?? '',
          contactEmail: supplier.contactEmail ?? '',
          contactPhone: supplier.contactPhone ?? '',
        }
      : undefined,
  });

  const watched = useWatch({ control });

  const onSubmit = (data: CreateExternalSupplierInput) => {
    if (isEdit && supplier) {
      updateMutation.mutate(
        { id: supplier.id, data },
        { onSuccess: () => onClose() },
      );
    } else {
      createMutation.mutate(data, {
        onSuccess: () => {
          reset();
          onClose();
        },
      });
    }
  };

  if (!isOpen) return null;

  // Conditional texts – unified to avoid duplicate translation branches
  const title = isEdit ? t('editSupplier') : t('createExternalSupplier');
  const submitLabel = isEdit ? t('saveChanges') : t('createExternalSupplier');
  const formId = isEdit ? 'edit-external-supplier-form' : 'create-external-supplier-form';
  const nameLabel = isEdit ? t('nameLabel') : tCommon('name');
  const contactToggleLabel = isEdit ? t('contactPersonLabel') : t('contactPerson');

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[480px] bg-card shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <form id={formId} onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <FormInput
              label={nameLabel}
              placeholder={isEdit ? 'Acme Corp' : 'Sun Pharma LLC'}
              error={errors.name?.message}
              {...register('name')}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormInput
                label={isEdit ? t('emailLabel') : tCommon('email')}
                type="email"
                placeholder="contact@acme.com"
                error={errors.email?.message}
                {...register('email')}
              />
              <Controller
                name="phone"
                control={control}
                render={({ field }) => (
                  <PhoneInput
                    id="phone"
                    label={t('phoneLabel')}
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    error={errors.phone?.message}
                    placeholder="+1 (555) 123-4567"
                  />
                )}
              />
            </div>

            <FormInput
              label={t('addressLabel')}
              placeholder="123 Main St"
              error={errors.address?.message}
              {...register('address')}
            />

            <GeoFields
              country={watched.country ?? ''}
              state={watched.state ?? ''}
              city={watched.city ?? ''}
              municipality={watched.municipality ?? ''}
              onCountryChange={(c) => {
                setValue('country', c, { shouldValidate: true });
                setValue('state', '', { shouldValidate: true });
                setValue('city', '', { shouldValidate: true });
                setValue('municipality', '', { shouldValidate: true });
              }}
              onStateChange={(s) => {
                setValue('state', s, { shouldValidate: true });
                setValue('city', '', { shouldValidate: true });
                setValue('municipality', '', { shouldValidate: true });
              }}
              onCityChange={(c) => {
                setValue('city', c, { shouldValidate: true });
              }}
              onMunicipalityChange={(m) => {
                setValue('municipality', m, { shouldValidate: true });
              }}
              countryLabel={isEdit ? t('countryLabel') : tCommon('country')}
              stateLabel={t('stateLabel')}
              cityLabel={isEdit ? t('cityLabel') : tCommon('city')}
              countryError={errors.country?.message}
              stateError={errors.state?.message}
              cityError={errors.city?.message}
              municipalityError={errors.municipality?.message}
              columns={1}
            />

            <FormInput
              label={t('pinCodeLabel')}
              placeholder="123456"
              error={errors.pinCode?.message}
              {...register('pinCode')}
            />

            <FormInput
              label={t('taxIdLabel')}
              placeholder="12-3456789"
              error={errors.taxId?.message}
              {...register('taxId')}
            />

            <FormInput
              label={t('websiteLabel')}
              type="url"
              placeholder="https://acme.com"
              error={errors.website?.message}
              {...register('website')}
            />

            <div>
              <button
                type="button"
                onClick={() => setContactOpen(!contactOpen)}
                className="flex items-center gap-1.5 text-sm font-medium text-foreground"
              >
                {contactOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                {contactToggleLabel}
              </button>
              {contactOpen && (
                <div className="mt-4 space-y-4">
                  <FormInput
                    label={isEdit ? t('nameLabel') : tCommon('name')}
                    placeholder="John Doe"
                    error={errors.contactPerson?.message}
                    {...register('contactPerson')}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <FormInput
                      label={isEdit ? t('emailLabel') : tCommon('email')}
                      type="email"
                      placeholder="john@acme.com"
                      error={errors.contactEmail?.message}
                      {...register('contactEmail')}
                    />
                    <Controller
                      name="contactPhone"
                      control={control}
                      render={({ field }) => (
                        <PhoneInput
                          id="contactPhone"
                          label={t('phoneLabel')}
                          value={field.value ?? ''}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          error={errors.contactPhone?.message}
                          placeholder="+1 (555) 987-6543"
                        />
                      )}
                    />
                  </div>
                </div>
              )}
            </div>
          </form>
        </div>

        <div className="px-6 py-4 border-t border-border space-y-3">
          <div className="flex items-center gap-3">
            <Button
              variant="primary"
              type="submit"
              form={formId}
              isLoading={isPending}
              className="flex-1"
            >
              {submitLabel}
            </Button>
            <Button variant="outline" onClick={onClose}>
              {tCommon('cancel')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
