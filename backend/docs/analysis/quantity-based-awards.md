# Analysis: Quantity-Based Awards

> Created: 2026-06-18
> Status: Validated — adopted as the award model for Phase 2.2
> Scope: Product & workflow analysis only. No code or schema in this document.

## Confirmed business rule

An RFQ item may be fulfilled by **multiple suppliers**, split by **quantity**.

Example — RFQ item *Paracetamol 500mg*, requested 150:

| Supplier | Quoted available | Possible award |
|---|---|---|
| Supplier A | 100 | 100 |
| Supplier B | 50 | 50 |
| Supplier C | 150 | 0 |

The pharmacy may award 100 → A and 50 → B for the same item. This is a valid procurement
workflow, not an edge case.

---

## 0. The conceptual shift

The award grain moves from a **selection** model:

> RFQ Item → (chosen) Supplier

to an **allocation** model:

> RFQ Item → many (Supplier, Awarded Quantity) splits

The new atomic unit of awarding is an **Award Allocation**:
`{ RFQ item, supplier, awarded quantity, source quotation line }`.

Every fact that previously hung off "the awarded supplier" or "the award" now hangs off an
**allocation**; any per-item or per-RFQ fact becomes an **aggregate of allocations**.

A single allocation model unifies all required award types:

- **Single-supplier award** — one allocation covers the full item quantity.
- **Multi-supplier award** — allocations across items go to different suppliers.
- **Partial-item award** — allocations for an item sum to less than requested.
- **Quantity-based award** — multiple allocations on the same item summing to (≤) requested.

These are not four features; they are one allocation model with different fill patterns.

Consistency note: the analytics module already references `optimization_allocations`, so the
allocation grain is what the downstream optimization/savings reporting already anticipated.
Quantity-based awards make that grain mandatory at the awarding step, not just in optimization
output.

---

## 1. Awarding impact

- Award = a set of allocations per RFQ; each allocation references the quotation line it was
  sourced from (to lock price/terms at award time).
- Per-item award state (derived): Unawarded, Partially Awarded, Fully Awarded.
- Validation: allocation qty ≤ supplier's quoted available qty per allocation; Σ allocations per item ≤
  requested; source must be the latest quotation version; multiple active allocations per
  supplier per item are allowed (incremental awarding).
- Quotation-level ACCEPTED/DECLINED is now insufficient — a quotation can be partially
  consumed; quotation status must reflect awarded-in-part / in-full / not-awarded.
- Award history retains every allocation, including superseded/re-issued ones.

## 2. Procurement outcome impact

- Outcome tracking is **per allocation**; each has its own expected date, actual date,
  delivered quantity, on-time flag, and status.
- Item-level outcome is a rollup (Fully Delivered only when all allocations delivered).
- RFQ closure = all allocations terminal (Delivered or Closed).
- Short delivery creates a re-allocatable remainder.
- On-time is evaluated per allocation against its own expected date.

## 3. Notification impact

Award and delivery notifications move to **allocation/award grain**:

| Level | Events |
|---|---|
| RFQ | invitation, expiring, closed |
| Participation | quotation submitted / updated / declined |
| Award (new) | "awarded N of M units of <item>" — must convey quantity |
| Delivery/outcome (new) | delivery recorded; allocation delivered; procurement completed |

- Partial-award notifications must state the awarded quantity (binary "won/lost" is wrong).
- One RFQ may notify several suppliers as winners simultaneously.
- Aggregate award notifications per supplier per RFQ.
- Procurement-completed fires only when the last allocation is terminal.

## 4. Supplier performance — data capture (no formulas)

| Metric | Capture change |
|---|---|
| Price competitiveness | awarded unit price per allocation (locked at award) |
| Response rate | unchanged (participation grain) |
| Response time | unchanged |
| Fulfillment rate | delivered ÷ awarded qty per allocation, aggregated per supplier |
| On-time delivery rate | actual vs expected date per allocation, aggregated per supplier |
| New data points | awarded qty, delivered qty, shortfall qty, allocation count, split participation |

Principle: every denominator that was "per awarded item" becomes "per allocation."

---

## 5. Resolved policy decisions

These were flagged during analysis and are now resolved to the recommended defaults:

| # | Decision | Resolution |
|---|---|---|
| D1 | Over-award (Σ allocations > requested) | **Blocked** by default; allowed only with an explicit reason captured on the allocation. |
| D2 | Short-delivery remainder | Shortfall is surfaced as a **re-allocatable remainder** on the item; pharmacy chooses to re-award or close short. |
| D3 | Free-units under partial award | Free units **prorate** to the awarded quantity. |
| D4 | Closing with un-delivered allocations | **Blocked** except via an explicit "force close with outcome notes" action. |

