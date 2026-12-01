# Module: notifications

> Status: implemented
> Last updated: 2026-08-15

## Purpose

In-app notification UI. Includes a bell icon with unread count in the top nav (live via SSE), a dropdown panel for quick preview, a full notifications page, and an email preferences settings page where users opt in/out of email per notification type.

## Route Path

`src/app/[locale]/(dashboard)/app/notifications/`

## Pages

| Page | Path | Purpose |
|---|---|---|
| Notifications | src/app/[locale]/(dashboard)/app/notifications/page.tsx | Full paginated notification list with mark-as-read |
| Email Preferences | src/app/[locale]/(dashboard)/app/notifications/preferences/page.tsx | Per-type email toggle settings |

## Key Components

| Component | Path | Purpose |
|---|---|---|
| NotificationDropdown | src/components/shell/NotificationDropdown.tsx | Bell icon with unread badge + quick-preview dropdown (mounted in shell) |
| NotificationItemRow | src/components/shared/NotificationItemRow.tsx | Shared notification row: left performer avatar with category badge, full message, right read button + time. `compact`/`flat` variants for the dropdown |

## Notification Row Layout

Each row renders as `[performer avatar + category badge] | [title + whole message] | [read button + time]`:

- **Left (full height):** circular performer avatar (initials derived from `data.actorOrgName`, falling back to a generic user icon) with a small category icon badge overlaid at the bottom-right corner.
- **Middle:** title (semibold when unread) + the full message (never truncated on the page; truncated only in the compact dropdown).
- **Right:** time label on top; below it a "Mark as Read" button when unread, or a check + "Read" label when already read (button hidden in the dropdown — row click marks read).

Category → icon/colour mapping lives in `src/lib/notificationCategories.ts` (`NOTIFICATION_CATEGORIES` + `getCategoryStyle`), driven by the `category` field returned by `GET /api/notifications`. Category labels are i18n keys under `notifications.categories.*`.

## Hooks

`src/hooks/useNotifications.ts`

| Hook | Purpose |
|---|---|
| useNotifications | Paginated list + search |
| useUnreadCount | Unread badge count |
| useMarkNotificationRead | Single row → read |
| useMarkAllNotificationsRead | Mark all read |
| useEmailPreferences | GET /api/notifications/preferences |
| useUpdateEmailPreferences | PATCH /api/notifications/preferences |
| useNotificationStream | Fetch-based SSE reader to `/api/notifications/stream`; invalidates notification queries on `notification`/`read`/`read-all` events |

Query keys live in `src/lib/query-keys.ts` (`notifications.preferences()`).

## Schemas

No form schema needed — preferences are toggles, not validated text input. The update payload is a plain `{ type, enabled }[]`.

## API Surface

| Method | Path | Purpose |
|---|---|---|
| GET | /api/notifications?page&limit&search | Paginated in-app list |
| GET | /api/notifications/unread-count | Unread count |
| GET | /api/notifications/preferences | All types + enabled flags |
| PATCH | /api/notifications/preferences | Upsert email preferences |
| PATCH | /api/notifications/read-all | Mark all read |
| PATCH | /api/notifications/:id/read | Mark one read |
| SSE | /api/notifications/stream | Live notification events |

## Realtime

`useNotificationStream` opens a fetch-based stream (native EventSource cannot send the auth cookie/header) with `credentials: 'include'` and reconnects with a 5s backoff. It is mounted once in `NotificationDropdown` (always present in the shell). Notification type labels are i18n keys under `notifications.types.*` in `messages/{en,fr}.json`.

## Notes

- Email preferences are per-user, per-type; a missing row means enabled (default).
- In-app notifications are always delivered; email delivery is gated by the preference.
