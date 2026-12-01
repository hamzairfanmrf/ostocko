# DESIGN.md — pharma-platform Design System

> Enterprise pharmaceutical procurement platform UI
> Version: 1.0 | Initialized: 2026-05-26
> Framework: Next.js 16 + Tailwind v4 | Fonts: Inter + Satoshi

---

## Design Philosophy

- **Enterprise-grade, operational, trustworthy, data-rich but calm.** The platform is used by procurement managers, pharmacy directors, and supplier sales teams under time pressure. Visual noise reduces trust and increases errors.
- **Workflow-first: every screen enables action.** Compare suppliers, submit an order, optimize a basket — the UI must always expose the next logical action without hunting.
- **Dense but structured: large data remains readable and scannable.** Tables with 20+ rows, KPI dashboards with 8+ metrics, multi-supplier comparisons — density is a feature, not a flaw. Achieve it through consistent spacing, tabular-nums, and muted secondary data.
- **NOT a generic admin template or startup dashboard.** No gradient hero sections, no illustration-heavy empty states, no pastel marketing colors. Every design decision must justify itself in operational terms.

### Hue Selection Rationale

| Hue | Value | Role | Rationale |
|-----|-------|------|-----------|
| Primary | H=152 (Emerald green) | Brand, CTAs, success, active states | Green signals safety and compliance — core to pharma. Emerald is professional, not playful. |
| Secondary | H=198 (Cyan/Teal) | Info, secondary accent, charts | Cool, analytical — appropriate for data and AI insight surfaces. |
| Neutral | H=228 (Cool slate) | All backgrounds, borders, text | Slightly blue-tinted slate reads as modern and precise rather than warm or casual. |

---

## Color Palette

All values use the `oklch(L C H)` color space. L = lightness (0–1), C = chroma (0–0.4), H = hue angle (0–360).

### Surface Tokens

| Token | Light Mode | Dark Mode | Usage |
|-------|-----------|-----------|-------|
| `--color-background` | `oklch(0.98 0.005 228)` | `oklch(0.10 0.008 228)` | Page/app background |
| `--color-foreground` | `oklch(0.09 0.010 228)` | `oklch(0.95 0.005 228)` | Primary body text |
| `--color-card` | `oklch(1 0 0)` | `oklch(0.13 0.008 228)` | Card, panel, modal backgrounds |
| `--color-card-foreground` | `oklch(0.09 0.010 228)` | `oklch(0.95 0.005 228)` | Text on cards |
| `--color-popover` | `oklch(1 0 0)` | `oklch(0.13 0.008 228)` | Dropdown, tooltip, popover background |
| `--color-popover-foreground` | `oklch(0.09 0.010 228)` | `oklch(0.95 0.005 228)` | Text in popovers |

### Sidebar Tokens (Always Dark — Invariant Across Themes)

| Token | Light Mode | Dark Mode | Usage |
|-------|-----------|-----------|-------|
| `--color-sidebar` | `oklch(0.08 0.010 228)` | `oklch(0.07 0.008 228)` | Sidebar background |
| `--color-sidebar-foreground` | `oklch(0.80 0.008 228)` | `oklch(0.75 0.008 228)` | Default nav label text |
| `--color-sidebar-border` | `oklch(0.15 0.010 228)` | `oklch(0.14 0.010 228)` | Sidebar dividers and borders |
| `--color-sidebar-active-bg` | `oklch(0.14 0.012 152)` | `oklch(0.16 0.015 152)` | Active nav item background (emerald tinted) |
| `--color-sidebar-active-text` | `oklch(0.75 0.14 152)` | `oklch(0.72 0.15 152)` | Active nav item label and icon |
| `--color-sidebar-hover-bg` | `oklch(0.12 0.008 228)` | `oklch(0.12 0.008 228)` | Nav item hover background |
| `--color-sidebar-muted` | `oklch(0.45 0.008 228)` | `oklch(0.45 0.008 228)` | Section headers, secondary labels |

### Primary — Emerald (H=152)

