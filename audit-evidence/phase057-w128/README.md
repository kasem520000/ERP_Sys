# PHASE-057 W-128 (T-13) — THE REPORTS + THE DOCS — evidence envelope

Delivered 2026-12-08 (the standing order honored — this step pushed at
its own completion).

## The delivery — D-15's two code-level report contracts + D-23's canon
doc + the phase's docs canon set (the wave ledger's T-13 letter: the +2
contracts with ALL PIN SITES + REPORT_CATALOG 146 → 148 + DR-057-01/02 +
ANALYTICS_DATASETS.md + NAVIGATION_MODEL §1.16 + AUTHORIZATION_MATRIX
§3.33 + FEATURE_CATALOG + the standing docs):

- **THE +2 REPORT CONTRACTS** (registry **146 → 148 — ALL PIN SITES
  TOGETHER**, the W-111 pattern verbatim):
  `analytics.schedule-deliveries` — the F-7 closure's own evidence
  ledger over `report_schedules` × `report_runs.delivery` (one row per
  scheduled run with the schedule register's axes + the delivery
  record's own artifact axes + the per-recipient dispatch counts folded
  INSIDE the SQL from the delivery jsonb's own recipients array — the
  sweep's own records, zero parallel computation; the
  `delivery-status-vocabulary` block-on-fail ties the counts: queued +
  skipped + failed = the recipients total; **the audit-log law**: a
  schedule that never fired carries no row — no delivery evidence, no
  fabricated audit line) on `analytics.schedules` ·
  `analytics.kpi-snapshot-history` — the KPI trend export over
  `kpi_definitions` × `kpi_snapshots` (one row per materialized snapshot
  with the definition's own axes + the snapshot's own value/target/
  status/error — the tiles' own spark source read verbatim; the honest
  status ladder carried as the `snapshot-status-vocabulary`
  block-on-fail: a FAILED row carries its readable error detail, an OK
  row carries its value — NEVER a silent zero, the acceptance #4 law at
  the export face) on `analytics.kpi_engine` — both keys the 0179-seeded
  matrix rows (the §12 module-register reuse rule);
- **THE QUERIES SERVICE** — `registry/analytics/analytics-queries.ts`
  (the registry query-service convention, the 052/055/056 pattern
  verbatim: stateless, zero dependencies, read-only over the ambient
  tenant transaction; THE CLOCK LAW carried — no JavaScript clock, the
  delivery/computed stamps are the registers' own);
- **THE WIRING** — the registry +2 · the locator entry in `services.ts`
  · the `ReportCategory` union + `analytics` · the `DataSourceModule`
  union + `analytics` · the runtime CATEGORIES + SOURCE_MODULES +
  **MODULE_DATA_PHASE `analytics: 57`** + **THE WINDOW WIDENING 56 → 57
  declared, never silent** · the known-permission catalogs +2 (the boot
  list, the db fixtures, the two unit-spec copies);
- **THE PINS 146 → 148 ALL PIN SITES TOGETHER** (each with the dated
  note): report-pack-wiring · reporting-unit ×2 · consolidation-contracts
  ×2 · golden ×2 · industry-018 · industry-019 · depth-reports ·
  quality-reviews-hazards · trade-reports · cmms-reports · the payments
  proof-pack · the api-platform proof pack — **no partial anchoring**;
- **THE DB SPEC** — `__db__/analytics/reports.db.spec.ts` (6 arms, the
  trade-reports pattern): the registry's own two rows with their
  permission keys · the fire path's own delivery evidence rendered
  VERBATIM (the SC- row, the artifact axes, the per-recipient counts,
  the counts-tie assertion) · the status filter narrows · the KPI trend
  export's ascending snapshots with the frozen targets + the honest
  FAILED row's readable error · the §12 deny paths (one per contract,
  PermissionDeniedError) · the tenant-isolation floor (the foreign
  tenant's registers read ZERO rows — the RLS law);
- **THE DOCS CANON SET**:
  [REPORT_CATALOG](../../../docs/reporting/REPORT_CATALOG.md) — the
  dated header + the two §9 rows + the §13 PHASE-057 readiness row + the
  §17 reconciliation entry (148/148 — the pin-site listing + the
  ANALYTICS_DATASETS pointer for the builder-report plane);
  **DR-057-01** (no standalone OLAP server — the pivot engine over the
  governed datasets is the cube-equivalent, R-12's boundary) +
  **DR-057-02** (the BI export split: artifacts ship, live connector
  feeds stay with 055 per IN-23, R-13's boundary) — both decision
  records with options + consequences + the reconsider triggers;
  **ANALYTICS_DATASETS.md** (D-23 — the new canon doc: the registry law
  D-01 · the assembly law D-02 (the raw-SQL ban) · the DATA-SLOT law's
  BI extension · **the OA-06 budget table per dataset** (the eleven
  datasets with their maxEstimatedCost + statementTimeoutMs of record) ·
  **the review-time EXPLAIN evidence requirement** for every future
  dataset addition + the delivery honesty (the timezone + attachment +
  retry laws));
  **NAVIGATION_MODEL §1.16** — the analytics group's own section (the
  THIRTEENTH group at position 10 after reports, the five D-19 boards
  with their orders/routes/keys, NAV_ITEMS 151 → 156, the KPI-surface
  disclosed resolution, ⌘K + FALLBACK_CRUMBS) + the §1 table's group
  row + the §2 NavItem comment's group count (11 → 13);
  **AUTHORIZATION_MATRIX §3.33's routes-ledger note** (the W-117 record
  promised it): the `/api/v1/analytics/*` family HAS LANDED —
  ROUTE_PERMISSIONS 1,428 → **1,473** · SESSION_ROUTES 31 → **35** ·
  PUBLIC_ROUTES 18 → **19** (the W-126 public share-resolve), the web
  plane on the same keys, the W-128 contracts' §12 reuse;
  **FEATURE_CATALOG** — `reporting.scheduled_reports` closed-with-code
  at its owning phase (DR-035-01's own consequence note executed: the
  phase column `057 (DELIVERED — DR-035-01 closed-with-code)` + the
  permission key resolved to `analytics.schedules` — the 0179 grants +
  the W-120 engine are the consumer the enterprise grant awaited) + the
  dated header;
  **NEXT_ACTION** (both planes) — the handoff doc re-pointed at W-129 +
  the agent-ctx head entry (this wave's own record).

## The honest catches (disclosed, fixed in the same increment)

- **The DB-suite PATH catch** (environmental, disclosed): the suite's
  global-setup spawns `pnpm exec drizzle-kit migrate` — the fresh
  container's PATH lacked `~/.local/bin` (the pnpm shim), so the first
  embedded-PG boot failed with a bare spawn ENOENT; the standing §0a
  recall (export the shim's directory on PATH before every DB-suite
  invocation) executed — an environmental repair, never a product
  defect; recorded in the handoff doc's standing-recalls section;
- **The proof-pack pins' comment-less form**: the payments + api-platform
  proof packs pin the registry count without the dated comment chain —
  the scripted flip missed them (two NO MATCH results); caught by the
  first spec run's own failure listing, flipped with the dated note in
  the same increment;
- **The spec's fire-result field**: `runDueSchedules` returns
  `{scheduleId, scheduleNo, status}` — the draft read a nonexistent
  `runId` off the outcome; caught RED by the (b) arm (the row lookup
  undefined), fixed to the W-120 demo-of-record's own linkage lookup
  (the run row by schedule_id);
- **The envelope's assertion field**: the run envelope carries
  `assertions` (not `assertionResults`) — caught by the same debug run,
  fixed at both claim sites;
- **The January window**: the KPI MONTH window at a mid-month as-of
  excludes the month's later invoices (the seeded book's Jan 20
  invoice); the materialization date moved to the month's END (JAN 31)
  — the window law's own semantics, now asserted exactly;
- **The foreign-tenant FK floor**: the isolation arm's first run hit
  report_runs' tenant FK (the RunService writes its run row under the
  caller's tenant — a tenant that does not exist cannot host it); fixed
  with the spec's own minimal foreign tenant (the seeded-analytics
  shape), the registers staying empty by construction;
