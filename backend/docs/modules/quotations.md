# Module: quotations

> Last updated: 2026-06-18
> Status: implemented (Phase 2.2 — core)

## Purpose

Manages per-item supplier quotations in response to procurement RFQs. Supports partial fulfillment (a supplier may quote only a subset of requested items). Enforces immutable versioning on resubmission — every resubmit creates a new version record rather than overwriting. Operates its own status machine from submitted through to accepted or rejected.

---

## Entities

| Entity | Table | Key Fields | Notes |
|---|---|---|---|
| Quotation | quotations | id, orgId, requestId, supplierOrgId, version, status | Header per supplier per RFQ |
| QuotationItem | quotation_items | id, quotationId, requestItemId, unitPrice, quantity, deliveryDays | Per-item quote |

---

## Services

| Service | Responsibility |
|---|---|
| QuotationsService | Submit, resubmit, accept, reject quotations |
| QuotationVersioningService | Creates new version record on resubmit; marks previous as superseded |
| QuotationStatusMachine | Enforces valid status transitions |

---

## Key Flow

### Quotation Submission Flow
1. Supplier receives notification of open RFQ targeting their org
2. Supplier POSTs quotation with per-item prices to `POST /quotations`
3. `QuotationsService` creates `Quotation` (version: 1, status: `SUBMITTED`)
4. `QuotationItem` records created for each quoted line item (may be partial)
5. Pharmacy org notified of new quotation
6. If supplier resubmits before deadline → new `Quotation` version created; prior version status → `SUPERSEDED`
7. Optimization engine consumes `SUBMITTED` quotations at latest version only

---

## Business Rules

- Only `SUPPLIER` org type may create quotations
- Supplier may only quote on RFQs they are targeted for (`SupplierTarget` record must exist)
- Resubmission creates a new version — prior version set to `SUPERSEDED`, never deleted
- Partial fulfillment allowed — supplier need not quote all items in the RFQ
- `unitPrice` must be greater than zero
- Quotations cannot be modified after the RFQ deadline passes
- Status machine: `SUBMITTED` → `ACCEPTED` | `REJECTED` | `SUPERSEDED`

---

## API Surface

See `docs/api/quotations.md` for full endpoint reference.

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | /quotations | quotation.create | Submit quotation (supplier) |
| GET | /quotations | quotation.read | List quotations for own org (supplier) |
| GET | /quotations/:id | quotation.read | Get quotation by id (supplier own / pharmacy owner) |
| POST | /quotations/:id/resubmit | quotation.create | Resubmit (creates new version) |
| GET | /rfqs/:id/quotations | rfq.read | Comparison workspace — all quotations for an RFQ (pharmacy) |

> Awarding is no longer a per-quotation accept/decline. It moved to quantity-based **award allocations** — see the `awards` module (`docs/modules/awards.md`). Awarding a quotation line sets that quotation's status to `ACCEPTED`.

---

## Status

| Item | Status |
|---|---|
| QuotationModule | implemented |
| QuotationService | implemented |
| Quotation versioning (resubmit) | implemented |
| QuotationStatusMachine | implemented |
| Partial fulfillment handling | implemented |
| RFQ deadline enforcement | implemented |
| Pharmacy comparison workspace | implemented |
| Awarding | moved to `awards` module (quantity-based allocations) |
| Procurement outcome / delivery tracking | implemented (`awards` module) |
| Notifications (submit/update/award) | not implemented (Phase 2.3) |
