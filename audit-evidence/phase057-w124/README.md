# PHASE-057 W-124 (T-09) — THE DASHBOARDS — evidence envelope

Delivered 2026-12-08 (the standing order honored — this step pushed at
its own commit).

## The delivery — the self-service dashboards' full vertical (acceptance #5)

- **The store** (`analytics.store.ts` §W-124): the dashboard_layouts CRUD —
  the user-axis + role-axis reads, the idempotent upserts with the version
  bump (ONE layout per axis — the per-tenant uniques), the deletes.
- **The service** (`application/dashboard-service.ts`):
  - THE CLOSED-CATALOG LAW (the W-116 assembly law carried): every
    widget's ref validates at the SAVE seam — a report widget's reportId
    must resolve on report_definitions; a KPI tile's kpiId must resolve on
    kpi_definitions (the deleted-definition class fails typed
    `analytics/unknown-dashboard-widget`);
  - THE RESOLUTION ORDER (the 0176 §4 law): the user's own layout, else
    the role template's, else the EMPTY grid — the axis names the source
    at every step, never a silent fallback;
  - THE HONEST TILE LAW (acceptance #4's face): the tile reads the LATEST
    MATERIALIZED snapshot + the ascending trend (the sweep's own records
    — never a live recomputation); no snapshot renders the honest EMPTY;
  - THE WIDGET RUN (the DATA-SLOT law): the report widget rides the SAME
    `BuilderService.runDefinition` the builder board rides (the run
    ledger row `builder:{id}` + the whitelisted executor) — the dashboard
    never re-implements execution;
  - the palette catalog read (the dashboards' OWN viewer-tier read).
- **The controller** (`presentation/dashboard.controller.ts`): NINE
  session-plane routes on the 0179-seeded `analytics.dashboards` key —
  the catalog, the resolved layout, the user-layout save/clear, the
  role-template read/author/clear, the tile read, the widget run. Every
  route feature-gated on `analytics.self_service`. ROUTE_PERMISSIONS
  1,456 → 1,465.
- **The module wiring**: DashboardService on (BuilderService, KpiService) —
  the same executors, never a parallel path.
- **The page** `apps/web/app/[locale]/analytics/dashboards/page.tsx`: the
  session-gated server page (the 401 redirect + the 403 ErrorState + the
  retry — the payment-links-board conventions verbatim).
- **The board** `apps/web/components/analytics-dashboards-board.tsx`: the
  palette (the closed catalog — the AR-first names) + the twelve-column
  drag-and-drop grid (the HTML5 drag reorder re-flows the (x, y) slots
  first-fit; the width stepper cycles 3/6/12) + THE KPI TILES (the
  current value mono dir=ltr + the target + the trend spark — an inline
  SVG polyline over the OK snapshots' values; display GEOMETRY only, the
  value text always verbatim) + THE REPORT WIDGETS (the same run envelope
  rendered through DataTable + the wire alias law `cellKey`) + the
  persistence acts (save the own / clear — the resolution falls back to
  the role template / publish as the role template).
- **The api-types** (`apps/web/lib/api-types.ts`): the dashboards' wire
  envelopes (DashboardCatalogView + DashboardWidgetView +
  DashboardLayoutView + DashboardLayoutRowView + KpiSnapshotView +
  KpiTileView + DashboardWidgetRunView).
- **The i18n** (`apps/web/i18n/dictionaries.ts`): the
  `analyticsDashboards*` block — 41 keys × AR/EN, parity by both counts
  (8,727 = 8,727 at the standing check).
- **The FALLBACK_CRUMBS entry** (`analytics/dashboards` — the reports
  group; the W-127 NAV wave carries the sidebar registration).
- **The DB spec** (`src/__db__/analytics/dashboards.db.spec.ts` — the
  acceptance #5 demo-of-record, FIVE specs): (a) THE RESOLUTION ORDER —
  the role template applies to the user without an own layout; the own
  shadows it; clearing falls back · (b) THE CLOSED-CATALOG LAW — unknown
  report/kpi refs + the bad role-key shape fail typed · (c) THE
  PERSISTENCE — the idempotent replace + the version bump · (d) THE
  HONEST TILE — the latest snapshot + the ascending trend; no snapshot
  renders EMPTY (never a fabricated zero) · (e) THE WIDGET RUN — the run
  ledger row `builder:{id}` + the verbatim result.
- **The component tests**
  (`apps/web/components/__tests__/analytics-dashboards-board.test.tsx`,
  FIVE specs — the payment-links-board pattern): THE RESOLVED LAYOUT
  renders VERBATIM (the widgets + the axis source) · THE SAVE ACT posts
  the exact widgets body (the structured shape only) · THE KPI TILE
  renders the honest EMPTY · THE DRAG REORDER re-flows the slots the save
  posts · THE AR PARITY (+ the publish act posts the role key).

## The gates at the wave head

| Check | Result | Log |
|---|---|---|
| the analytics DB specs (builder + kpi + schedules + alerts + the dashboards demo-of-record) | 5 files · 28/28 GREEN | `gates-w124.log` |
| the identity-flows suite (the route × role checklist over the NINE new routes) | 21/21 GREEN | `gates-w124.log` |
| the api unit battery | 106 files · 1,341/1,341 GREEN | `gates-w124.log` |
| typecheck + lint @erp/api (forced) | GREEN + GREEN | `gates-w124.log` |
| the dashboards board's component tests | 5/5 GREEN | `gates-w124.log` |
| the full web suite | 81 files · 449/449 GREEN | `gates-w124.log` |
| typecheck + lint @erp/web (forced) | GREEN + GREEN | `gates-w124.log` |
| the standing i18n parity check | ar=8,727 = en=8,727 | `gates-w124.log` |
| the standing permissions-drift check | matrix 416 = seed 416 | `gates-w124.log` |

## The environmental catch (the W-115 §0a class, disclosed — never silent)

The fresh container lacked the Playwright chromium binary —
`zatca-qr-decode.spec.ts` RED on the first api battery run (browser
launch failure). `npx playwright install chromium` installed it; the
FULL battery re-run 106 files · 1,341/1,341 GREEN. NOT a product-code
defect.

## The scope's honest edges (disclosed, never silent)

- The drag-and-drop reorders the widgets and re-flows the (x, y) slots
  first-fit; the free-form precise placement (a drop on an exact cell)
  rides a later wave if the owner asks.
- The report widget renders the run's flat table (the same wire envelope)
  — the pivot/drill interactions stay the builder board's own face
  (W-123); the dashboards' pivot widgets ride a later wave.
- The role-template authoring ships the API + the publish act (a role key
  input on the board); a dedicated admin surface rides the remaining
  waves if the owner asks.

NEXT (W-125, T-10): THE COMPARISON SURFACE — side-by-side (cross-period,
cross-company without consolidation), variance highlighting, snapshot
annotations (PP-23, PP-24, PP-25, R-14).

NOT production approval — تسليم لا قبول.
