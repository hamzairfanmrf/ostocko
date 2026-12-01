import { z } from 'zod';

/**
 * Verification document number validation.
 *
 * Document numbers are government-issued identifiers (e.g. Registre de
 * commerce, NIF, NIS). The character set + length checks reject obviously
 * invalid input while staying permissive enough for the various formats used
 * across countries. A number must always be provided when a file is uploaded
 * so reviewers can confirm the uploader attached the intended document.
 */
export const documentNumberSchema = z
  .string()
  .trim()
  .min(4, 'Document number must be at least 4 characters')
  .max(40, 'Document number must be 40 characters or less')
  .regex(
    /^[A-Za-z0-9.\-\/]+$/,
    'Document number can only contain letters, numbers, dots, dashes and slashes',
  )
  .refine((value) => /[0-9]/.test(value), {
    message: 'Document number must contain at least one digit',
  });

export type DocumentNumberInput = z.infer<typeof documentNumberSchema>;

/**
 * Suspend organization — the reason is mandatory (it is shown to the
 * organization on the suspended screen) and bounded to keep the audit log
 * readable.
 */
export const suspendOrganizationSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Reason is required')
    .max(1000, 'Reason must be 1000 characters or less'),
});

/**
 * Reject verification (request changes) — the reason is optional but bounded
 * when provided.
 */
export const rejectVerificationSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(1000, 'Reason must be 1000 characters or less')
    .optional()
    .or(z.literal('')),
});

export type SuspendOrganizationInput = z.infer<typeof suspendOrganizationSchema>;
export type RejectVerificationInput = z.infer<typeof rejectVerificationSchema>;