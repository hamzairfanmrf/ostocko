# API Context — Organizations
> Full spec: `/api/docs#tag/organizations` (Swagger UI — always current)
> Base path: /api/organizations | Default auth: JwtAccessGuard + PermissionGuard + TenantGuard
> Last updated: 2026-05-30 | By: coder

## Auth Baseline
All endpoints require a valid JWT except `@Public()` routes. PermissionGuard checks `@RequirePermission()` decorators. TenantGuard blocks requests from SUSPENDED or INACTIVE orgs on all non-public routes.

---

## GET /api/organizations/current

**Purpose:** Returns the authenticated user's own organization profile.

**Security notes:**
Requires `settings.read` permission.

**Error causes:**
| Code | Cause |
|---|---|
| 401 | Missing or invalid JWT |
| 403 | Missing required permission or org is SUSPENDED/INACTIVE |
| 404 | Org record not found (soft-deleted) |

---

## PATCH /api/organizations/current

**Purpose:** Update the authenticated user's own org profile.

**Security notes:**
Requires `settings.update` permission.

**Business rules:**
- Partial updates — all fields are optional

**Error causes:**
| Code | Cause |
|---|---|
| 400 | Validation failure |
| 403 | Missing required permission |

---

## POST /api/organizations/invite

**Purpose:** Invite a user to the organization.

**Security notes:**
Requires `users.create` permission.

**Business rules:**
- Role must be organization-scoped
- Returns 409 if user already member or pending invite exists
- Token expires in 48 hours

---

## GET /api/organizations/validate-invite?token=...

**Purpose:** Validate an invitation token — used by frontend registration page.

**Security notes:**
`@Public()` — no JWT required.

---

## POST /api/organizations/accept-invite

**Purpose:** Accept an invitation and create user account.

**Security notes:**
`@Public()` — called before user has JWT.

---

## GET /api/organizations/invites

**Purpose:** List pending invitations.

**Security notes:**
Requires `users.read` permission.

---

## DELETE /api/organizations/invites/:id

**Purpose:** Cancel a pending invitation.

**Security notes:**
Requires `users.delete` permission.

---

## POST /api/organizations/invites/:id/resend

**Purpose:** Resend a pending invitation.

**Security notes:**
Requires `users.create` permission.

---

## GET /api/organizations/members

**Purpose:** Paginated list of organization members.

**Security notes:**
Requires `users.read` permission.

---

## PATCH /api/organizations/members/:id

**Purpose:** Update member role or status.

**Security notes:**
Requires `users.update` permission.

---

## DELETE /api/organizations/members/:id

**Purpose:** Remove a member (soft delete).

**Security notes:**
Requires `users.delete` permission.
Cannot remove the organization owner.
