# Module: procurement

> Status: not implemented
> Last updated: 2026-05-26

## Purpose

RFQ (Request for Quotation) lifecycle management for pharmacy orgs. Includes RFQ list, create form, request detail view, and a status timeline. Suppliers see an incoming RFQ view for requests addressed to them.

## Route Path

`src/app/(dashboard)/procurement/`

## Pages

| Page | Path | Purpose |
|---|---|---|
| RFQ List | src/app/(dashboard)/procurement/page.tsx | Paginated list of RFQs with filters |
| Create RFQ | src/app/(dashboard)/procurement/new/page.tsx | Multi-item RFQ creation form |
| RFQ Detail | src/app/(dashboard)/procurement/[id]/page.tsx | Detail view with status timeline |
| Supplier RFQ View | src/app/(dashboard)/procurement/[id]/supplier/page.tsx | Supplier-facing RFQ detail |

## Key Components

| Component | Path | Purpose |
|---|---|---|
| RfqTable | src/components/procurement/RfqTable.tsx | TanStack Table with sort/filter |
| RfqCreateForm | src/components/procurement/RfqCreateForm.tsx | Line-item form with RHF |
| RfqStatusTimeline | src/components/procurement/RfqStatusTimeline.tsx | Visual status progression |
| RfqDetailCard | src/components/procurement/RfqDetailCard.tsx | Summary card for an RFQ |

## Schemas

`src/schemas/procurement.ts` — createRfqSchema, rfqLineItemSchema

## API Surface

No external API surface — internal state and UI only.

## Notes

- RFQ status values must use constants — never hardcoded strings
- Supplier view is role-gated; pharmacy users cannot access `/supplier` sub-route
- Status timeline is derived from audit events returned by the API
