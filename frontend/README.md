# pharma-platform-frontend

> Next.js 16 frontend for the Intelligent Pharmacy Procurement Optimization Platform. Enables pharmacies to manage procurement requests, compare supplier quotations, and act on AI-powered optimization recommendations. Suppliers use the same platform to respond to RFQs and track their performance.

## Stack
| Concern | Technology |
|---|---|
| Framework | Next.js 16 — App Router |
| Language | TypeScript |
| Styling | Tailwind CSS + CSS custom properties |
| State | TanStack Query v5 |
| Forms | React Hook Form + Zod |
| Tables | TanStack Table v8 |
| Icons | Lucide React |
| Notifications | Sonner |
| i18n | next-intl (English, French) |
| Package manager | pnpm 10 |

## Links
| | |
|---|---|
| Backend | https://github.com/Zaid-deve/pharma-platform-backend |
| Jira | https://xupyter-solutions.atlassian.net/jira/software/projects/PPP/boards |
| Notion PRD | https://notion.so/36ce103c1ae581458d62c165cb3665b5 |

## Local Setup
```bash
git clone https://github.com/Zaid-deve/pharma-platform-frontend
cd pharma-platform-frontend
pnpm install
cp .env.example .env
pnpm dev
```

## Environment Variables
Copy `.env.example` to `.env` and fill in the values.

| Variable | Description | Default |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Backend API base URL | `http://localhost:8000` |
| `PORT` | Port the app listens on | `3000` |

## Key Commands
| Command | Purpose |
|---|---|
| `pnpm dev` | Start dev server |
| `pnpm build` | Production build |
| `pnpm test` | Run tests |
| `npx tsc --noEmit` | Type-check without building |

## Docker

Build and run with Docker Compose:
```bash
cp .env.example .env   # set NEXT_PUBLIC_API_URL
docker compose up --build
```

The Dockerfile uses a 4-stage pnpm build:
1. **base** — `node:24-slim` + Corepack activates pnpm 10
2. **fetch** — copies only `pnpm-lock.yaml` and runs `pnpm fetch` (cache-friendly layer)
3. **deps/builder** — installs deps offline, builds with `output: standalone`
4. **runner** — minimal image, runs as non-root `nextjs` user on port 3000

## Project Structure
```
src/
├── app/[locale]/          # Next.js App Router pages (locale-prefixed)
│   ├── (auth)/            # Login, register, password reset, invite
│   ├── (dashboard)/       # Pharmacy & supplier app pages
│   │   └── app/
│   │       ├── verification/   # Organization verification onboarding
│   │       └── ...
│   └── (admin)/           # Platform admin pages
│       └── admin/
│           ├── verification/   # Admin verification management
│           └── ...
├── components/
│   ├── auth/              # Login, register, forgot-password forms
│   ├── dashboard/         # PharmacyDashboard, SupplierDashboard
│   ├── verification/      # Verification UI components
│   ├── shared/            # Reusable UI: Button, DataTable, Card, KpiCard…
│   └── shell/             # Sidebar, Topbar, NotificationDropdown
├── hooks/                 # useOrganizations, useAdminUsers, useVerification…
├── lib/
│   ├── api.ts             # Shared HTTP client (handles 401 refresh automatically)
│   └── auth.ts            # AuthContext, AuthProvider, useAuth
├── mocks/                 # Typed mock data (used until APIs are ready)
│   ├── procurement.ts     # ProcurementRequest fixtures
│   ├── supplier.ts        # QuotationRequest fixtures
│   ├── admin.ts           # Organization / platform fixtures
│   └── notifications.ts   # Notification fixtures
├── types/                 # Shared domain types (ProcurementRequest, QuotationRequest, Verification…)
├── config/api.ts          # API base URL config
├── constants/             # ROUTES, permissions
├── i18n/                  # next-intl routing + request config
└── schemas/               # Zod validation schemas
messages/
├── en.json
└── fr.json
```

## API Client

All HTTP calls go through `src/lib/api.ts`. It:
- Attaches `credentials: 'include'` (cookie-based auth)
- Automatically retries once on `401` after refreshing the token
- Throws `Error` with the server message on non-ok responses

```typescript
import { api } from '@/lib/api';

const result = await api.get<User>('/api/users/me');
const result = await api.post<Order>('/api/orders', { items });
```

## Mock Data

Backend APIs are still in development. All mock data lives in `src/mocks/` and is typed against `src/types/`. To wire up a real API, replace the mock import with an `api.get` call — the component types stay the same.

## i18n

The app supports English (`en`) and French (`fr`). Message files are in `messages/`. The URL structure is `/<locale>/...` (e.g. `/en/app/dashboard`). The default locale is `en`.