| Token | Light Mode | Dark Mode | Usage |
|-------|-----------|-----------|-------|
| `--color-primary` | `oklch(0.65 0.18 152)` | `oklch(0.70 0.17 152)` | Primary buttons, key links, active indicators |
| `--color-primary-foreground` | `oklch(0.98 0.005 152)` | `oklch(0.09 0.010 152)` | Text on primary-colored backgrounds |
| `--color-primary-hover` | `oklch(0.58 0.19 152)` | `oklch(0.75 0.16 152)` | Primary button hover state |
| `--color-primary-subtle` | `oklch(0.95 0.025 152)` | `oklch(0.16 0.025 152)` | Tinted backgrounds, selection highlight |

### Secondary — Cyan (H=198)

| Token | Light Mode | Dark Mode | Usage |
|-------|-----------|-----------|-------|
| `--color-secondary` | `oklch(0.94 0.012 152)` | `oklch(0.20 0.015 152)` | Secondary button background |
| `--color-secondary-foreground` | `oklch(0.25 0.015 152)` | `oklch(0.85 0.010 152)` | Secondary button text |
| `--color-secondary-accent` | `oklch(0.65 0.14 198)` | `oklch(0.68 0.13 198)` | Cyan accent — AI features, info highlights |
| `--color-secondary-accent-subtle` | `oklch(0.94 0.020 198)` | `oklch(0.18 0.020 198)` | Subtle cyan tint backgrounds |

### Muted & Accent

| Token | Light Mode | Dark Mode | Usage |
|-------|-----------|-----------|-------|
| `--color-muted` | `oklch(0.94 0.008 228)` | `oklch(0.20 0.008 228)` | Disabled backgrounds, skeleton base, tab backgrounds |
| `--color-muted-foreground` | `oklch(0.52 0.012 228)` | `oklch(0.60 0.010 228)` | Placeholder text, secondary metadata, timestamps |
| `--color-accent` | `oklch(0.94 0.015 152)` | `oklch(0.20 0.015 152)` | Hover tints on icon buttons |
| `--color-accent-foreground` | `oklch(0.30 0.015 152)` | `oklch(0.85 0.010 152)` | Text on accent backgrounds |

### Structural

| Token | Light Mode | Dark Mode | Usage |
|-------|-----------|-----------|-------|
| `--color-border` | `oklch(0.88 0.008 228)` | `oklch(0.25 0.010 228)` | Default borders — cards, inputs, table dividers |
| `--color-border-strong` | `oklch(0.78 0.010 228)` | `oklch(0.35 0.012 228)` | Emphasized borders, active input borders |
| `--color-input` | `oklch(0.88 0.008 228)` | `oklch(0.25 0.010 228)` | Input field border color (default/idle) |
| `--color-ring` | `oklch(0.65 0.18 152)` | `oklch(0.70 0.17 152)` | Focus ring on interactive elements |

### Status Colors

| Token | Light Mode | Dark Mode | Usage |
|-------|-----------|-----------|-------|
| `--color-destructive` | `oklch(0.57 0.22 22)` | `oklch(0.65 0.20 22)` | Error states, delete actions, critical alerts |
| `--color-destructive-foreground` | `oklch(0.98 0.005 22)` | `oklch(0.10 0.008 22)` | Text on destructive backgrounds |
| `--color-destructive-subtle` | `oklch(0.96 0.020 22)` | `oklch(0.18 0.025 22)` | Error badge background, inline error tint |
| `--color-success` | `oklch(0.65 0.18 152)` | `oklch(0.70 0.17 152)` | Success states, approved, fulfilled (shares primary hue) |
| `--color-success-foreground` | `oklch(0.98 0.005 152)` | `oklch(0.10 0.008 152)` | Text on success backgrounds |
| `--color-success-subtle` | `oklch(0.95 0.025 152)` | `oklch(0.16 0.025 152)` | Success badge background, best-offer row highlight |
| `--color-warning` | `oklch(0.74 0.18 78)` | `oklch(0.80 0.16 78)` | Warnings, deadlines near, pending approval |
| `--color-warning-foreground` | `oklch(0.20 0.015 78)` | `oklch(0.15 0.010 78)` | Text on warning backgrounds |
| `--color-warning-subtle` | `oklch(0.96 0.030 78)` | `oklch(0.18 0.030 78)` | Warning badge background |
| `--color-info` | `oklch(0.65 0.14 198)` | `oklch(0.68 0.13 198)` | Informational — AI insights, system notices |
| `--color-info-foreground` | `oklch(0.98 0.005 198)` | `oklch(0.10 0.008 198)` | Text on info backgrounds |
| `--color-info-subtle` | `oklch(0.94 0.025 198)` | `oklch(0.18 0.025 198)` | Info badge background, insight card tint |

