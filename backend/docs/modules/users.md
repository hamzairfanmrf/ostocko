# Module — Users
> Manages user membership within organizations: invite flow, role assignment, and deactivation.
> Layer: backend | Status: complete
> Last updated: 2026-06-03 | By: coder

## Purpose

Owns user lifecycle within an org — from creation to deactivation. Does not handle authentication (that belongs to the auth module). All operations are scoped to the requesting user's `organizationId`; cross-org access returns 404.

## Entities

| Entity | Description | Key Fields | Owned Here |
|---|---|---|---|
| User | Org-scoped user record | id, email, passwordHash, firstName, lastName, roleId, organizationId, deletedAt | no — defined in organization.prisma |
| UserInvite | Pending invite token | id, email, roleId, tokenHash, expiresAt, acceptedAt, organizationId | no — defined in organization.prisma |

## Services

| Service | Responsibility |
|---|---|
| UsersService | List, get, create, update, reset password within the requesting user's org |

## Key Flows

### User Invite Flow
1. Org admin POSTs `{ email, roleId }` to `POST /api/organizations/invite`
2. Service validates role, checks for existing user/invite — throws 409 on either
3. Creates `UserInvite` record with SHA-256 hashed token, 48h expiry
4. Email sent with raw token link
5. Invitee opens link → frontend calls `GET /api/organizations/validate-invite?token=...` to pre-fill
6. Invitee completes registration via `POST /api/organizations/accept-invite` — User record created

### User Management
1. List users: `GET /api/users` with pagination
2. Get user: `GET /api/users/:id`
3. Create user: `POST /api/users` (direct creation by org admin)
4. Update user: `PATCH /api/users/:id` (name, email, role, status)
5. Reset password: `POST /api/users/:id/reset-password`
6. All operations scoped to requesting user's org

## Dependencies

### Imports
| Module / Package | Why |
|---|---|
| PrismaModule | Database access for users |
| bcrypt | Password hashing |

### Exports
| Module | What they use from here |
|---|---|
| — | UsersModule exports UsersService but no other module consumes it yet |

## Error Handling

All errors use `raise(code)` from `src/common/errors/app-errors.ts`. Relevant codes:

| Code | HTTP | Message |
|---|---|---|
| `USER_NO_ORG` | 403 | User does not belong to an organization |
| `USER_NOT_IN_ORG` | 404 | User not found in your organization |
| `EMAIL_ALREADY_EXISTS` | 409 | A user with this email already exists |
| `INVALID_ORG_ROLE` | 400 | Invalid organization role |

## Business Rules
- All queries filtered by `organizationId` — no cross-org access
- Role assignment is constrained to org-scoped roles only (`scope === 'ORGANIZATION'`)
- Deactivated users are soft-deleted (`deletedAt` stamped) — data retained
- A user belongs to exactly one org — cross-org membership not supported
- Password changes require `users.update` permission
- Users created directly (not via invite) are marked `emailVerified: true` immediately

## API Surface
→ See [docs/api/users.md](../api/users.md) for endpoint business context
→ Live spec: `/api/docs#tag/users` (OpenAPI — always up to date)

## Environment Variables
None — module uses no env vars directly.
