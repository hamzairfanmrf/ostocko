# Module: foundation

> Last updated: 2026-06-03
> Status: complete

## Purpose

Defines the PostgreSQL database schema via Prisma v7. All data models, enums, relations, and migration history live here. Establishes the tenant isolation base by placing `organizationId` on every tenant-scoped model, and provides the shared `PrismaService` and centralized error registry used across all modules.

---

## Infrastructure Files

| File | Purpose |
|---|---|
| `prisma/schema/` | Split Prisma schema — one file per domain (organization, rbac, procurement, quotation, supplier, notification, audit, settings) |
| `prisma/migrations/` | Auto-generated SQL migration history |
| `prisma/seed/` | Seed scripts — environment-aware (dev seeds full demo data, prod seeds only platform users) |
| `src/prisma/prisma.service.ts` | Wraps PrismaClient; manages connection lifecycle (`onModuleInit` / `onModuleDestroy`) |
| `src/prisma/prisma.module.ts` | Global module — exports `PrismaService` to all other modules |
| `src/common/errors/app-errors.ts` | Centralized error registry — all error codes, HTTP statuses, and user-facing messages; `raise(code)` factory used everywhere instead of inline exception constructors |

---

## Entities

| Entity | Table | Key Fields | Notes |
|---|---|---|---|
| Organization | organizations | id, name, slug, type, status, ownerId, deletedAt | Root tenant entity |
| User | users | id, email, passwordHash, firstName, lastName, roleId, organizationId, userType, deletedAt | Always scoped to an org (ORGANIZATION) or platform-wide (PLATFORM) |
| Role | roles | id, name, scope | scope = PLATFORM or ORGANIZATION |
| Permission | permissions | id, key, description | e.g. `users.read`, `organizations.update` |
| RolePermission | role_permissions | roleId, permissionId | Join table |
| UserInvite | user_invites | id, email, roleId, tokenHash, expiresAt, acceptedAt, organizationId | Pending invite |
| VerificationToken | verification_tokens | id, userId, tokenHash, expiresAt | Email verification |
| PasswordResetToken | password_reset_tokens | id, userId, tokenHash, expiresAt | Password reset |
| RefreshToken | refresh_tokens | id, userId, tokenHash, expiresAt, revokedAt | JWT refresh |
| PlatformSettings | platform_settings | id, platformName, supportEmail, requireMfa, ... | Singleton |
| AuditLog | audit_logs | id, actorId, action, targetId, createdAt | Admin audit trail (schema ready, writes not yet implemented) |
| ProcurementRequest | procurement_requests | id, orgId, status, createdAt | Planned |
| Quotation | quotations | id, orgId, rfqId, version, status | Planned |
| Notification | notifications | id, userId, orgId, type, read | Planned |

---

## Error Registry

`src/common/errors/app-errors.ts` is the single source of truth for all API error messages. Every module calls `raise('ERROR_CODE')` instead of constructing exceptions inline.

```ts
// Any module / guard / service
import { raise } from '@/common/errors/app-errors';

if (!user) raise('USER_NOT_FOUND');        // → 404 NotFoundException
if (!org)  raise('ORG_NOT_FOUND');         // → 404 NotFoundException
if (dupe)  raise('EMAIL_ALREADY_EXISTS');  // → 409 ConflictException
```

To change a message or status code, edit the `ERRORS` map in that file — no other files need to change.

---

## Services

| Service | Responsibility |
|---|---|
| PrismaService | Wraps PrismaClient; manages connection lifecycle; exported globally |

---

## Key Flows

### Schema Change Flow
1. Edit a file under `prisma/schema/`
2. Run `pnpm db:migrate` (dev) — generates SQL migration and applies it
3. Run `pnpm db:generate` — regenerates the Prisma client
4. Production uses `pnpm db:migrate:prod` (`prisma migrate deploy`)

### Seeding
- `pnpm db:seed` — runs seed scripts; environment-aware
- Production: seeds only essential platform users (`admin@pharmaproc.com`, `support@xupyter.in`)
- Development: seeds full demo data including orgs, procurement records

---

## Business Rules

- Every tenant-scoped model carries `organizationId` — no cross-tenant queries permitted
- Soft deletes only — use `deletedAt` timestamp; never hard-delete user or org records
- All enums defined in Prisma schema, not in application code
- `PrismaService` is the single source of DB access — no raw SQL outside migrations
- All sensitive tokens (refresh, verification, reset) are SHA-256 hashed before storage

---

## API Surface

No REST endpoints. Foundation is internal infrastructure only.

---

## Status

| Item | Status |
|---|---|
| Prisma schema (split) | complete |
| PrismaService | complete |
| Migrations | complete |
| Seed scripts (dev + prod) | complete |
| Centralized error registry | complete |
