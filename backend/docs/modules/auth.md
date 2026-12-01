# Module: auth

> Last updated: 2026-06-03
> Status: complete

## Purpose

Handles authentication using **custom JWT-based auth** with full RBAC (Role-Based Access Control). The backend issues and verifies its own JWTs, manages refresh tokens, and provides email verification, password reset, and organization invitation flows.

---

## Implementation

| File | Purpose |
|---|---|
| `src/common/errors/app-errors.ts` | Centralized error registry — all error codes, HTTP status codes, and user-facing messages in one place; exported `raise(code)` function used everywhere |
| `src/common/guards/jwt-access.guard.ts` | `JwtAccessGuard` — verifies access JWT, resolves app DB user, attaches to `request.user` |
| `src/common/guards/permission.guard.ts` | `PermissionGuard` — enforces `@RequirePermission()` decorator against role permissions (cached 60s per roleId) |
| `src/common/guards/roles.guard.ts` | `RolesGuard` — enforces `@Roles()` decorator against `user.role.name` |
| `src/modules/organizations/guards/tenant.guard.ts` | `TenantGuard` — blocks requests from SUSPENDED or INACTIVE orgs; platform users bypass |
| `src/common/decorators/current-user.decorator.ts` | `@CurrentUser()` — extracts `request.user` as typed `User` |
| `src/common/decorators/permission.decorator.ts` | `@RequirePermission(...)` — marks required permission keys on a handler |
| `src/common/decorators/roles.decorator.ts` | `@Roles(...)` — marks required role names on a handler |
| `src/common/decorators/public.decorator.ts` | `@Public()` — bypasses `JwtAccessGuard` on a route |
| `src/modules/auth/auth.service.ts` | Core auth logic — signup, login, refresh, logout, verify email, forgot/reset password |
| `src/modules/auth/auth.controller.ts` | Auth endpoints |

---

## Request Flow

```
Request
  → ThrottlerGuard          (rate limiting on auth routes)
  → JwtAccessGuard           (verifies JWT, resolves user from DB)
      jwtService.verify(token, { secret })
      prisma.user.findUnique({ id: payload.sub })
      request.user = user
  → PermissionGuard          (checks @RequirePermission() vs role permissions — cached 60s)
  → TenantGuard              (checks org is not suspended/inactive)
  → Controller / @CurrentUser()
```

---

## Guards Applied Globally

All four guards are registered as `APP_GUARD` in `app.module.ts` — they run on **every** route in this order:

1. `ThrottlerGuard` — rate limiting
2. `JwtAccessGuard` — skipped only on `@Public()` routes
3. `RolesGuard` — skipped if no `@Roles()` decorator is present
4. `PermissionGuard` — skipped if no `@RequirePermission()` decorator is present
5. `TenantGuard` — skipped for `@Public()` routes and `PLATFORM` users

---

## API Surface

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | /api/auth/signup | `@Public()` | Create account with organization |
| POST | /api/auth/login | `@Public()` + rate limited (5/min) | Sign in |
| POST | /api/auth/logout | JWT | Revoke all refresh tokens |
| POST | /api/auth/refresh | `@Public()` | Refresh access token via cookie |
| POST | /api/auth/verify-email | `@Public()` | Verify email with token |
| POST | /api/auth/forgot-password | `@Public()` + rate limited (3/min) | Request password reset |
| POST | /api/auth/reset-password | `@Public()` | Reset password with token |
| GET | /api/auth/me | JWT | Return current user profile + permissions |

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `JWT_SECRET` | yes | Access token signing secret (min 32 chars) |
| `JWT_REFRESH_SECRET` | yes | Refresh token signing secret (min 32 chars) |
| `EMAIL_PROVIDER` | no | Email driver: console (default), mailpit, resend |
| `APP_URL` | yes | Public base URL for email links |

---

## Error Handling

All errors thrown in this module use `raise(code)` from `src/common/errors/app-errors.ts`. Relevant codes:

| Code | HTTP | Message |
|---|---|---|
| `EMAIL_ALREADY_EXISTS` | 409 | A user with this email already exists |
| `INVALID_CREDENTIALS` | 401 | Invalid email or password |
| `EMAIL_NOT_VERIFIED` | 401 | Please verify your email before signing in |
| `ACCOUNT_DEACTIVATED` | 401 | This account has been deactivated |
| `ORG_SUSPENDED` | 403 | Your organization has been suspended |
| `ORG_INACTIVE` | 403 | Your organization is inactive |
| `MISSING_AUTH_TOKEN` | 401 | Missing authorization token |
| `INVALID_ACCESS_TOKEN` | 401 | Invalid or expired token |
| `INVALID_REFRESH_TOKEN` | 401 | Invalid or expired refresh token |
| `INVALID_VERIFICATION_TOKEN` | 400 | Invalid or expired verification token |
| `INVALID_RESET_TOKEN` | 400 | Invalid or expired reset token |
| `SESSION_INVALID` | 401 | Session is no longer valid. Please sign in again. |
| `ROLE_CONFIG_MISSING` | 500 | Service configuration error. Please contact support. |

---

## Business Rules

- **Passwords stored as bcrypt hashes** (cost factor 12)
- **Access tokens expire in 15 minutes**, refresh tokens in 7 days
- **Refresh token rotation** — old token revoked on each refresh
- **Tokens hashed with SHA-256** before storage (defense in depth)
- Email verification required before first login
- Organization status (SUSPENDED/INACTIVE) blocks login and all subsequent requests
- Expired tokens cleaned up via `cleanupExpiredTokens()` (runs every 24h on app bootstrap)
- Rate limited: 5 login attempts/min, 3 forgot-password requests/min
- `forgotPassword` always returns the same message regardless of whether the email exists (prevents user enumeration)
