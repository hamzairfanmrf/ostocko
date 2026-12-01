import { z } from 'zod';

export const createExternalSupplierSchema = z.object({
  name: z
    .string()
    .min(1, 'Supplier name is required')
    .max(200, 'Supplier name must be at most 200 characters'),
  email: z
    .string()
    .email('Enter a valid email address')
    .max(255, 'Email must be at most 255 characters')
    .optional()
    .or(z.literal('')),
  phone: z
    .string()
    .max(50, 'Phone must be at most 50 characters')
    .optional(),
  address: z
    .string()
    .max(500, 'Address must be at most 500 characters')
    .optional(),
  city: z
    .string()
    .max(100, 'City must be at most 100 characters')
    .optional(),
  municipality: z
    .string()
    .max(100, 'Municipality must be at most 100 characters')
    .optional(),
  state: z
    .string()
    .max(100, 'State must be at most 100 characters')
    .optional(),
  country: z
    .string()
    .max(100, 'Country must be at most 100 characters')
    .optional(),
  pinCode: z
    .string()
    .max(20, 'PIN code must be at most 20 characters')
    .optional(),
  taxId: z
    .string()
    .max(100, 'Tax ID must be at most 100 characters')
    .optional(),
  website: z
    .string()
    .max(500, 'Website must be at most 500 characters')
    .optional(),
  contactPerson: z
    .string()
    .max(200, 'Contact person must be at most 200 characters')
    .optional(),
  contactEmail: z
    .string()
    .email('Enter a valid contact email address')
    .max(255, 'Contact email must be at most 255 characters')
    .optional()
    .or(z.literal('')),
  contactPhone: z
    .string()
    .max(50, 'Contact phone must be at most 50 characters')
    .optional(),
});

export type CreateExternalSupplierInput = z.infer<typeof createExternalSupplierSchema>;
