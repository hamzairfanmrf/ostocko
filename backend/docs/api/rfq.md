# API Context — RFQ

> Full spec: `/api/docs#tag/rfqs` (Swagger UI — always current)
> Base path: /api/rfqs | Default auth: JwtAccessGuard + PermissionGuard + TenantGuard
> Last updated: 2026-06-16 | Phase 2.1

## Auth Baseline

All endpoints require a valid JWT. PermissionGuard checks `@RequirePermission()`.
TenantGuard blocks SUSPENDED/INACTIVE orgs. Access is further gated by
**organization type** (pharmacy-only vs supplier-only) per endpoint. All data is
scoped to the caller's `organizationId`.

Responses are wrapped as `{ success, data, meta? }`. List endpoints paginate via
`page`, `limit`, `sortBy` (createdAt | updatedAt | deadline | rfqNumber), `order`,
`search`.

---

## POST /rfqs  — create RFQ (draft or send)

**Auth:** `rfq.create`, PHARMACY org only.
**Body:** `title`, `description?`, `deadline?` (ISO — response/expiration
deadline), `requiredDeliveryDate?` (ISO — needed-by date), `items[]` (≥1)
`{ productName, quantity (≥1), unit, specifications?, notes?, productImageUrl? }`,
`supplierIds[]?`, `status?` (`DRAFT` default | `SENT`).

Auto-assigns `rfqNumber` (`RFQ-YYYY-NNNNN`, sequential per org) and audit-logs.
Status is explicit:
- **`DRAFT` (default):** saves the RFQ. Selected suppliers are validated and
  stored on the draft, but **no invitations are created** and suppliers cannot
  see it yet.
- **`SENT`:** requires ≥1 valid supplier; creates one invitation per supplier and
  sends — all in a single transaction.

| Code | Cause |
|---|---|
| 400 | Validation; `status:SENT` with no suppliers; invalid supplier |
| 403 | Not a pharmacy / missing permission |

---

## GET /rfqs — list own RFQs (PHARMACY)
## GET /rfqs/invited — list invited RFQs (SUPPLIER)

`rfq.read`. Pharmacy lists its own RFQs (optional `status` filter, `search` on
title/rfqNumber). Suppliers list only RFQs sent to them (`SENT`/`IN_REVIEW`) —
drafts are never visible.

---

## GET /rfqs/:id — get RFQ

`rfq.read`. Pharmacy gets its own RFQ in full (items + all invitations). A
supplier gets an RFQ sent to it — the access **marks its invitation VIEWED** and
the response includes only that supplier's `invitation` (never competitors').

| Code | Cause |
|---|---|
| 404 | Not found / not your org / not invited / still a draft |

---

## GET /rfqs/:id/invitations — invitation statuses (PHARMACY)

`rfq.read`. Each supplier invitation with status + per-status timestamps.

---

## PATCH /rfqs/:id — update draft

`rfq.update`, PHARMACY. Editable only in `DRAFT`. `supplierIds` replaces the
saved selection; `items` replaces the full item set.

| Code | Cause |
|---|---|
| 400 | Not a draft / validation / invalid supplier |
| 404 | Not found |

---

## POST /rfqs/:id/send — send a draft

`rfq.update`, PHARMACY. Body `{ supplierIds[]? }` — when omitted, the draft's
saved suppliers are used; when provided, they replace the saved selection.
Validates suppliers (≥1, active), creates invitations, moves `DRAFT → SENT`,
audit-logged.

| Code | Cause |
|---|---|
| 400 | No suppliers / invalid supplier / invalid transition (not a draft) |
| 404 | Not found |

---

## POST /rfqs/:id/cancel  ·  POST /rfqs/:id/close

`rfq.update`, PHARMACY. Cancel: `DRAFT|SENT → CANCELLED`. Close:
`SENT|IN_REVIEW → CLOSED`. Invalid transitions → 400. Audit-logged.

---

## POST /rfqs/:id/decline — decline invitation (SUPPLIER)

`rfq.respond`, SUPPLIER. Marks the supplier's invitation `DECLINED`.

| Code | Cause |
|---|---|
| 404 | Not invited |
| 409 | Already declined/submitted |
