# Module: analytics

> Status: not implemented
> Last updated: 2026-05-26

## Purpose

Analytics dashboards for pharmacy orgs and platform admins. Pharmacy users see KPI cards, procurement history, and savings summaries. Admin users see a platform-wide admin dashboard.

## Route Path

`src/app/(dashboard)/analytics/`

## Pages

| Page | Path | Purpose |
|---|---|---|
| Analytics Home | src/app/(dashboard)/analytics/page.tsx | KPI cards + savings summary |
| Procurement History | src/app/(dashboard)/analytics/history/page.tsx | Filterable procurement history table |
| Admin Dashboard | src/app/(dashboard)/analytics/admin/page.tsx | Platform-wide metrics (admin only) |

## Key Components

| Component | Path | Purpose |
|---|---|---|
| KpiCard | src/components/analytics/KpiCard.tsx | Single metric display card |
| SavingsSummary | src/components/analytics/SavingsSummary.tsx | Total and per-period savings |
| ProcurementHistoryTable | src/components/analytics/ProcurementHistoryTable.tsx | TanStack Table with date/status filters |
| AdminDashboard | src/components/analytics/AdminDashboard.tsx | Org count, volume, platform KPIs |

## API Surface

No external API surface — internal state and UI only.

## Access Control

- `/analytics/admin` is gated to `admin` role — enforced in layout
- Supplier orgs do not have access to the analytics module

## Notes

- KPI data is fetched with a date-range query param — default is last 30 days
- Charts use a lightweight charting library (to be selected during implementation)
- Admin dashboard data is fetched from a separate admin-scoped endpoint
