import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { totpCode, totpStep } from '@/common/helpers/totp';
import type { PrismaService } from '@/prisma/prisma.service';
import { TwoFactorService } from './two-factor.service';

type Row = {
  userId: string;
  secret: string;
  enabledAt: Date | null;
  recoveryCodes: string[];
  lastUsedStep: number | null;
};

function setup(env: Record<string, string> = {}) {
  const rows = new Map<string, Row>();
  const prisma = {
    userTwoFactor: {
      findUnique: jest.fn(({ where }: { where: { userId: string } }) =>
        Promise.resolve(rows.get(where.userId) ?? null),
      ),
      create: jest.fn(
        ({ data }: { data: { userId: string; secret: string } }) => {
          const row: Row = {
            enabledAt: null,
            recoveryCodes: [],
            lastUsedStep: null,
            ...data,
          };
          rows.set(data.userId, row);
          return Promise.resolve(row);
        },
      ),
      update: jest.fn(
        ({
          where,
          data,
        }: {
          where: { userId: string };
          data: Partial<Row>;
        }) => {
          const row = { ...rows.get(where.userId)!, ...data };
          rows.set(where.userId, row);
          return Promise.resolve(row);
        },
      ),
      deleteMany: jest.fn(({ where }: { where: { userId: string } }) => {
        rows.delete(where.userId);
        return Promise.resolve({ count: 1 });
      }),
    },
  };
  const config = {
    get: (key: string) => ({ JWT_SECRET: 'x'.repeat(40), ...env })[key],
  };
  const service = new TwoFactorService(
    config as unknown as ConfigService,
    prisma as unknown as PrismaService,
  );
  return { service, rows };
}

const admin = { id: 'u1', email: 'admin@example.com', userType: 'PLATFORM' };
const pharmacist = {
  id: 'u2',
  email: 'p@example.com',
  userType: 'ORGANIZATION',
};

async function details(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (err) {
    return (
      err as {
        getResponse(): { code: string; details?: Record<string, string> };
      }
    ).getResponse();
  }
  throw new Error('expected a rejection');
}

describe('TwoFactorService', () => {
  it('lets organization users sign in without a second step', async () => {
    const { service } = setup();
    await expect(
      service.assertSecondFactor(pharmacist, undefined),
    ).resolves.toEqual({});
  });

  it('forces a platform admin through setup and never stores the secret in clear', async () => {
    const { service, rows } = setup();
    const first = await details(service.assertSecondFactor(admin, undefined));
    expect(first.code).toBe('TWO_FACTOR_SETUP_REQUIRED');
    const secret = first.details!.secret;
    expect(first.details!.otpauthUrl).toContain(`secret=${secret}`);
    expect(rows.get('u1')!.secret).not.toContain(secret);
    expect(rows.get('u1')!.enabledAt).toBeNull();

    // Asking again shows the same secret, so an already-scanned QR stays valid.
    const again = await details(service.assertSecondFactor(admin, ''));
    expect(again.details!.secret).toBe(secret);

    await expect(service.assertSecondFactor(admin, '000000')).rejects.toThrow(
      BadRequestException,
    );
    expect(rows.get('u1')!.enabledAt).toBeNull();

    const result = await service.assertSecondFactor(
      admin,
      totpCode(secret, totpStep()),
    );
    expect(result.recoveryCodes).toHaveLength(8);
    expect(rows.get('u1')!.enabledAt).toBeInstanceOf(Date);
    expect(rows.get('u1')!.recoveryCodes).not.toContain(
      result.recoveryCodes![0],
    );
  });

  async function enrolled() {
    const ctx = setup();
    const first = await details(
      ctx.service.assertSecondFactor(admin, undefined),
    );
    const secret = first.details!.secret;
    const { recoveryCodes } = await ctx.service.assertSecondFactor(
      admin,
      totpCode(secret, totpStep() - 1),
    );
    return { ...ctx, secret, recoveryCodes: recoveryCodes! };
  }

  it('asks for a code, accepts a valid one and refuses its replay', async () => {
    const { service, secret } = await enrolled();
    await expect(service.assertSecondFactor(admin, undefined)).rejects.toThrow(
      ForbiddenException,
    );
    const code = totpCode(secret, totpStep());
    await expect(service.assertSecondFactor(admin, code)).resolves.toEqual({});
    await expect(service.assertSecondFactor(admin, code)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('accepts each recovery code exactly once', async () => {
    const { service, recoveryCodes } = await enrolled();
    const code = recoveryCodes[0];
    await expect(
      service.assertSecondFactor(admin, code.toLowerCase()),
    ).resolves.toEqual({});
    await expect(service.assertSecondFactor(admin, code)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('re-enrols after a reset', async () => {
    const { service, secret } = await enrolled();
    await service.reset('u1');
    const next = await details(service.assertSecondFactor(admin, undefined));
    expect(next.code).toBe('TWO_FACTOR_SETUP_REQUIRED');
    expect(next.details!.secret).not.toBe(secret);
  });

  it('can be switched off for local development', async () => {
    const { service } = setup({ ADMIN_2FA_REQUIRED: 'false' });
    await expect(service.assertSecondFactor(admin, undefined)).resolves.toEqual(
      {},
    );
  });
});
