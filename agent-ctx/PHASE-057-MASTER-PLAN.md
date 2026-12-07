# PHASE-057 Master Plan — BI & Analytics (ذكاء الأعمال والتحليلات)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-057.md`
(T-01…T-14 are the canon task spine; this plan keeps those numbers and adds T-00).

Register: CR-27 · Wave 3 / Stage 14 — the SIXTH phase of Stage 14 (Enterprise
Platform); the preceding phases closed as deliveries at their tags: 052 (CR-22,
Workflow) at `phase/052`, 053 (CR-23, Accounting Depth & Treasury) at `phase/053`,
054 (CR-24, Tax & Corporate Compliance) at `phase/054`, 055 (CR-25, Public API &
Webhooks) at `phase/055`, 056 (CR-26, Payments & Commerce Integrations) at
`phase/056` (the closure head `d933ac3`, the archive `ERP_PLATFORM_PHASE056.zip`).

Authority chain: PHASE-057.md → [CR-27](../docs/planning/COMPLETENESS_REGISTER.md)
→ the delivered baseline (the reporting engine's contract machinery — the registry
146 with its `defineReport` law, the RunService single-flight ledger, the export
pipeline (CSV/XLSX/PDF via `@erp/ui/print` + Chromium) · the **PHASE-041
communication hub** — the ONE `OutboundChannelPort`, the outbox with its
retry ladder 1→5→25min, `TemplateService` render-then-enqueue, `PreferencesService`
multi-channel dispatch, `InboxService` dedupe-aware inbox · the pg-boss jobs
substrate (the scorecard-sweep pattern: per-tenant `withTenant`, entitlement
gates, degraded boot) · the RLS isolation substrate (the GUC two-floors law,
A1–A10, the registry-completeness negative proof) · the 056 payments/commerce
registers (the reconciliation ledgers the BI surfaces must never recomputedly
contradict — the DATA-SLOT law) · the web board conventions (the 054/055
DATA-SLOT boards, NAV 151 · the ⌘K palette · the FALLBACK_CRUMBS) · the AR/EN
i18n discipline (8,629 by both counts)) → the ID_LEDGER's 057 reservations
(**NONE — reporting surfaces only; the next reserved: G-75…G-76 for PHASE-060 ·
INV-042 for PHASE-058 — لا كتابة خارجها**) → this plan.

**Status: OPENED BY THE OWNER'S DISPATCH 2026-12-07 (سابقة 046–056: the dispatch
— «قم الان بالتحقق من المستودع … ومن ان المرحلة PHASE-056 تم انجازها بدون اي
اخطا او فجوات ثم ابدا تنفيذ المرحلة PHASE-057 وعند الانتهاء من اي خطوة ادفعها
الى المستودع» — orders the PHASE-056 verification first, then the PHASE-057
execution, with every completed step pushed at its own commit; the
implementation waves W-115… open on the delivered base `6421182`; the approval
is a launch authorization, NEVER production approval; تسليم لا قبول).** This
plan's evidence envelope: `audit-evidence/phase057-plan/` (every log
same-session). **The dispatch's standing orders carried verbatim: «عند
الانتهاء من أي خطوة ادفعها إلى المستودع» (every completed step pushed at its
own commit) · «تسليم لا قبول» — delivery, never acceptance, never production
approval — binds this plan and every wave it governs.** The dispatch's FIRST
clause was executed before this plan's first line: **THE PHASE-056 VERIFICATION**
(§0a below — the closure verified at the tag `phase/056` = `6421182`, the tree
clean, the standing battery re-run green THIS session at the delivered head:
docs:validate 35/35 · id-ledger 0 errors · typecheck 8/8 · lint 8/8 · the unit
battery 241 files · 2,591 GREEN · the DB smoke isolate 11/11 on a fresh
embedded-PG boot at the chain 175; the archive byte-verified: 6,699 entries ·
COMMIT_HASH FIRST = `d933ac3…` · FLAT · no nested zip — VERDICT: delivered
without errors, no gaps).

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

The owner's standing law from the 049 program: «البعيد مصدر الحقيقة الوحيد، وكل
موجة تبدأ بالتحقق أن المحلي = البعيد قبل أول سطر» — the remote is the single
source of truth, and every wave begins by verifying local = remote before the
first line. **This session executed exactly that, first — with a disclosed
recovery:**

