# Module: optimization

> Status: not implemented
> Last updated: 2026-05-26

## Purpose

Displays AI-generated optimization scenarios for a given RFQ. Pharmacy users can review scenario cards, inspect savings panels, build a custom supplier selection, and finalize the procurement decision.

## Route Path

`src/app/(dashboard)/procurement/[id]/optimize/`

## Pages

| Page | Path | Purpose |
|---|---|---|
| Optimization View | src/app/(dashboard)/procurement/[id]/optimize/page.tsx | Scenarios + finalize action |

## Key Components

| Component | Path | Purpose |
|---|---|---|
| ScenarioCard | src/components/optimization/ScenarioCard.tsx | Single optimization scenario display |
| SavingsPanel | src/components/optimization/SavingsPanel.tsx | Savings breakdown summary |
| CustomSelectionBuilder | src/components/optimization/CustomSelectionBuilder.tsx | Manual supplier/line-item picker |
| FinalizeAction | src/components/optimization/FinalizeAction.tsx | Confirm and submit finalized selection |

## Schemas

`src/schemas/optimization.ts` — customSelectionSchema, finalizeSchema

## API Surface

No external API surface — internal state and UI only.

## Notes

- Optimization data is fetched once and cached — do not refetch on window focus
- Custom selection overrides the recommended scenario — clearly indicated in UI
- Finalize action triggers a mutation and redirects to RFQ detail on success
- Only accessible to pharmacy org users
