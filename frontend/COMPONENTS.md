# COMPONENTS.md — pharma-platform Component Library

> Last updated: 2026-05-26
> Framework: Next.js 16 App Router + TypeScript + Tailwind v4
> All shared components live in `src/components/shared/` per AGENTS.md guardrails.

---

## Component Tree

```
Layout
└── AppShell
    ├── Sidebar
    │   └── NavigationItem (×N)
    └── Content Area
        ├── TopHeader
        └── PageContainer
            ├── PageHeader
            └── [page content]
                ├── KpiCard (×N)
                ├── DataTable (Enterprise)
                │   ├── StatusBadge (inline)
                │   └── InlineActionMenu
                ├── SupplierComparisonTable
                │   └── StatusBadge (inline)
                ├── AiInsightCard (×N)
                ├── ProcurementRequestCard (×N)
                └── NotificationItem (×N)

Shared (used everywhere)
├── StatusBadge
├── FormInput
├── FormSelect
├── FormCheckbox
├── EmptyState
└── LoadingSkeleton / LoadingSpinner
```

---

## Layout Components

### AppShell

**Path:** `src/components/shared/AppShell.tsx`

The root layout wrapper for all authenticated dashboard routes. Composes the Sidebar (always dark, fixed left), and the main content column (TopHeader + scrollable PageContainer).

| Prop | Type | Description |
|------|------|-------------|
| `children` | `ReactNode` | Page content rendered inside PageContainer |

**Token usage:**
- Outer container: `background-color: --color-background`
- Layout: CSS grid — `grid-cols-[240px_1fr]` (expanded sidebar), `grid-cols-[64px_1fr]` (collapsed)
- Sidebar column: `sidebar-dark` utility
- Content column: `--color-background`

---

### Sidebar

**Path:** `src/components/shared/Sidebar.tsx`

Always-dark navigation panel. Fixed position, full viewport height. Contains logo area, nav groups with section labels, and bottom user profile area.

| Prop | Type | Description |
|------|------|-------------|
| `collapsed` | `boolean` | Icon-only mode (64px width) |
| `onToggle` | `() => void` | Toggle expanded/collapsed |
| `navItems` | `NavItem[]` | Navigation item definitions |
| `activeHref` | `string` | Current route for active state matching |

**Token usage:**
- Background: `--color-sidebar` (`oklch(0.08 0.010 228)`)
- Text: `--color-sidebar-foreground`
- Border (right): `--color-sidebar-border`
- Width expanded: 240px | Collapsed: 64px
- `sidebar-dark` utility class applied to root element

**Section labels:** `--color-sidebar-muted`, `--font-size-xs`, `--font-weight-medium`, uppercase, `--letter-spacing-wide`

---

### TopHeader

**Path:** `src/components/shared/TopHeader.tsx`

Horizontal header bar above the page content area. Contains global search, notification bell (with unread count badge), and user profile menu trigger.

| Prop | Type | Description |
|------|------|-------------|
| `unreadCount` | `number` | Notification badge count |
| `onSearchChange` | `(q: string) => void` | Search input handler |

**Token usage:**
- Background: `--color-card`
- Border (bottom): `--color-border`
- Height: 60px
- Search input: `--radius-input`, `--color-input` border, `--font-size-sm`
- Notification badge: `badge-destructive` when count > 0

---

### PageContainer

**Path:** `src/components/shared/PageContainer.tsx`

Standard content wrapper applied to every dashboard page. Provides consistent max-width, horizontal padding, and vertical scroll.

| Prop | Type | Description |
|------|------|-------------|
| `children` | `ReactNode` | Page body |
| `className` | `string?` | Additional classes |

**Token usage:**
- Padding: `--spacing-8` horizontal, `--spacing-6` top
- Max-width: 1440px centered
- Overflow: vertical scroll only

---

## KPI Card

**Path:** `src/components/shared/KpiCard.tsx`

Displays a single key performance indicator. Used in groups of 3–5 across dashboard pages (procurement overview, analytics, supplier intelligence).

### Props

| Prop | Type | Description |
|------|------|-------------|
| `icon` | `LucideIcon` | Lucide icon component (20px, outline) |
| `iconColor` | `'primary' \| 'info' \| 'warning' \| 'destructive'` | Icon color variant |
| `title` | `string` | Metric label (e.g. "Total Savings") |
| `value` | `string` | Formatted metric value (e.g. "€142,300") |
| `trend` | `{ percent: number; direction: 'up' \| 'down'; positive: boolean }?` | Optional trend indicator |
| `sparkline` | `number[]?` | Optional array of data points for inline sparkline chart |
| `size` | `'default' \| 'compact'` | Layout density |

