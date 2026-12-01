# API Context — Users
> Full spec: `/api/docs#tag/users` (Swagger UI — always current)
> Base path: /api/users | Default auth: JwtAccessGuard + PermissionGuard + TenantGuard
> Last updated: 2026-05-30 | By: coder

## Auth Baseline
All endpoints require a valid JWT. PermissionGuard checks `@RequirePermission()` decorators. TenantGuard blocks requests from SUSPENDED or INACTIVE orgs on all non-public routes.

---

## GET /users

**Purpose:** List all non-deleted users within the requesting user's organization.

**Security notes:**
Requires `users.read` permission.

**Business rules:**
- Always scoped to `user.organizationId` — no cross-org listing
- Soft-deleted users excluded
- Paginated with `page`, `limit`, `sortBy`, `order` params

**Error causes:**
| Code | Cause |
|---|---|
| 403 | Missing required permission |

---

## GET /users/:id

**Purpose:** Get a single user by ID, scoped to the requesting user's org.

**Security notes:**
Returns 404 (not 403) when user exists in a different org.

**Error causes:**
| Code | Cause |
|---|---|
| 404 | User not found in org |

---

## POST /users

**Purpose:** Create a new user in the organization.

**Security notes:**
Requires `users.create` permission.

**Business rules:**
- Password is hashed with bcrypt (cost 12)
- Default role is `organization_member` if not specified

---

## PATCH /users/:id

**Purpose:** Update a user's details, role, or status.

**Security notes:**
Requires `users.update` permission.

**Business rules:**
- Role must be organization-scoped
- Supports partial updates

---

## POST /users/:id/reset-password

**Purpose:** Reset a user's password.

**Security notes:**
Requires `users.update` permission.
