# Module: supplier-intelligence

> Last updated: 2026-05-26
> Status: not implemented

## Purpose

Aggregates and maintains performance intelligence for supplier organizations. Tracks response rate (how often a targeted supplier submits a quotation), fulfillment rate (how often a confirmed order is delivered on time), average delivery days, and quote acceptance rate. Provides a supplier ranking used by the procurement module when resolving target suppliers.

---

## Entities

| Entity | Table | Key Fields | Notes |
|---|---|---|---|
| SupplierStats | supplier_stats | id, supplierOrgId, responseRate, fulfillmentRate, avgDeliveryDays, totalRFQsTargeted, totalQuotesSubmitted | Aggregated metrics |
| SupplierRanking | supplier_rankings | id, supplierOrgId, score, rank, computedAt | Periodic ranking snapshot |

---

## Services

| Service | Responsibility |
|---|---|
| SupplierStatsService | Update stats on quotation submit, fulfillment events; read stats |
| SupplierRankingService | Compute and store supplier rankings from aggregated stats |
| SupplierIntelligenceQueryService | Query stats/rankings for use in procurement resolution and analytics |

---

## Key Flow

### Stats Update Flow
1. When a supplier submits a quotation → `totalQuotesSubmitted` incremented, `responseRate` recalculated
2. When a confirmed order is marked fulfilled → fulfillment event recorded, `fulfillmentRate` updated
3. When a targeted RFQ deadline passes with no quote → counted as non-response, `responseRate` decremented
4. `SupplierRankingService` recomputes scores and rankings on a scheduled basis (daily)
5. Procurement module queries rankings when resolving which suppliers to target for new RFQs

---

## Business Rules

- Stats are append-only event-sourced aggregates — never manually edited
- Response rate = quotes submitted / RFQs targeted (rolling 90-day window)
- Fulfillment rate = fulfilled orders / confirmed orders (rolling 90-day window)
- Ranking score = weighted composite: 40% fulfillment rate, 30% response rate, 30% avg delivery days (inverted)
- A supplier with fewer than 5 data points is flagged as `INSUFFICIENT_DATA` in ranking
- Stats are read-only for all non-admin users; suppliers see only their own stats

---

## API Surface

See `docs/api/supplier-intelligence.md` for full endpoint reference.

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | /supplier-intelligence/me | JWT + SupplierStaff | Get own org stats |
| GET | /supplier-intelligence/rankings | JWT + PharmacyStaff | Get supplier rankings |
| GET | /admin/supplier-intelligence | JWT + PlatformAdmin | Get all supplier stats |
| GET | /admin/supplier-intelligence/:orgId | JWT + PlatformAdmin | Get stats for specific supplier |

---

## Status

| Item | Status |
|---|---|
| SupplierIntelligenceModule | not implemented |
| SupplierStatsService | not implemented |
| SupplierRankingService | not implemented |
| SupplierIntelligenceQueryService | not implemented |
| Stats update event hooks | not implemented |
| Ranking cron job | not implemented |