### Sizes

| Size | Card padding | Value font | Title font | Use case |
|------|-------------|-----------|-----------|---------|
| `default` | `--spacing-6` | `--font-size-3xl`, `text-display` | `--font-size-sm` | Main dashboard KPI row |
| `compact` | `--spacing-4` | `--font-size-xl`, `text-display` | `--font-size-xs` | Dense analytics dashboards, secondary KPI rows |

### Token Usage

- Container: `card-enterprise` utility (`--color-card`, `--color-border`, `--radius-card`, `--shadow-card`)
- `value`: `text-display` (`--font-display`, `--font-weight-semibold`, `--letter-spacing-tight`)
- `title`: `--color-muted-foreground`, `--font-size-sm`
- Trend up (positive): `--color-success`, up-arrow icon
- Trend down (negative = bad): `--color-destructive`, down-arrow icon
- Trend down (positive = good, e.g. cost reduction): `--color-success`, down-arrow icon — set `positive: true`
- Icon background: `--color-accent` (emerald tint) for primary; `--color-info-subtle` for info; etc.

---

## Data Table (Enterprise)

**Path:** `src/components/shared/DataTable.tsx`

The primary table component for all operational list views. Built for density, scannability, and in-line action.

### Features

- Sortable columns (click header to toggle asc/desc, sort icon indicator)
- Filterable (external filter bar passes filtered data or server-side query)
- Sticky header (scrolls content, header stays fixed)
- Hover row highlight (`--color-accent` or `--color-muted` tint)
- Status badge cells (render `StatusBadge` component inline)
- Inline action menu (three-dot `MoreHorizontal` icon, reveals contextual actions)
- Row selection (optional — checkbox column, primary color checked state)

### Props

| Prop | Type | Description |
|------|------|-------------|
| `columns` | `ColumnDef<T>[]` | TanStack Table column definitions |
| `data` | `T[]` | Row data |
| `isLoading` | `boolean` | Show table skeleton when true |
| `emptyState` | `ReactNode?` | Custom empty state (defaults to `EmptyState`) |
| `onRowClick` | `(row: T) => void?` | Optional row click handler |
| `stickyHeader` | `boolean` | Default true |

### Token Usage

- Table: `table-enterprise` utility (`--font-size-sm`, `font-variant-numeric: tabular-nums`)
- Header cells: `--color-muted-foreground`, `--font-weight-medium`, `--color-muted` background
- Header border: `--color-border-strong`
- Row border: `--color-border`
- Row hover: `background: --color-accent` (subtle emerald tint)
- Secondary cell data (metadata, timestamps): `--color-muted-foreground`
- Cell padding: `--spacing-3` vertical, `--spacing-4` horizontal
- Outer container: `card-enterprise`

---

## Status Badge

**Path:** `src/components/shared/StatusBadge.tsx`

Inline status indicator used in tables, cards, and list items. Pill-shaped with semantic color.

### Variants

| Variant | Class | Foreground Token | Background Token | Example Labels |
|---------|-------|-----------------|-----------------|----------------|
| `success` | `badge-success` | `--color-success` | `--color-success-subtle` | Approved, Fulfilled, Active, In Stock |
| `warning` | `badge-warning` | `--color-warning-foreground` | `--color-warning-subtle` | Pending, Expiring, At Risk, Near Deadline |
| `destructive` | `badge-destructive` | `--color-destructive` | `--color-destructive-subtle` | Rejected, Failed, Stockout, Overdue |
| `info` | `badge-info` | `--color-info` | `--color-info-subtle` | Processing, In Transit, Reviewing, AI |
| `muted` | `badge-muted` | `--color-muted-foreground` | `--color-muted` | Draft, Archived, Inactive, Historical |

### Props

| Prop | Type | Description |
|------|------|-------------|
| `variant` | `'success' \| 'warning' \| 'destructive' \| 'info' \| 'muted'` | Semantic variant |
| `label` | `string` | Display text |
| `dot` | `boolean?` | Show colored dot prefix (default false) |

### Token Usage

- Border-radius: `--radius-full` (pill shape)
- Padding: `--spacing-1` vertical, `--spacing-2` horizontal
- Font: `--font-size-xs`, `--font-weight-medium`, `--letter-spacing-wide`, uppercase
- Never use raw colors — always use `badge-{variant}` utility classes

---

## Supplier Comparison Table

**Path:** `src/components/shared/SupplierComparisonTable.tsx`

