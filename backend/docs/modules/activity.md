# Module: activities

> Last updated: 2026-08-15
> Status: implemented (curated activity feed + backfill + shared taxonomy)

## Purpose

Give each organization a **curated, human-readable activity feed** — a clean record of the
meaningful business events that happened on its account and who triggered them. This is distinct
from notifications (transient, recipient-scoped, per-user, can be "junk") and from the internal
`audit_logs` trail (append-only compliance record with raw `changes` JSON). Activities are the
"small but informative" surface a SaaS row UI will render. It is **backend-only for now**; the
frontend feed is a later pass.

Events are **recorded explicitly at curated hook points** — never auto-derived from the
notification dispatcher — so the feed only ever contains intentional, labeled events.

---

## Entities

| Entity | Table | Key Fields | Notes |
|---|---|---|---|
| Activity | activities | id, category, action, title, message, data(Json), organizationId, actorId, actorName, entityType, entityId, createdAt | `actorId` nullable FK → users (ON DELETE SET NULL); `actorName` is denormalized so history survives user deletion and covers system actors |

### Enums

- `ActivityCategory`: `RFQ`, `QUOTATION`, `CATALOG`, `SUBSCRIPTION`, `VERIFICATION`,
  `ORGANIZATION`, `PROCUREMENT`, `SUPPLIER`
- `ActivityAction`: `CREATED`, `UPDATED`, `SENT`, `SUBMITTED`, `REVISED`, `RECEIVED`, `AWARDED`,
  `DECLINED`, `CLOSED`, `FINALIZED`, `IMPORTED`, `PROCESSED`, `CONFIRMED`, `FAILED`, `ACTIVATED`,
  `RENEWED`, `PLAN_CHANGED`, `PAUSED`, `RESUMED`, `CANCELED`, `EXPIRED`, `EXPIRING`, `PAST_DUE`,
  `RECOVERED`, `TRIAL_ENDED`, `APPROVED`, `SUSPENDED`, `VERIFIED`, `ACTION_REQUIRED`,
  `REQUEST_CHANGES`, `INVITED`

---

## Shared taxonomy with notifications

`src/modules/activity/activity.constants.ts` is the **single source of truth** mapping every
`NotificationType` → `{ category, action }` (`NOTIFICATION_CATEGORY` / `NOTIFICATION_ACTION`).
Two consumers derive from it so the two surfaces can never drift:

1. The notification list API adds a derived `category` to each row.
2. The `20260815165141_activity_feed` backfill migration mirrors the same mapping in SQL.

Labels for both enums (`ACTIVITY_CATEGORY_LABELS`, `ACTIVITY_ACTION_LABELS`) and the allowed
sort keys (`ACTIVITY_ALLOWED_SORT`) also live here.

---

## Recording model

`ActivityService.record(input)` accepts `category`, `action`, `title`, `message`, `organizationId`,
optional `actor` (the `AuthenticatedUser` who performed the event), optional `actorName` override
(`'System'` / `'OCR'` for system-driven events), optional `data`, and optional
`entityType` / `entityId` for deep links.

Rules:

- `actorName` = `actor.firstName + ' ' + actor.lastName` when an actor is given, else the provided
  `actorName`, else `'System'`.
- **`record` never throws** — persistence failures are logged and swallowed so an activity write
  can never break the triggering business operation.

### Curated hook points

| Category / Action | Where recorded |
|---|---|
| RFQ `CREATED` / `SENT` | `RfqService.create` (SENT if sent, else CREATED), `RfqService.send` |
| RFQ `UPDATED` | `RfqService.updateDraft` |
| RFQ `CANCELED` / `UPDATED` (reopen) | `RfqService.transition` |
| RFQ `DECLINED` | `RfqService.decline` (recorded on the supplier org) |
| PROCUREMENT `CLOSED` | `RfqService.close` |
| PROCUREMENT `AWARDED` | `AwardService.award` |
| QUOTATION `SUBMITTED` / `REVISED` | `QuotationService.send` (recorded on the pharmacy org, actor = supplier user) |
| CATALOG `IMPORTED` / `FAILED` | `CatalogImportService.create` (FAILED early-returns on OCR submission failure) |
| CATALOG `PROCESSED` / `FAILED` | `CatalogImportService.processTextCatalog`, `processOcrResult` (actorName `'OCR'`) |
| CATALOG `FAILED` | `CatalogImportService.processOcrFailure` (actorName `'OCR'`) |
| SUBSCRIPTION `ACTIVATED` | `AdminSubscriptionsService.grant` |
| SUBSCRIPTION `CANCELED` / `PAUSED` / `RESUMED` / `PLAN_CHANGED` / `RENEWED` | `AdminSubscriptionsService` manual paths |
| SUBSCRIPTION lifecycle (`ACTIVATED`…`TRIAL_ENDED`) | `BillingSubscriptionEventsService.applyLifecycle` via `SUBSCRIPTION_HISTORY_ACTION` (actorName `'System'`) |
| VERIFICATION `VERIFIED` / `ACTION_REQUIRED` / `SUSPENDED` | `VerificationService.approve/requestChanges/suspend` |
| VERIFICATION `SUBMITTED` | `VerificationController.submit` |
| ORGANIZATION `APPROVED` / `SUSPENDED` | `AdminService.updateOrganization` on status change |

---

## API

| Method | Route | Permission |
|---|---|---|
| GET | `/activities?page&limit&sortBy&order&category&action&search&from&to` | `activity.read` |
| GET | `/activities/meta` | `activity.read` |

- The feed is **organization-scoped** to the authenticated user's `organizationId`. Platform users
  without an org get an empty paginated result.
- Filters: `category` / `action` (enum-validated), `search` (title/message/actor name ILIKE),
  `from` / `to` (ISO-8601 date strings on `createdAt`). Default sort `createdAt desc`.
- `/activities/meta` returns the label maps for building filter dropdowns.
- Pagination shape matches the rest of the API (`data`, `meta` with `page/limit/total/totalPages`).

## Migration & backfill

`20260815165141_activity_feed` creates the `activities` table + indexes
(`[organizationId, createdAt]`, `[category, createdAt]`, `[entityType, entityId]`) and **backfills
existing rows from `notifications`** so history exists from day one:

- `category` / `action` / `entityType` derived by SQL CASE mirroring `NOTIFICATION_CATEGORY` /
  `NOTIFICATION_ACTION`.
- `entityId` pulled from `data->>'rfqId' | 'quotationId' | 'subscriptionId' | 'catalogId' |
  'organizationId'`.
- Historical `actorId` is `NULL`, `actorName` is `'System'` (notifications carry no actor).

The migration is committed and reproducible; the dev DB has it applied (verified: 59 rows before
live smoke-test data).

---

## Business rules

- Activities are never deleted; the feed is append-only.
- `ActivityService.record` failures are logged, never propagated.
- Notifications expose a derived `category` from the shared map; the activities table stores its
  own category/action so the two stores stay independent.
- New notification types must add a mapping in `activity.constants.ts` (the unit test asserts every
  `NotificationType` has both a category and an action).

---

## Deferred

- Frontend feed page (SaaS row UI) — later pass.
- Per-entity deep-link routes (`entityType`/`entityId` are already persisted).
