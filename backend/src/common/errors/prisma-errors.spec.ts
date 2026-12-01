import { HttpStatus } from '@nestjs/common';
import {
  isPrismaError,
  isPrismaValidationError,
  isPrismaInitializationError,
  isUniqueViolation,
  translatePrismaError,
} from './prisma-errors';

function prismaError(code: string, message = 'error', meta?: object) {
  const err = new Error(message) as any;
  err.code = code;
  if (meta) err.meta = meta;
  return err;
}

describe('isPrismaError', () => {
  it('accepts P-coded errors', () => {
    expect(isPrismaError(prismaError('P2002'))).toBe(true);
  });

  it('rejects errors without a P-code', () => {
    expect(isPrismaError(prismaError('foo'))).toBe(false);
  });

  it('rejects malformed codes', () => {
    expect(isPrismaError(prismaError('P2'))).toBe(false);
    expect(isPrismaError(prismaError('Password'))).toBe(false);
  });

  it('rejects non-errors', () => {
    expect(isPrismaError('P2002')).toBe(false);
    expect(isPrismaError(null)).toBe(false);
  });
});

describe('isUniqueViolation', () => {
  it('matches only P2002', () => {
    expect(isUniqueViolation(prismaError('P2002'))).toBe(true);
    expect(isUniqueViolation(prismaError('P2025'))).toBe(false);
  });
});

describe('isPrismaValidationError', () => {
  it('matches by constructor name', () => {
    const err = new Error('Invalid data') as any;
    Object.defineProperty(err, 'constructor', {
      value: { name: 'PrismaClientValidationError' },
    });
    expect(isPrismaValidationError(err)).toBe(true);
  });

  it('matches by message', () => {
    expect(
      isPrismaValidationError(
        new Error('Invalid `prisma.user.create()` invocation'),
      ),
    ).toBe(true);
  });
});

describe('isPrismaInitializationError', () => {
  it('matches connection failures', () => {
    expect(
      isPrismaInitializationError(new Error("Can't reach database server")),
    ).toBe(true);
  });
});

describe('translatePrismaError', () => {
  it('P2002 references the offending field(s)', () => {
    const t = translatePrismaError(
      prismaError('P2002', 'unique', { target: ['email'] }),
    );
    expect(t.statusCode).toBe(HttpStatus.CONFLICT);
    expect(t.message).toContain('email');
  });

  it('P2002 falls back to a generic field name', () => {
    const t = translatePrismaError(prismaError('P2002', 'unique'));
    expect(t.message).toBe('A record with this field already exists.');
  });

  it('P2025 maps to 404', () => {
    const t = translatePrismaError(prismaError('P2025', 'not found'));
    expect(t.statusCode).toBe(HttpStatus.NOT_FOUND);
  });

  it('P2003 references the foreign field when known', () => {
    const t = translatePrismaError(
      prismaError('P2003', 'fk', { field_name: 'organizationId' }),
    );
    expect(t.statusCode).toBe(HttpStatus.BAD_REQUEST);
    expect(t.message).toContain('organizationId');
  });

  it('P2011 references the missing field when known', () => {
    const t = translatePrismaError(
      prismaError('P2011', 'required', { column_name: 'name' }),
    );
    expect(t.statusCode).toBe(HttpStatus.BAD_REQUEST);
    expect(t.message).toContain('name');
  });

  it('unknown codes fall back to a safe generic message', () => {
    const t = translatePrismaError(prismaError('P9999', 'raw detail'));
    expect(t.statusCode).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(t.message).not.toContain('raw detail');
  });
});