### Data Visualization (Chart Palette)

| Token | Value | Color | Recommended Use |
|-------|-------|-------|-----------------|
| `--color-chart-1` | `oklch(0.65 0.18 152)` | Emerald | Primary metric (spend, savings) |
| `--color-chart-2` | `oklch(0.65 0.14 198)` | Cyan | Secondary metric (orders, volume) |
| `--color-chart-3` | `oklch(0.60 0.16 228)` | Slate blue | Tertiary metric (suppliers, categories) |
| `--color-chart-4` | `oklch(0.74 0.18 78)` | Amber | Warnings, exceptions (expiry alerts) |
| `--color-chart-5` | `oklch(0.57 0.22 22)` | Red | Negative metrics (rejections, losses) |

Chart colors are perceptually balanced in oklch — equal lightness ensures all colors read with equal visual weight on both chart backgrounds and white card surfaces.

---

## Typography

### Font Stacks

| Token | Value | Usage |
|-------|-------|-------|
| `--font-sans` | `'Inter', ui-sans-serif, system-ui, sans-serif` | All body text, labels, table data, inputs |
| `--font-display` | `'Satoshi', 'Inter', ui-sans-serif, system-ui, sans-serif` | Page titles, KPI values, section headings only |
| `--font-mono` | `ui-monospace, 'Cascadia Code', monospace` | Drug codes, batch numbers, API responses |

Inter is loaded via Google Fonts (weights 300, 400, 500, 600, 700). Satoshi must be self-hosted or loaded via Fontshare — add to `src/app/layout.tsx`.

### Font Sizes

| Token | rem | px | Usage |
|-------|-----|----|-|
| `--font-size-xs` | `0.75rem` | 12px | Labels, legal footnotes, table micro-text |
| `--font-size-sm` | `0.875rem` | 14px | Table cells, badge text, form helper text, nav labels |
| `--font-size-base` | `1rem` | 16px | Default body text, form inputs |
| `--font-size-lg` | `1.125rem` | 18px | Card titles, subheadings |
| `--font-size-xl` | `1.25rem` | 20px | Section headings, modal titles |
| `--font-size-2xl` | `1.5rem` | 24px | Page titles (text-display) |
| `--font-size-3xl` | `1.875rem` | 30px | KPI values on main dashboard |
| `--font-size-4xl` | `2.25rem` | 36px | Hero KPI values (savings, total spend) |

### Font Weights

| Token | Value | Usage |
|-------|-------|-------|
| `--font-weight-normal` | 400 | Body text, table data |
| `--font-weight-medium` | 500 | Nav labels, form labels, table column headers |
| `--font-weight-semibold` | 600 | Card titles, page headings, KPI values |
| `--font-weight-bold` | 700 | Critical alerts, primary CTA labels |

### Line Heights

| Token | Value | Usage |
|-------|-------|-------|
| `--line-height-tight` | 1.25 | Large display text, KPI numbers |
| `--line-height-snug` | 1.375 | Headings, card titles |
| `--line-height-normal` | 1.5 | Body text, form inputs (default) |
| `--line-height-relaxed` | 1.625 | Long descriptions, help text |

### Letter Spacing

| Token | Value | Usage |
|-------|-------|-------|
| `--letter-spacing-tight` | -0.025em | Display headings (Satoshi), large KPIs |
| `--letter-spacing-normal` | 0em | All body text (default) |
| `--letter-spacing-wide` | 0.025em | Uppercase micro-labels, status badges |

---

## Spacing Scale

Standard density — 4px base unit. All values are multiples of 4px.

