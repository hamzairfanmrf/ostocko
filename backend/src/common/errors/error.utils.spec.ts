import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import {
  sanitizeMessage,
  safeErrorMessage,
  normalizeError,
  logError,
} from './error.utils';

describe('sanitizeMessage', () => {
  it('strips Windows absolute paths', () => {
    expect(
      sanitizeMessage('failed in C:\\src\\user.service.ts:42'),
    ).not.toContain('C:\\src');
  });

  it('redacts connection strings with credentials', () => {
    const out = sanitizeMessage('connect postgres://admin:secret@db:5432/main');
    expect(out).not.toContain('admin:secret');
    expect(out).not.toContain('@db:5432');
  });

  it('redacts inline secrets', () => {
    expect(sanitizeMessage('token=abc123')).not.toContain('abc123');
  });

  it('drops stack trace lines', () => {
    const out = sanitizeMessage(
      'boom\n    at Object.<anonymous> (/x/y.ts:1:1)',
    );
    expect(out).not.toContain('at Object.');
    expect(out).toContain('boom');
  });

  it('truncates very long messages', () => {
    const long = 'x'.repeat(1000);
    const out = sanitizeMessage(long);
    expect(out.length).toBeLessThanOrEqual(501);
  });
});

describe('safeErrorMessage', () => {
  it('returns the message of an Error', () => {
    expect(safeErrorMessage(new Error('boom'))).toBe('boom');
  });

  it('handles string throws', () => {
    expect(safeErrorMessage('plain string')).toBe('plain string');
  });

  it('falls back when there is nothing useful', () => {
    expect(safeErrorMessage(null, 'fallback')).toBe('fallback');
    expect(safeErrorMessage({ code: 5 }, 'fallback')).toBe('fallback');
  });
});

describe('normalizeError', () => {
  it('passes through structured HttpException codes and details', () => {
    const ex = new HttpException(
      {
        statusCode: 403,
        code: 'FEATURE_NOT_ALLOWED',
        message: 'Upgrade required',
        error: 'Forbidden',
        details: { feature: 'rfq' },
      },
      HttpStatus.FORBIDDEN,
    );
    const n = normalizeError(ex);
    expect(n.statusCode).toBe(403);
    expect(n.code).toBe('FEATURE_NOT_ALLOWED');
    expect(n.details).toEqual({ feature: 'rfq' });
  });

  it('maps Prisma known errors to safe messages with a PRISMA_ code', () => {
    const err = new Error('unique') as any;
    err.code = 'P2002';
    err.meta = { target: ['email'] };
    const n = normalizeError(err);
    expect(n.statusCode).toBe(HttpStatus.CONFLICT);
    expect(n.code).toBe('PRISMA_P2002');
    expect(n.message).not.toContain('unique');
  });

  it('maps Prisma validation errors to a safe 400', () => {
    const err = new Error('Invalid `prisma.user.create()` invocation') as any;
    Object.defineProperty(err, 'constructor', {
      value: { name: 'PrismaClientValidationError' },
    });
    const n = normalizeError(err);
    expect(n.statusCode).toBe(HttpStatus.BAD_REQUEST);
    expect(n.code).toBe('PRISMA_VALIDATION_ERROR');
  });

  it('hides raw internals in production for unknown errors', () => {
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const n = normalizeError(new Error('raw db internals'));
    expect(n.message).toBe(
      'An unexpected error occurred. Please try again later.',
    );
    expect(n.debugMessage).toBeUndefined();
    process.env.NODE_ENV = original;
  });

  it('exposes sanitized detail only in development', () => {
    const original = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    const n = normalizeError(new Error('raw db internals'));
    expect(n.message).toBe('raw db internals');
    expect(n.debugMessage).toBe('raw db internals');
    process.env.NODE_ENV = original;
  });

  it('maps throttler exceptions to a friendly 429', () => {
    const ex = new HttpException(
      'Too many requests',
      HttpStatus.TOO_MANY_REQUESTS,
    );
    Object.defineProperty(ex, 'name', { value: 'ThrottlerException' });
    const n = normalizeError(ex);
    expect(n.statusCode).toBe(429);
    expect(n.code).toBe('TOO_MANY_REQUESTS');
    expect(n.message).toBe('Too many requests. Please try again later.');
  });
});

describe('logError', () => {
  it('logs 4xx errors as warnings without throwing', () => {
    const logger = new Logger('test');
    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation();
    logError(logger, 'ctx', new HttpException('nope', 400));
    expect(warnSpy).toHaveBeenCalled();
  });

  it('logs 5xx errors as errors', () => {
    const logger = new Logger('test');
    const errSpy = jest.spyOn(logger, 'error').mockImplementation();
    logError(logger, 'ctx', new Error('boom'));
    expect(errSpy).toHaveBeenCalled();
  });
});
