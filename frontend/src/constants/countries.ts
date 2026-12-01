export interface CountryRef {
  code: string;
  name: string;
  callingCode: string;
}

const countriesData: CountryRef[] = JSON.parse(
  process.env.NEXT_PUBLIC_COUNTRIES || '[]'
);

export const COUNTRIES: readonly CountryRef[] = countriesData;