- **The fresh-environment recovery (the 056 §0a class, disclosed in full):** the
  sandbox environment was purged between sessions — the previous `/workspace`
  clone gone (and `/workspace` unwritable under the new `z` user), node_modules
  gone, the playwright browser cache gone, the pnpm shim gone. The recovery,
  executed before this plan's first line: the fresh clone to `/home/z/ERP_Sys`
  on the owner's credentials → `corepack enable` (pnpm 9.15.9 inside the
  project per the `packageManager` pin) → `pnpm install --frozen-lockfile`
  (clean, 23.2s, no lockfile drift) → `npx playwright install chromium`
  (the one environmental catch: the fresh container lacked the chromium binary —
  `zatca-qr-decode.spec.ts` RED on the first battery run, GREEN standalone
  3/3 after the install, the full api battery re-run 105 · 1,323 GREEN — an
  environmental repair, never a product defect).
- **The remote verified first:** `main @ 6421182eca…` = the tag `phase/056` (the
  archive step's head; `git status` clean; local = remote confirmed by fetch).
- **The closure trio re-proven at the fresh head:** the completion report (the
  wave ledger W-0 + W-97…W-114, the ten criteria CLOSED, the eleven honest
  catches, the open-items log transferred) · the archive
  `ERP_PLATFORM_PHASE056.zip` (6,699 entries · COMMIT_HASH FIRST =
  `d933ac37893dc2f3dfcea8abd5f90c7d551f3b36` · ZERO directory entries · no
  nested zip) · the tag `phase/056` → `6421182`.
- **The gates re-run THIS session at the delivered head:** docs:validate 35/35 ·
  id-ledger 0 errors (implemented G 74 · INV 41 · BR 108) · typecheck 8/8
  forced · lint 8/8 forced · the unit battery 241 files · 2,591 GREEN · the
  webhook-engine DB isolate 11/11 on a fresh embedded-PG boot (the 175-chain
  applied clean). Every log in `audit-evidence/phase057-plan/`.
- **The one documentation drift found (disclosed here, repaired at the T-13 docs
  wave W-127):** `docs/handoff/NEXT_ACTION.md` still points at PHASE-055 (last
  updated at the 054 closure `29ea5ca`; the 055/056 closures flipped
  `agent-ctx/NEXT_ACTION.md` only). The repair rides W-127 with the dated note,
  re-pointing the handoff doc at PHASE-058 per the protocol's step 13.

## 0b. The honest migration inventory (bound at implementation start)

The phase doc's ≈0111…0114 was the authoring-time estimate; **the true slots,
bound here**: the chain stands at **175** (next slot **0176**), the catalog at
**412** tables, the permission drift at **410 = 410**, ROUTE_PERMISSIONS at
**1,428** + SESSION_ROUTES **31** + PUBLIC_ROUTES **18** (PUBLIC_ROUTE_TABLE
**1,349**), NAV_ITEMS at **151**, the report registry at **146** (window 56),
i18n at **8,629 = 8,629** + mobile **371**, the standing battery at **2,591**
(241 files), the standing DB suite at **379 files · 5,428** — every wave's D-02
disclosure carries its own deltas against THESE numbers.

- **0176_reporting_core.sql** — `report_definitions`, `report_views`,
  `report_shares`, `dashboard_layouts` (the FOUR core tables; T-02).
- **0177_reporting_delivery.sql** — `report_alerts`, `report_schedules`, the
  `report_runs` EXTENSION (schedule linkage + delivery artifact + per-recipient
  dispatch — the table is EXTENDED, never new), the ADDITIVE outbox
  `source_type` widening (+`REPORT_SCHEDULE` +`REPORT_ALERT`, the 0174
  precedent — never a narrowing, the 0172 lesson), the ADDITIVE notifications
  `category` widening (+`analytics`).
- **0178_kpi_engine.sql** — `kpi_definitions`, `kpi_snapshots`.
- **0179_analytics_grants.sql** — the DATA-ONLY grants entry (the 0044/0046/0047
  → 0152/0158 → 0169 convention): the SIX `analytics.*` permission keys + role
  grants + the `analytics.self_service` plan grants (the template-composable
  letter; starter at the declared neutral zero).

The in-flight addition law carries: any mid-wave DDL need (a constraint a spec
surfaces) lands as its OWN dated slot, never an edit to a shipped slot (the
journal's append-only law).

## 1. The settled readings (D-01…D-24 — the plan's own decisions, each binding)

- **D-01 THE DATASETS REGISTRY IS CODE.** A frozen `DATASETS: readonly
  AnalyticsDataset[]` catalog at
  `apps/api/src/modules/analytics/registry/datasets.ts` — ~10 core datasets
  (sales, AR aging, AP aging, inventory stock, inventory valuation, GL
  movements, POS, purchasing, payments/receipts, payment links) — each with:
  bilingual title, the FROM fragment + allowed JOIN graph, the DIMENSION
  whitelist (id → typed SQL expr + bilingual label), the MEASURE whitelist (id
  → aggregate expr), the FILTER parameter whitelist (id → column + operator +
  value type), per-dataset row scoping (tenant via the RLS session GUC — every
  query runs inside `withTenant`; branch/warehouse scoping as declared
  parameters), and the OA-06 budget (see D-03). The registry is code, reviewed
  like code; no new table (the phase doc §2.1 verbatim).
- **D-02 THE ASSEMBLY LAW (the raw-SQL ban).** The builder API accepts ONLY
  structured picks — `{datasetId, dimensionIds[], measureIds[], filters[],
  groupings, orderBy, limit}` — every id validated against the whitelist
  (unknown id → typed 400 `analytics/unknown-dimension|measure|filter`); the
  server maps whitelisted ids to SQL fragments and parameterizes every value
  ($1…$n via pg). A raw-SQL or expression input is REJECTED (the acceptance #1
  law: "the API rejects any raw-SQL input" — proven by a negative test). The
  builder UI never emits SQL (the DATA-SLOT law's BI extension).
- **D-03 THE OA-06 BUDGETS.** Each dataset declares
  `{maxEstimatedCost, statementTimeoutMs}`; the executor runs `EXPLAIN`
  (plain, never ANALYZE — no double execution) on the assembled SQL first and
  fails closed with a typed `analytics/budget-exceeded` naming the budget when
  the estimated cost exceeds the declaration, then executes under
  `SET LOCAL statement_timeout`. The hot-path spec asserts the EXPLAIN budget
  holds on seeded data (the contribution contract lands in
  ANALYTICS_DATASETS.md — D-23).
- **D-04 THE EXECUTOR'S OWN RUN LEDGER.** Builder report executions write
  `report_runs` rows (the SAME lifecycle QUEUED→RUNNING→SUCCEEDED/FAILED, the
  same store patterns) with `report_key = 'builder:' + definitionId` — the runs
  ledger is shared with the 146 code contracts, but the executor is the
  analytics module's own (the reporting module's RunService stays UNTOUCHED —
  the out-of-scope law: no change to the code-level contracts or their
  executor's semantics).
- **D-05 THE `report_runs` EXTENSION.** Two additive columns in 0177:
  `schedule_id` (nullable composite FK → report_schedules) and `delivery`
  (jsonb: `{artifact: {format, key, sha256, bytes}, recipients: [{userId,
  channel, outboundId, status, sentAt, error?}]}`). The existing columns,
  checks, and the `(tenant, report_key, params_hash)` idempotency unique are
  never touched (additive-only).
- **D-06 THE SCHEDULED-DELIVERY ENGINE (the honest F-7 closure).**
  `report_schedules` carry cron expression + IANA timezone (nullable, UTC
  default — documented honestly) + channel set + recipients (platform user ids;
  their email/phone resolved from identity at dispatch) + parameter snapshot +
  `next_run_at` + capability flags. The engine is a pg-boss minute sweep (the
  outbox pattern, `analytics.report-schedule-sweep`): SELECT due schedules `FOR
  UPDATE SKIP LOCKED` → run the builder report through the executor → render
  the artifact (CSV/XLSX via the existing renderers; PDF via the
  `@erp/ui/print` + Chromium pipeline) → `FilesService.writeObject` +
  `issueDownloadUrl` → enqueue through **the PHASE-041 OutboxService per
  recipient** (`sourceType: "REPORT_SCHEDULE"`; the caller resolves template +
  locale BEFORE the call — the port's law) → record per-recipient dispatch in
  `report_runs.delivery` → compute `next_run_at` (cron-parser, the direct
  dependency declared at the exact lockfile version 4.9.0 — the 056 decimal.js
  precedent). **The attachment honesty:** the 041 outbox is text/plain
  single-part (no attachment concept — verified); the honest fallback is the
  signed URL + the summary table in the rendered body, with per-channel
  capability flags on the schedule and the fallback RECORDED in the delivery
  log (the phase doc §7's own mitigation). DR-035-01 updated to
  closed-with-code in the same change (acceptance #2).
- **D-07 THE ALERTS.** `report_alerts` (dataset/measure ref, operator, threshold,
  channels, dedupe window, recipients, `last_fired_at`). The evaluation sweep
  (`analytics.report-alert-eval-sweep`, cron */5) runs the alert's aggregation,
  and on a breach OUTSIDE the dedupe window: an inbox entry via
  `InboxService.record` (category `analytics` — the 0177 widening) + per-user
  channel notifications via `PreferencesService.dispatchUserNotification` (the
  preference-aware multi-channel dispatcher). The dedupe window prevents repeat
  spam (acceptance #3); `last_fired_at` is written on fire only.
- **D-08 THE KPI ENGINE.** `kpi_definitions` (dataset + measure ref,
  aggregation, target, direction, period grain DAY/WEEK/MONTH/QUARTER, filters)
  + `kpi_snapshots` (uq (tenant, kpi, period_start); value numeric(20,4),
  target, computed_at). The materialization sweep
  (`analytics.kpi-snapshot-sweep`, nightly) computes the current + last-closed
  period per KPI per ACTIVE tenant (entitlement-gated); a BROKEN measure
  surfaces a readable typed error (never a silent zero — acceptance #4): the
  snapshot row lands FAILED-shaped (error recorded) or the sweep records the
  failure per-KPI without killing the batch (the scorecard-sweep isolation
  law). Trend series read snapshots ascending; the forecast lines (moving
  average + linear projection) are pure statistical functions ON THE WEB with
  unit tests — never fabricated data, always labeled as projection.
- **D-09 THE DASHBOARDS.** `dashboard_layouts` (owner user OR role key, the
  widgets grid jsonb: report widgets bound to report_definitions + KPI tiles).
  Drag-and-drop persists per-user layouts (position/size in the grid); role
  layouts apply to new users (the role-keyed row resolves when a user has no
  own layout). KPI tiles render current value + target + trend (the snapshot
  series). The HOME surface gains the KPI tiles strip (§2.7 "tiles on
  dashboards and the home surface").
- **D-10 THE SAVED VIEWS.** `report_views` (user_id, surface_key, name,
  filters jsonb, private by default, explicitly shareable). A view is a named
  set of URL filter params for a list surface; applying navigates with the
  params (the DATA-SLOT boards stay verbatim renders — the view only writes
  the URL, never the board). At least THREE list surfaces + any builder report
  (acceptance #6); per-user isolation is RLS-proven.
- **D-11 THE SHARES.** `report_shares` (token SHA-256 at rest — plaintext shown
  ONCE, the 056 sealed-token law; definition + params snapshot; expires_at;
  revoked_at). The resolve is a PUBLIC route
  (`GET /api/v1/public/analytics/shares/:token` — PUBLIC_ROUTES 18 → 19) on the
  0170 pre-GUC token-projection pattern (resolve FIRST, then `withTenant`,
  read-only render of the shared snapshot); expired/revoked → 404 (acceptance
  #7). No share ever mutates (read-only by construction).
- **D-12 THE PIVOT/DRILL PACK.** The executor returns grouped rows; the web
  pivots client-side (cross-tab component with row/column dimension + measure
  cell). Free drill-down walks the dataset's DECLARED join-graph hierarchy
  (e.g. month → day, category → item) by re-running with the added dimension
  — always through the whitelist (D-02). Drill-through from a figure to its
  source documents rides the dataset's declared `drillRoute` mapping (the
  reporting kit's own drill pattern) — landing on the owning module's screen
  with the source document's filters (PP-21).
- **D-13 THE COMPARISON SURFACE.** Side-by-side re-runs: two parameter sets
  (periods) of the same builder report + variance highlighting (absolute +
  percentage, PP-25) + cross-company comparison WITHOUT touching the
  consolidation path (R-14/PP-24 — two tenants' data rendered adjacently is a
  FUTURE owner decision about cross-tenant shares; the HONEST read: same-tenant
  multi-branch + multi-period comparison ships now; the cross-company arm
  compares COMPANIES (branches with legal-entity company fields) within the
  tenant — never cross-tenant, the RLS law). Annotations pin to report
  snapshots (PP-23): an `annotations` jsonb on the definition's saved
  comparison snapshots.
- **D-14 THE WHAT-IF + BENCHMARKING HONESTY.** What-if scenarios are
  parameterized re-runs compared side-by-side with variance (a named param
  override set on the comparison surface). Benchmarking surfaces ship
  PLACEHOLDER-marked inputs (no fabricated data — external feeds are a later
  owner decision); deep AI prediction stays with PHASE-064.
- **D-15 THE +2 CODE-LEVEL REPORT CONTRACTS.**
  `analytics.schedule-deliveries` (the delivery audit log over
  report_schedules × report_runs.delivery) and `analytics.kpi-snapshot-history`
  (the KPI trend export) — NEW defineReport contracts in the reporting
  registry (additions, never changes to the standing 146) with their own
  permission keys, ALL PIN SITES TOGETHER (the count pins 146 → 148 across
  every pin spec), REPORT_CATALOG rows, and `REGISTERED_PHASE_WINDOW` 56 → 57
  + the `MODULE_DATA_PHASE` entry (the analytics module's data readiness).
- **D-16 THE +6 PERMISSION KEYS.** `analytics.report_builder`,
  `analytics.dashboards`, `analytics.schedules`, `analytics.alerts`,
  `analytics.kpi_engine`, `analytics.shares` — seeded in 0179 (the 0169
  shape), AUTHORIZATION_MATRIX §3.33 (drift 410 → 416),
  `PERMISSION_SEED_MIGRATIONS` extended in the SAME change (the 0152 lesson),
  route guards on every new route (ROUTE_PERMISSIONS with the dated count
  note).
- **D-17 THE FEATURE FLAG.** `analytics.self_service` in the FEATURE_DEPS
  closed catalog (honest edges; template-composable grants letter), plan
  grants business + enterprise (starter at the declared neutral zero),
  FEATURE_CATALOG.md pack section — all in the same increment (CR-36 f).
- **D-18 THE ISOLATION TRIPLE IN THE SAME INCREMENT (the W-95/W-97 lesson).**
  The 8 new tables join `tables.registry.ts` + fixtures + OWN_ROW +
  MISMATCHED_INSERT + the identity-isolation registry-completeness negative
  proof — the migration wave (W-116) lands them ALL; the module's own boot
  validation and any matrix pins extend in the SAME increment (the
  reporting-module lag class is pre-empted).
- **D-19 THE WEB PLANE.** FIVE boards on the 054/055 DATA-SLOT conventions:
  `/analytics/builder` (T-07), `/analytics/dashboards` (T-09), `/analytics/kpis`,
  `/analytics/schedules`, `/analytics/alerts` — NAV_ITEMS 151 → 156 + the NEW
  `analytics` NAV GROUP (NavGroupId union + NAV_GROUP_IDS + NAV_GROUPS — the
  13th group; NAVIGATION_MODEL §1.16), ⌘K automatic via the registry
  (OA-04), FALLBACK_CRUMBS entries, `api-types.ts` view types, i18n keys in
  ALL THREE dictionary sections (~300 ×2 AR/EN — the honest count declared at
  the wave; parity by both counts), component tests per board (the
  payment-links-board pattern).
- **D-20 THE HOME TILES.** The home surface's KPI strip reads the KPI series
  endpoint (current value + target + trend spark); zero recomputation (the
  snapshot values verbatim).
- **D-21 THE CRON PARSER.** `cron-parser` declared as a DIRECT dependency at
  the exact lockfile version 4.9.0 (the 056 decimal.js precedent — the module
  resolved in the store as pg-boss's transitive; declaring it first RED on a
  clean head, then green after the declaration).
- **D-22 THE OUT-OF-SCOPE FENCE.** Live BI connector feeds stay with 055
  (DR-057-02 records the split); the AI copilot stays with 064; the 146
  standing contracts stay untouched; NO OLAP server (DR-057-01); NO
  ETL/data-warehouse. The two new contracts are the ONLY registry additions.
- **D-23 THE DATASET CONTRIBUTION CONTRACT.** ANALYTICS_DATASETS.md (new canon
  doc) carries: the registry law (D-01), the assembly law (D-02), the OA-06
  budget table per dataset, and the review-time EXPLAIN evidence requirement
  for every future dataset addition.
- **D-24 THE SYNC-SURFACE ASSESSMENT.** Analytics is ONLINE-ONLY: no offline
  client changes; the desktop/mobile sync planes get an explicit N/A record
  (OA-02/CR-36 g) in the completion report.

## 2. The wave ledger (T-00…T-14 + the closure — every wave its own commit, pushed at its own completion)

| Wave | Task | The delivery |
|---|---|---|
| W-115 | T-00 | THE MASTER PLAN (this file) + the §0a verification envelope + the PHASE-056 verification verdict |
| W-116 | T-01 | THE DATASETS REGISTRY (~10 datasets, D-01…D-03) + the assembly engine + the raw-SQL negative tests + unit specs |
| W-117 | T-02 | THE FOUNDATION (0176…0179 + the Drizzle mirror + ENTITY_CATALOG 412 → 420 + the isolation triple D-18 + the +6 keys + the flag D-17 + ROUTE_PERMISSIONS + the chain from zero TWICE) |
| W-118 | T-03 | THE BUILDER EXECUTOR (report_definitions CRUD + the parameterized executor + row scoping + the run ledger D-04/D-05 + DB specs) |
| W-119 | T-04 | THE KPI ENGINE (definitions CRUD + the snapshot sweep + trend queries + the broken-measure honesty + DB specs) |
| W-120 | T-05 | THE SCHEDULED DELIVERY (the sweep + the artifact render + the 041 dispatch + the delivery log + cron-parser D-21 + the DR-035-01 flip + DB specs — THE F-7 CLOSURE) |
| W-121 | T-06 | THE ALERTS (the eval sweep + the dedupe windows + the inbox entries + the preferences hookup + DB specs) |
| W-122 | T-07 | THE BUILDER BOARD (/analytics/builder — picker, filters, groupings, chart type, live preview; i18n) |
| W-123 | T-08 | THE PIVOT PACK (cross-tab + drill-down + drill-through; web + unit tests) |
| W-124 | T-09 | THE DASHBOARDS BOARD (/analytics/dashboards + /analytics/kpis + drag-drop persistence + role layouts + the home tiles strip) |
| W-125 | T-10 | THE COMPARISON SURFACE (side-by-side + variance + annotations + what-if + the benchmarking placeholders) |
| W-126 | T-11 | THE EXPORT + SHARES (the artifact exports + report_shares scoped tokens + the public resolve route + the 404 laws) |
| W-127 | T-12 | THE SAVED VIEWS + THE SCHEDULES/ALERTS BOARDS (report_views on 3+ surfaces + the two boards + NAV_ITEMS 151 → 156 + ⌘K + FALLBACK_CRUMBS) |
| W-128 | T-13 | THE REPORTS + THE DOCS (the +2 contracts D-15 with ALL PIN SITES + REPORT_CATALOG 146 → 148 + DR-057-01/02 + ANALYTICS_DATASETS.md + NAVIGATION_MODEL §1.16 + AUTHORIZATION_MATRIX §3.33 + FEATURE_CATALOG + the handoff NEXT_ACTION repair D-0a) |
| W-129 | T-14 | THE FULL LOCAL GATES (the pre-isolation mandate THIRTEEN + the full DB sweep + the RLS matrix A1–A10 × 8 + the F-7 proof + the battery + the evidence envelope) |
| W-130 | the closure (step 1) | THE COMPLETION REPORT + THE TRIPLE FLIP (IMPLEMENTATION_STATUS → COMPLETE · the phase doc header → COMPLETE · NEXT_ACTION → PHASE-058 — including the handoff-doc repair) + the ID_LEDGER verification (no reservations this phase) |
| W-131 | the closure (step 2) | THE ARCHIVE `ERP_PLATFORM_PHASE057.zip` (OA-07 — FLAT, COMMIT_HASH FIRST, additive-only, byte-verified, EXCLUDING every standing zip — أرشفة الأرشيف ممنوعة) + THE TAG `phase/057` (DELIVERY, never acceptance) |

## 3. The acceptance ledger (the phase doc §6, bound to the waves)

1. **Builder + parameters + raw-SQL rejection + EXPLAIN budget** — W-116 (the
   assembly law) + W-118 (the executor) + W-129 (the proof).
2. **The schedule fires on time → the run linked with its artifact → email AND
   WhatsApp through the 041 ports with retry evidence; DR-035-01
   closed-with-code** — W-120 + W-129 (the demo-of-record).
3. **Alerts evaluate; a breach creates the inbox entry + channel notification;
   dedupe prevents spam** — W-121 + W-129.
4. **KPI snapshots materialize per grain; tiles render value/target/trend; a
   broken measure surfaces a readable error** — W-119 + W-124 + W-129.
5. **Dashboards: drag-drop persists; role layouts apply; the six-widget budget
   on seeded data; AR/EN + RTL parity** — W-124 + W-129.
6. **Saved views on 3+ list surfaces + builder reports; per-user isolation
   (RLS); explicitly shareable** — W-127 + W-129.
7. **Share tokens scoped/expiring/read-only; revoked/expired → 404;
   drill-through lands on the source document** — W-126 + W-123 + W-129.
8. **Comparison + variance + annotations across periods and companies without
   touching consolidation** — W-125 + W-129.
9. **The CR-36 gates (a…g) at the extended base** — W-117 (the foundation) +
   every wave + W-129 (the sweep).
10. **The completion report + the triple flip + the archive + the tag** —
    W-130 + W-131.

## 4. The honesty laws carried (verbatim from the 056 closure — every wave binds)

- The 0172 lesson: every CHECK re-expression is ADDITIVE-ONLY (the full union,
  never a narrowing) — D-06's source_type and D-07's category widenings obey.
- The W-95/W-97 lesson: the identity-isolation triple + every matrix pin
  extend in the SAME increment as the registry/matrix growth (D-18).
- The ALL-PIN-SITES-TOGETHER law at the registry count flips (D-15).
- The 041 port's law: the caller renders template + locale BEFORE the call;
  the outbox owns retries; failures REPORTED, never thrown past the seam.
- The ADR-0009 law: money math through domain-core — every SUM over money
  columns returns wire major-unit strings; NO binary floating point
  (builder rows carry numeric strings; the web renders verbatim).
- The DATA-SLOT law: BI surfaces READ the owning modules' registers verbatim;
  they never recomputedly contradict the reconciliation ledgers (G-73's tie,
  INV-041's ladder) — the datasets read canonical tables only.
- The reaping law: the battery runs foreground-only; the vitest filter without
  `--`; the forced typecheck re-runs at the service waves; the pnpm shim at
  `~/.local/bin`.
- The pre-isolation mandate: THIRTEEN standing isolates (the TEN + the store
  sweep · the carrier poll · the bank-feed fetch) run standalone FIRST at
  W-129, before any heavy envelope.
- The no-fabricated-rates law: zero numeric rate literals in production
  sources (benchmarks are PLACEHOLDER-marked inputs, never invented values).
- The honesty record: every catch self-caught, fixed in the same increment,
  disclosed at the claim site.

## 5. The reservations

**NONE** (the ID_LEDGER §2 row — the 057 row carries none; reporting surfaces
only). The next reserved ids stay untouched: G-75…G-76 (PHASE-060), INV-042
(PHASE-058). No journal numbers, no BR numbers — لا كتابة خارجها.
