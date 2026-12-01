import { z } from 'zod';
import { ORG_TYPES } from '@/constants/roles';

// Invitation creation schema
export const createInvitationSchema = z.object({
  email: z.string().email('Invalid email address'),
  roleId: z.string().min(1, 'Role is required'),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;

// Organization invitation schema — only pharmacy / supplier orgs can be invited
export const createOrganizationInviteSchema = z.object({
  email: z.string().email('Invalid email address'),
  organizationType: z.enum([ORG_TYPES.PHARMACY, ORG_TYPES.SUPPLIER], {
    error: 'Please select an organization type',
  }),
});

export type CreateOrganizationInviteInput = z.infer<
  typeof createOrganizationInviteSchema
>;
