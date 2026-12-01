# Module: shell

> Status: not implemented
> Last updated: 2026-05-26

## Purpose

App shell wrapping all dashboard pages. Renders the sidebar, top navigation bar, and role-aware navigation links. Enforces authentication and role-based route guards at the layout level.

## Route Path

`src/app/(dashboard)/layout.tsx`

## Key Components

| Component | Path | Purpose |
|---|---|---|
| DashboardLayout | src/app/(dashboard)/layout.tsx | Root layout — session guard, shell render |
| Sidebar | src/components/shell/Sidebar.tsx | Role-aware nav links |
| TopNav | src/components/shell/TopNav.tsx | User menu, notification bell |
| RouteGuard | src/components/shell/RouteGuard.tsx | Redirects unauthenticated users |

## Role-Aware Behaviour

- `pharmacy` org sees: Dashboard, Procurement, Quotations, Optimization, Analytics, Settings
- `supplier` org sees: RFQs, My Quotations, Performance, Notifications, Settings
- Role constants sourced from `src/constants/roles.ts`

## API Surface

No external API surface — internal state and UI only.

## Dependencies

- `src/lib/auth.ts` — reads session and orgType
- `src/constants/roles.ts` — role constants for nav filtering
- `src/constants/routes.ts` — typed route paths

## Notes

- Route guard logic lives here only — never replicated in page components
- Sidebar active state derived from `usePathname()`
