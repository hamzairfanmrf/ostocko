import { DiscoveryScope } from '@db';
import {
  buildSupplierDiscoveryWhere,
  isSupplierDiscoverable,
} from './supplier-location.helper';

describe('buildSupplierDiscoveryWhere', () => {
  it('always includes ANYWHERE suppliers', () => {
    const or = buildSupplierDiscoveryWhere({
      city: 'NY',
      state: 'NY',
      country: 'US',
    });
    expect(or).toContainEqual({ discoveryScope: DiscoveryScope.ANYWHERE });
  });

  it('builds country/state/city clauses from a fully-located pharmacy', () => {
    const or = buildSupplierDiscoveryWhere({
      city: 'NY',
      state: 'NY',
      country: 'US',
    });
    expect(or).toContainEqual({
      discoveryScope: DiscoveryScope.COUNTRY,
      country: { equals: 'US', mode: 'insensitive' },
    });
    expect(or).toContainEqual({
      discoveryScope: DiscoveryScope.STATE,
      state: { equals: 'NY', mode: 'insensitive' },
      country: { equals: 'US', mode: 'insensitive' },
    });
    expect(or).toContainEqual({
      discoveryScope: DiscoveryScope.CITY,
      city: { equals: 'NY', mode: 'insensitive' },
      country: { equals: 'US', mode: 'insensitive' },
    });
  });

  it('omits state/city clauses when the pharmacy only has a country', () => {
    const or = buildSupplierDiscoveryWhere({ country: 'US' });
    expect(or).toHaveLength(2); // ANYWHERE + COUNTRY
    expect(or).toContainEqual({
      discoveryScope: DiscoveryScope.COUNTRY,
      country: { equals: 'US', mode: 'insensitive' },
    });
  });

  it('builds a municipality clause when the pharmacy has one', () => {
    const or = buildSupplierDiscoveryWhere({
      city: 'Algiers',
      municipality: 'Dely Ibrahim',
      state: 'Algiers Province',
      country: 'Algeria',
    });
    expect(or).toContainEqual({
      discoveryScope: DiscoveryScope.MUNICIPALITY,
      municipality: { equals: 'Dely Ibrahim', mode: 'insensitive' },
      country: { equals: 'Algeria', mode: 'insensitive' },
    });
  });

  it('omits the municipality clause when the pharmacy has no municipality', () => {
    const or = buildSupplierDiscoveryWhere({
      city: 'NY',
      state: 'NY',
      country: 'US',
    });
    expect(or).not.toContainEqual(
      expect.objectContaining({ discoveryScope: DiscoveryScope.MUNICIPALITY }),
    );
  });

  it('returns only ANYWHERE when the pharmacy has no location', () => {
    expect(buildSupplierDiscoveryWhere(null)).toEqual([
      { discoveryScope: DiscoveryScope.ANYWHERE },
    ]);
    expect(buildSupplierDiscoveryWhere({})).toEqual([
      { discoveryScope: DiscoveryScope.ANYWHERE },
    ]);
  });
});

describe('isSupplierDiscoverable', () => {
  const pharmacy = { city: 'NY', state: 'NY', country: 'US' };

  it('always allows ANYWHERE suppliers', () => {
    expect(
      isSupplierDiscoverable(pharmacy, {
        city: 'London',
        country: 'UK',
        discoveryScope: DiscoveryScope.ANYWHERE,
      }),
    ).toBe(true);
  });

  it('matches suppliers within the same city + country', () => {
    expect(
      isSupplierDiscoverable(pharmacy, {
        city: 'NY',
        state: 'CA',
        country: 'US',
        discoveryScope: DiscoveryScope.CITY,
      }),
    ).toBe(true);
  });

  it('rejects a supplier in a different city for CITY scope', () => {
    expect(
      isSupplierDiscoverable(pharmacy, {
        city: 'LA',
        state: 'CA',
        country: 'US',
        discoveryScope: DiscoveryScope.CITY,
      }),
    ).toBe(false);
  });

  it('matches by state + country for STATE scope', () => {
    expect(
      isSupplierDiscoverable(pharmacy, {
        city: 'Buffalo',
        state: 'NY',
        country: 'US',
        discoveryScope: DiscoveryScope.STATE,
      }),
    ).toBe(true);
  });

  it('rejects a supplier in another state for STATE scope', () => {
    expect(
      isSupplierDiscoverable(pharmacy, {
        city: 'LA',
        state: 'CA',
        country: 'US',
        discoveryScope: DiscoveryScope.STATE,
      }),
    ).toBe(false);
  });

  it('matches by country only for COUNTRY scope', () => {
    expect(
      isSupplierDiscoverable(pharmacy, {
        city: 'Houston',
        state: 'TX',
        country: 'US',
        discoveryScope: DiscoveryScope.COUNTRY,
      }),
    ).toBe(true);
  });

  it('rejects a supplier in another country', () => {
    expect(
      isSupplierDiscoverable(pharmacy, {
        city: 'London',
        state: 'LDN',
        country: 'UK',
        discoveryScope: DiscoveryScope.COUNTRY,
      }),
    ).toBe(false);
  });

  it('matches by municipality + country for MUNICIPALITY scope', () => {
    expect(
      isSupplierDiscoverable(
        { city: 'Algiers', municipality: 'Dely Ibrahim', country: 'Algeria' },
        {
          city: 'Algiers',
          municipality: 'Dely Ibrahim',
          country: 'Algeria',
          discoveryScope: DiscoveryScope.MUNICIPALITY,
        },
      ),
    ).toBe(true);
  });

  it('rejects a supplier in another municipality for MUNICIPALITY scope', () => {
    expect(
      isSupplierDiscoverable(
        { city: 'Algiers', municipality: 'Hydra', country: 'Algeria' },
        {
          city: 'Algiers',
          municipality: 'Dely Ibrahim',
          country: 'Algeria',
          discoveryScope: DiscoveryScope.MUNICIPALITY,
        },
      ),
    ).toBe(false);
  });

  it('rejects a MUNICIPALITY supplier when either side lacks a municipality', () => {
    expect(
      isSupplierDiscoverable(
        { city: 'Algiers', country: 'Algeria' },
        {
          city: 'Algiers',
          municipality: 'Dely Ibrahim',
          country: 'Algeria',
          discoveryScope: DiscoveryScope.MUNICIPALITY,
        },
      ),
    ).toBe(false);
    expect(
      isSupplierDiscoverable(
        { city: 'Algiers', municipality: 'Hydra', country: 'Algeria' },
        {
          city: 'Algiers',
          country: 'Algeria',
          discoveryScope: DiscoveryScope.MUNICIPALITY,
        },
      ),
    ).toBe(false);
  });

  it('returns false when either side is missing location data', () => {
    expect(
      isSupplierDiscoverable(null, {
        city: 'NY',
        state: 'NY',
        country: 'US',
        discoveryScope: DiscoveryScope.COUNTRY,
      }),
    ).toBe(false);
    expect(
      isSupplierDiscoverable(pharmacy, {
        city: 'NY',
        discoveryScope: DiscoveryScope.COUNTRY,
      }),
    ).toBe(false);
  });
});
