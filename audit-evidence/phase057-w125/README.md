# PHASE-057 W-125 (T-10) — THE COMPARISON SURFACE — evidence envelope

Delivered 2026-12-08 (the standing order honored — this step pushed at
its own commit).

## The delivery — the side-by-side comparison surface (acceptance #8's
demo-of-record: "side-by-side comparison with variance highlighting and
snapshot annotations works across periods and across companies without
touching the consolidation path")

- **The service** (`application/comparison-service.ts` — NEW):
  - THE RE-RUN LAW (the DATA-SLOT law): BOTH sides run through the SAME
    `BuilderService.runDefinition` the builder board rides — each side
    writes its OWN run ledger row (report_key = `builder:{id}`), in the
    runs' own order (the baseline row first, the alternate after —
    sequentially on the ambient tenant transaction); the comparison
    NEVER re-implements execution, never a parallel path;
  - THE HONEST VARIANCE (PP-25): the sides' values render VERBATIM (the
    wire's numeric strings); the absolute + percentage variances are
    computed DECIMAL-SAFE through domain-core's `Decimal` (the ADR-0009
    law — NO binary floating point: 0.3 − 0.1 is EXACTLY 0.2), at the
    four-decimal wire scale (the kpi_snapshots numeric(20,4) convention);
    a value missing on a side, a non-numeric value, or a ZERO baseline
    renders the honest null — NEVER a fabricated zero, NEVER a
    divide-by-zero percentage;
  - THE CROSS-COMPANY ARM (R-14/PP-24 — the honest read): the compared
    axes are SAME-TENANT — two periods, or two companies/branches
    WITHIN the tenant (branches with legal-entity fields); cross-tenant
    comparison is NEVER offered (every run rides the session's own
    withTenant RLS floor); the consolidation path is untouched;
  - THE WHAT-IF (D-14): each side carries a NAMED parameter override
    set (the scenario's label rides the envelope verbatim);
  - THE ANNOTATIONS (PP-23): the notes pin to the comparison sides'
    rows — the 0176 `annotations` jsonb on the definition (typed
    {id, side, rowKey, note, createdAt, createdBy}), the pinning rides
    the STORE's own updateDefinition seam (the version bump + the
    tenant scoping), append/remove only (the foreign entries carried
    verbatim), the 200-entry cap (the 0176 register's own floor)
    refuses typed `analytics/annotation-limit`;
  - the raw-SQL ban at the comparison seam: an unknown filter id on a
    side fails typed `analytics/unknown-filter` (the W-116 law carried).
- **The controller** (`presentation/comparison.controller.ts` — NEW):
  FOUR session-plane routes on the 0179-seeded `analytics.report_builder`
  key (the comparison surface is the builder's own family) — the
  side-by-side run + the annotations list/pin/remove; every route
  feature-gated on `analytics.self_service`. ROUTE_PERMISSIONS
  1,465 → 1,469 (verified programmatically: TOTAL 1,469).
- **The module wiring**: ComparisonService on (BuilderService) — the
  SAME builder executor, never a parallel path.
- **The page** `apps/web/app/[locale]/analytics/compare/page.tsx` (NEW):
  the session-gated server page (the 401 redirect + the 403 ErrorState +
  the retry — the builder-board conventions verbatim); the tenancy
  branches read rides best-effort (a user without the tenancy key still
  compares periods — the honest fallback, the branch axis degrades to
  the honest hint).
- **The board** `apps/web/components/analytics-compare-board.tsx` (NEW):
  - THE SETUP: the saved-report picker + the comparison-axis selector
    (PERIOD | COMPANY) + the two sides' own inputs (the named labels —
    the what-if carrier — + the date windows or the branch selects); the
    raw-SQL ban at the UI: the sides emit ONLY structured filter picks;
  - THE VARIANCE TABLE: the rowKey mono dir=ltr + per measure the
    baseline/alternate values VERBATIM + the SERVER's decimal-safe abs
    + pct strings (the % suffix), the tint follows the SIGN (PP-25's
    highlighting — never a judgment about the measure's direction);
    the honest dash for a missing side — never a fabricated zero;
  - THE ANNOTATIONS: the annotate row action → the typed pin dialog
    (side + rowKey + note) + the pinned list with the remove act;
  - THE SIDES' OWN ROWS: two DataTables side by side (the same wire
    envelope, the d_/m_ alias law `cellKey`);
  - THE BENCHMARK PLACEHOLDER (D-14): the disabled PLACEHOLDER-marked
    input + the honest hint — no fabricated data, external feeds are a
    later owner decision;
  - THE COMPANY-MODE HINT: the same-tenant honesty disclosure renders
    (never cross-tenant, the consolidation path untouched).
- **The api-types** (`apps/web/lib/api-types.ts`): the comparison wire
  envelopes (ComparisonSideResultView + ComparisonVarianceCellView +
  ComparisonVarianceRowView + ComparisonRunView +
  ComparisonAnnotationView).
- **The i18n** (`apps/web/i18n/dictionaries.ts`): the `analyticsCompare*`
  block — 46 keys × AR/EN, parity by both counts (8,727 → 8,773 = 8,773
  at the standing check).
- **The FALLBACK_CRUMBS entry** (`analytics/compare` — the reports
  group; the W-127 NAV wave carries the sidebar registration).
- **The DB spec** (`src/__db__/analytics/comparison.db.spec.ts` — the
  acceptance #8 demo-of-record, FIVE specs): (a) THE SIDE-BY-SIDE
  RE-RUN across periods — both runs in the ledger in the runs' own
  order + the JOINED variance decimal-safe (HQ Jan 1,500 vs Feb 250 →
  abs −1250.0000, pct −83.3333); (b) THE HONEST NULLS — a row missing
  on a side renders null variance + the unknown filter fails typed at
  the seam; (c) THE CROSS-COMPANY ARM — HQ (1,750) vs Store 2 (300)
  compared adjacently, the sides' own rows verbatim, never
  cross-tenant; (d) THE ANNOTATIONS — pin → list verbatim → remove →
  not-found typed + the 200-cap refuses typed; (e) THE WHAT-IF — the
  named scenario's label rides the envelope verbatim.
- **The unit laws** (`src/modules/analytics/__tests__/comparison-variance.spec.ts`,
  SIX specs — the pure-math seam, the W-124 forecast precedent): the
  decimal-safe law (0.3 − 0.1 is EXACTLY 0.2), the sign law, the
  integer measures' wire scale, the zero-baseline pct null, the missing
  value nulls, the non-numeric nulls.
- **The component tests**
  (`apps/web/components/__tests__/analytics-compare-board.test.tsx`,
  FIVE specs — the payment-links-board pattern): THE VARIANCE TABLE
  renders VERBATIM (the sides' values + the server's variance strings +
  the honest dash) · THE RUN ACT posts the exact structured body (the
  period windows as structured picks + the what-if label — never SQL
  text) · THE COMPANY MODE posts the branch ids as the structured
  branch filter + renders the same-tenant hint · THE ANNOTATE ACT posts
  the exact typed body (side + rowKey + note — PP-23) and the pinned
  list renders verbatim · THE AR PARITY renders Arabic-first + THE
  BENCHMARK PLACEHOLDER.

## The fixtures' own growth (disclosed — never silent)

The analytics tenant's seeded book gained its FOURTH invoice (March,
net 300, on the NEW second branch `STORE2`) — the cross-company arm's
own book. The placement is honest to the standing specs: every shipped
month-scoped assertion stays verbatim (the Jan/Feb windows never touch
March); the ONE full-year count assertion in the builder spec moved
2 → 3 with the dated W-125 note at the assertion site (the intent — the
months with seeded data — unchanged, the month values below it stay
verbatim). The exported branch ids (`A_BRANCH_HQ` + `A_BRANCH_2`) ride
the fixtures for the arm's own specs.

## The gates at the wave head

| Check | Result | Log |
|---|---|---|
| the analytics DB specs (the standing five + the comparison demo-of-record) | 6 files · 33/33 GREEN | `gates-w125.log` |
| the identity-flows suite (the route × role checklist over the FOUR new routes) | 21/21 GREEN | `gates-w125.log` |
| the api unit battery | 107 files · 1,347/1,347 GREEN | `gates-w125.log` |
| typecheck + lint @erp/api (forced) | GREEN + GREEN | `gates-w125.log` |
| the comparison board's component tests | 5/5 GREEN | `gates-w125.log` |
| the full web suite | 82 files · 454/454 GREEN | `gates-w125.log` |
| typecheck + lint @erp/web (forced) | GREEN + GREEN | `gates-w125.log` |
| the standing i18n parity check | ar=8,773 = en=8,773 | `gates-w125.log` |
| the standing permissions-drift check | matrix 416 = seed 416 | `gates-w125.log` |
| ROUTE_PERMISSIONS (verified programmatically) | 1,465 → 1,469 | `gates-w125.log` |

## The scope's honest edges (disclosed, never silent)

- The cross-company arm compares SAME-TENANT branches (companies with
  legal-entity fields); cross-TENANT shares are the FUTURE owner
  decision the plan's D-13 records — never offered here.
- The variance tint follows the SIGN (PP-25) — it never judges whether
  a movement is favorable (a cost measure rising reads the same tint as
  a revenue measure rising); the direction-aware judgment stays with
  the KPI engine's own direction axis.
- The what-if scenarios are parameterized re-runs (D-14's own letter) —
  the named override set rides the structured filter shape; a full
  scenario-registry surface (saved named scenarios) rides a later wave
  if the owner asks.
- The benchmarking panel ships the PLACEHOLDER-marked input only (no
  fabricated data — the no-fabricated-rates law).

NEXT (W-126, T-11): THE EXPORT + SHARES — the artifact exports +
report_shares scoped tokens + the public resolve route + the 404 laws.

NOT production approval — تسليم لا قبول.
