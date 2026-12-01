# Module: auth

> Status: in progress
> Last updated: 2026-06-02

## Purpose

Authentication pages and auth context. Uses a **custom cookie-based session** — no third-party auth provider. Handles login, registration, email confirmation, and password reset flows. Provides the `useAuth` hook and `AuthProvider` used throughout the app.

## Route Path

`src/app/[locale]/(auth)/`

## Pages

| Page | Path | Purpose |
|---|---|---|
| Login | src/app/[locale]/(auth)/login/page.tsx | Email + password login |
| Portal Login | src/app/[locale]/(auth)/portal/login/page.tsx | Org portal login |
| Admin Login | src/app/[locale]/(auth)/admin/login/page.tsx | Platform admin login |
| Register | src/app/[locale]/(auth)/register/page.tsx | New user + org registration (multi-step) |
| Confirm Email | src/app/[locale]/(auth)/confirm-email/page.tsx | Token-based email confirmation with `?token=` query param |
| Verify Email | src/app/[locale]/(auth)/verify-email/page.tsx | Verifies email token via TanStack Query on mount |
| Reset Password | src/app/[locale]/(auth)/reset-password/page.tsx | Password reset via emailed token |
| Accept Invite | src/app/[locale]/(auth)/accept-invite/page.tsx | Accept org invitation and create account |

## Key Components

| Component | Path | Purpose |
|---|---|---|
| AuthProvider | src/lib/auth.ts | Context provider — calls `/api/auth/me` on mount, exposes user + session helpers |
| useAuth | src/lib/auth.ts | Hook exposing `user`, `isAuthenticated`, `isLoading`, `login`, `logout`, `refresh`, `can` |
| LoginForm | src/components/auth/LoginForm.tsx | Controlled form, RHF + Zod, calls `useAuth().login` |
| RegisterForm | src/components/auth/RegisterForm.tsx | Multi-step registration form, uses `useRegister()` TanStack Query mutation |
| ForgotPasswordForm | src/components/auth/ForgotPasswordForm.tsx | Two-stage form; uses `useForgotPassword()` and `useResetPassword()` mutations |
| AcceptInviteForm | src/components/auth/AcceptInviteForm.tsx | Validates invite token via `useValidateInvite()`, submits via `useAcceptInvite()` |

## Auth Hooks (`src/hooks/useAuth.ts`)

| Hook | Type | Endpoint |
|---|---|---|
| `useValidateInvite(token)` | `useQuery` | GET `/api/organizations/validate-invite?token=` |
| `useAcceptInvite()` | `useMutation` | POST `/api/organizations/accept-invite` |
| `useForgotPassword()` | `useMutation` | POST `/api/auth/forgot-password` |
| `useResetPassword()` | `useMutation` | POST `/api/auth/reset-password` |
| `useRegister()` | `useMutation` | POST `/api/auth/signup` |
| `useVerifyEmail(token)` | `useQuery` | POST `/api/auth/verify-email` |
| `useCurrentOrganization()` | `useQuery` | GET `/api/organizations/current` |
| `useUpdateCurrentOrganization()` | `useMutation` | PATCH `/api/organizations/current` |

## Session Mechanism

The backend sets an HTTP-only cookie on login. All API calls use `credentials: 'include'` via `src/lib/api.ts` — no token is ever read or stored by the frontend. `AuthProvider` calls `GET /api/auth/me` on mount to hydrate the session; a 401 means the cookie has expired and the user is treated as unauthenticated.

## Schemas

`src/schemas/auth.ts` — `loginSchema`, `registerSchema`, `forgotPasswordSchema`, `resetPasswordSchema`, `acceptInviteSchema`

## AuthUser Interface

```ts
export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  userType: 'PLATFORM' | 'ORGANIZATION';
  isActive: boolean;
  organization?: { id: string; name: string; slug: string; type: string; status: string } | null;
  role?: { id: string; name: string; scope: string; rolePermissions?: Array<{ permission: { key: string; description: string } }> } | null;
  permissions: string[];
  name: string;
}
```

## Guardrails

- **Never** call `fetch` directly — always go through `src/lib/api.ts`
- **Never** store session tokens manually — the backend cookie is HTTP-only; the frontend never touches it
- **Never** read RBAC from the cookie client-side — always use `useAuth().can(permission)` or `user.permissions`
- Route guards live in `layout.tsx` files — never add inline role/permission checks in page components
- All auth API calls must go through TanStack Query hooks in `src/hooks/useAuth.ts`

## Notes

- On successful login, redirect target is determined by `userType` from the `AuthUser` object
- Email verification reads `?token=` query param and runs `useVerifyEmail` query on mount
- `AuthProvider` must wrap the entire app (in root layout) before any `useAuth` call can work
