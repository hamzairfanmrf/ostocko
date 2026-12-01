# Module: analytics

> Last updated: 2026-05-26
> Status: not implemented

## Purpose

Provides reporting and dashboard data for pharmacy orgs, supplier orgs, and platform admins. Covers procurement history (RFQ counts, completion rates), savings reports (actual savings vs. reference prices from optimization), supplier performance stats aggregated for pharmacy view, and platform-wide admin aggregates (total orgs, total procurement volume).

---

## Entities

| Entity | Table | Key Fields | Notes |
|---|---|---|---|
| (read-only views) | — | — | Analytics reads from existing tables only; no new write entities |

---

## Services

| Service | Responsibility |
|---|---|
| ProcurementAnalyticsService | Procurement history, completion rates, avg cycle time per org |
| SavingsAnalyticsService | Savings reports by time period, per product category |
| SupplierAnalyticsService | Supplier performance summary for pharmacy view |
| AdminAnalyticsService | Platform-wide aggregates for admin dashboard |

---

## Key Flow

### Savings Report Flow
1. Pharmacy user requests `GET /analytics/savings?from=2026-01-01&to=2026-05-26`
2. `SavingsAnalyticsService` queries `optimization_results` and `optimization_allocations`
3. Aggregates savings by time period, by product category, and by supplier
4. Returns structured report payload with total saved, % savings, and breakdown

---

## Business Rules

- Analytics endpoints are read-only — no writes permitted from this module
- All queries scoped by `orgId` for pharmacy and supplier users — no cross-tenant reads
- Platform admin endpoints aggregate across all orgs; require `PLATFORM_ADMIN` role
- Date range filters are mandatory on time-series endpoints — max range 366 days
- Heavy aggregation queries must use database-level grouping, not application-level loops
- Analytics data is eventually consistent — computed from source tables, no separate warehouse

---

## API Surface

See `docs/api/analytics.md` for full endpoint reference.

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | /analytics/procurement | JWT + PharmacyStaff | Procurement history report |
| GET | /analytics/savings | JWT + PharmacyStaff | Savings report by period |
| GET | /analytics/suppliers | JWT + PharmacyStaff | Supplier performance summary |
| GET | /analytics/quotations | JWT + SupplierStaff | Own quotation performance |
| GET | /admin/analytics/overview | JWT + PlatformAdmin | Platform-wide KPI overview |
| GET | /admin/analytics/orgs | JWT + PlatformAdmin | Per-org procurement volumes |

---

## Status

| Item | Status |
|---|---|
| AnalyticsModule | not implemented |
| ProcurementAnalyticsService | not implemented |
| SavingsAnalyticsService | not implemented |
| SupplierAnalyticsService | not implemented |
| AdminAnalyticsService | not implemented |
| Date range validation | not implemented |
