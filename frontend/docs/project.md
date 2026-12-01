# pharma-platform-frontend — Project Doc

> Last updated: 2026-05-26

## Overview

Next.js 16 frontend for the Intelligent Pharmacy Procurement Optimization Platform. Pharmacies create RFQs, receive supplier quotations, and act on AI-driven optimization recommendations. Suppliers respond to RFQs and track their performance via the same platform.

- GitHub: https://github.com/xupytersolutions/pharma-platform-frontend
- Backend: https://github.com/xupytersolutions/pharma-platform-backend
- Jira: https://xupyter-solutions.atlassian.net/jira/software/projects/PPP/boards
- Notion PRD: https://notion.so/36ce103c1ae581458d62c165cb3665b5

## Tech Stack

| Concern | Technology |
|---|---|
| Framework | Next.js 16 — App Router |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Server state | TanStack Query v5 |
| Forms | React Hook Form + Zod |
| Tables | TanStack Table v8 |
| Icons | Lucide React |
| Toast/notifications | Sonner |

## Architecture

### Route Groups

```
src/app/
  (auth)/               # Public auth pages — no session required
    login/
    register/
    confirm-email/
    reset-password/
  (dashboard)/          # Protected pages — session + role guards in layout.tsx
    layout.tsx          # App shell: sidebar, nav, role-aware rendering, route guard
    procurement/
    quotations/
    suppliers/
    analytics/
    notifications/
    settings/
      organization/
```

### State Management

All server state is managed through TanStack Query v5. No Redux or Zustand. Local UI state uses `useState`/`useReducer` only. Query keys are defined per-module alongside their hooks in `src/hooks/`.

### Auth

The app uses a **custom cookie-based session** — no third-party auth provider. The backend sets an HTTP-only session cookie on login. All API calls use `credentials: 'include'` so the browser sends the cookie automatically; the frontend never reads or stores the token.

`AuthProvider` (`src/lib/auth.ts`) calls `GET /api/auth/me` on mount to hydrate the session and exposes `user`, `isAuthenticated`, `isLoading`, `login`, `logout`, `refresh`, and `can`. Route guards in `layout.tsx` files redirect unauthenticated users to the login page and enforce permission-based access via `can(permission)`.

### Forms

Every form uses React Hook Form with a Zod resolver. Schemas are never inlined in components — they live in `src/schemas/{module}.ts`.

### Multi-tenancy

`orgType` (`pharmacy` | `supplier`) is the primary tenancy discriminator. The sidebar and available routes are rendered conditionally based on `orgType`. Role constants are in `src/constants/roles.ts`.

### API Layer

All HTTP calls go through `src/lib/api.ts`. It injects the JWT from the cookie into the `Authorization` header, reads `NEXT_PUBLIC_API_URL`, and returns typed responses. Components never call `fetch` directly.

## Module Map

| Module | Route path | Doc |
|---|---|---|
| shell | src/app/(dashboard)/layout.tsx | docs/modules/shell.md |
| auth | src/app/(auth)/ | docs/modules/auth.md |
| organizations | src/app/(dashboard)/settings/organization/ | docs/modules/organizations.md |
| procurement | src/app/(dashboard)/procurement/ | docs/modules/procurement.md |
| quotations | src/app/(dashboard)/quotations/ | docs/modules/quotations.md |
| optimization | src/app/(dashboard)/procurement/[id]/optimize/ | docs/modules/optimization.md |
| supplier-intelligence | src/app/(dashboard)/suppliers/ | docs/modules/supplier-intelligence.md |
| notifications | src/app/(dashboard)/notifications/ | docs/modules/notifications.md |
| analytics | src/app/(dashboard)/analytics/ | docs/modules/analytics.md |

## Environment Variables

File: `.env.local` (copy from `.env.example`)

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend base URL (e.g. `http://localhost:3001`) |
| `NEXT_PUBLIC_APP_URL` | Frontend base URL (e.g. `http://localhost:3000`) |

## Key Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Router | App Router (not Pages Router) | Layouts, server components, and nested route groups align with the dashboard/auth split. |
| Server state | TanStack Query v5 (not SWR) | Superior cache invalidation, pagination, and mutation ergonomics needed for RFQ lifecycle. |
| Forms | Zod + React Hook Form (not Formik) | Zod schemas are reused for backend parity validation; RHF has better performance on large forms. |
| Auth provider | Custom cookie-based session (not a third-party provider) | Backend issues HTTP-only session cookie on login; frontend never reads the token. `GET /api/auth/me` hydrates the session on mount. |
| Token injection | HTTP-only cookie via `credentials: 'include'` in api.ts | The browser sends the cookie automatically on every request; no manual token handling needed on the frontend. |
| Styling | Tailwind CSS (not CSS Modules) | Faster iteration on design system tokens; consistent with backend team preference. |
