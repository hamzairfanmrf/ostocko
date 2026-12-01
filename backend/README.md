# pharma-platform-backend

> Multi-tenant NestJS API powering an end-to-end pharmaceutical procurement platform. Manages the full RFQ lifecycle from pharmacy procurement request through supplier quotation, rule-based purchase optimization, and order fulfillment — with in-app/email notifications and a platform admin layer for org registry and audit operations.

## Stack

| Concern | Technology |
|---|---|
| Framework | NestJS 11 + TypeScript strict |
| ORM | Prisma v7 + PostgreSQL (driver adapter) |
| Auth | Custom JWT (access + refresh tokens) + bcrypt passwords + RBAC |
| Validation | class-validator + class-transformer (global ValidationPipe) |
| Error Handling | Global exception filter with Prisma error transformation |
| API Docs | Scalar at `/api/docs` |
| Tests | Jest + ts-jest |
| Package manager | pnpm |

## Links

| | |
|---|---|
| Frontend | https://github.com/Zaid-deve/pharma-platform-frontend |
| Jira | https://xupyter-solutions.atlassian.net/jira/software/projects/PPP/boards |
| Notion PRD | https://notion.so/36ce103c1ae581458d62c165cb3665b5 |

## Local Setup

```bash
git clone https://github.com/xupytersolutions/pharma-platform-backend
cd pharma-platform-backend
cp .env.example .env
# fill DATABASE_URL, JWT_SECRET, JWT_REFRESH_SECRET in .env
pnpm setup           # install → generate prisma client → migrate → seed
pnpm start:dev
```

## Docker Setup

Requires Docker and Docker Compose. Uses a managed/external PostgreSQL database — no local Postgres container.

```bash
cp .env.example .env
# fill DATABASE_URL (managed DB), JWT_SECRET, JWT_REFRESH_SECRET, NODE_ENV=production
docker compose up --build
```

On startup the container automatically runs `prisma migrate deploy` before the server starts. Subsequent runs use the cached image layers — only rebuilds when source or dependencies change.

```bash
# rebuild after code changes
docker compose up --build

# run in background
docker compose up -d --build

# view logs
docker compose logs -f app
```

## Production Setup (without Docker)

```bash
cp .env.example .env
# fill all required vars; set NODE_ENV=production
pnpm setup:prod      # install (frozen) → generate prisma client → migrate deploy
```

## Key Commands

| Command | Purpose |
|---|---|
| `pnpm setup` | First-time dev setup: install + generate + migrate + seed |
| `pnpm setup:prod` | First-time prod setup: install (frozen) + generate + migrate deploy |
| `pnpm start:dev` | Start with hot reload |
| `pnpm build` | Production build |
| `pnpm db:migrate` | Run pending DB migrations (dev) |
| `pnpm db:migrate:prod` | Run migrations in production |
| `pnpm db:generate` | Regenerate Prisma client after schema changes |
| `pnpm db:seed` | Seed development data |
| `pnpm db:studio` | Open Prisma Studio (DB GUI) |
| `pnpm test` | Run all unit tests |
| `pnpm test:watch` | Run tests in watch mode |
| `pnpm test:cov` | Run tests with coverage report |
| `pnpm test:e2e` | Run e2e tests |

## Test Coverage

258 unit tests across 31 suites — ~95% statement/line coverage, ~97% function coverage.

Coverage breakdown by area:

| Area | Statements | Functions |
|---|---|---|
| Auth | 100% | 100% |
| Users | 100% | 100% |
| Organizations | 100% | 100% |
| Admin | 100% | 100% |
| Email + providers | 100% | 100% |
| Guards | 100% | 100% |
| Interceptors / decorators | 100% | 100% |

Remaining branch gap (~11%) is NestJS decorator-generated branches that cannot be exercised by unit tests.

## Error Handling

The API implements comprehensive error handling with user-friendly messages:

- **Consistent Format**: All errors return `{ success: false, error: { statusCode, message, error, timestamp, path } }`
- **Database Errors**: Prisma errors transformed to readable messages (e.g., unique constraints, foreign keys, connection errors)
- **Rate Limiting**: Throttle exceptions show "Too many requests. Please try again later."
- **Validation**: Clear validation error messages with field-level details
- **Production Safe**: Internal error details hidden in production, logged server-side

See [docs/error-handling.md](docs/error-handling.md) for complete guide with examples.

## API Testing

A complete Bruno API collection is available in `bruno-collection/` for testing all endpoints. See [bruno-collection/README.md](bruno-collection/README.md) for setup instructions.

## Module Status