Specialized procurement table for side-by-side supplier offer comparison. Part of the optimization module (`src/app/(dashboard)/procurement/[id]/optimize/`).

### Columns

| Column | Data | Notes |
|--------|------|-------|
| Supplier Name | String | Truncated with tooltip if long |
| Unit Price | Currency | Tabular-nums, sorted ascending by default |
| Discount % | Percentage | Color-coded: >10% = success, 5–10% = neutral, <5% = muted |
| Free Units | Integer | Muted if 0 |
| Availability | Integer / "On Order" | Stock quantity or status badge |
| Expiry Date | Date | Warning badge if <90 days |
| Fulfillment % | Percentage | Progress bar or numeric |
| Score | 0–100 | Bold, color-coded: ≥80 success, 60–79 warning, <60 destructive |

### Best Offer Row

The row with the highest Score receives:
- `background: --color-success-subtle` on the full row
- A `badge-success` "Best Offer" label in the supplier name cell
- No hover override on this row (maintain the highlight)

### Token Usage

- Container: `card-enterprise`
- Table: `table-enterprise`
- Best offer row: `background: var(--color-success-subtle)`, `border-left: 2px solid var(--color-success)`
- All columns sortable on click
- Sticky first column (supplier name) on horizontal scroll

---

## AI Insight Card

**Path:** `src/components/shared/AiInsightCard.tsx`

Compact surface card for displaying AI-generated recommendations and alerts. Rendered in sidebar panels, dashboard insight feeds, and optimization result pages.

### Types & Color Mapping

| Type | Icon | Icon Color Token | Background Token | Example |
|------|------|-----------------|-----------------|---------|
| `savings-opportunity` | `TrendingDown` or `Sparkles` | `--color-success` | `--color-success-subtle` | "Switch 3 items to Supplier B to save €4,200" |
| `delivery-risk` | `AlertTriangle` | `--color-warning` | `--color-warning-subtle` | "Supplier Pharmatec has 2 late deliveries in 30 days" |
| `expiry-warning` | `CalendarX` | `--color-destructive` | `--color-destructive-subtle` | "Batch #4421 expires in 18 days — reorder triggered" |
| `reorder-suggestion` | `RefreshCw` | `--color-info` | `--color-info-subtle` | "Paracetamol 500mg below safety stock threshold" |
| `supplier-recommendation` | `Star` | `--color-secondary-accent` | `--color-secondary-accent-subtle` | "MedSupply Co. has 98% fulfillment this quarter" |

### Props

| Prop | Type | Description |
|------|------|-------------|
| `type` | `InsightType` | One of the 5 types above |
| `title` | `string` | Short headline (max 60 chars) |
| `description` | `string` | Supporting detail (max 120 chars) |
| `cta` | `{ label: string; href: string }?` | Optional action link |
| `timestamp` | `Date?` | When the insight was generated |

### Token Usage

