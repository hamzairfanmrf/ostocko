import { z } from 'zod';

// CUID regex pattern (starts with 'c' followed by 24 alphanumeric characters)
const cuidPattern = /^c[a-z0-9]{24}$/;

// User creation schema
export const createUserSchema = z.object({
  email: z.string().email('Invalid email address'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  roleId: z.string().optional(),
  organizationId: z.string().optional(),
  emailVerified: z.boolean().optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

// User update schema
export const updateUserSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email address'),
  roleId: z.string().regex(cuidPattern, 'Invalid role ID').optional().or(z.literal('')),
  organizationId: z.string().regex(cuidPattern, 'Invalid organization ID').optional().or(z.literal('')),
  emailVerified: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

// Admin password reset schema (different from auth reset)
export const adminResetPasswordSchema = z.object({
  newPassword: z.string().min(8, 'Password must be at least 8 characters'),
});

export type AdminResetPasswordInput = z.infer<typeof adminResetPasswordSchema>;
