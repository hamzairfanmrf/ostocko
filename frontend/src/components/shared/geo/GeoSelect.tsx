'use client';

import { useState, useEffect, useMemo } from 'react';
import { SearchableSelect } from '@/components/shared/SearchableSelect';
import { FormInput } from '@/components/shared/FormInput';

export interface Country {
  code: string;
  name: string;
}

export interface State {
  code: string;
  name: string;
  countryCode: string;
}

export interface City {
  id: string;
  name: string;
  stateCode: string;
  countryCode: string;
  pinCodes?: string[];
}

// Global in-memory cache for API responses
const geoCache = {
  countries: null as Country[] | null,
  states: new Map<string, State[]>(),
  cities: new Map<string, City[]>(),
};

async function fetchCountries(): Promise<Country[]> {
  if (geoCache.countries) return geoCache.countries;
  try {
    const res = await fetch('/api/geo?type=countries');
    const json = await res.json();
    geoCache.countries = json.data || [];
    return geoCache.countries!;
  } catch (err) {
    console.error('Error fetching countries:', err);
    return [];
  }
}

async function fetchStates(country: string): Promise<State[]> {
  if (!country) return [];
  const key = country.toLowerCase();
  if (geoCache.states.has(key)) return geoCache.states.get(key)!;
  try {
    const res = await fetch(`/api/geo?type=states&country=${encodeURIComponent(country)}`);
    const json = await res.json();
    const data = json.data || [];
    geoCache.states.set(key, data);
    return data;
  } catch (err) {
    console.error('Error fetching states:', err);
    return [];
  }
}

async function fetchCities(country: string, state: string): Promise<City[]> {
  if (!state) return [];
  const key = `${country.toLowerCase()}:${state.toLowerCase()}`;
  if (geoCache.cities.has(key)) return geoCache.cities.get(key)!;
  try {
    const res = await fetch(
      `/api/geo?type=cities&country=${encodeURIComponent(country)}&state=${encodeURIComponent(state)}`,
    );
    const json = await res.json();
    const data = json.data || [];
    geoCache.cities.set(key, data);
    return data;
  } catch (err) {
    console.error('Error fetching cities:', err);
    return [];
  }
}

// ---------------------------------------------------------------------------
// CountrySelect Component
// ---------------------------------------------------------------------------

export interface CountrySelectProps {
  value: string;
  onChange: (countryName: string, countryObj?: Country) => void;
  label?: string;
  error?: string;
  placeholder?: string;
  disabled?: boolean;
  useCodeAsValue?: boolean;
  size?: 'default' | 'sm';
}

