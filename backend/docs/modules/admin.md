# Module: admin

> Last updated: 2026-07-21
> Status: complete (core CRUD complete; audit logging and impersonation not yet implemented)

## Purpose

Platform administration layer. Exposes CRUD operations exclusively for `platform_admin` and `platform_owner` users: org registry management, user management, role listing, platform settings, and AI classification instructions. All admin endpoints are protected by both `RolesGuard` (`@Roles('platform_admin', 'platform_owner')`) and `PermissionGuard` (`@RequirePermission(...)`).

---

## Entities

| Entity | Table | Key Fields | Owned Here |
|---|---|---|---|
| PlatformSettings | platform_settings | id, platformName, supportEmail, requireMfa, allowSelfRegistration | yes |

---

## Services

| Service | Responsibility |
|---|---|
| AdminService | Org CRUD, user CRUD, role listing, platform settings upsert |
| AiGatewayService | HTTP proxy to Xupyter AI Gateway for classification instructions |

---

## API Surface

### Organizations
| Method | Path | Permission | Description |
|---|---|---|---|
| GET | /api/admin/organizations | organizations.read | List all organizations (paginated) |
| GET | /api/admin/organizations/:id | organizations.read | Get org with members |
| POST | /api/admin/organizations | organizations.create | Create new organization |
| PATCH | /api/admin/organizations/:id | organizations.update | Update org fields/status |

### Users
| Method | Path | Permission | Description |
|---|---|---|---|
| GET | /api/admin/users | users.read | List all users across all orgs |
| GET | /api/admin/users/:id | users.read | Get user details |
| POST | /api/admin/users | users.create | Create platform or org user |
| PATCH | /api/admin/users/:id | users.update | Update user fields |
| POST | /api/admin/users/:id/reset-password | users.update | Reset user password |

### RFQs
| Method | Path | Permission | Description |
|---|---|---|---|
| GET | /api/admin/rfqs | rfq.read | List all RFQs (platform view) |
| GET | /api/admin/rfqs/:id | rfq.read | Get RFQ (platform view) |

### Roles & Settings
| Method | Path | Permission | Description |
|---|---|---|---|
| GET | /api/admin/roles | roles.read | List all roles with permissions |
| GET | /api/admin/settings | settings.read | Get platform settings |
| POST | /api/admin/settings | settings.update | Update platform settings |

### Classification Instructions (AI)
| Method | Path | Permission | Description |
|---|---|---|---|
| GET | /api/admin/classification | classification.read | Get classification instructions from AI Gateway |
| PUT | /api/admin/classification | classification.update | Create or update classification instructions |

The classification endpoint proxies to the AI Gateway using the `CLASSIFICATION_PROMPT_SLUG` env var. The main system prompt (`MAIN_PROMPT_SLUG`) is never exposed via the API.

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `AI_SERVICE_URL` | yes | Base URL for the Xupyter AI Gateway |
| `AI_SERVICE_API_KEY` | yes | API key for the AI Gateway |
| `MAIN_PROMPT_SLUG` | yes | Slug for the main system prompt (not exposed) |
| `CLASSIFICATION_PROMPT_SLUG` | yes | Slug for the classification instructions prompt |

---

## Error Handling

All errors use `raise(code)` from `src/common/errors/app-errors.ts`. Relevant codes:

| Code | HTTP | Message |
|---|---|---|
| `ORG_NOT_FOUND` | 404 | Organization not found |
| `USER_NOT_FOUND` | 404 | User not found |
| `EMAIL_ALREADY_EXISTS` | 409 | A user with this email already exists |
| `AI_GATEWAY_ERROR` | 502 | AI Gateway request failed |
| `PROMPT_NOT_FOUND` | 404 | Prompt template not found |

## Business Rules

- All admin endpoints require `platform_admin` or `platform_owner` role — enforced via `@Roles()` on the controller class
- `RolesGuard` runs before `PermissionGuard` in the global guard chain
- Org `type` is not validated as immutable at this layer — callers should be aware
- Platform settings are upserted — only one record exists (singleton pattern)
- Classification instructions are upserted by predefined slug — never exposes the main system prompt

---

## Not Yet Implemented

| Feature | Notes |
|---|---|
| AuditLog writes | Schema exists (`audit_logs` table) but AdminService does not write entries yet |
| Impersonation | Not in schema or code; planned for a future milestone |
| Subscription management | Planned; requires SubscriptionsModule |

---

## Dependencies

| Module | Why |
|---|---|
| PrismaModule | Direct DB access |
| UsersModule | Shares `ResetUserPasswordDto` |
