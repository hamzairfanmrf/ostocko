# pharma-platform-frontend — Agent Guide

## Quick Facts
| Key | Value |
|---|---|
| Framework | Next.js 16 — App Router + TypeScript |
| Routing | App Router — src/app/(auth)/ and src/app/(dashboard)/ |
| State | TanStack Query v5 — all server state |
| Forms | React Hook Form + Zod schemas in src/schemas/ |
| Auth | Custom cookie-based session — no third-party auth provider. Auth context in src/lib/auth.ts. Session hydrated via GET /api/auth/me on mount. All API calls use credentials: 'include'. |
| Multi-tenancy | orgType (pharmacy/supplier) drives role-aware rendering |
| GitHub | https://github.com/Zaid-deve/pharma-platform-frontend |
| Jira | https://xupyter-solutions.atlassian.net/jira/software/projects/PPP/boards |
| Notion PRD | https://notion.so/36ce103c1ae581458d62c165cb3665b5 |

## Before You Start
- Read docs/project.md for architecture overview
- Read docs/modules/{module}.md before touching a module
- All API calls go through src/lib/api.ts — never call fetch directly
- All form schemas live in src/schemas/ — never inline Zod schemas in components
- Role checks are done in layout.tsx route guards — never inline role checks in components
- Shared components live in src/components/shared/ — check before creating a new one

## Module Index
| Module | Path | Doc | Purpose |
|---|---|---|---|
| shell | src/app/(dashboard)/layout.tsx | docs/modules/shell.md | App shell, sidebar, route guards |
| auth | src/app/(auth)/ | docs/modules/auth.md | Auth pages and auth context |
| organizations | src/app/(dashboard)/settings/organization/ | docs/modules/organizations.md | Org profile and user management |
| procurement | src/app/(dashboard)/procurement/ | docs/modules/procurement.md | RFQ management UI |
| quotations | src/app/(dashboard)/quotations/ | docs/modules/quotations.md | Quotation submission and comparison |
| optimization | src/app/(dashboard)/procurement/[id]/optimize/ | docs/modules/optimization.md | Optimization results and finalize |
| supplier-intelligence | src/app/(dashboard)/suppliers/ | docs/modules/supplier-intelligence.md | Supplier performance view |
| notifications | src/app/(dashboard)/notifications/ | docs/modules/notifications.md | Notification center UI |
| analytics | src/app/(dashboard)/analytics/ | docs/modules/analytics.md | Analytics dashboards |

## Guardrails
- Never call the backend API directly from a component — always use TanStack Query hooks
- Never store session tokens manually — the backend cookie is HTTP-only; the frontend never reads or writes it
- All auth-related API calls must go through TanStack Query hooks in src/hooks/useAuth.ts — never call the auth API directly from components
- Never inline Zod schemas — all schemas in src/schemas/{module}.ts
- Never hardcode role strings — use constants from src/constants/roles.ts
- Shared UI components must go in src/components/shared/ before creating module-local ones
- EN/FR string keys only — no hardcoded French or English strings in components

## Integrations
| System | Detail |
|---|---|
| Backend API | https://localhost:3001 (dev) — configured in src/config/ |
| Notifications | SSE from backend /notifications/stream |
