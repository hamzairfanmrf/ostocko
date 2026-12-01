// @ts-nocheck
'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { Plus, Timer } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { Card, CardHeader, CardContent } from '@/components/shared/Card';
import { FormInput } from '@/components/shared/FormInput';
import { FormSelectField } from '@/components/shared/FormSelectField';
import { FormSheet } from '@/components/shared/FormSheet';
import { DataTable } from '@/components/shared/DataTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import type { ColumnDef } from '@tanstack/react-table';
import {
  usePlanTrials,
  useCreatePlanTrial,
  useUpdatePlanTrial,
  useDeactivatePlanTrial,
} from '@/hooks';
import {
  trialSchema,
  type TrialInput,
  type UpdateTrialInput,
  type TrialFormValues,
} from '@/schemas';
import type { PlanTrial } from '@/types/billing';

const DURATION_UNITS = ['day', 'month', 'year'];

export function TrialsSection({ planId }: { planId: string }) {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');

  const { data: trials = [], isLoading } = usePlanTrials(planId);
  const createMutation = useCreatePlanTrial(planId);
  const updateMutation = useUpdatePlanTrial(planId);
  const deactivateMutation = useDeactivatePlanTrial(planId);

  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState<PlanTrial | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState<PlanTrial | null>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const form = useForm<TrialFormValues, any, TrialInput>({
    resolver: zodResolver(trialSchema),
    defaultValues: {
      name: '',
      duration: 14,
      durationUnit: 'day',
      priority: 0,
      status: 'ACTIVE',
    },
  });

  const unitLabel = (unit: string) =>
    unit === 'day'
      ? (t('durationUnitDay') as string)
      : unit === 'month'
        ? (t('durationUnitMonth') as string)
        : (t('durationUnitYear') as string);

  const resetForm = (trial?: PlanTrial) => {
    form.reset({
      name: trial?.name ?? '',
      duration: trial?.duration ?? 14,
      durationUnit: trial?.durationUnit ?? 'day',
      priority: trial?.priority ?? 0,
      status: trial?.status ?? 'ACTIVE',
    });
  };

  const handleCreate = (data: TrialInput) => {
    createMutation.mutate(data, {
      onSuccess: () => {
        setShowCreate(false);
        form.reset();
      },
    });
  };

  const handleUpdate = (data: UpdateTrialInput) => {
    if (!showEdit) return;
    updateMutation.mutate(
      { trialId: showEdit.id, data },
      { onSuccess: () => setShowEdit(null) },
    );
  };

  const trialColumns: ColumnDef<PlanTrial>[] = [
    {
      id: 'name',
      header: tCommon('name') as string,
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-muted">
            <Timer size={16} className="text-muted-foreground" />
          </div>
          <span className="text-sm font-medium text-foreground">
            {row.original.name}
          </span>
        </div>
      ),
    },
    {
      id: 'duration',
      header: t('trialDurationLabel') as string,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.duration} {unitLabel(row.original.durationUnit)}
        </span>
      ),
    },
    {
      accessorKey: 'priority',
      header: t('trialPriorityLabel') as string,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.priority}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: t('trialStatusLabel') as string,
      cell: ({ row }) => (
        <StatusBadge
          variant={row.original.status === 'ACTIVE' ? 'success' : 'muted'}
          label={row.original.status.toLowerCase()}
          dot
        />
      ),
    },
  ];

  return (
    <Card>
      <CardHeader
        title={t('trialsTitle')}
        subtitle={t('trialsDesc')}
        action={
          <Button
            leftIcon={<Plus size={16} />}
            onClick={() => {
              resetForm();
              setShowCreate(true);
            }}
          >
            {t('addTrial')}
          </Button>
        }
      />

      {showCreate && (
        <FormSheet
          title={t('createTrialTitle')}
          onClose={() => setShowCreate(false)}
          onSubmit={form.handleSubmit(handleCreate)}
          isSubmitting={createMutation.isPending}
          submitLabel={tCommon('create')}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormInput
              label={t('trialNameLabel')}
              placeholder={t('trialNamePlaceholder')}
              error={form.formState.errors.name?.message}
              {...form.register('name')}
            />
            <FormSelectField
              label={t('trialDurationUnitLabel')}
              name="durationUnit"
              control={form.control}
              error={form.formState.errors.durationUnit}
              options={DURATION_UNITS.map((unit) => ({
                value: unit,
                label: unitLabel(unit),
              }))}
              required
            />
            <FormInput
              label={t('trialDurationLabel')}
              type="number"
              error={form.formState.errors.duration?.message}
              {...form.register('duration')}
            />
            <FormInput
              label={t('trialPriorityLabel')}
              type="number"
              error={form.formState.errors.priority?.message}
              {...form.register('priority')}
            />
            <FormSelectField
              label={t('trialStatusLabel')}
              name="status"
              control={form.control}
              error={form.formState.errors.status}
              options={[
                { value: 'ACTIVE', label: t('activeStatus') },
                { value: 'INACTIVE', label: t('inactiveStatus') },
              ]}
            />
          </div>
        </FormSheet>
      )}

      {showEdit && (
        <FormSheet
          title={t('editTrialTitle')}
          onClose={() => {
            setShowEdit(null);
            form.reset();
          }}
          onSubmit={form.handleSubmit(handleUpdate)}
          isSubmitting={updateMutation.isPending}
          submitDisabled={!form.formState.isDirty}
          submitLabel={t('saveLabel')}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormInput
              label={t('trialNameLabel')}
              placeholder={t('trialNamePlaceholder')}
              error={form.formState.errors.name?.message}
              {...form.register('name')}
            />
            <FormSelectField
              label={t('trialDurationUnitLabel')}
              name="durationUnit"
              control={form.control}
              error={form.formState.errors.durationUnit}
              options={DURATION_UNITS.map((unit) => ({
                value: unit,
                label: unitLabel(unit),
              }))}
              required
            />
            <FormInput
              label={t('trialDurationLabel')}
              type="number"
              error={form.formState.errors.duration?.message}
              {...form.register('duration')}
            />
            <FormInput
              label={t('trialPriorityLabel')}
              type="number"
              error={form.formState.errors.priority?.message}
              {...form.register('priority')}
            />
            <FormSelectField
              label={t('trialStatusLabel')}
              name="status"
              control={form.control}
              error={form.formState.errors.status}
              options={[
                { value: 'ACTIVE', label: t('activeStatus') },
                { value: 'INACTIVE', label: t('inactiveStatus') },
              ]}
            />
          </div>
        </FormSheet>
      )}

      <CardContent className="p-0">
        <DataTable
          columns={trialColumns}
          data={trials}
          isLoading={isLoading}
          getRowActions={(trial) => [
            {
              label: t('editTrialTitle') as string,
              onClick: () => {
                resetForm(trial);
                setShowEdit(trial);
              },
            },
            ...(trial.status === 'ACTIVE'
              ? [
                  {
                    label: t('deactivateTrial') as string,
                    onClick: () => setConfirmDeactivate(trial),
                    destructive: true,
                  },
                ]
              : []),
          ]}
          emptyState={
            <EmptyState
              icon={Timer}
              title={t('noTrials')}
              description={t('noTrialsDesc')}
            />
          }
        />
      </CardContent>

      <ConfirmDialog
        isOpen={!!confirmDeactivate}
        onClose={() => setConfirmDeactivate(null)}
        onConfirm={() => {
          if (!confirmDeactivate) return;
          deactivateMutation.mutate(
            { trialId: confirmDeactivate.id },
            { onSuccess: () => setConfirmDeactivate(null) },
          );
        }}
        title={t('deactivateTrial') as string}
        message={t('deactivateTrialConfirm') as string}
        confirmLabel={t('deactivateTrial') as string}
        variant="danger"
        isLoading={deactivateMutation.isPending}
      />
    </Card>
  );
}