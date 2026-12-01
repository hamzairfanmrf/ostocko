# Module: supplier-intelligence

> Status: not implemented
> Last updated: 2026-05-26

## Purpose

Supplier performance visibility for pharmacy orgs. Displays performance cards per supplier, ranking tables, and aggregated stats. Suppliers can view their own performance profile.

## Route Path

`src/app/(dashboard)/suppliers/`

## Pages

| Page | Path | Purpose |
|---|---|---|
| Supplier List | src/app/(dashboard)/suppliers/page.tsx | Ranked list of known suppliers |
| Supplier Detail | src/app/(dashboard)/suppliers/[id]/page.tsx | Performance profile for one supplier |

## Key Components

| Component | Path | Purpose |
|---|---|---|
| SupplierPerformanceCard | src/components/supplier-intelligence/SupplierPerformanceCard.tsx | KPI summary card per supplier |
| SupplierRankingTable | src/components/supplier-intelligence/SupplierRankingTable.tsx | Sortable ranking table |
| SupplierStatsView | src/components/supplier-intelligence/SupplierStatsView.tsx | Charts and aggregate stats |

## API Surface

No external API surface — internal state and UI only.

## Notes

- Pharmacy orgs see all suppliers they have transacted with
- Supplier orgs see only their own performance profile (`/suppliers/me` resolves to their own record)
- Ranking is computed by the backend — frontend renders only
