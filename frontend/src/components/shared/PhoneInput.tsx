'use client';

import { useMemo, useState } from 'react';
import {
  getCountryCallingCode,
  normalizePhone,
  validatePhoneNumber,
} from '@xupytersolutions/common';
import { useTranslations } from 'next-intl';
import { ChevronsUpDown } from 'lucide-react';
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  type ComboboxItemType,
} from '@/components/ui/combobox';
import { FieldError } from './FieldError';
import { COUNTRIES } from '@/constants/countries';
import { cn } from '@/lib/utils';

/**
 * Form-level phone validation helper. Wraps `validatePhoneNumber` from
 * @xupytersolutions/common so schemas (e.g. a zod `.refine`) read the exact
 * same rules as this component. Pass `countryCode` to validate against a
 * specific country (national or international format); omit it to require an
 * international number with a known calling code.
 */
export function isValidPhone(value: string, countryCode?: string): boolean {
  if (!value) return false;
  return validatePhoneNumber(value, countryCode);
}

interface CountryOption {
  code: string;
  name: string;
  callingCode: string;
}

const SORTED_COUNTRIES: CountryOption[] = [...COUNTRIES]
  .map((c) => ({ code: c.code, name: c.name, callingCode: c.callingCode }))
  .sort((a, b) => a.name.localeCompare(b.name));

function parseE164(input: string): { country: string; national: string } | null {
  const trimmed = input.trim();
  if (!trimmed.startsWith('+')) return null;
  const digits = trimmed.slice(1).replace(/\D/g, '');
  const byLength = [...SORTED_COUNTRIES]
    .filter((c) => c.callingCode)
    .sort((a, b) => b.callingCode.length - a.callingCode.length);
  for (const c of byLength) {
    if (digits.startsWith(c.callingCode)) {
      return { country: c.code, national: digits.slice(c.callingCode.length) };
    }
  }
  return null;
}

function toE164(national: string, countryCode: string): string {
  const callingCode = getCountryCallingCode(countryCode);
  const digits = national.replace(/\D/g, '');
  if (!callingCode || !digits) return '';
  return `+${callingCode}${digits}`;
}

function resolveInitialCountry(country: string, list: CountryOption[]): string {
  const upper = country.toUpperCase();
  return list.some((c) => c.code === upper) ? upper : list[0]?.code ?? 'US';
}

interface CountryItem extends ComboboxItemType {
  value: string;
  label: string;
  callingCode: string;
}

interface PhoneInputProps {
  /** Canonical E.164 value (e.g. `+919820098200`) stored by the form. */
  value?: string;
  /** Called with the normalized E.164 value (empty string when cleared). */
  onChange?: (value: string) => void;
  /** ISO 3166-1 alpha-2 country code that drives the initial selection. */
  country?: string;
  /** Called with the ISO country code when the country selector changes. */
  onCountryChange?: (country: string) => void;
  label?: string;
  placeholder?: string;
  /** Field height variant — matches the surrounding inputs (`default` mirrors `FormInput`, `sm` mirrors `FormField`). */
  size?: 'default' | 'sm';
  /** Form-level error (e.g. from react-hook-form) — takes precedence inline. */
  error?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  /** ISO codes to pin to the top of the country list (e.g. `['AE', 'IN', 'US']`). */
  defaultCountries?: readonly string[];
  /** Called when the input loses focus (used by react-hook-form Controller). */
  onBlur?: () => void;
}

