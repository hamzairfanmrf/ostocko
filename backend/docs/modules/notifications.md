# Module: notifications

> Last updated: 2026-08-15
> Status: implemented (notification infrastructure + lifecycle + preferences + realtime)

## Purpose

Reliably communicate critical events over two channels — **in-app** and **email**. In-app rows are
created for the event's recipients (org admins, or the acting user); email delivery is **per-user
opt-in** per notification type. Email content is rendered from minimal, branded **MJML** templates
(shared base layout: header wordmark, content card, CTA button, footer). Aggregatable emails
(quotation received/updated) are batched into a per-recipient digest; expiring-RFQ and expiring-subscription
reminders are emitted by scheduled scans. Other modules dispatch through `NotificationService` at their hook
points — they never send email directly.

---

## Entities

| Entity | Table | Key Fields | Notes |
|---|---|---|---|
| Notification | notifications | id, type, channel, title, message, data(Json), organizationId, userId, isRead, readAt, emailSent, emailSentAt | One row per recipient. `data` carries rfqId/rfqNumber/etc. for email rendering + digest grouping |
| UserEmailPreference | user_email_preferences | userId, type, enabled | Unique (userId, type). Missing row = enabled |

`NotificationType` (lifecycle + Phase 2.3 + billing + verification): `ACCOUNT_CREATED`,
`EMAIL_VERIFIED`, `USER_INVITED`, `ORG_APPROVED`, `ORG_SUSPENDED`, `REQUEST_SENT`,
`QUOTATION_RECEIVED`, `QUOTATION_UPDATED`, `REQUEST_FINALIZED`, `SUPPLIER_DECLINED`,
`SUPPLIER_AWARDED`, `PROCUREMENT_CLOSED`, `RFQ_EXPIRING`, `CATALOG_PROCESSED`,
`CATALOG_FAILED`, `CATALOG_CONFIRMED`, `VERIFICATION_SUBMITTED`, `VERIFICATION_ACTION_REQUIRED`,
`ORGANIZATION_VERIFIED`, `ORGANIZATION_SUSPENDED`, `VERIFICATION_DEADLINE_APPROACHING`,
`VERIFICATION_DEADLINE_EXPIRED`, and the `SUBSCRIPTION_*` family (activated/renewed/plan-changed/
paused/resumed/canceled/expiring/expired/past-due/recovered/trial-ended).
`NotificationChannel`: `IN_APP`, `EMAIL`, `BOTH`.

## Activity category (shared taxonomy)

The notification list API (`GET /notifications`) returns a derived `category` on every row, resolved
from the shared `NotificationType → {category, action}` map in `modules/activity/activity.constants.ts`
(see [activity.md](activity.md)). This keeps the notification and activity feeds on the same
taxonomy by construction — never hand-maintained in two places.

## Email preferences

- `UserEmailPreference` rows store per-user, per-type opt-out. A missing row means **enabled**.
- The dispatcher computes each recipient's channel at creation time: email disabled → `IN_APP`,
  otherwise `BOTH`. The aggregation picker filters rows to `[EMAIL, BOTH]`, so opted-out users are
  naturally skipped from digests too.
- `GET/PATCH /notifications/preferences` (see API table) let a user list/toggle every type.

## Realtime (SSE)

`GET /notifications/stream` (`@Sse`, JwtAccessGuard) returns a cold Observable filtered to the
authenticated user. Emits `notification` (row created), `read`, and `read-all` events with a 30s
heartbeat. Auth is cookie/header-based — the frontend uses a fetch-based stream reader, not
native EventSource.

---

## Services

| Service | Responsibility |
|---|---|---|
| NotificationService | Resolve recipients (org admins or acting user), persist in-app rows, route email (immediate/aggregated/none) with per-user preference gating, in-app reads, digest flush, expiring scan, SSE stream (`events$` rxjs Subject), and the lifecycle helpers (`notifyAccountCreated`, `notifyEmailVerified`, `notifyUserInvited`, `notifyOrgStatusChange`, `notifyRfqFinalized`, `notifySubscriptionEvent`/`Expiring`/`Lifecycle`). Resilient: dispatch failures are logged, never propagated into the triggering business transaction |
| NotificationScheduler | `@Cron` jobs: quotation-digest flush (every 5 min), RFQ-expiring scan (daily 08:00) |
| NotificationRepository | Persist (`createForUsers`), in-app paging/unread/mark-read, `findPendingAggregatable`, `existsExpiringForRfq`, `markEmailSent`, email preferences CRUD (`findEmailPreferences`, `findDisabledEmailTypes`, `upsertEmailPreference`) |
| EmailService | Renders branded MJML templates and sends via the configured provider (console/mailpit/resend) |

---

## Events → recipients → email mode

