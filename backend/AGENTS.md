# pharma-platform-backend — Agent Guide

## Quick Facts
| Key | Value |
|---|---|
| Framework | NestJS 11 + TypeScript |
| ORM | Prisma v7 — schema at prisma/schema.prisma + prisma/schema/*.prisma |
| Auth | Custom JWT — JwtAccessGuard + RolesGuard + PermissionGuard + TenantGuard |
| Multi-tenancy | orgId on every tenant-scoped entity — enforced in guards |
| GitHub | https://github.com/Zaid-deve/pharma-platform-backend |
| Jira | https://xupyter-solutions.atlassian.net/jira/software/projects/PPP/boards |
| Notion PRD | https://notion.so/36ce103c1ae581458d62c165cb3665b5 |

## Before You Start
- Read docs/project.md for architecture overview
- Read docs/modules/{module}.md before touching any module
- Every endpoint must go through JwtAccessGuard unless decorated with @Public()
- Passwords are hashed with bcrypt (cost 12) — never store plaintext
- Access tokens are short-lived JWTs (15min); refresh tokens rotate on each use
- Never query across tenants — always scope by organizationId
- All inputs validated with class-validator DTOs — never use raw @Body() with inline types
- Status machines are explicit — never skip states

## Module Index
| Module | Path | Doc | Purpose |
|---|---|---|---|
| foundation | prisma/ | docs/modules/foundation.md | DB schema, Prisma models, migrations |
| auth | src/modules/auth/ | docs/modules/auth.md | JWT auth, guards, decorators |
| organizations | src/modules/organizations/ | docs/modules/organizations.md | Org management, tenant isolation |
| users | src/modules/users/ | docs/modules/users.md | User invite, role assignment |
| rfq | src/modules/rfq/ | docs/modules/rfq.md | RFQ lifecycle (create/draft/send, supplier invitations) |
| uploads | src/modules/uploads/ | docs/modules/uploads.md | File uploads (product images) |
| quotations | src/modules/quotations/ | docs/modules/quotations.md | Supplier quotation per-item |
| optimization | src/modules/optimization/ | docs/modules/optimization.md | Purchase optimization engine |
| supplier-intelligence | src/modules/supplier-intelligence/ | docs/modules/supplier-intelligence.md | Supplier stats and ranking |
| notifications | src/modules/notifications/ | docs/modules/notifications.md | In-app + email notifications |
| analytics | src/modules/analytics/ | docs/modules/analytics.md | Reports and dashboards |
| admin | src/modules/admin/ | docs/modules/admin.md | Platform admin operations |

## Auth Architecture
```
Request
  → ThrottlerGuard       (rate limiting)
  → JwtAccessGuard       (verifies JWT, loads full user from DB, sets request.user)
  → RolesGuard           (checks @Roles() — role name match, skipped if no decorator)
  → PermissionGuard      (checks @RequirePermission() — permission key, cached 60s)
  → TenantGuard          (blocks SUSPENDED/INACTIVE orgs; platform users bypass)
  → Controller
```

## Guardrails
- Admin endpoints (@Controller('admin')) MUST have @Roles('platform_admin', 'platform_owner') — never bypass
- Never delete data — use soft delete (deletedAt) or status flags
- Never expose raw Prisma errors to the client
- Quotation versioning is mandatory on resubmit — never overwrite
- Optimization output is deterministic — same inputs must produce same result
- Always use DTO classes with class-validator decorators — never inline @Body() types
- sortBy values must be validated against an entity-specific allowlist before use as Prisma orderBy key

## Integrations
| System | Detail |
|---|---|
| PostgreSQL | Via Prisma — DATABASE_URL in .env |
| Email | Console/Mailpit/Resend — EMAIL_PROVIDER env var selects driver |
| Frontend | Next.js — APP_URL in .env |
