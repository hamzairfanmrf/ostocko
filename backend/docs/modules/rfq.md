# Module: rfq

> Last updated: 2026-06-16
> Status: implemented (Phase 2.1 — RFQ Management)

## Purpose

Implements the RFQ (Request for Quotation) lifecycle. A pharmacy creates an RFQ
with line items (product, quantity, unit, optional image), selects supplier
organizations, and either **saves it as a draft** or **sends it**. Sending
materializes tracked supplier invitations. Suppliers view and (optionally)
decline invitations. Quotations, comparison, and awarding are Phase 2.2.

(Formerly named "procurement"; renamed to "rfq" for clarity.)

---

## Entities

| Entity | Table | Key Fields | Notes |
|---|---|---|---|
| Rfq | rfqs | id, rfqNumber, orgId, status, deadline, requiredDeliveryDate, targetSuppliers | RFQ root. `rfqNumber` = `RFQ-YYYY-NNNNN`, unique per org. `targetSuppliers` holds the selected supplier IDs (saved on a draft) |
| RfqItem | rfq_items | id, rfqId, productName, quantity, unit, productImageUrl | Line items; image optional |
| SupplierInvitation | supplier_invitations | id, rfqId, supplierOrgId, status, per-status timestamps | One per invited supplier, created when the RFQ is **sent** |

`SupplierInvitationStatus`: `INVITED → VIEWED → STARTED → SUBMITTED`, plus
`DECLINED` / `EXPIRED`. `STARTED`/`SUBMITTED` are driven by Phase 2.2; `EXPIRED`
is reserved for a future scheduled job.

---

## Status Machine & Draft/Send Model

`RfqStatus`: `DRAFT → SENT → IN_REVIEW → CLOSED`, plus `CANCELLED` (from DRAFT or
SENT). `FINALIZED` is reserved for Phase 2.2 (award / PO).

**Status is an explicit choice, never inferred from whether suppliers are
selected.** A draft may carry selected suppliers (saved on `targetSuppliers`)
without being sent. Sending is an explicit action.

- `POST /rfqs` with `status` omitted or `DRAFT` → saves a draft (suppliers, if
  any, are validated and saved but **no invitations are created**).
- `POST /rfqs` with `status: SENT` → validates suppliers (≥1 required) and sends.
- `POST /rfqs/:id/send` → sends a draft using its saved suppliers, or a new set
  passed in the body.

---

## Business Rules

- Only `PHARMACY` orgs may create / update / send / cancel / close RFQs.
- Only `SUPPLIER` orgs may list invited RFQs and decline invitations.
- Drafts are the only editable state; `PATCH` (incl. supplier selection) rejects
  non-draft RFQs.
- Sending validates every target is an ACTIVE `SUPPLIER` org and requires ≥1.
- Suppliers never see drafts — only RFQs that have been sent to them.
- A supplier opening an RFQ marks its invitation `VIEWED` (idempotent); it never
  sees competitor invitations.
- All lifecycle actions (create/send/cancel/close/decline) write an `audit_logs` row.
- Tenant isolation: every query is scoped by `organizationId`.

---

## API Surface

| Method | Path | Permission | Description |
|---|---|---|---|
| POST | /rfqs | rfq.create | Create RFQ (draft, or `status:SENT` to send) (PHARMACY) |
| GET | /rfqs | rfq.read | List own org RFQs (PHARMACY) |
| GET | /rfqs/invited | rfq.read | List invited RFQs (SUPPLIER) |
| GET | /rfqs/:id | rfq.read | Get RFQ; SUPPLIER access marks VIEWED |
| GET | /rfqs/:id/invitations | rfq.read | Invitation statuses (PHARMACY) |
| PATCH | /rfqs/:id | rfq.update | Update a draft incl. supplier selection (PHARMACY) |
| POST | /rfqs/:id/send | rfq.update | Send a draft to its suppliers (PHARMACY) |
| POST | /rfqs/:id/cancel | rfq.update | Cancel RFQ (PHARMACY) |
| POST | /rfqs/:id/close | rfq.update | Close RFQ (PHARMACY) |
| POST | /rfqs/:id/decline | rfq.respond | Decline an invitation (SUPPLIER) |

Product images are uploaded via the **uploads** module
(`POST /uploads/product-image`); the returned URL is stored in
`RfqItem.productImageUrl`.

---

## Status

| Item | Status |
|---|---|
| RfqModule / Service / Controller | implemented |
| RfqRepository / SupplierInvitationRepository | implemented |
| Status machine + explicit draft/send | implemented |
| Supplier invitation tracking | implemented |
| Audit logging | implemented |
| Product image upload (uploads module) | implemented |
| Notifications (Phase 2.3) | deferred |
| Quotations / awarding (Phase 2.2) | deferred |
