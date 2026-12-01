/**
 * Centralized validation constants and reusable schemas
 * Use these instead of duplicating validation logic
 */

import { z } from 'zod';
import { isValidPhone } from '@/components/shared/PhoneInput';

export const VALIDATION = {
  PASSWORD: {
    MIN_LENGTH: 8,
    MAX_LENGTH: 128,
    REGEX: {
      UPPERCASE: /[A-Z]/,
      NUMBER: /[0-9]/,
    },
    MESSAGES: {
      MIN_LENGTH: 'Password must be at least 8 characters',
      MAX_LENGTH: 'Password must not exceed 128 characters',
      UPPERCASE: 'Password must contain at least one uppercase letter',
      NUMBER: 'Password must contain at least one number',
    },
  },

  CUID: {
    REGEX: /^c[a-z0-9]{24,32}$/,
    MESSAGE: 'Invalid ID format',
  },

  EMAIL: {
    MESSAGE: 'Please enter a valid email address',
  },

  PHONE: {
    MESSAGE: 'Please enter a valid phone number',
  },

  NAME: {
    MIN_LENGTH: 1,
    MAX_LENGTH: 100,
    MESSAGE: {
      REQUIRED: 'This field is required',
      TOO_LONG: 'Must be 100 characters or less',
    },
  },

  ORGANIZATION: {
    NAME: {
      MIN_LENGTH: 2,
      MAX_LENGTH: 100,
    },
  },
} as const;

// Reusable Zod schemas
export const passwordSchema = z
  .string()
  .min(VALIDATION.PASSWORD.MIN_LENGTH, VALIDATION.PASSWORD.MESSAGES.MIN_LENGTH)
  .max(VALIDATION.PASSWORD.MAX_LENGTH, VALIDATION.PASSWORD.MESSAGES.MAX_LENGTH)
  .regex(VALIDATION.PASSWORD.REGEX.UPPERCASE, VALIDATION.PASSWORD.MESSAGES.UPPERCASE)
  .regex(VALIDATION.PASSWORD.REGEX.NUMBER, VALIDATION.PASSWORD.MESSAGES.NUMBER);

export const cuidSchema = z
  .string()
  .regex(VALIDATION.CUID.REGEX, VALIDATION.CUID.MESSAGE);

export const emailSchema = z.string().email(VALIDATION.EMAIL.MESSAGE);

export const phoneSchema = z
  .string()
  .max(30, 'Phone number must be 30 characters or less')
  .optional()
  .or(z.literal(''))
  .refine(
    (v) => {
      if (!v) return true;
      return isValidPhone(v);
    },
    { message: VALIDATION.PHONE.MESSAGE },
  );

export const nameSchema = z
  .string()
  .min(VALIDATION.NAME.MIN_LENGTH, VALIDATION.NAME.MESSAGE.REQUIRED)
  .max(VALIDATION.NAME.MAX_LENGTH, VALIDATION.NAME.MESSAGE.TOO_LONG);

export const organizationNameSchema = z
  .string()
  .min(
    VALIDATION.ORGANIZATION.NAME.MIN_LENGTH,
    'Organization name is required'
  )
  .max(
    VALIDATION.ORGANIZATION.NAME.MAX_LENGTH,
    'Organization name must be 100 characters or less'
  );
