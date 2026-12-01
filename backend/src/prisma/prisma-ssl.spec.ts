import { shouldUseSsl } from './prisma.service';

describe('shouldUseSsl', () => {
  const managed = 'postgresql://u:p@db.example.com:5432/app';
  const local = 'postgresql://u:p@localhost:5432/app';
  const compose = 'postgresql://u:p@postgres:5432/app';

  it('encrypts remote hosts and not localhost by default', () => {
    expect(shouldUseSsl(managed, undefined)).toBe(true);
    expect(shouldUseSsl(local, undefined)).toBe(false);
    expect(shouldUseSsl('postgresql://u:p@127.0.0.1/app', '')).toBe(false);
  });

  it('lets DATABASE_SSL decide', () => {
    expect(shouldUseSsl(compose, 'false')).toBe(false);
    expect(shouldUseSsl(local, 'true')).toBe(true);
  });

  it('honours sslmode=disable in the URL', () => {
    expect(shouldUseSsl(`${compose}?sslmode=disable`, undefined)).toBe(false);
    expect(
      shouldUseSsl(`${compose}?schema=public&sslmode=disable`, undefined),
    ).toBe(false);
  });
});
