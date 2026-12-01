# Module: optimization

> Last updated: 2026-05-26
> Status: not implemented

## Purpose

Implements a deterministic, rule-based purchase optimization engine. Given a set of submitted quotations for an RFQ, the engine computes three purchasing scenarios and calculates potential savings against a reference price. The pharmacy user reviews all three scenarios and selects one to confirm. The engine must be deterministic — identical inputs always produce identical outputs.

---

## Entities

| Entity | Table | Key Fields | Notes |
|---|---|---|---|
| OptimizationResult | optimization_results | id, requestId, scenario, totalCost, savings, selectedAt | Computed scenario output |
| OptimizationAllocation | optimization_allocations | id, resultId, requestItemId, quotationItemId, quantity, unitPrice | Per-item allocation |

---

## Services

| Service | Responsibility |
|---|---|
| OptimizationService | Orchestrates scenario computation for a given RFQ |
| LowestCostScenario | Allocates each item to the supplier with the lowest unit price |
| BalancedScenario | Distributes across suppliers weighting price and delivery time |
| SingleSupplierScenario | Selects the single supplier that can fulfill the most items at best aggregate cost |
| SavingsCalculator | Computes savings vs. reference/list price |

---

## Key Flow

### Optimization Computation Flow
1. Pharmacy user triggers optimization via `POST /optimization/:requestId/compute`
2. `OptimizationService` fetches all `SUBMITTED` quotations at latest version
3. Each scenario strategy runs independently against the same input set
4. Three `OptimizationResult` records created with allocations
5. Results returned to pharmacy user for review
6. User selects a scenario via `POST /optimization/:requestId/select/:resultId`
7. `ProcurementRequest` status → `CONFIRMED`; selected allocations drive order creation

---

## Business Rules

- Engine is strictly rule-based — no ML, no external pricing APIs
- All three scenarios are always computed and stored — user must explicitly choose
- Optimization is idempotent for the same input set; results may be recomputed if new quotations arrive before deadline
- `LowestCostScenario`: per-item winner by unit price; ties broken by earlier submission
- `BalancedScenario`: weighted score (70% price, 30% delivery days); fully configurable weights
- `SingleSupplierScenario`: rank suppliers by number of items covered, then aggregate price
- Savings calculated vs. `referencePrice` stored on `RequestItem`; defaults to 0 if not set

---

## API Surface

See `docs/api/optimization.md` for full endpoint reference.

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | /optimization/:requestId/compute | JWT + PharmacyStaff | Compute all 3 scenarios |
| GET | /optimization/:requestId/results | JWT + PharmacyStaff | Get computed scenarios |
| POST | /optimization/:requestId/select/:resultId | JWT + PharmacyStaff | Select scenario, confirm purchase |

---

## Status

| Item | Status |
|---|---|
| OptimizationModule | not implemented |
| OptimizationService | not implemented |
| LowestCostScenario | not implemented |
| BalancedScenario | not implemented |
| SingleSupplierScenario | not implemented |
| SavingsCalculator | not implemented |
| Scenario selection flow | not implemented |