export function PhoneInput({
  value = '',
  onChange,
  country = 'US',
  onCountryChange,
  label,
  placeholder,
  size = 'default',
  error,
  disabled = false,
  id,
  name,
  defaultCountries = [],
  onBlur,
}: PhoneInputProps) {
  const t = useTranslations('phone');

  const sizeClasses =
    size === 'sm'
      ? { trigger: 'h-8 text-sm', input: 'h-8 text-sm' }
      : { trigger: 'h-10 text-sm', input: 'h-10 text-sm' };

  const countryItems = useMemo(() => {
    const pinned = defaultCountries
      .map((code) => SORTED_COUNTRIES.find((c) => c.code === code.toUpperCase()))
      .filter((c): c is CountryOption => Boolean(c));
    const pinnedCodes = new Set(pinned.map((c) => c.code));
    const list = [...pinned, ...SORTED_COUNTRIES.filter((c) => !pinnedCodes.has(c.code))];
    return list.map<CountryItem>((c) => ({
      value: c.code,
      label: c.name,
      callingCode: c.callingCode,
    }));
  }, [defaultCountries]);

  const [selectedCountry, setSelectedCountry] = useState<string>(() => {
    const parsed = parseE164(value);
    if (parsed) return parsed.country;
    return resolveInitialCountry(country, SORTED_COUNTRIES);
  });
  const [national, setNational] = useState<string>(() => {
    const parsed = parseE164(value);
    if (parsed) return parsed.national;
    // Strip any leading + and country code if present
    const cleaned = value.replace(/^\+\d+\s*/, '');
    return cleaned;
  });
  const [internalError, setInternalError] = useState<string | null>(null);

  // Keep internal display in sync with the canonical value the parent owns.
  // Skipped while typing: the parent echoes back exactly what we emitted.
  // Adjusted during render (React's "adjusting state when a prop changes"
  // pattern) instead of an effect to satisfy react-hooks/set-state-in-effect.
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    const currentE164 = toE164(national, selectedCountry);
    if (value !== currentE164) {
      const parsed = parseE164(value);
      if (parsed) {
        setSelectedCountry(parsed.country);
        setNational(parsed.national);
      } else {
        // Strip any leading + and country code if present
        const cleaned = value.replace(/^\+\d+\s*/, '');
        setNational(cleaned);
      }
    }
  }

  // Sync a country controlled by the parent (e.g. form reset / external set).
  const [prevCountry, setPrevCountry] = useState(country);
  if (country !== prevCountry) {
    setPrevCountry(country);
    const upper = country?.toUpperCase() ?? '';
    if (
      upper &&
      SORTED_COUNTRIES.some((c) => c.code === upper) &&
      upper !== selectedCountry
    ) {
      setSelectedCountry(upper);
    }
  }

  const selectedItem = useMemo(
    () => countryItems.find((i) => i.value === selectedCountry) ?? null,
    [countryItems, selectedCountry],
  );

  const validate = (raw: string, countryCode: string): string | null => {
    if (!raw.trim()) return null;
    return validatePhoneNumber(raw, countryCode) ? null : t('invalidNumber');
  };

  const handleCountryChange = (item: CountryItem | null) => {
    if (!item) return;
    setSelectedCountry(item.value);
    onCountryChange?.(item.value);
    setInternalError(validate(national, item.value));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setNational(raw);
    setInternalError(validate(raw, selectedCountry));
    const normalized = normalizePhone(raw);
    onChange?.(normalized?.startsWith('+') ? normalized : toE164(raw, selectedCountry));
  };

  const handleBlur = () => {
    setInternalError(validate(national, selectedCountry));
    onBlur?.();
  };

  const placeholderText = placeholder ?? '1234567890';
  const showError = error ?? internalError;
  const errorMessageId = id ? `${id}-error` : undefined;
  const errorInputClass = showError
    ? 'bg-destructive-subtle focus:ring-destructive'
    : 'focus:ring-ring';

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label
          htmlFor={id}
          className="text-sm font-medium text-foreground"
        >
          {label}
        </label>
      )}
      <div className="flex items-stretch">
        <Combobox items={countryItems} value={selectedItem} onValueChange={handleCountryChange}>
          <ComboboxTrigger
            render={
              <button
                type="button"
                disabled={disabled}
                aria-label={t('countryLabel')}
                className={cn(
                  'flex shrink-0 items-center gap-0.5 rounded-s-input rounded-e-none px-2 border border-border border-r-0 bg-card',
                  'text-foreground font-semibold',
                  sizeClasses.trigger,
                  'transition-all duration-fast',
                  'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0',
                  disabled && 'cursor-not-allowed opacity-60 bg-muted',
                )}
              >
                <span className="leading-none">
                  {selectedItem ? `+${selectedItem.callingCode}` : ''}
                </span>
                <ChevronsUpDown
                  className={cn('size-3.5 opacity-50', disabled && 'hidden')}
                />
              </button>
            }
          />
          <ComboboxContent align="start" sideOffset={4} className="w-[300px]">
            <ComboboxInput placeholder={t('searchCountry')} />
            <ComboboxList pageSize={20}>
              {(item: CountryItem) => (
                <ComboboxItem key={item.value} value={item}>
                  <span className="flex-1 truncate text-sm">{item.label}</span>
                  <span className="text-sm text-muted-foreground">
                    +{item.callingCode}
                  </span>
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>

        <div className="relative flex-1">
          <input
            id={id}
            name={name}
            type="tel"
            value={national}
            placeholder={placeholderText}
            disabled={disabled}
            onChange={handleInputChange}
            onBlur={handleBlur}
            aria-label={t('inputLabel')}
            aria-invalid={!!showError}
            aria-describedby={showError ? errorMessageId : undefined}
            autoComplete="tel-national"
            className={cn(
              'w-full rounded-e-input rounded-s-none bg-card pl-0 pr-3 border border-border border-l-0',
              'text-foreground placeholder:text-muted-foreground',
              sizeClasses.input,
              'transition-all duration-fast',
              'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0',
              'disabled:cursor-not-allowed disabled:opacity-60 disabled:bg-muted',
              errorInputClass,
            )}
          />
        </div>
      </div>
      {showError && <FieldError id={errorMessageId} message={showError} />}
    </div>
  );
}