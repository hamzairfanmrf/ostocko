# Module: quotations

> Status: implemented
> Last updated: 2026-06-24

## Purpose

Supplier quotation submission and management. Suppliers fill in quotation forms, submit partial responses, and resubmit revised quotes. Pharmacy users see a comparison table across all received quotations for an RFQ.

## Route Path

`src/app/(dashboard)/quotations/`

## Pages

| Page | Path | Purpose |
|---|---|---|
| Quotation List | src/app/(dashboard)/quotations/page.tsx | Supplier's submitted quotations |
| Submit Quotation | src/app/(dashboard)/quotations/new/page.tsx | 3-step wizard: Line Items → Delivery & Notes → Review & Submit |
| Quotation Detail | src/app/(dashboard)/quotations/[id]/page.tsx | View/edit a submitted quotation (not yet implemented) |
| Comparison Table | src/app/(dashboard)/procurement/[id]/quotations/page.tsx | Side-by-side quotation comparison |

## Wizard Steps (new/page.tsx)

| Step | Label | Fields |
|---|---|---|
| 0 | Line Items | Per-item: unit price (per RFQ unit), discount %, free units, availability, available qty, expiry date, notes |
| 1 | Delivery & Notes | Delivery date, valid until, quotation-level notes |
| 2 | Review & Submit | Read-only summary of all data before submission |

## Schemas

`src/schemas/rfq.ts` — quotationSchema, quotationItemSchema

## Key Components

| Component | Path | Purpose |
|---|---|---|
| (inline) QuotationItemRow | new/page.tsx | Per-item pricing and availability row |
| (inline) StepNumber | new/page.tsx | Step indicator circle |

## Notes

- Partial responses use availability: 'PARTIAL' with availableQuantity
- Comparison table is pharmacy-only; suppliers cannot access it
- Resubmit creates a new quotation version — previous version is archived