---

## 6. Proposed PRD requirement revisions

Drafted as current → proposed. Wording only.

### §4 Core Workflow
> After comparison, the pharmacy allocates each RFQ item's requested quantity across one or
> more suppliers ("award allocations"). An item may be fully allocated to one supplier, split
> by quantity across several suppliers, or partially allocated. Each allocation is then tracked
> to delivery independently, and the procurement is closed once every allocation reaches a
> terminal outcome.

### §6 / RFQ — FR-P04
- Current: *Close procurement after outcome recording*
- Proposed: *Close procurement after all award allocations reach a terminal outcome
  (Delivered or Closed). Closing while allocations remain Pending or Partially Delivered is
  blocked, except via an explicit "force close with outcome notes" action.*

### §6 / Supplier Awarding
- **FR-AW01:** Award each RFQ item by allocating its requested quantity across one or more
  suppliers. A single award action may produce multiple allocations spanning items and
  suppliers. The award unit is an allocation = (RFQ item, supplier, awarded quantity, source
  quotation line).
- **FR-AW02:** Retain full award history, including superseded and re-issued allocations;
  never hard-deleted.
- **FR-AW03:** An allocation's quantity must not exceed the supplier's quoted available
  quantity for that item, and may only be sourced from the supplier's latest quotation version.
- **FR-AW04:** The sum of allocated quantities per item must not exceed the requested quantity.
  Over-award is blocked by default; allowed only with an explicit captured reason. (D1)
- **FR-AW05:** Each RFQ item carries a derived award state: Unawarded, Partially Awarded,
  Fully Awarded. Partial award is a valid end state, including when total market availability
  is below the requested quantity.

### §6 / Procurement Outcome
- **FR-OC01:** Record procurement outcome per allocation: awarded qty, delivered qty, expected
  delivery date, actual delivery date, delivered-on-time flag, outcome notes. Allocations on
  the same item may differ in dates, quantities, and statuses.
- **FR-OC02:** Track outcome status per allocation: Pending Delivery, Partially Delivered,
  Delivered, Closed.
- **FR-OC03:** Derive item-level and RFQ-level outcome rollups; the RFQ rollup drives closure.
- **FR-OC04:** Delivered-on-time is evaluated per allocation against its own expected date.
- **FR-OC05:** When delivered qty < awarded qty, record the shortfall as a re-allocatable
  remainder on the item; pharmacy chooses to re-award or close short. (D2)

### §6 / Quotation Comparison
- **FR-C03:** Comparison is decision-support only — no automated recommendations, scoring, or
  optimization. Quantity allocation across suppliers is a manual pharmacy decision.
- **FR-C04:** From the comparison workspace the pharmacy can allocate per-supplier quantities
  per item, with live visibility of requested vs total-allocated vs remaining, and each
  supplier's available quantity.

### §6 / Supplier Performance Metrics
- **FR-PM01:** Fulfillment rate and on-time delivery rate are captured at allocation grain and
  aggregated per supplier. Response rate/time remain at participation grain. Price
  competitiveness is captured from the awarded unit price per allocation (locked at award).
- **FR-PM02:** *(unchanged)* Descriptive indicators only — no scoring, weighting, ranking, or
  recommendation logic.

### §7 Permissions Matrix (wording note)
> "Award supplier(s)" = create/modify award allocations. "Record procurement outcome" = record
> delivery against an allocation. No new roles; existing Pharmacy Owner / authorized Pharmacy
> Staff permissions apply at allocation grain.

### §8 Edge Cases (additions)
- Market under-supply: total available < requested → partial award / close short (supported).
- Award exceeds quoted availability: blocked.
- Over-allocation beyond requested: per FR-AW04 (D1).
- Quotation revised after partial award: awarded lines locked; revisions apply to remainder.
- Supplier defaults/declines after award: allocation qty returns to the item remainder.
- Short delivery: per FR-OC05 (D2).
- Heterogeneous allocation outcomes on one item: rollups handle mixed states.
- Free-units under partial award: prorate to awarded qty (D3).

### Other PRD sections to touch
- §5 Functional Scope (Included in MVP): award/outcome bullets need quantity-split language.
- §10 Success Metrics: "savings via comparison" / "comparison usage" assume a single award
  decision; restate for allocation-based awarding.
- §11 Future Considerations: optimization consumes allocation-grain data (already implied by
  `optimization_allocations`).

---

## 7. Implication for the build

Redefine the award unit as an **allocation** before any awarding/outcome code is written, so
the optimization phase inherits allocation-grain history without a redesign — the stated
Phase 2.2 foundation goal. The current per-quotation accept/decline is a stopgap and will be
superseded by allocation-based awarding.
