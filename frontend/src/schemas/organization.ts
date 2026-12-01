import { z } from 'zod';
import { ORG_TYPES } from '@/constants/roles';
import { CURRENCY_VALUES } from '@/constants/currencies';
import { isValidPhone } from '@/components/shared/PhoneInput';

// Organization creation schema — mirrors backend CreateOrgDto (all org fields)
export const createOrganizationSchema = z.object({
  name: z.string().trim().min(1, 'Organization name is required').max(150, 'Name must be 150 characters or less'),
  type: z.enum([ORG_TYPES.PHARMACY, ORG_TYPES.SUPPLIER] as [string, ...string[]], {
    message: 'Organization type is required',
  }),
  email: z.string().trim().email('Please enter a valid email address'),
  website: z
    .string()
    .trim()
    .max(255, 'Website must be 255 characters or less')
    .optional()
    .or(z.literal(''))
    .refine(
      (v) => {
        if (!v) return true;
        try {
          const url = new URL(v.startsWith('http') ? v : `https://${v}`);
          return url.hostname.includes('.');
        } catch {
          return false;
        }
      },
      { message: 'Please enter a valid website URL' },
    ),
  status: z.enum(['ACTIVE', 'INACTIVE', 'PENDING_APPROVAL', 'SUSPENDED']).optional(),
  phone: z
    .string()
    .trim()
    .max(30, 'Phone number must be 30 characters or less')
    .optional()
    .or(z.literal(''))
    .refine((v) => !v || isValidPhone(v), { message: 'Please enter a valid phone number' }),
  address: z.string().trim().max(255, 'Address must be 255 characters or less').optional().or(z.literal('')),
  city: z.string().trim().max(100, 'City must be 100 characters or less').optional().or(z.literal('')),
  municipality: z.string().trim().max(100, 'Municipality must be 100 characters or less').optional().or(z.literal('')),
  state: z.string().trim().max(100, 'State must be 100 characters or less').optional().or(z.literal('')),
  country: z.string().trim().max(100, 'Country must be 100 characters or less').optional().or(z.literal('')),
  pinCode: z.string().trim().max(20, 'Pin code must be 20 characters or less').optional().or(z.literal('')),
  taxId: z.string().trim().max(100, 'Tax ID must be 100 characters or less').optional().or(z.literal('')),
  logoUrl: z.string().trim().max(255, 'Logo URL must be 255 characters or less').optional().or(z.literal('')),
  contactPerson: z.string().trim().max(200, 'Contact person must be 200 characters or less').optional().or(z.literal('')),
  contactEmail: z.union([z.string().trim().email('Enter a valid contact email').max(255, 'Contact email must be 255 characters or less'), z.literal('')]).optional(),
  contactPhone: z.string().trim().max(50, 'Contact phone must be 50 characters or less').optional().or(z.literal('')),
  contactUserId: z.string().trim().optional().or(z.literal('')),
  currency: z
    .string()
    .trim()
    .optional()
    .or(z.literal(''))
    .refine(
      (v) => !v || (CURRENCY_VALUES.length === 0 ? /^[A-Z]{3}$/.test(v) : CURRENCY_VALUES.includes(v)),
      { message: 'Please select a valid currency' },
    ),
  discoveryScope: z.enum(['CITY', 'MUNICIPALITY', 'STATE', 'COUNTRY', 'ANYWHERE']).optional(),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

// Organization update schema
export const updateOrganizationSchema = z.object({
  name: z.string().trim().min(1, 'Organization name is required').max(150, 'Name must be 150 characters or less').optional(),
  email: z.string().trim().email('Please enter a valid email address').optional(),
  type: z.enum([ORG_TYPES.PHARMACY, ORG_TYPES.SUPPLIER] as [string, ...string[]]).optional(),
  website: z
    .string()
    .trim()
    .max(255, 'Website must be 255 characters or less')
    .optional()
    .or(z.literal(''))
    .refine(
      (v) => {
        if (!v) return true;
        try {
          const url = new URL(v.startsWith('http') ? v : `https://${v}`);
          return url.hostname.includes('.');
        } catch {
          return false;
        }
      },
      { message: 'Please enter a valid website URL' },
    ),
  phone: z
    .string()
    .trim()
    .max(30, 'Phone number must be 30 characters or less')
    .optional()
    .or(z.literal(''))
    .refine((v) => !v || isValidPhone(v), { message: 'Please enter a valid phone number' }),
  address: z.string().trim().max(255, 'Address must be 255 characters or less').optional().or(z.literal('')),
  state: z.string().trim().max(100, 'State must be 100 characters or less').optional().or(z.literal('')),
  city: z.string().trim().max(100, 'City must be 100 characters or less').optional().or(z.literal('')),
  municipality: z.string().trim().max(100, 'Municipality must be 100 characters or less').optional().or(z.literal('')),
  country: z.string().trim().max(100, 'Country must be 100 characters or less').optional().or(z.literal('')),
  pinCode: z.string().trim().max(20, 'Pin code must be 20 characters or less').optional().or(z.literal('')),
  taxId: z.string().trim().max(100, 'Tax ID must be 100 characters or less').optional().or(z.literal('')),
  logoUrl: z.string().trim().max(255, 'Logo URL must be 255 characters or less').optional().or(z.literal('')),
  contactPerson: z.string().trim().max(200, 'Contact person must be 200 characters or less').optional().or(z.literal('')),
  contactEmail: z.union([z.string().trim().email('Enter a valid contact email').max(255, 'Contact email must be 255 characters or less'), z.literal('')]).optional(),
  contactPhone: z.string().trim().max(50, 'Contact phone must be 50 characters or less').optional().or(z.literal('')),
  contactUserId: z.string().trim().optional().or(z.literal('')),
  currency: z
    .string()
    .trim()
    .optional()
    .or(z.literal(''))
    .refine(
      (v) => !v || (CURRENCY_VALUES.length === 0 ? /^[A-Z]{3}$/.test(v) : CURRENCY_VALUES.includes(v)),
      { message: 'Please select a valid currency' },
    ),
  discoveryScope: z.enum(['CITY', 'MUNICIPALITY', 'STATE', 'COUNTRY', 'ANYWHERE']).optional(),
});

export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;

// Organization profile schema (org settings page) — mirrors what the
// backend UpdateOrganizationDto accepts, validated client-side.
export const organizationProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Organization name is required')
    .max(150, 'Name must be 150 characters or less'),
  email: z.string().trim().email('Please enter a valid email address'),
  phone: z
    .string()
    .trim()
    .min(1, 'Phone number is required')
    .max(30, 'Phone number must be 30 characters or less'),
  address: z
    .string()
    .trim()
    .min(1, 'Address is required')
    .max(255, 'Address must be 255 characters or less'),
  city: z.string().trim().min(1, 'City is required').max(100, 'City must be 100 characters or less'),
  municipality: z
    .string()
    .trim()
    .max(100, 'Municipality must be 100 characters or less')
    .optional()
    .or(z.literal('')),
  state: z
    .string()
    .trim()
    .min(1, 'State is required')
    .max(100, 'State must be 100 characters or less'),
  country: z
    .string()
    .trim()
    .min(1, 'Country is required')
    .max(100, 'Country must be 100 characters or less'),
  pinCode: z.string().trim().min(1, 'Pin code is required').max(20, 'Pin code must be 20 characters or less'),
  website: z
    .string()
    .trim()
    .max(255, 'Website must be 255 characters or less')
    .optional()
    .or(z.literal(''))
    .refine(
      (v) => {
        if (!v) return true;
        try {
          const url = new URL(v.startsWith('http') ? v : `https://${v}`);
          return url.hostname.includes('.');
        } catch {
          return false;
        }
      },
      { message: 'Please enter a valid website URL' },
    ),
  logoUrl: z.string().nullable().optional(),
  contactPerson: z
    .string()
    .trim()
    .max(200, 'Contact person must be 200 characters or less')
    .optional()
    .or(z.literal('')),
  contactEmail: z.union([z.string().trim().email('Enter a valid contact email address').max(255, 'Contact email must be 255 characters or less'), z.literal('')]).optional(),
  contactPhone: z
    .string()
    .trim()
    .max(50, 'Contact phone must be 50 characters or less')
    .optional()
    .or(z.literal('')),
  contactUserId: z.string().optional().or(z.literal('')),
  discoveryScope: z.enum(['CITY', 'MUNICIPALITY', 'STATE', 'COUNTRY', 'ANYWHERE']).optional(),
});

export type OrganizationProfileInput = z.infer<typeof organizationProfileSchema>;
