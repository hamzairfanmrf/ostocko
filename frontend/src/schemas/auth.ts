import { z } from 'zod';
import { ORG_TYPES } from '@/constants/roles';
import { passwordSchema, emailSchema, nameSchema, organizationNameSchema, phoneSchema } from '@/lib/validation-constants';

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export const orgPhoneSchema = phoneSchema;

export const orgTextSchema = (max: number, label: string) =>
  z
    .string()
    .max(max, `${label} must be ${max} characters or less`)
    .optional()
    .or(z.literal(''));

export const orgWebsiteSchema = z
  .string()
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
  );

export const registerSchema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    orgName: organizationNameSchema,
    orgType: z.enum([ORG_TYPES.PHARMACY, ORG_TYPES.SUPPLIER] as [string, ...string[]], {
      error: 'Please select an organization type',
    }),
    orgPhone: orgPhoneSchema,
    orgAddress: orgTextSchema(255, 'Address'),
    orgCity: orgTextSchema(100, 'City'),
    orgMunicipality: orgTextSchema(100, 'Municipality'),
    orgState: orgTextSchema(100, 'State'),
    orgCountry: orgTextSchema(100, 'Country'),
    orgPinCode: orgTextSchema(20, 'Pin code'),
    orgWebsite: orgWebsiteSchema,
    contactPerson: orgTextSchema(200, 'Contact person'),
    contactEmail: z
      .string()
      .email('Enter a valid contact email address')
      .max(255, 'Contact email must be 255 characters or less')
      .optional()
      .or(z.literal('')),
    contactPhone: orgTextSchema(50, 'Contact phone'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const acceptInviteSchema = z
  .object({
    firstName: nameSchema,
    lastName: nameSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type LoginFormData = z.infer<typeof loginSchema>;
export type RegisterFormData = z.infer<typeof registerSchema>;
export type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;
export type AcceptInviteFormData = z.infer<typeof acceptInviteSchema>;
export type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;