| Event | Trigger (hook) | Recipients | Email |
|---|---|---|---|
| Account created (`ACCOUNT_CREATED`) | `AuthService.register` | New org admin | Immediate |
| Email verified (`EMAIL_VERIFIED`) | `AuthVerificationService.verifyEmail` | Acting user | Immediate |
| Team member invited (`USER_INVITED`) | `OrganizationsService.invite` | Invited user | Immediate |
| Organization approved (`ORG_APPROVED`) | `AdminService.updateOrganization` → ACTIVE | Org admins | Immediate |
| Organization suspended (`ORG_SUSPENDED`) | `AdminService.updateOrganization` → SUSPENDED | Org admins | Immediate |
| RFQ invitation (`REQUEST_SENT`) | `RfqService.send` | Invited supplier admins | Immediate |
| Supplier declined (`SUPPLIER_DECLINED`) | `RfqService.decline` | Pharmacy admins | Immediate |
| Quotation received (`QUOTATION_RECEIVED`) | `QuotationService.submit` | Pharmacy admins | Aggregated |
| Quotation updated (`QUOTATION_UPDATED`) | `QuotationService.resubmit` | Pharmacy admins | Aggregated |
| Supplier awarded (`SUPPLIER_AWARDED`) | `AwardService.award` | Awarded supplier admins | Immediate |
| RFQ finalized (`REQUEST_FINALIZED`) | `RfqService.close` | Non-awarded invited suppliers | Immediate |
| Procurement closed (`PROCUREMENT_CLOSED`) | `RfqService.close` | Awarded supplier admins | Immediate |
| RFQ expiring (`RFQ_EXPIRING`) | `NotificationScheduler` daily scan | Still-open invited supplier admins | Immediate |
| Catalog processed (`CATALOG_PROCESSED`) | `CatalogImportService.processOcrResult` | Pharmacy admins | Immediate |
| Catalog failed (`CATALOG_FAILED`) | `CatalogImportService.processOcrFailure` | Pharmacy admins | Immediate |
| Catalog confirmed (`CATALOG_CONFIRMED`) | `CatalogImportService.confirm` | Pharmacy admins | In-app only |
| Verification submitted (`VERIFICATION_SUBMITTED`) | `VerificationService` | Org admins | Immediate |
| Verification action required (`VERIFICATION_ACTION_REQUIRED`) | `VerificationService.requestChanges` | Org admins | Immediate |
| Organization verified (`ORGANIZATION_VERIFIED`) / suspended (`ORGANIZATION_SUSPENDED`) | `VerificationService` decision | Org admins | Immediate |
| Verification deadline approaching (`VERIFICATION_DEADLINE_APPROACHING`) | `VerificationScheduler` | Org admins | Immediate |
| Verification deadline expired (`VERIFICATION_DEADLINE_EXPIRED`) | `VerificationScheduler` | Org admins | Immediate |
| Subscription lifecycle (`SUBSCRIPTION_*`) | Billing event handlers / `AdminSubscriptionsService` / scheduler | Org admins | Immediate |

In-app notifications are always created (real-time). Email mode controls only delivery and is gated
by the recipient's per-type email preference.

---

## In-app API

| Method | Route | Permission |
|---|---|---|
| GET | `/notifications?page&limit` | `notification.read` |
| GET | `/notifications/unread-count` | `notification.read` |
| GET | `/notifications/preferences` | `notification.read` |
| PATCH | `/notifications/preferences` | `notification.update` |
| PATCH | `/notifications/read-all` | `notification.update` |
| PATCH | `/notifications/:id/read` | `notification.update` |
| SSE | `/notifications/stream` | `notification.read` |

All routes are scoped to the authenticated user.

---

## Aggregation & scheduling

- **Quotation digest**: `QUOTATION_RECEIVED` / `QUOTATION_UPDATED` rows are persisted with
  `emailSent=false`. `flushAggregatedEmails` groups un-emailed rows by recipient, then by RFQ,
  sends one digest (e.g. *"3 new quotations received for RFQ-2026-00125"*) and marks them sent.
- **RFQ expiring**: `scanExpiringRfqs` finds `SENT` RFQs with a deadline inside the next 24h and
  notifies each still-open invited supplier (`INVITED`/`VIEWED`/`STARTED`). Idempotent via
  `existsExpiringForRfq` so an RFQ is warned at most once.

---

## Email templates

`src/modules/email/templates/` — `brand.ts` (identity from config: `EMAIL_BRAND_NAME`,
`EMAIL_BRAND_COLOR`, `EMAIL_SUPPORT`, `APP_URL`, …), `layout.ts` (MJML base → `{ html, text }`),
`index.ts` (per-event builders + the quotation digest). Auth emails (verify / reset / invite)
use the same layout.

---

## Business rules

- All dispatch goes through `NotificationService` — no direct email sends from other modules.
- Recipients = active users with role `organization_admin` (the org owner also holds it); the acting
  user for self-actions (account welcome, email verified).
- Email delivery is per-user opt-in via `user_email_preferences`; missing row = enabled.
- Email failures must not throw — they are logged and the in-app notification is still saved
  (the `Notification failures logged` acceptance criterion).
- Notifications are never deleted — only the `isRead` flag flips.

---

## Deferred (from the original design)

EN/FR email template localization remains deferred; per-user email preferences and real-time SSE
delivery (in-app only) are now implemented.