| Module | Status |
|---|---|
| auth | complete — custom JWT, signup/login/refresh/verify-email/password-reset |
| organizations | complete — CRUD, member management, invite flow, TenantGuard |
| users | complete — list, create, update, role assignment, password reset |
| admin | complete — org registry, user management, roles, platform settings |
| procurement | planned |
| quotations | planned |
| notifications | planned |
| analytics | planned |

## Environment Variables

### Development

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `DATABASE_URL` | yes | — | PostgreSQL connection string |
| `JWT_SECRET` | yes | — | Access token signing secret (min 32 chars) |
| `JWT_REFRESH_SECRET` | yes | — | Refresh token signing secret (min 32 chars) |
| `APP_URL` | no | `http://localhost:3000` | Frontend URL — used for CORS origin and email links |
| `API_PUBLIC_URL` | no | `http://localhost:3001` | Public API URL for documentation references |
| `APP_PORT` | no | `3001` | Server port |
| `NODE_ENV` | no | `development` | Runtime environment |
| `COOKIE_DOMAIN` | no | `""` | Leave empty for localhost |
| `EMAIL_PROVIDER` | no | `console` | `console` / `mailpit` / `resend` |
| `RESEND_API_KEY` | if resend | — | Resend API key |
| `EMAIL_FROM_ADDRESS` | no | `noreply@pharma-platform.com` | Sender envelope From (admin panel overrides) |
| `EMAIL_FROM_NAME` | no | — | Sender display name |
| `EMAIL_REPLY_TO_ADDRESS` | no | `support@pharmaproc.com` | Reply-To (admin panel overrides) |
| `EMAIL_REPLY_TO_NAME` | no | — | Reply-To display name |
| `EMAIL_SUPPORT` | no | `support@pharmaproc.com` | Support email for footer/brand |
| `MAILPIT_HOST` | if mailpit | `localhost` | Mailpit SMTP host |
| `MAILPIT_PORT` | if mailpit | `1025` | Mailpit SMTP port |

### Production

For production deployment (e.g., `api.pharma.xupyter.in`), configure:

```bash
# Frontend domain (Vercel)
APP_URL="https://pharma.xupyter.in"

# Backend API domain
API_PUBLIC_URL="https://api.pharma.xupyter.in"

# Enable production features
NODE_ENV="production"

# Enable cross-subdomain cookies
COOKIE_DOMAIN=".xupyter.in"

# Use production email provider
EMAIL_PROVIDER="resend"
RESEND_API_KEY="your-resend-api-key"
EMAIL_FROM_ADDRESS="noreply@xupyter.in"
EMAIL_FROM_NAME="PharmaProc"
EMAIL_REPLY_TO_ADDRESS="support@xupyter.in"
EMAIL_SUPPORT="support@xupyter.in"
```

**Cookie Configuration:**
- Production uses `secure: true` (requires HTTPS), `sameSite: 'none'`, and `domain: '.xupyter.in'`
- Development uses `secure: false`, `sameSite: 'lax'`, and no domain (localhost only)
- The `COOKIE_DOMAIN` setting enables authentication cookies to work across `pharma.xupyter.in` and `api.pharma.xupyter.in`

## API Endpoints

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /api/health` | public | Server status, uptime, DB connectivity |
| `GET /api/docs` | public | Scalar API reference |
| `POST /api/auth/signup` | public | Register new user + org |
| `POST /api/auth/login` | public | Login, returns access + refresh tokens |
| `POST /api/auth/refresh` | public | Rotate refresh token |
| `GET /api/auth/me` | JWT | Current user profile |

## Seeded Test Accounts

The seed script is **environment-aware** and automatically runs on every deployment:

### Production (`NODE_ENV=production`)
Only essential platform users are created:

| Email | Password | Role | Purpose |
|---|---|---|---|
| `admin@pharmaproc.com` | `Admin@12345` | platform_admin | System administrator |
| `support@xupyter.in` | `Admin@12345` | platform_admin | Customer support |

### Development (`NODE_ENV=development`)
Full demo data including organizations and procurement records:

| Email | Password | Role |
|---|---|---|
| `admin@pharmaproc.com` | `Admin@12345` | platform_admin |
| `owner@pharmaproc.com` | `Admin@12345` | platform_owner |
| `support@xupyter.in` | `Admin@12345` | platform_admin |
| `owner@healthcare-pharmacy.com` | `Admin@12345` | organization_admin |
| `staff@healthcare-pharmacy.com` | `Admin@12345` | organization_member |

**Note:** Change these default passwords immediately after first deployment.