| Token | rem | px | Use Case |
|-------|-----|-----|---------|
| `--spacing-px` | — | 1px | Hairline borders, pixel-precise adjustments |
| `--spacing-0` | 0 | 0px | Resets |
| `--spacing-1` | 0.25rem | 4px | Icon padding, tight inline gaps |
| `--spacing-2` | 0.5rem | 8px | Badge padding, small icon gaps |
| `--spacing-3` | 0.75rem | 12px | Compact button padding (y-axis), table cell padding |
| `--spacing-4` | 1rem | 16px | Default button padding, form field padding, card inner gap |
| `--spacing-5` | 1.25rem | 20px | Form row gaps, list item spacing |
| `--spacing-6` | 1.5rem | 24px | Card padding (horizontal), section gaps in panels |
| `--spacing-8` | 2rem | 32px | Card padding (default), between-section vertical gaps |
| `--spacing-10` | 2.5rem | 40px | Page section top padding |
| `--spacing-12` | 3rem | 48px | Page header bottom margin, modal padding |
| `--spacing-16` | 4rem | 64px | Between major page sections |
| `--spacing-20` | 5rem | 80px | Hero spacing, auth page vertical centering |
| `--spacing-24` | 6rem | 96px | Top-of-page padding for non-shell pages |
| `--spacing-32` | 8rem | 128px | Max-width constraint inner padding |

---

## Border Radius

Radius style: **Rounded** — consistent, modern, non-bubbly.

| Token | Value | Used For |
|-------|-------|----------|
| `--radius-none` | 0 | Sharp-corner overrides (e.g. table inner cells, dividers) |
| `--radius-sm` | 0.25rem (4px) | Inline code chips, compact micro-elements |
| `--radius-md` | 0.375rem (6px) | Small dropdowns, tooltip containers |
| `--radius-lg` | 0.5rem (8px) | Tag-style badges, secondary buttons |
| `--radius-xl` | 0.75rem (12px) | Default — same as radius-btn and radius-input |
| `--radius-2xl` | 1rem (16px) | Same as radius-card |
| `--radius-card` | 1rem (16px) | All card-enterprise containers, modals, panels |
| `--radius-input` | 0.75rem (12px) | Text inputs, selects, textareas |
| `--radius-btn` | 0.75rem (12px) | All button variants |
| `--radius-full` | 9999px | Avatar circles, pill badges, scrollbar thumbs |

---

## Shadow Scale

| Token | Value | Use Case |
|-------|-------|----------|
| `--shadow-xs` | `0 1px 2px 0 oklch(0.09 0.01 228 / 0.05)` | Subtle elevation — focused inputs, small dropdowns |
| `--shadow-sm` | `0 1px 3px 0 … / 0.10, 0 1px 2px -1px … / 0.10` | Default card elevation (shadow-card preferred for cards) |
| `--shadow-md` | `0 4px 6px -1px … / 0.10, 0 2px 4px -2px … / 0.10` | Dropdowns, select menus, popovers |
| `--shadow-lg` | `0 10px 15px -3px … / 0.08, 0 4px 6px -4px … / 0.08` | Modals, dialogs, command palettes |
| `--shadow-xl` | `0 20px 25px -5px … / 0.08, 0 8px 10px -6px … / 0.08` | Full-screen overlays, sheet panels |
| `--shadow-card` | `0 1px 3px 0 … / 0.08, 0 1px 2px -1px … / 0.06` | Standard card elevation — softer than shadow-sm |

Shadows use the neutral foreground color (hue 228) in oklch with alpha. This produces cooler, more neutral shadows than traditional black-based shadows.

---

## Motion

### Duration Tokens

| Token | Value | Use Case |
|-------|-------|----------|
| `--duration-instant` | 0ms | No animation — reduced-motion fallback |
| `--duration-fast` | 100ms | Hover state transitions, focus ring appearance |
| `--duration-normal` | 200ms | Most transitions — button states, badge color changes, skeleton shimmer |
| `--duration-slow` | 300ms | Panel open/close, accordion expand, modal enter |
| `--duration-slower` | 500ms | Page transitions, complex layout shifts |

### Easing Tokens

| Token | Value | Use Case |
|-------|-------|----------|
| `--ease-linear` | `linear` | Spinners, progress bars, loaders |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | Elements leaving the screen (exit transitions) |
| `--ease-out` | `cubic-bezier(0, 0, 0.2, 1)` | Elements entering the screen (enter transitions) — most common |
| `--ease-in-out` | `cubic-bezier(0.4, 0, 0.2, 1)` | Elements that remain on screen but move (sidebar expand, row reorder) |

Always pair: enter = ease-out + duration-slow, hover = ease-out + duration-fast, exit = ease-in + duration-normal.

---

## Sidebar System

The sidebar is **always dark** regardless of the app theme. This provides permanent visual anchoring and separates navigation chrome from content chrome. It does not inherit `.dark` — it applies `--color-sidebar` directly.

### Specification

