import { z } from 'zod';

export const profileSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, 'First name is required')
    .min(2, 'First name must be at least 2 characters')
    .max(50, 'First name must be 50 characters or less'),

  lastName: z
    .string()
    .trim()
    .min(1, 'Last name is required')
    .min(2, 'Last name must be at least 2 characters')
    .max(50, 'Last name must be 50 characters or less'),

  avatarUrl: z
    .string()
    .nullable()
    .optional()
    .refine(
      (val) => {
        if (!val) return true;
        try {
          new URL(val.startsWith('http') || val.startsWith('/') ? val : `https://${val}`);
          return true;
        } catch {
          return false;
        }
      },
      { message: 'Please enter a valid avatar URL' },
    ),

  phone: z
    .string()
    .max(30, 'Phone number must be 30 characters or less')
    .optional()
    .or(z.literal('')),

  country: z
    .string()
    .max(100, 'Country name must be 100 characters or less')
    .optional()
    .or(z.literal('')),

  state: z
    .string()
    .max(100, 'State/Region must be 100 characters or less')
    .optional()
    .or(z.literal('')),

  city: z
    .string()
    .max(100, 'City name must be 100 characters or less')
    .optional()
    .or(z.literal('')),
});

export type ProfileInput = z.infer<typeof profileSchema>;
