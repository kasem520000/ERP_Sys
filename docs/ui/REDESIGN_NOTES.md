# UI Redesign Notes — before/after ledger

**Branch:** `feat/professional-ui-redesign` · **Delivered:** 2026-12-23 ·
**Scope:** professional visual upgrade of the design system + public surfaces,
zero functional/accounting behavior changes.

## Before / after

| # | ID | Area | Before | After |
|---|----|------|--------|-------|
| 1 | RD-01 | Design tokens | No accent ramp, no chart palette, radii capped at 8px | §1b deep-sky accent ramp (50–950), §4b chart palette (+dark variants), radius xl 12 / 2xl 16, primary-hover token (both modes darker) |
| 2 | RD-02 | Token governance | Pattern-level spellings (bg-surface, text-muted-foreground, text-success…) resolved to NOTHING (unmapped) | All spellings resolve in theme.css to the same tokens; bare border/divide-y defaults to the subtle border |
| 3 | RD-03 | Button | 4 variants, 2 sizes, flat, no shadow, dark-mode hover turned LIGHT teal (white text unreadable) | 5 variants (+link), 3 sizes (+lg 48px marketing/auth), e1 elevation, pressed scale 0.98, block opt-in, hover fixed in both modes |
| 4 | RD-04 | Badge | rounded-sm, no dot, no md size | full pills, 6px status dot, md size, DocumentStatusBadge dot mode |
| 5 | RD-05 | Cards | no Card primitive (ad-hoc per screen) | Card/CardHeader/CardContent/CardFooter — 1px subtle + e2 + radius xl; interactive hover e2→e3 (real actions only) |
| 6 | RD-06 | KPI tiles | none (no analytics surface existed) | KpiStatCard: mono tabular value, delta glyph + §4 sign law, caption, sparkline slot, icon chip |
| 7 | RD-07 | Charts | NO chart library in the project | Recharts 3.11.3 + 6 components (trend/comparison/donut/sparkline/cashflow/progress), fixed palette ordering, RTL axis reversal, custom e4 tooltip, dark-aware via CSS custom properties |
| 8 | RD-08 | App shell | sidebar 240px flat, hover=teal (teal noise), header unbranded | sidebar 256/72, active = 2px brand edge + 10% tint + 600 (hover neutral), header 56px + e1 + logomark, main capped 1440px |
| 9 | RD-09 | Data table | container flat, header borderless | container radius xl + e1, header strong bottom border + 600 labels, row hover teal 4% |
| 10 | RD-10 | Accounting patterns | unmapped classes → flat/wireframe look | card contract everywhere: ApprovalsQueue (count header + hover rows), JournalEntryGrid (sticky sunken header), MoneySummaryBar (e2 lift + pills), ShiftPanel, TimelinePanel, PeriodGrid |
| 11 | RD-11 | Landing page | 100% text hero, no product visual | hero 7/5 with pure-CSS/SVG product mockup (e4), diagonal teal wash + grid lattice, LIVE trust bar, elevated feature cards, featured plan (brand border + e3 + badge), sticky blurred header, 3-column footer |
| 12 | RD-12 | Login/Register | isolated cold card in a void | split-screen: form card 55% + deep-teal identity panel 45% (star lattice, pillars); field icons; password reveal; lg full-width submits |
| 13 | RD-13 | Empty/Error states | bare icon + text | 64px sunken/danger-tint icon circles, human copy, secondary action slot |
| 14 | RD-14 | Fields | focus = border swap only | + 2px brand halo at 20% (error halo red at 15%), interactive suffix slot (password reveal) |
| 15 | RD-15 | Icon registry | 124 icons | +trending-down, +arrow-up-right, +arrow-down-right (registry-reviewed, non-directional) |

## Gates (all green at delivery)

- `pnpm --filter @erp/ui typecheck/lint/test` — 48/48
- `pnpm --filter @erp/web typecheck/lint/test` — 1,186/1,186
- `pnpm check:token-contrast` — all AA (light + dark)
- `pnpm check:mobile-tokens` — 151/151 + derivations 52/52
- `pnpm check:ui-catalog` — 50 exports ↔ 73 rows
- `pnpm --filter @erp/ui build:storybook` — clean (vite 9.2s)

## Deliberate deviations

- `lg` button size is 48px (h-12 utility) not a raw 48 literal — the lint ban on
  px literals is absolute; h-12 is the spacing-scale spelling of 48px.
- The landing mockup carries illustrative numbers (JE-2026-0042 · 1,284,500) —
  the mockup is aria-hidden decoration; the trust bar numbers are LIVE only.
- KpiStatCard is spelled `KpiStatCard` (not the catalog's older `KPIStatCard`
  future-row spelling); it ships with its own catalog row.
