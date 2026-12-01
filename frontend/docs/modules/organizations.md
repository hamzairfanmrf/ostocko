# Module: organizations

> Status: not implemented
> Last updated: 2026-05-26

## Purpose

Organization profile management and user administration. Allows org admins to update org details, invite new users by email, and assign or revoke roles within the organization.

## Route Path

`src/app/(dashboard)/settings/organization/`

## Pages

| Page | Path | Purpose |
|---|---|---|
| Org Profile | src/app/(dashboard)/settings/organization/page.tsx | View and edit org details |
| User Management | src/app/(dashboard)/settings/organization/users/page.tsx | List members, invite, assign roles |

## Key Components

| Component | Path | Purpose |
|---|---|---|
| OrgProfileForm | src/components/organizations/OrgProfileForm.tsx | Edit org name, address, contact |
| InviteUserForm | src/components/organizations/InviteUserForm.tsx | Email invite with role selector |
| UserRoleTable | src/components/organizations/UserRoleTable.tsx | Member list with role management |

## Schemas

`src/schemas/organizations.ts` — orgProfileSchema, inviteUserSchema

## API Surface

No external API surface — internal state and UI only.

## Access Control

- Only users with `admin` role within the org can access user management
- Role guard enforced in layout — not in page components

## Notes

- Role assignment uses constants from `src/constants/roles.ts`
- Invite flow triggers a backend email — UI shows pending state until confirmed
