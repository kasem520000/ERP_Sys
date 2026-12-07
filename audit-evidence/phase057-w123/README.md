# PHASE-057 W-123 (T-08) — THE PIVOT PACK — evidence envelope

Delivered 2026-12-07 (the standing order honored — this step pushed at
its own commit).

## The delivery — the rendering/interaction pack of the builder board

- **The pure helpers** `apps/web/lib/analytics.ts` (the pack's own laws,
  unit-proven in `lib/__tests__/analytics.test.ts`): `cellKey` (THE WIRE
  ALIAS LAW — the executor's rows are keyed by the assembler's `d_`/`m_`
  SQL aliases, never the bare registry id) · `hierarchyChild` (THE FREE
  DRILL-DOWN's map — the level+1 sibling of the same declared
  `hierarchyGroup`; a leaf maps to null, the drill affordance never
  renders on a leaf) · `pivotPlan` (the cross-tab planner — the row axis
  [the finest drilled child when a path exists, else the first pick], the
  column axis [the first pick that is neither the row axis nor a walked
  ancestor], the measure, the display-scope filters, and the honest
  `insufficient` flag the board's fallback reads) · `pivotMatrix` (the
  matrix — every cell VERBATIM from its own server row, the absent pair
  the `MISSING` marker [never a fabricated zero], `sourceRow` the
  drill-through's own context carrier).
- **The cross-tab renderer** `apps/web/components/analytics-pivot-table.tsx`
  (R-02): rows × columns × the measure cell — the numeric strings render
  as the wire carries them (the DATA-SLOT law: the server GROUPs BY every
  picked dimension, so each (row, column) pair maps to exactly one wire
  row; the layout transform recomputes NOTHING); the missing pair renders
  the em dash; the drill-path breadcrumb renders the walked ancestors
  verbatim with the drill-up affordance; the caption names the measure the
  cells carry.
- **THE FREE DRILL-DOWN (R-11/D-12)**: a row-header value whose dimension
  declares a hierarchy child is a drill button; the click re-runs the SAME
  structured query (POST `analytics/query`) with the finer dimension added
  after its parent (the parent stays — the re-run's rows carry the
  ancestor column for the pivot's display scoping, a DISPLAY filter over
  verbatim rows, never a recomputation). The walked path renders + the
  drill-up pops the finest level. THE RAW-SQL BAN HOLDS AT THE DRILL
  SEAM: the drill body is the structured picks and nothing else (proven
  by the board spec's own key-set assertion).
- **THE DRILL-THROUGH (PP-21)**: a row header whose dimension declares a
  `drillRoute` carries the source-documents arrow; a CELL — the figure
  itself — is the link to the owning module's screen
  (`/${locale}${route}?${param}=${value}`, the registry's own declaration;
  the column axis's param joins only on the SAME route, never a
  cross-screen merge).
- **The board integration**
  (`apps/web/components/analytics-builder-board.tsx`): the drill-path
  state + the drill-down/drill-up handlers (the re-run rides the same
  preview POST) + the pivot chart-type wiring (the insufficient shape
  falls back to the flat table with the honest
  `analyticsPivotNeedShape` hint) + the dataset-change reset.
- **The i18n** (`apps/web/i18n/dictionaries.ts`): the `analyticsPivot*`
  block — 6 keys × AR/EN, parity by both counts (8,686 = 8,686 at the
  standing check).
- **THE TWO DISCLOSED W-122 REPAIRS riding this wave** (never silent):
  1. The W-122 component test's wire mock diverged from the REAL wire —
     it mocked `columns[].id` as `d_month`/`m_net_total`, but the W-118
     controller's wire carries the BARE registry id in `columns[].id`
     with the rows keyed `d_month`/`m_net_total`. The board's flat-table
     accessor read `row[column.id]` — empty strings against the real wire.
     The repair: the `cellKey` wire-alias law + the mock restored to the
     real shape + the verbatim render re-proven against it (the W-122
     board file's five specs re-run GREEN at the repaired mock).
  2. The W-122 api-type `AnalyticsDatasetView.dimensions[].drillRoute` was
     typed `string | null`; the W-118 controller maps the registry's own
     `{ route, param }` verbatim. The repair: the structured type — the
     drill-through's landing contract.

## The component + lib tests

- `apps/web/components/__tests__/analytics-pivot-table.test.tsx` (FIVE
  specs — the payment-links-board pattern): THE CROSS-TAB renders the
  cells VERBATIM (a missing pair renders the em dash, never a fabricated
  zero) · THE FREE DRILL-DOWN affordance (the hierarchy row header is a
  drill button; the leaf renders none) · THE DRILL-THROUGH lands on the
  source documents (the figure itself is the link:
  `/en/sales/invoices?branch=Riyadh`) · THE DRILL-UP (the breadcrumb + the
  display scope + the act) · THE AR PARITY (Arabic-first).
- `apps/web/components/__tests__/analytics-builder-board.test.tsx` (the
  W-122 five specs re-proven at the REAL wire shape + TWO new): THE PIVOT
  CHART renders the cross-tab (the cells verbatim over the real wire) ·
  THE FREE DRILL-DOWN re-runs with the structured picks only (the finer
  dimension joins the picks; the body's key set is the structured shape
  and nothing else — the raw-SQL ban at the drill seam).
- `apps/web/lib/__tests__/analytics.test.ts` (FOUR specs — the pure
  laws): the wire alias law · the drill map · the planner's axes/scope/
  insufficient flag · the matrix's verbatim cells + MISSING + sourceRow.

## The gates at the wave head

| Check | Result | Log |
|---|---|---|
| the pivot pack's component + lib specs (standalone) | 3 files · 16/16 GREEN | `gates-w123.log` |
| the full web suite (i18n parity + every standing component test) | 80 files · 444/444 GREEN | `gates-w123.log` |
| typecheck + lint @erp/web (forced) | GREEN + GREEN | `gates-w123.log` |
| the standing i18n parity check | ar=8,686 = en=8,686 | `gates-w123.log` |

## The scope's own honest edges (disclosed, never silent)

- The drill-down walks the ROW axis's declared hierarchy (the time
  year→quarter→month→day ladder + the item category→item ladder); the
  COLUMN axis stays flat this wave — the column-axis drill rides the
  dashboards wave (W-124+) if the owner asks.
- The drill pins the clicked ancestor through the display scope over the
  parent-in-picks re-run (both the parent and the child group on the
  server; the scope only chooses which rows render — zero
  recomputation). A dedicated parent-value pin filter would need a
  registry-declared filter per hierarchy level — not declared, not
  fabricated (the no-fabrication law).
- `pivotMatrix` carries the first picked measure in the cells; the
  additional picked measures ride the flat table (the caption names the
  carried measure — never a silent drop).

NEXT (W-124, T-09): `/analytics/dashboards` — the drag-and-drop widget
grid, the per-user/role layouts, the KPI tiles.

NOT production approval — تسليم لا قبول.