export function CountrySelect({
  value,
  onChange,
  label = 'Country',
  error,
  placeholder = 'Select Country...',
  disabled = false,
  useCodeAsValue = false,
  size = 'default',
}: CountrySelectProps) {
  const [countries, setCountries] = useState<Country[]>(geoCache.countries || []);

  useEffect(() => {
    let isMounted = true;
    fetchCountries().then((list) => {
      if (isMounted) setCountries(list);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const countryOptions = useMemo(() => {
    return countries.map((c) => ({
      id: c.code,
      value: useCodeAsValue ? c.code : c.name,
      label: c.name,
    }));
  }, [countries, useCodeAsValue]);

  const selectedValue = useMemo(() => {
    if (!value) return '';
    const match = countries.find(
      (c) => c.code.toLowerCase() === value.toLowerCase() || c.name.toLowerCase() === value.toLowerCase(),
    );
    if (match) return useCodeAsValue ? match.code : match.name;
    return value;
  }, [value, countries, useCodeAsValue]);

  const handleChange = (val: string | string[]) => {
    const singleVal = Array.isArray(val) ? val[0] ?? '' : val;
    const match = countries.find(
      (c) => c.code.toLowerCase() === singleVal.toLowerCase() || c.name.toLowerCase() === singleVal.toLowerCase(),
    );
    const output = useCodeAsValue ? (match?.code ?? singleVal) : (match?.name ?? singleVal);
    onChange(output, match);
  };

  return (
    <SearchableSelect
      label={label}
      value={selectedValue}
      onChange={handleChange}
      options={countryOptions}
      placeholder={placeholder}
      searchPlaceholder="Search country..."
      error={error}
      disabled={disabled}
      size={size}
    />
  );
}

// ---------------------------------------------------------------------------
// StateSelect Component
// ---------------------------------------------------------------------------

export interface StateSelectProps {
  country: string;
  value: string;
  onChange: (stateName: string, stateObj?: State) => void;
  label?: string;
  error?: string;
  placeholder?: string;
  disabled?: boolean;
  useCodeAsValue?: boolean;
  size?: 'default' | 'sm';
}

export function StateSelect({
  country,
  value,
  onChange,
  label = 'State / Region',
  error,
  placeholder = 'Select State / Region...',
  disabled = false,
  useCodeAsValue = false,
  size = 'default',
}: StateSelectProps) {
  const [states, setStates] = useState<State[]>([]);

  useEffect(() => {
    if (!country) return;
    let isMounted = true;
    fetchStates(country).then((list) => {
      if (isMounted) setStates(list);
    });
    return () => {
      isMounted = false;
    };
  }, [country]);

  const visibleStates = useMemo(() => (country ? states : []), [country, states]);

  const stateOptions = useMemo(() => {
    return visibleStates.map((s) => ({
      id: s.code,
      value: useCodeAsValue ? s.code : s.name,
      label: s.name,
    }));
  }, [visibleStates, useCodeAsValue]);

  const selectedValue = useMemo(() => {
    if (!value) return '';
    const match = visibleStates.find(
      (s) => s.code.toLowerCase() === value.toLowerCase() || s.name.toLowerCase() === value.toLowerCase(),
    );
    if (match) return useCodeAsValue ? match.code : match.name;
    return value;
  }, [value, visibleStates, useCodeAsValue]);

  const handleChange = (val: string | string[]) => {
    const singleVal = Array.isArray(val) ? val[0] ?? '' : val;
    const match = visibleStates.find(
      (s) => s.code.toLowerCase() === singleVal.toLowerCase() || s.name.toLowerCase() === singleVal.toLowerCase(),
    );
    const output = useCodeAsValue ? (match?.code ?? singleVal) : (match?.name ?? singleVal);
    onChange(output, match);
  };

  const isDisabled = !country;
  const isLoading = !!country && visibleStates.length === 0 && !value;

  return (
    <SearchableSelect
      label={label}
      value={selectedValue}
      onChange={handleChange}
      options={stateOptions}
      placeholder={isLoading ? 'Loading...' : placeholder}
      searchPlaceholder="Search state/region..."
      error={error}
      disabled={disabled || isDisabled || isLoading}
      size={size}
    />
  );
}

// ---------------------------------------------------------------------------
// CitySelect Component
// ---------------------------------------------------------------------------

export interface CitySelectProps {
  country?: string;
  state?: string;
  value: string;
  onChange: (cityName: string, cityObj?: City) => void;
  label?: string;
  error?: string;
  placeholder?: string;
  disabled?: boolean;
  size?: 'default' | 'sm';
}

export function CitySelect({
  country = '',
  state = '',
  value,
  onChange,
  label = 'City',
  error,
  placeholder = 'Select City...',
  disabled = false,
  size = 'default',
}: CitySelectProps) {
  const [cities, setCities] = useState<City[]>([]);

  useEffect(() => {
    if (!state) return;
    let isMounted = true;
    fetchCities(country, state).then((list) => {
      if (isMounted) setCities(list);
    });
    return () => {
      isMounted = false;
    };
  }, [country, state]);

  const visibleCities = useMemo(() => (state ? cities : []), [state, cities]);

  const cityOptions = useMemo(() => {
    return visibleCities.map((c) => ({
      id: c.id,
      value: c.name,
      label: c.name,
    }));
  }, [visibleCities]);

  const handleChange = (val: string | string[]) => {
    const cityName = Array.isArray(val) ? val[0] ?? '' : val;
    const match = visibleCities.find((c) => c.name.toLowerCase() === cityName.toLowerCase());
    onChange(cityName, match);
  };

  const isDisabled = !state;
  const isLoading = !!state && visibleCities.length === 0 && !value;

  return (
    <SearchableSelect
      label={label}
      value={value}
      onChange={handleChange}
      options={cityOptions}
      placeholder={isLoading ? 'Loading...' : placeholder}
      searchPlaceholder="Search city..."
      error={error}
      disabled={disabled || isDisabled || isLoading}
      size={size}
    />
  );
}

// ---------------------------------------------------------------------------
// Unified GeoFields Component
// ---------------------------------------------------------------------------

export interface GeoFieldsProps {
  country: string;
  state?: string;
  city: string;
  municipality?: string;
  pinCode?: string;
  onCountryChange: (country: string) => void;
  onStateChange?: (state: string) => void;
  onCityChange: (city: string) => void;
  onMunicipalityChange?: (municipality: string) => void;
  onPinCodeChange?: (pinCode: string) => void;
  countryError?: string;
  stateError?: string;
  cityError?: string;
  municipalityError?: string;
  pinCodeError?: string;
  countryLabel?: string;
  stateLabel?: string;
  cityLabel?: string;
  municipalityLabel?: string;
  pinCodeLabel?: string;
  pinCodePlaceholder?: string;
  useCodeAsValue?: boolean;
  columns?: 1 | 2 | 3;
  cityFullWidth?: boolean;
}

export function GeoFields({
  country,
  state = '',
  city,
  municipality = '',
  pinCode = '',
  onCountryChange,
  onStateChange,
  onCityChange,
  onMunicipalityChange,
  onPinCodeChange,
  countryError,
  stateError,
  cityError,
  municipalityError,
  pinCodeError,
  countryLabel = 'Country',
  stateLabel = 'State / Region',
  cityLabel = 'City',
  municipalityLabel = 'Municipality',
  pinCodeLabel = 'Pin Code / ZIP',
  pinCodePlaceholder = 'e.g. 400001',
  useCodeAsValue = false,
  columns = 3,
  cityFullWidth = false,
}: GeoFieldsProps) {
  const handleCountryChange = (newCountry: string) => {
    onCountryChange(newCountry);
    if (onStateChange) onStateChange('');
    onCityChange('');
  };

  const handleStateChange = (newState: string) => {
    if (onStateChange) onStateChange(newState);
    onCityChange('');
  };

  const columnClasses =
    columns === 1
      ? 'grid-cols-1'
      : columns === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

  return (
    <div className="space-y-4">
      <div className={`grid ${columnClasses} gap-4`}>
        <CountrySelect
          label={countryLabel}
          value={country}
          onChange={handleCountryChange}
          error={countryError}
          useCodeAsValue={useCodeAsValue}
        />

        {onStateChange && (
          <StateSelect
            country={country}
            value={state}
            onChange={handleStateChange}
            label={stateLabel}
            error={stateError}
            useCodeAsValue={useCodeAsValue}
          />
        )}

        <div className={cityFullWidth && columns !== 1 ? 'md:col-span-2' : ''}>
          <CitySelect
            country={country}
            state={state}
            value={city}
            onChange={(c) => onCityChange(c)}
            label={cityLabel}
            error={cityError}
          />
        </div>

        {onMunicipalityChange && (
          <MunicipalitySelect
            country={country}
            state={state}
            label={municipalityLabel}
            value={municipality}
            onChange={onMunicipalityChange}
            error={municipalityError}
          />
        )}

        {onPinCodeChange && (
          <FormInput
            label={pinCodeLabel}
            type="text"
            value={pinCode}
            onChange={(e) => onPinCodeChange(e.target.value)}
            placeholder={pinCodePlaceholder}
            error={pinCodeError}
          />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// MunicipalitySelect — geo-backed dropdown for the municipality/commune.
// In much of the world (e.g. Algeria) the geo dataset's settlement entries
// ARE municipalities/communes (Dely Ibrahim, Hydra, ...), so this reuses the
// same country+state-scoped source as CitySelect.
// ---------------------------------------------------------------------------

export interface MunicipalitySelectProps {
  country?: string;
  state?: string;
  value: string;
  onChange: (municipalityName: string) => void;
  label?: string;
  error?: string;
  placeholder?: string;
  disabled?: boolean;
  size?: 'default' | 'sm';
}

export function MunicipalitySelect({
  country = '',
  state = '',
  value,
  onChange,
  label = 'Municipality',
  error,
  placeholder = 'Select municipality...',
  disabled = false,
  size = 'default',
}: MunicipalitySelectProps) {
  const [municipalities, setMunicipalities] = useState<City[]>([]);

  useEffect(() => {
    if (!state) return;
    let isMounted = true;
    fetchCities(country, state).then((list) => {
      if (isMounted) setMunicipalities(list);
    });
    return () => {
      isMounted = false;
    };
  }, [country, state]);

  const visibleMunicipalities = useMemo(() => (state ? municipalities : []), [state, municipalities]);

  const municipalityOptions = useMemo(() => {
    return visibleMunicipalities.map((c) => ({
      id: c.id,
      value: c.name,
      label: c.name,
    }));
  }, [visibleMunicipalities]);

  const handleChange = (val: string | string[]) => {
    const name = Array.isArray(val) ? val[0] ?? '' : val;
    onChange(name);
  };

  const isDisabled = !state;
  const isLoading = !!state && visibleMunicipalities.length === 0 && !value;

  return (
    <SearchableSelect
      label={label}
      value={value}
      onChange={handleChange}
      options={municipalityOptions}
      placeholder={isLoading ? 'Loading...' : placeholder}
      searchPlaceholder="Search municipality..."
      error={error}
      disabled={disabled || isDisabled || isLoading}
      size={size}
    />
  );
}
