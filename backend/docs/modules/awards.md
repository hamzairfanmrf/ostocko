# Module: awards

> Last updated: 2026-06-18
> Status: implemented (Phase 2.2 — awarding + outcome recording)

## Purpose

Quantity-based awarding. The award unit is an **allocation** = (RFQ item, supplier, awarded
quantity, source quotation line). One RFQ item may be split across multiple suppliers by
quantity. A supplier may receive multiple allocations for the same item (incremental
awarding — e.g. award 50 now, award the remaining 50 later). Replaces the earlier stopgap
per-quotation accept/decline. See `docs/analysis/quantity-based-awards.md` for the full model.

---

## Entities

| Entity | Table | Key Fields | Notes |
|---|---|---|---|
| AwardAllocation | award_allocations | id, rfqId, rfqItemId, quotationId, quotationItemId, supplierOrgId, awardedQuantity, awardedUnitPrice, overAwardReason | One row per allocation; multiple allocations allowed per (item, supplier) for incremental awarding; price locked at award time |

---

## Services

| Service | Responsibility |
|---|---|
| AwardService | Validate + create allocations, list awards per RFQ (pharmacy) and per supplier |
| AwardAllocationRepository | Persist allocations, sums/duplicates for validation, list queries |

---

## Key Flow

### Awarding flow
1. Pharmacy compares quotations (`GET /rfqs/:id/quotations`)
2. Pharmacy `POST /rfqs/:id/awards` with `allocations: [{ quotationItemId, awardedQuantity, overAwardReason? }]`
3. Service validates each allocation, creates rows, sets each source quotation to `ACCEPTED`, moves a `SENT` RFQ to `IN_REVIEW` (never `FINALIZED` in this pass)
4. Suppliers see awards via `GET /awards`

---

## Business Rules

- Only `PHARMACY` orgs may award; RFQ must be `SENT` or `IN_REVIEW`
- Allocation quantity ≤ the supplier's quoted available quantity for that item
- Awards may only be sourced from the supplier's **latest** quotation version
- Cannot award an item line the supplier marked `UNAVAILABLE`
- Multiple active allocations per (RFQ item, supplier) are allowed — supports
  incremental awarding (e.g. award 50 now, award the remaining 50 later)
- Σ allocations per item ≤ requested quantity, unless every contributing new allocation carries `overAwardReason`
- Awards run under an RFQ row lock, so the over-allocation check
  can't be raced past by a concurrent award request
- `awardedUnitPrice` is copied (locked) from the source quotation line

---

## API Surface

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | /rfqs/:id/awards | award.create | Create award allocations (pharmacy); optional per-line `expectedDeliveryDate` |
| GET | /rfqs/:id/awards | award.read | List allocations for an RFQ (pharmacy) |
| GET | /rfqs/:id/procurement-summary | award.read | Per-item award + delivery rollup + RFQ outcome state (pharmacy) |
| PATCH | /awards/:id/outcome | award.outcome | Record delivery outcome for an allocation (pharmacy) |
| GET | /awards | award.read | List awards received (supplier) |

RFQ closure (`POST /rfqs/:id/close`) is blocked while any allocation is non-terminal
(not DELIVERED/CLOSED), unless `{ "force": true, "outcomeNotes": "..." }` is sent.

---

## Status

| Item | Status |
|---|---|
| AwardModule / AwardService | implemented |
| Quantity-split / multi-supplier / partial award | implemented |
| Over-award guard (reason required) | implemented |
| Outcome / delivery recording (per allocation) | implemented |
| Item + RFQ outcome rollups (procurement summary) | implemented |
| On-time computation (actual vs expected) | implemented |
| Closure guard (force-close with notes) | implemented |
| Re-allocation of short-delivery remainder | partial — remainder is surfaced via summary; re-award uses POST /rfqs/:id/awards |
| Notifications (supplier awarded / delivery recorded) | not implemented (Phase 2.3) |
