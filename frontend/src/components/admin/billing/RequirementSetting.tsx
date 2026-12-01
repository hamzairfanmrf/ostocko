'use client';

import { DatePicker } from '@/components/ui/date-picker';
import { FormCheckbox } from '@/components/shared/FormCheckbox';
import { Toggle } from './Toggle';
import { toDateValue, nextMonthDefaultDate } from '@/lib/billing/dateHelpers';

export function RequirementSetting({
  id,
  label,
  description,
  required,
  effectiveAt,
  onRequired,
  onEffectiveAt,
  immediateLabel,
  effectiveLabel,
}: {
  id: string;
  label: string;
  description?: string;
  required: boolean;
  effectiveAt?: string | null;
  onRequired: (checked: boolean) => void;
  onEffectiveAt: (value: string | null) => void;
  immediateLabel: string;
  effectiveLabel: string;
}) {
  const immediate = !effectiveAt;
  return (
    <div className="py-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex-1">
          <label htmlFor={id} className="text-sm font-medium text-foreground cursor-pointer">{label}</label>
          {description && <p className="text-xs text-muted-foreground mt-1">{description}</p>}
        </div>
        <Toggle id={id} checked={required} onChange={onRequired} />
      </div>
      <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FormCheckbox
          id={`${id}-immediate`}
          checked={immediate}
          disabled={!required}
          onChange={(e) => onEffectiveAt(e.target.checked ? null : nextMonthDefaultDate())}
          label={immediateLabel}
        />
        {required && !immediate && (
          <DatePicker value={toDateValue(effectiveAt)} onChange={(value) => onEffectiveAt(value || null)} placeholder={effectiveLabel} compact />
        )}
      </div>
    </div>
  );
}