- Container: `card-enterprise` with left border accent (`2px solid` using the type's icon color token)
- Icon: 20px, colored by type, placed in a 36×36 rounded container with the subtle background
- Title: `--font-size-sm`, `--font-weight-semibold`, `--color-foreground`
- Description: `--font-size-sm`, `--color-muted-foreground`
- CTA: `--color-primary`, `--font-size-sm`, underline on hover
- Timestamp: `--font-size-xs`, `--color-muted-foreground`

---

## Procurement Request Card

**Path:** `src/components/shared/ProcurementRequestCard.tsx`

Summary card for an RFQ (Request for Quotation). Used in list views and kanban-style procurement boards.

### Props

| Prop | Type | Description |
|------|------|-------------|
| `id` | `string` | RFQ identifier |
| `title` | `string` | RFQ title / description |
| `status` | `'draft' \| 'pending' \| 'active' \| 'approved' \| 'rejected'` | Current status |
| `supplierCount` | `number` | Number of suppliers invited |
| `itemCount` | `number` | Number of drug line items |
| `deadline` | `Date` | Response deadline |
| `onView` | `() => void` | Navigate to RFQ detail |
| `onOptimize` | `() => void?` | Navigate to optimization (shown when status = 'active') |

### Status → Badge Variant Mapping

| Status | Badge Variant |
|--------|--------------|
| `draft` | `muted` |
| `pending` | `warning` |
| `active` | `info` |
| `approved` | `success` |
| `rejected` | `destructive` |

### Deadline Indicator

- > 7 days remaining: `--color-muted-foreground`, calendar icon
- 3–7 days: `badge-warning` inline + `--color-warning` icon
- < 3 days: `badge-destructive` inline + `--color-destructive` icon

### Token Usage

- Container: `card-enterprise`, padding `--spacing-5`
- Title: `--font-size-base`, `--font-weight-semibold`
- Meta row (supplier count, item count): `--font-size-sm`, `--color-muted-foreground`, Lucide icons at 16px
- Action buttons: Primary (View/Optimize) + Ghost (secondary actions)

---

## Notification Item

**Path:** `src/components/shared/NotificationItem.tsx`

Single notification row. Used in the notification center page (`src/app/(dashboard)/notifications/`) and in the TopHeader dropdown panel.

### Props

| Prop | Type | Description |
|------|------|-------------|
| `icon` | `LucideIcon` | Contextual icon for notification type |
| `iconVariant` | `'success' \| 'warning' \| 'destructive' \| 'info' \| 'muted'` | Icon color |
| `title` | `string` | Notification headline |
| `description` | `string` | Detail text |
| `timestamp` | `Date` | Notification time |
| `read` | `boolean` | Read/unread state |
| `onClick` | `() => void` | Mark as read + navigate |

### Unread State

- Left border: `3px solid var(--color-primary)` on the item container
- Background: `--color-primary-subtle` (very faint emerald tint)
- Title weight: `--font-weight-semibold`

### Read State

- No left border (or `3px solid transparent` to maintain layout)
- Background: `--color-card`
- Title weight: `--font-weight-medium`

### Token Usage

- Container height: auto, padding `--spacing-4`
- Border-radius: `--radius-md`
- Hover: `--color-accent` background, `--duration-fast` transition
- Timestamp: `--font-size-xs`, `--color-muted-foreground`
- Description: `--font-size-sm`, `--color-muted-foreground`
- Icon container: 36×36, `--radius-full`, background = subtle color matching `iconVariant`

---

## Form Elements

### Input

**Path:** `src/components/shared/FormInput.tsx`

| State | Border | Background | Ring |
|-------|--------|-----------|------|
| Default | `--color-input` | `--color-card` | — |
| Focus | `--color-border-strong` | `--color-card` | `2px --color-ring`, offset 0 |
| Error | `--color-destructive` | `--color-destructive-subtle` (10% opacity) | `2px --color-destructive` |
| Valid | `--color-success` | — | — |
| Disabled | `--color-border` | `--color-muted` | — |

**Token usage:**
- `border-radius: --radius-input` (0.75rem)
- `font-size: --font-size-base`
- `padding: --spacing-3 --spacing-4`
- Placeholder: `--color-muted-foreground`
- Label: `--font-size-sm`, `--font-weight-medium`, `--color-foreground`
- Helper text: `--font-size-xs`, `--color-muted-foreground`
- Error text: `--font-size-xs`, `--color-destructive`

### Select

Same visual spec as Input. Uses `--radius-input`, `--color-input` border. Dropdown menu uses `--shadow-md`, `--radius-md`, `--color-card` background.

### Checkbox

- Unchecked: `--color-input` border, `--color-card` background
- Checked: `background: --color-primary`, `border: --color-primary`, white checkmark
- Focus: `ring: --color-ring`
- Size: 16×16px, `--radius-sm`

---

## Navigation Item (Sidebar)

**Path:** Used inline in `Sidebar.tsx` — extracted as `NavItem` sub-component.

### Layout

```
[icon 20px]  [label text-sm font-medium]
```

In collapsed mode: icon only, centered. Tooltip shows label on hover.

### States

| State | Background | Text/Icon Color | Transition |
|-------|-----------|----------------|-----------|
| Default | transparent | `--color-sidebar-foreground` | — |
| Hover | `--color-sidebar-hover-bg` | `--color-sidebar-foreground` | `--duration-fast --ease-out` |
| Active | `--color-sidebar-active-bg` | `--color-sidebar-active-text` | — |
| Disabled | transparent | `--color-sidebar-muted` | — |

Active state uses an emerald-tinted dark background (`oklch(0.14 0.012 152)`) so the active item reads as "green-tinged dark" rather than a bright highlight — appropriate for an always-dark sidebar.

---

## Page Header

**Path:** `src/components/shared/PageHeader.tsx`

Consistent top-of-page header rendered inside `PageContainer` on every dashboard page.

### Props

| Prop | Type | Description |
|------|------|-------------|
| `title` | `string` | Page title — rendered as `h1` |
| `breadcrumb` | `BreadcrumbItem[]?` | Optional breadcrumb trail |
| `actions` | `ReactNode?` | Optional CTA buttons (right-aligned) |
| `description` | `string?` | Optional subtitle |

### Token Usage

- `h1`: `text-display` utility (`--font-display`, `--font-weight-semibold`, `--letter-spacing-tight`), `--font-size-2xl`
- Breadcrumb: `--font-size-sm`, `--color-muted-foreground`, separator `/` in muted
- Active breadcrumb segment: `--color-foreground`, `--font-weight-medium`
- Description: `--font-size-base`, `--color-muted-foreground`
- Bottom margin: `--spacing-6` between header and first content section

---

## Empty State

**Path:** `src/components/shared/EmptyState.tsx`

Displayed when tables, lists, or searches return no results.

### Props

| Prop | Type | Description |
|------|------|-------------|
| `icon` | `LucideIcon` | Contextual Lucide icon |
| `title` | `string` | Short headline ("No quotations yet") |
| `description` | `string` | Supportive explanation |
| `cta` | `{ label: string; onClick: () => void }?` | Optional primary action |

### Token Usage

- Layout: centered flex column, gap `--spacing-4`
- Icon: 48px, `--color-muted-foreground`
- Icon container: 80×80, `--radius-full`, `--color-muted` background
- Title: `--font-size-lg`, `--font-weight-semibold`, `--color-foreground`
- Description: `--font-size-sm`, `--color-muted-foreground`, max-width 320px, centered
- CTA button: primary variant, `--radius-btn`
- Vertical padding: `--spacing-16` top and bottom (generous whitespace)

---

## Loading States

### LoadingSkeleton

**Path:** `src/components/shared/LoadingSkeleton.tsx`

Base skeleton element with shimmer animation.

| Prop | Type | Description |
|------|------|-------------|
| `className` | `string` | Width, height, radius overrides |

**Token Usage:**
- Base background: `--color-muted`
- Shimmer: CSS `@keyframes` — gradient sweep from `--color-muted` to `--color-border` to `--color-muted`
- Animation: `--duration-normal` (200ms), `--ease-in-out`, infinite, 1.5s total cycle
- Border-radius: inherits from `className` — use `--radius-md` for rectangular, `--radius-full` for circles

### Table Skeleton

Render 5 rows of skeleton cells matching the target table's column count and widths.

| Cell type | Skeleton size |
|-----------|--------------|
| Text cell | h-4, w-[120px] or w-[80%] |
| Badge cell | h-5, w-[72px], `--radius-full` |
| Number cell | h-4, w-[64px] |
| Action cell | h-6, w-6, `--radius-md` |

### LoadingSpinner

**Path:** `src/components/shared/LoadingSpinner.tsx`

| Prop | Type | Description |
|------|------|-------------|
| `size` | `'sm' \| 'md' \| 'lg'` | 16px / 24px / 32px |
| `color` | `'primary' \| 'muted'` | Spinner track color |

**Token Usage:**
- Spinner track: `--color-muted` (full circle)
- Spinner arc: `--color-primary` (for primary) or `--color-muted-foreground` (for muted)
- Animation: `spin`, `--ease-linear`, 600ms, infinite

---

## Component Usage Rules

These rules are binding for all components across all modules. Violations will be caught in code review.

1. **Always use `card-enterprise` class for card containers.** Never manually compose the card's background, border, radius, and shadow — use the utility.

2. **Always use `table-enterprise` class for operational tables.** This enforces `font-size-sm` and `tabular-nums` globally on table data.

3. **Status always uses `badge-{variant}` — never custom colors.** If a new status type is needed, add a new variant to `StatusBadge` and a new token to `globals.css`. Never hardcode a color for a status state.

4. **Sidebar items always use the `sidebar-*` token classes.** The sidebar is always dark — never apply light-mode colors to sidebar elements.

5. **Font display (Satoshi) for page titles and KPI values only.** Apply `text-display` only on `PageHeader` `h1` elements and KPI `value` text. All other text uses Inter (`font-sans`).

6. **All other text: Inter (`font-sans`).** Including nav labels, table data, badge text, form labels, card titles, descriptions, and buttons.

7. **Focus rings always use `--color-ring`.** This is set globally in `globals.css` via `:focus-visible`. Never override focus ring color per-component.

8. **Loading states must use `LoadingSkeleton` or `LoadingSpinner`.** Never use opacity-flicker patterns or custom shimmer CSS per component.

9. **Empty states must use `EmptyState`.** Never render a raw "No data" string in a table or list.

10. **All form validation errors use `--color-destructive`.** All success feedback uses `--color-success`. No custom validation color schemes.