- **The ADR link paths in the new DRs** (four broken at the first
  docs:validate): the DR folder's depth resolved through `../../` + the
  ADR subfolder — caught by the docs gate's own link check, fixed in
  the same increment.

## The gates at the wave head

| Check | Result |
|---|---|
| docs:validate | 35/35 (after the link-path catch above) |
| id-ledger | 0 errors (implemented G 74 · INV 41 · BR 108 — no flip this wave, reporting surfaces only) |
| the api unit battery (the full standing battery) | 107 files · 1,347/1,347 (zero unit delta) |
| typecheck @erp/api (forced; the 4GB container's bounded incremental run — the plain run OOMs, disclosed) | 0 errors |
| lint @erp/api (the full package, forced) | 0 problems |
| THE NEW DB SPEC standalone (analytics/reports.db.spec) | 6/6 |
| the analytics DB family | 9 files · 49/49 (the reports spec's SIX new) |
| the flipped-pin DB specs (both proof packs + golden + industry-018/019 + depth-reports + quality + trade + cmms) | 9 files · 88/88 |
| the permissions-drift matrix | 416 = 416 (no new keys — the contracts ride the 0179-seeded six) |
| the standing i18n parity | 8,902 = 8,902 (zero delta — a docs+reports wave) |
| the report registry | **146 → 148** (the window 56 → 57, declared at the runtime) |

## The scope's honest edges (disclosed, never silent)

- The contracts' date windows read the run row's `created_at` and the
  snapshot's `period_start` (the registers' own date axes — the
  acceptance ledger's honest faces); the schedule register's own
  `next_run_at`/`last_run_at` axes stay on the schedules board, never
  duplicated here;
- The registry pin sites live at 15 assertions across 13 files (two
  specs pin the count twice — the validation + the snapshot arms); the
  two proof-pack pins carry the dated note as their first comment chain
  (their describe-blocks keep the W-111/W-93 wave names — the blocks'
  own scope labels, never rewritten history);
- The scheduled-reports FEATURE_CATALOG row's permission key now reads
  `analytics.schedules` (the delivered surface's own key — the DR-035-01
  resolution's own letter: `reporting.schedule.manage` never shipped;
  the row records what IS, not what a pre-057 draft named).

NEXT (W-129, T-14): THE FULL LOCAL GATES — the pre-isolation mandate
THIRTEEN + the full DB sweep + the RLS matrix A1–A10 × 8 + the F-7
proof + the battery + the evidence envelope.

NOT production approval — تسليم لا قبول.
