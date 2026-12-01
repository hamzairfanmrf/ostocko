import { NextResponse } from 'next/server';
import geoData from '@/generated/geo-data.json';

// Static data generated at build by scripts/generate-geo.mjs.
// No fs reads at runtime -> fixes both:
//  - ENOENT  /var/task/.../dist/data/countries.csv.gz (file not traced)
//  - ENOTDIR mkdir /tmp/lambda-.../src/node_modules/.pnpm/... (pnpm junction tracing)
// The JSON is bundled by webpack, so it works on Vercel and in Docker standalone.

type Country = { code: string; name: string; callingCode: string };
type State = { code: string; name: string; countryCode: string };
type City = { id: string; name: string; stateCode: string; countryCode: string; pinCodes?: string[] };

const countries = geoData.countries as Country[];
const states = geoData.states as State[];
const cities = geoData.cities as City[];

// Build indexes once at cold start
const countryByCode = new Map(countries.map((c) => [c.code.toUpperCase(), c]));
const countryByName = new Map(countries.map((c) => [c.name.toLowerCase(), c]));
const statesByCountry = new Map<string, State[]>();
for (const s of states) {
  const key = s.countryCode.toUpperCase();
  if (!statesByCountry.has(key)) statesByCountry.set(key, []);
  statesByCountry.get(key)!.push(s);
}
const citiesByState = new Map<string, City[]>();
const pinToCity = new Map<string, City>();
for (const city of cities) {
  const sk = city.stateCode.toUpperCase();
  if (!citiesByState.has(sk)) citiesByState.set(sk, []);
  citiesByState.get(sk)!.push(city);
  for (const pin of city.pinCodes ?? []) {
    pinToCity.set(pin.trim(), city);
  }
}

function findCountry(input: string) {
  const trimmed = input.trim();
  return (
    countryByCode.get(trimmed.toUpperCase()) ??
    countryByName.get(trimmed.toLowerCase()) ??
    countries.find((c) => c.code.toLowerCase() === trimmed.toLowerCase() || c.name.toLowerCase() === trimmed.toLowerCase())
  );
}

function getStates(countryCode: string) {
  return statesByCountry.get(countryCode.trim().toUpperCase()) ?? [];
}

function getCities(stateCode: string) {
  return citiesByState.get(stateCode.trim().toUpperCase()) ?? [];
}

function getCityFromPinCode(pin: string) {
  return pinToCity.get(pin.trim());
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get('type');
    const country = searchParams.get('country');
    const state = searchParams.get('state');
    const pin = searchParams.get('pin');

    if (pin) {
      const city = getCityFromPinCode(pin);
      return NextResponse.json({ data: city || null });
    }

    if (type === 'countries' || (!type && !country && !state)) {
      return NextResponse.json({ data: countries });
    }

    if (type === 'states' || (country && !state)) {
      if (!country) return NextResponse.json({ data: [] });
      const match = findCountry(country);
      const countryCode = match ? match.code : country;
      const result = getStates(countryCode);
      return NextResponse.json({ data: result });
    }

    if (type === 'cities' || state) {
      if (!state) return NextResponse.json({ data: [] });
      let stateCode = state;
      if (country) {
        const countryMatch = findCountry(country);
        const countryCode = countryMatch ? countryMatch.code : country;
        const stateList = getStates(countryCode);
        const stateMatch = stateList.find(
          (s) => s.code.toLowerCase() === state.toLowerCase() || s.name.toLowerCase() === state.toLowerCase()
        );
        if (stateMatch) stateCode = stateMatch.code;
      }
      const result = getCities(stateCode);
      return NextResponse.json({ data: result });
    }

    return NextResponse.json({ data: [] });
  } catch (error) {
    console.error('API /api/geo error:', error);
    return NextResponse.json({ error: 'Failed to fetch geo data' }, { status: 500 });
  }
}
