/**
 * Prisma error translation.
 *
 * Prisma throws internal error codes (P1000–P2034) with messages that contain
 * low-level SQL / driver / file-path details. Those must never reach a client.
 * This module maps every known code to a safe, human-readable message and
 * exposes predicates that the rest of the codebase can share.
 */

import { HttpStatus } from '@nestjs/common';

export interface PrismaErrorTranslation {
  statusCode: number;
  message: string;
  error: string;
}

export interface PrismaKnownError extends Error {
  code?: string;
  meta?: Record<string, unknown> & {
    target?: string | string[];
    field_name?: string;
    modelName?: string;
    column_name?: string;
  };
  clientVersion?: string;
}

/**
 * True for Prisma "known request errors" (driver/query failures that carry a
 * P-code). Using `/^P\d{4}$/` guards against random errors that happen to have
 * a string field named `code` starting with "P".
 */
export function isPrismaError(err: unknown): err is PrismaKnownError {
  if (!(err instanceof Error)) return false;
  const code = (err as PrismaKnownError).code;
  return typeof code === 'string' && /^P\d{4}$/.test(code);
}

/** True for Prisma client-side validation errors (bad arguments/field shapes). */
export function isPrismaValidationError(err: unknown): err is Error {
  if (!(err instanceof Error)) return false;
  return (
    err.constructor?.name === 'PrismaClientValidationError' ||
    /PrismaClientValidationError|Invalid `prisma\.[^`]+` invocation/.test(
      err.message,
    )
  );
}

/** True for Prisma initialization / connection errors. */
export function isPrismaInitializationError(err: unknown): err is Error {
  if (!(err instanceof Error)) return false;
  return (
    err.constructor?.name === 'PrismaClientInitializationError' ||
    /PrismaClientInitializationError|Can't reach database server/.test(
      err.message,
    )
  );
}

/** True when a known-request error is a unique-constraint violation (P2002). */
export function isUniqueViolation(err: unknown): boolean {
  return isPrismaError(err) && err.code === 'P2002';
}

/** Default translation for unrecognized / unknown Prisma codes. */
const DEFAULT_TRANSLATION: PrismaErrorTranslation = {
  statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
  message: 'A database error occurred. Please try again.',
  error: 'Internal Server Error',
};

const PRISMA_ERROR_CODES: Record<string, PrismaErrorTranslation> = {
  // --- Engine / client initialization -------------------------------------
  P1000: {
    statusCode: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'Database authentication failed. Please contact support.',
    error: 'Service Unavailable',
  },
  P1001: {
    statusCode: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'Cannot reach the database server. Please try again later.',
    error: 'Service Unavailable',
  },
  P1002: {
    statusCode: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'Cannot reach the database server. Please try again later.',
    error: 'Service Unavailable',
  },
  P1003: {
    statusCode: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'The database server could not be found.',
    error: 'Service Unavailable',
  },
  P1008: {
    statusCode: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'The database is overloaded. Please try again later.',
    error: 'Service Unavailable',
  },
  P1009: {
    statusCode: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'The database is overloaded. Please try again later.',
    error: 'Service Unavailable',
  },
  P1010: {
    statusCode: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'Database access is not configured for this environment.',
    error: 'Service Unavailable',
  },
  P1011: {
    statusCode: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'The database is currently unavailable. Please try again later.',
    error: 'Service Unavailable',
  },
  P1012: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Database configuration error. Please contact support.',
    error: 'Internal Server Error',
  },
  P1013: {
    statusCode: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'The database is currently unavailable. Please try again later.',
    error: 'Service Unavailable',
  },
  P1015: {
    statusCode: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'The database does not support the requested operation.',
    error: 'Service Unavailable',
  },
  P1016: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Database configuration error. Please contact support.',
    error: 'Internal Server Error',
  },
  P1017: {
    statusCode: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'The database server connection was lost. Please try again.',
    error: 'Service Unavailable',
  },
  P1018: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Database configuration error. Please contact support.',
    error: 'Internal Server Error',
  },
  P1019: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Database configuration error. Please contact support.',
    error: 'Internal Server Error',
  },
  P1020: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Database configuration error. Please contact support.',
    error: 'Internal Server Error',
  },
  P1021: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Database configuration error. Please contact support.',
    error: 'Internal Server Error',
  },
  P1022: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Database configuration error. Please contact support.',
    error: 'Internal Server Error',
  },
  P1023: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Database configuration error. Please contact support.',
    error: 'Internal Server Error',
  },
  P1024: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Database configuration error. Please contact support.',
    error: 'Internal Server Error',
  },

  // --- Query engine / data errors -----------------------------------------
  P2000: {
    statusCode: HttpStatus.BAD_REQUEST,
    message: 'The provided value is too long for the field.',
    error: 'Bad Request',
  },
  P2001: {
    statusCode: HttpStatus.NOT_FOUND,
    message: 'The record to update does not exist.',
    error: 'Not Found',
  },
  P2002: {
    statusCode: HttpStatus.CONFLICT,
    message: 'A record with these values already exists.',
    error: 'Conflict',
  },
  P2003: {
    statusCode: HttpStatus.BAD_REQUEST,
    message: 'Invalid reference to a related record.',
    error: 'Bad Request',
  },
  P2004: {
    statusCode: HttpStatus.CONFLICT,
    message: 'This action conflicts with existing data.',
    error: 'Conflict',
  },
  P2005: {
    statusCode: HttpStatus.BAD_REQUEST,
    message: 'The value stored for this field is not valid.',
    error: 'Bad Request',
  },
  P2006: {
    statusCode: HttpStatus.BAD_REQUEST,
    message: 'The provided value is invalid for this field.',
    error: 'Bad Request',
  },
  P2007: {
    statusCode: HttpStatus.BAD_REQUEST,
    message: 'The provided data does not match the expected format.',
    error: 'Bad Request',
  },
  P2008: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'The request could not be parsed. Please try again.',
    error: 'Internal Server Error',
  },
  P2009: {
    statusCode: HttpStatus.BAD_REQUEST,
    message: 'A field that cannot be changed was included in the request.',
    error: 'Bad Request',
  },
  P2010: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'A database query failed. Please try again.',
    error: 'Internal Server Error',
  },
  P2011: {
    statusCode: HttpStatus.BAD_REQUEST,
    message: 'A required field is missing.',
    error: 'Bad Request',
  },
  P2012: {
    statusCode: HttpStatus.BAD_REQUEST,
    message: 'A required field is missing.',
    error: 'Bad Request',
  },
  P2013: {
    statusCode: HttpStatus.BAD_REQUEST,
    message: 'A required argument is missing.',
    error: 'Bad Request',
  },
  P2014: {
    statusCode: HttpStatus.CONFLICT,
    message:
      'This record cannot be changed because it is linked to other records.',
    error: 'Conflict',
  },
  P2015: {
    statusCode: HttpStatus.NOT_FOUND,
    message: 'A related record could not be found.',
    error: 'Not Found',
  },
  P2016: {
    statusCode: HttpStatus.BAD_REQUEST,
    message: 'The provided data is not valid for this request.',
    error: 'Bad Request',
  },
  P2017: {
    statusCode: HttpStatus.BAD_REQUEST,
    message: 'The records provided are not connected as expected.',
    error: 'Bad Request',
  },
  P2018: {
    statusCode: HttpStatus.NOT_FOUND,
    message: 'The required connected records were not found.',
    error: 'Not Found',
  },
  P2019: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'A database query failed. Please try again.',
    error: 'Internal Server Error',
  },
  P2020: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'A database query failed. Please try again.',
    error: 'Internal Server Error',
  },
  P2021: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'The table for this operation does not exist.',
    error: 'Internal Server Error',
  },
  P2022: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'The column for this operation does not exist.',
    error: 'Internal Server Error',
  },
  P2023: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'The provided data is inconsistent with the database.',
    error: 'Internal Server Error',
  },
  P2024: {
    statusCode: HttpStatus.REQUEST_TIMEOUT,
    message: 'The database operation timed out. Please try again.',
    error: 'Request Timeout',
  },
  P2025: {
    statusCode: HttpStatus.NOT_FOUND,
    message: 'The requested record was not found.',
    error: 'Not Found',
  },
  P2026: {
    statusCode: HttpStatus.BAD_REQUEST,
    message: 'The requested operation is not supported for this record.',
    error: 'Bad Request',
  },
  P2027: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'A database query failed. Please try again.',
    error: 'Internal Server Error',
  },
  P2028: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'A database query failed. Please try again.',
    error: 'Internal Server Error',
  },
  P2030: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'A database query failed. Please try again.',
    error: 'Internal Server Error',
  },
  P2031: {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'A database query failed. Please try again.',
    error: 'Internal Server Error',
  },
  P2033: {
    statusCode: HttpStatus.BAD_REQUEST,
    message: 'The provided value is not a valid number for this field.',
    error: 'Bad Request',
  },
  P2034: {
    statusCode: HttpStatus.CONFLICT,
    message: 'This action conflicts with existing data.',
    error: 'Conflict',
  },
};

/**
 * Translate a Prisma known-request error into a safe client-facing payload.
 * Special-cases codes whose message should reference the offending field(s).
 */
export function translatePrismaError(
  err: PrismaKnownError,
): PrismaErrorTranslation {
  const base = PRISMA_ERROR_CODES[err.code ?? ''] ?? DEFAULT_TRANSLATION;
  const meta = err.meta;

  switch (err.code) {
    case 'P2002': {
      const target = Array.isArray(meta?.target)
        ? meta.target
        : typeof meta?.target === 'string'
          ? [meta.target]
          : undefined;
      const fields = target && target.length > 0 ? target : ['field'];
      const fieldList = fields.join(', ');
      return {
        statusCode: HttpStatus.CONFLICT,
        message: `A record with this ${fieldList} already exists.`,
        error: 'Conflict',
      };
    }
    case 'P2003': {
      const field =
        typeof meta?.field_name === 'string' ? meta.field_name : undefined;
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        message: field
          ? `The value provided for "${field}" does not reference a valid record.`
          : base.message,
        error: 'Bad Request',
      };
    }
    case 'P2011':
    case 'P2012':
    case 'P2013': {
      const field =
        typeof meta?.field_name === 'string'
          ? meta.field_name
          : typeof meta?.column_name === 'string'
            ? meta.column_name
            : undefined;
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        message: field
          ? `A required field is missing: ${field}.`
          : base.message,
        error: 'Bad Request',
      };
    }
    default:
      return base;
  }
}

/** Safe client-facing message for any Prisma-origin error (validation/init/known). */
export function prismaSafeMessage(err: unknown): string {
  if (isPrismaError(err)) return translatePrismaError(err).message;
  if (isPrismaValidationError(err)) {
    return 'The provided data is not valid for this request.';
  }
  if (isPrismaInitializationError(err)) {
    return 'The database is currently unavailable. Please try again later.';
  }
  return DEFAULT_TRANSLATION.message;
}
