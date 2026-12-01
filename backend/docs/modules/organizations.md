# Module — Organizations
> Manages the multi-tenant organization lifecycle for pharmacy and supplier orgs.
> Layer: backend | Status: complete
> Last updated: 2026-06-03 | By: coder

## Purpose

Owns the organization entity — the root tenant anchor for every other module. Handles org registration, type classification (pharmacy vs supplier), platform-admin management, and tenant isolation enforcement. Every resource in the system is scoped to an `organizationId`; this module owns that boundary.

## Entities

| Entity | Description | Key Fields | Owned Here |
|---|---|---|---|
| Organization | Root tenant record | id, name, type, status, email, approvedAt, suspendedAt, deletedAt | yes |
| UserInvite | Pending invite token for org onboarding | id, email, roleId, tokenHash, expiresAt, acceptedAt, organizationId | yes |

## Implementation

| File | Purpose |
|---|---|
| `src/modules/organizations/organizations.service.ts` | Org CRUD, member management, invite flow |
| `src/modules/organizations/organizations.controller.ts` | REST endpoints |
| `src/modules/organizations/guards/tenant.guard.ts` | Blocks SUSPENDED/INACTIVE orgs on every request |
| `src/modules/organizations/dto/update-organization.dto.ts` | Validated body for `PATCH /organizations/current` |
| `src/modules/organizations/dto/invite-user.dto.ts` | Validated body for `POST /organizations/invite` — `@IsEmail()` + `@IsUUID()` |
| `src/modules/organizations/dto/accept-invite.dto.ts` | Validated body for `POST /organizations/accept-invite` |
| `src/modules/organizations/dto/update-member.dto.ts` | Validated body for `PATCH /organizations/members/:id` — `@IsUUID()` + `@IsBoolean()` |

## Services

| Service | Responsibility |
|---|---|
| OrganizationsService | Org CRUD, member management, invite flow, approval/suspension |

## Guards / Decorators / Middleware

| Name | Type | Purpose |
|---|---|---|
| TenantGuard | Guard (APP_GUARD #3) | Blocks requests from SUSPENDED or INACTIVE orgs; platform users bypass org-level check |

## Key Flows

### Org Registration
1. Public client signs up via `POST /api/auth/signup` with org details
2. Org + Owner user created atomically in Prisma transaction
3. Org created with `status: ACTIVE` (self-registration)
4. Admin can manage orgs via `/api/admin/organizations`

### Invite Flow
1. Org admin POSTs `{ email, roleId }` to `POST /api/organizations/invite`
2. Service validates role is org-scoped, checks for existing user/invite
3. Creates `UserInvite` with a SHA-256 hashed token, 48h expiry
4. Email sent to invitee with link containing raw token
5. Invitee validates via `GET /api/organizations/validate-invite?token=...`
6. Invitee completes signup via `POST /api/organizations/accept-invite`

### Member Management
- List members with pagination via `GET /api/organizations/members`
- Update member role/status via `PATCH /api/organizations/members/:id`
- Remove member via `DELETE /api/organizations/members/:id` (soft delete)
- Cannot remove or change role of the org owner

## Dependencies

### Imports
| Module / Package | Why |
|---|---|
| PrismaModule | Database access via PrismaService |
| EmailModule | Send invitation emails |

### Exports
| Module | What they use from here |
|---|---|
| AppModule | TenantGuard registered as APP_GUARD |

## Error Handling

All errors use `raise(code)` from `src/common/errors/app-errors.ts`. Relevant codes:

| Code | HTTP | Message |
|---|---|---|
| `ORG_NOT_FOUND` | 404 | Organization not found |
| `ORG_NO_ASSOCIATION` | 403 | No organization associated with this account |
| `ORG_SUSPENDED` | 403 | Your organization has been suspended |
| `ORG_INACTIVE` | 403 | Your organization is inactive |
| `USER_NO_ORG` | 403 | User does not belong to an organization |
| `INVALID_ORG_ROLE` | 400 | Invalid organization role |
| `MEMBER_ALREADY_EXISTS` | 409 | User is already a member of this organization |
| `INVITE_PENDING_EXISTS` | 409 | A pending invite already exists for this email |
| `INVITE_NOT_FOUND` | 404 | Invitation not found |
| `INVITE_ALREADY_ACCEPTED` | 400 | This invitation has already been accepted |
| `INVITE_EXPIRED` | 400 | This invitation has expired |
| `MEMBER_NOT_FOUND` | 404 | Member not found |
| `CANNOT_CHANGE_OWNER_STATUS` | 400 | Cannot change the owner status |
| `CANNOT_CHANGE_OWNER_ROLE` | 400 | Cannot change the owner role |
| `CANNOT_REMOVE_OWNER` | 400 | Cannot remove the organization owner |

## Business Rules
- Org `type` is immutable after creation
- Only platform admins can create orgs via admin panel (regular users sign up)
- SUSPENDED orgs retain all data — no cascade delete
- TenantGuard blocks SUSPENDED and INACTIVE orgs on every authenticated request
- Cross-tenant data access prevented by scoping all queries to `user.organizationId`
- Invite tokens are SHA-256 hashed before storage — raw token only in the email link
- Invite expiry is 48 hours; resending generates a fresh token and resets the expiry

## API Surface
→ See [docs/api/organizations.md](../api/organizations.md) for endpoint business context
→ Live spec: `/api/docs#tag/organizations` (OpenAPI — always up to date)

## Environment Variables
None — org module uses no env vars directly.
