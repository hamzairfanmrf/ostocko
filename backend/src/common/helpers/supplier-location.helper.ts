import { DiscoveryScope, Prisma } from '@db';

/** Location fields on an organization that drive supplier discovery matching. */
export interface OrgLocation {
  city?: string | null;
  municipality?: string | null;
  state?: string | null;
  country?: string | null;
}

/**
 * Build the Prisma `OR` clause that selects the platform suppliers a pharmacy
 * at `pharmacy` may discover.
 *
 * A supplier is discoverable when it opted into ANYWHERE discovery, or when the
 * pharmacy's location matches the supplier's own address at the scope the
 * supplier chose (CITY → same city + country, MUNICIPALITY → same municipality
 * + country, STATE → same state + country, COUNTRY → same country). Matching is
 * strict: a missing field on either side means no match at that scope — never a
 * broad fallback. Suppliers that never opted into ANYWHERE but cannot be
 * located are therefore hidden.
 */
export function buildSupplierDiscoveryWhere(
  pharmacy: OrgLocation | null | undefined,
): Prisma.OrganizationWhereInput[] {
  const or: Prisma.OrganizationWhereInput[] = [
    { discoveryScope: DiscoveryScope.ANYWHERE },
  ];

  const country = pharmacy?.country?.trim();
  if (country) {
    or.push({
      discoveryScope: DiscoveryScope.COUNTRY,
      country: { equals: country, mode: 'insensitive' },
    });

    const state = pharmacy?.state?.trim();
    if (state) {
      or.push({
        discoveryScope: DiscoveryScope.STATE,
        state: { equals: state, mode: 'insensitive' },
        country: { equals: country, mode: 'insensitive' },
      });
    }

    const city = pharmacy?.city?.trim();
    if (city) {
      or.push({
        discoveryScope: DiscoveryScope.CITY,
        city: { equals: city, mode: 'insensitive' },
        country: { equals: country, mode: 'insensitive' },
      });
    }

    const municipality = pharmacy?.municipality?.trim();
    if (municipality) {
      or.push({
        discoveryScope: DiscoveryScope.MUNICIPALITY,
        municipality: { equals: municipality, mode: 'insensitive' },
        country: { equals: country, mode: 'insensitive' },
      });
    }
  }

  return or;
}

/**
 * True when a platform supplier (with its own location + discovery scope) is
 * discoverable by a pharmacy at `pharmacy`. Used by single-supplier lookups
 * that resolve the supplier first, then check visibility.
 */
export function isSupplierDiscoverable(
  pharmacy: OrgLocation | null | undefined,
  supplier: OrgLocation & { discoveryScope?: DiscoveryScope | null },
): boolean {
  if (supplier.discoveryScope === DiscoveryScope.ANYWHERE) return true;

  const sCountry = supplier.country?.trim();
  const pCountry = pharmacy?.country?.trim();
  if (!sCountry || !pCountry) return false;

  const sameCountry = sCountry.toLowerCase() === pCountry.toLowerCase();

  if (supplier.discoveryScope === DiscoveryScope.COUNTRY) return sameCountry;

  const sState = supplier.state?.trim();
  const pState = pharmacy?.state?.trim();
  if (supplier.discoveryScope === DiscoveryScope.STATE) {
    return (
      sameCountry &&
      Boolean(sState) &&
      Boolean(pState) &&
      sState!.toLowerCase() === pState!.toLowerCase()
    );
  }

  if (supplier.discoveryScope === DiscoveryScope.MUNICIPALITY) {
    const sMunicipality = supplier.municipality?.trim();
    const pMunicipality = pharmacy?.municipality?.trim();
    return (
      sameCountry &&
      Boolean(sMunicipality) &&
      Boolean(pMunicipality) &&
      sMunicipality!.toLowerCase() === pMunicipality!.toLowerCase()
    );
  }

  // Default + explicit CITY: same city and country on both sides.
  const sCity = supplier.city?.trim();
  const pCity = pharmacy?.city?.trim();
  return (
    sameCountry &&
    Boolean(sCity) &&
    Boolean(pCity) &&
    sCity!.toLowerCase() === pCity!.toLowerCase()
  );
}