| Property | Value | Token |
|----------|-------|-------|
| Background | `oklch(0.08 0.010 228)` | `--color-sidebar` |
| Text (default) | `oklch(0.80 0.008 228)` | `--color-sidebar-foreground` |
| Border (right edge) | `oklch(0.15 0.010 228)` | `--color-sidebar-border` |
| Active item background | `oklch(0.14 0.012 152)` — emerald-tinted | `--color-sidebar-active-bg` |
| Active item text/icon | `oklch(0.75 0.14 152)` — emerald | `--color-sidebar-active-text` |
| Hover item background | `oklch(0.12 0.008 228)` | `--color-sidebar-hover-bg` |
| Section labels / muted | `oklch(0.45 0.008 228)` | `--color-sidebar-muted` |
| Icon size | 20px | — |
| Icon style | Lucide outline | — |
| Label size | `--font-size-sm` (14px) | — |
| Label weight | `--font-weight-medium` (500) | — |
| Item height | 40px (`--spacing-10`) | — |
| Item padding | `--spacing-3` vertical, `--spacing-4` horizontal | — |
| Item border-radius | `--radius-lg` (8px) | — |
| Sidebar width (expanded) | 240px | — |
| Sidebar width (collapsed) | 64px (icon-only mode) | — |

### Nav Item States

- **Default**: `--color-sidebar-foreground` text, transparent background
- **Hover**: `--color-sidebar-hover-bg` background, `--color-sidebar-foreground` text, `--duration-fast` transition
- **Active**: `--color-sidebar-active-bg` background, `--color-sidebar-active-text` text and icon
- **Disabled**: `--color-sidebar-muted` text, no hover response, `cursor-not-allowed`

---

## Status Colors

| Semantic State | Foreground Token | Subtle BG Token | Badge Class | Example Use |
|---------------|-----------------|-----------------|-------------|-------------|
| Success / Approved / Fulfilled | `--color-success` | `--color-success-subtle` | `badge-success` | RFQ approved, delivery confirmed, stock available |
| Warning / Pending / Near-deadline | `--color-warning-foreground` | `--color-warning-subtle` | `badge-warning` | Expiry in 30 days, payment pending, order at risk |
| Error / Rejected / Critical | `--color-destructive` | `--color-destructive-subtle` | `badge-destructive` | Stockout, RFQ rejected, payment failed |
| Info / AI / In-progress | `--color-info` | `--color-info-subtle` | `badge-info` | AI recommendation, order processing, new notification |
| Neutral / Draft / Inactive | `--color-muted-foreground` | `--color-muted` | `badge-muted` | Draft RFQ, archived supplier, historical data |

Note: Success uses the same hue as Primary (H=152, Emerald). This is intentional — positive outcomes reinforce the brand color. Do not introduce a separate green for success.

---

## Data Visualization

### Chart Color Order

Always apply chart colors in numerical order (chart-1, chart-2, …) for consistent meaning across different chart instances.

| Token | OKLCH | Approximate sRGB | Recommended Semantic |
|-------|-------|-----------------|---------------------|
| `--color-chart-1` | `oklch(0.65 0.18 152)` | ~#16A34A (emerald) | Primary KPI — spend savings, fulfillment rate |
| `--color-chart-2` | `oklch(0.65 0.14 198)` | ~#0891B2 (cyan) | Volume metrics — order count, item count |
| `--color-chart-3` | `oklch(0.60 0.16 228)` | ~#2563EB (slate-blue) | Categorical — supplier count, category breakdown |
| `--color-chart-4` | `oklch(0.74 0.18 78)` | ~#D97706 (amber) | Exceptions — expiry alerts, near-deadline items |
| `--color-chart-5` | `oklch(0.57 0.22 22)` | ~#DC2626 (red) | Negatives — rejections, overdue, stockout |

### Usage Rules

- Never use chart colors for status badges — use the dedicated status tokens instead.
- For single-metric charts (a bar chart of monthly spend), use only `chart-1`.
- For comparison charts (pharmacy A vs. supplier B), use `chart-1` and `chart-2`.
- For stacked charts (order status breakdown), assign colors to categories consistently — approved=chart-1, pending=chart-4, rejected=chart-5.
- Axes, gridlines, and tick labels use `--color-muted-foreground`.
- Chart backgrounds inherit `--color-card` when inside a card.
