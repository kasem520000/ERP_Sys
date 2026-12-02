# PHASE-053 — W-64 THE REPORTS — the wave's evidence envelope

**Delivered 2026-12-04** (T-15, the master plan §3's reports wave; the
W-63 closure head's own directive — the standing order honored at the
step's own push):

- **STEP 1 — THE EIGHT REPORT CONTRACTS (registry 128 → 136, ALL PIN
  SITES TOGETHER — the 051 D-15 pattern verbatim)**:
  `accounting.segment-pnl` · `accounting.cash-flow-indirect` ·
  `accounting.fx-revaluation` · `accounting.dimension-analysis` ·
  `treasury.cash-flow-forecast` · `treasury.cash-position` ·
  `treasury.guarantees-register` · `treasury.netting-statement` —
  every contract's `run` the engines' own reads (zero parallel
  computation): the segment statements' own windows through the W-55
  machinery (+ the W-58 BookClause, absent = IFRS the ruling (د)) ·
  the dimension engine's own stamping folded per registered value
  INSIDE the SQL (HOT through the dedicated columns, BAG through the
  jsonb bag at the definition's own code) · the W-54 fx runs register
  with the runs' own lines · the W-59 forecast assembly's own daily
  buckets + the FINAL snapshot variance · the W-59 position fold's
  own faces · the W-60 guarantees register's own rows (a read, never
  the sweep act) · the W-56 netting register's own applications with
  the G-69 header figures — **the three block-on-fail ties**
  (`cashflow-inv019-tie` · `fx-g68-zero-sum` · `netting-g69-zero-sum`);
  **the pin sites together**: the registry index (the eight
  registrations) + the services locator (`segmentStatements` +
  `forecasts` + `positions` — the same direct-construction graph the
  `__db__` fixtures build) + the wiring (`report-pack-wiring.spec`
  128 → 136) + the fixtures (the six §12 keys) + REPORT_CATALOG's rows
  (the header + the eight rows + the notes + the §13 PHASE-053
  phase-history row) + the standing pins flipped (golden.spec ×2 +
  industry-018 + industry-019 + trade-reports + quality-reviews-
  hazards + cmms-reports + consolidation-contracts ×2) + the
  module's boot-time known-permission set (the six keys —
  `reporting.module.ts` KNOWN_PERMISSION_KEYS + the consolidation
  spec's catalog) + `ReportParams`' four additive params
  (dimensionCode · valueId · book · forecastId);
- **THE DB SPEC** — `depth-reports.db.spec` 10/10 GREEN over real
  PG16 through the REAL RunService on a DEDICATED TENANT (the DB
  roster 343 → 344): (a) the dimension analysis (the stamped-LINES
  count 4+2 + the DB's own Σ per registered value) · (b) the segment
  P&L (the consolidated 900 + the north segment clause 600 through
  the W-55 machinery) · (c) the indirect cash-flow (the INV-019 tie
  PASS + the actual cash delta VERBATIM) · (d) the fx register (the
  G-68 zero-sum PASS + the engine's own line figures) · (e) the
  netting statement (the G-69 zero-sum PASS + the applications'
  own figures) · (f) the forecast (the service's own buckets over
  the manual line) · (g) the position (the service's own faces) ·
  (h) the guarantees register (the row VERBATIM) · (i) THE DENY PATHS
  one per contract (the scope floor — PermissionDeniedError, never a
  silent pass) · (j) the registry (136 + the eight ids).

## The wave's battery (this session's own runs)

| Check | Result |
| --- | --- |
| THE EIGHT standing isolates standalone FIRST | ALL GREEN (8 files · 42 tests · 0 failed) |
| The depth-reports DB spec | **10/10 GREEN** (the DB roster 343 → 344) |
| The accounting family | **18 files · 181 tests · 0 failed** (W-62's 17 · 171 + the new spec's 1 · 10 — the arithmetic EXACT) |
| The reporting family + the three pin-flipped specs | **21 files · 157 tests · 0 failed** (the golden + the industry pair + the trade/quality/cmms registers alongside) |
| The api unit battery | **99 files · 1,250/1,250 GREEN** (the reporting-unit + the wiring + the consolidation catalogs updated in place — the standing count preserved) |
| typecheck | clean (8/8 packages) |
| lint | clean (8/8 packages) |
| depcruise | clean (**2,443 modules · 18,317 dependencies** — the eight contracts + the two depth-queries services + the locator widenings) |
| ROUTE_PERMISSIONS | **1,333** + SESSION_ROUTES **31** (the tsx runtime recount — zero route-bearing changes; the reports ride the W-53…W-62 routes' own keys) |
| Permissions drift | **380 = 380** (zero-drift — zero new keys; the six §12 keys are the 0142 W-52 seed's own) |
| docs:validate | **34/34** |
| id-ledger | **0 errors** (implemented G 67 · INV 37 · BR 108 — the 053 flip is W-66's) + the self-test all-probes OK |
| i18n | **8,035 = 8,035** (registry-bilingual labels, zero web delta) + mobile **371 = 371** + tokens 130/130 + derivations 50/50 |
| manifests | **13/13** |
| capabilities matrix | PASS |
| The desktop + mobile shells | PASS |
| The migration chain | **146 untouched** (zero migrations this wave; every DB-suite boot applied the same chain from zero) |

Every log in this folder is this session's own run.

## The honest disclosures

1. **THE RECOVERED WAVE (the environment reset disclosed)**: this
   session opened on the THIRTEENTH environment reset (the standing
   §0a class — the workspace pruned between sessions: node_modules
   gone, pnpm gone, every `.git` wiped). The recovery: the remote
   verified (the head `0f8d95c` = the W-63 closure), the tree
   reconciled against the fetched head (2,576 pruned files restored;
   four web components + two phase docs found stale and restored from
   the head; the mode bits normalized) — and the previous session's
   IN-FLIGHT W-64 working set recovered intact on top (the eight
   contracts + the depth-queries + the registry/locator/fixtures/
   wiring edits + the DB spec: 6 modified files + 3 untracked trees),
   reconciled rather than redone.
2. **THE WIP'S THREE SPEC BUGS caught at the first run and corrected
   at the original site BEFORE the green claim** (the F1 law): the
   period fetch through the raw su client (which cannot see the
   still-open tenant transaction's uncommitted rows — replaced with
   the engine's own `findPeriodForDate` ON the ambient transaction);
   the netting document's fabricated partner uuid (the FK
   `fk_partner_netting_documents_partner` demands a REAL row — the
   W-56 pattern applied); the applications' pair key `w64-pair-1`
   (the column is a uuid — replaced with a proper uuid).
3. **THE LINE-COUNT EXPECTATION corrected**: the dimension-analysis
   arm's first draft expected the north stamp count "2" — the fold
   counts STAMPED LINES (the two north entries carry 2 lines each =
   4); the expectation corrected to the honest figure with the
   counting law documented at the site.
4. **THE MODULE-LEVEL KNOWN-PERMISSION SET caught by the app-boot
   spec** (the projects spec boots the full Nest app — the registry's
   boot-time validation refused the six unknown §12 keys): the
   `reporting.module.ts` KNOWN_PERMISSION_KEYS + the consolidation
   contracts spec's catalog both widened in the same increment —
   the boot-check law working exactly as designed.

## The acceptance arms (criterion #9's reports share)

- **The eight report contracts (registry 128 → 136) with tests and
  catalog rows**: the contracts over the engines' own reads
  (VERBATIM figures, zero parallel computation — the spec's arms
  re-check every rendered figure against the engine's own reads);
  the three block-on-fail ties PASS inside the runs; the deny paths
  one per contract; the catalog↔registry reconciliation (the
  wiring spec's live-keys pin + the boot-time validation + the DB
  spec's registry arm + docs:validate's catalog checks) — criterion
  #9's REPORTS arms GREEN (the criterion's whole closure — the RLS
  matrix + the EXPLAIN budgets — is W-65's proof pack).
- **The discipline gates standing**: drift 380 = 380 · AR/EN parity
  8,035 = 8,035 (+ mobile 371 = 371) · docs:validate 34/34 · the
  flags standing (zero new feature flags — the reports ride the
  existing surfaces) · the sync-surface N/A standing (an API wave).

W-64 CLOSED — the reports stand: the eight depth contracts registered
over the delivered engines (registry 128 → 136), every pin site
together, the specs green. NEXT: W-65 — the proof pack (T-16's golden
share: the G-68/G-69/G-70 goldens with the MANDATORY failure packs +
the INV-038 RED/GREEN pair + the RLS matrix A1–A10 over the new
tables + the OA-06 EXPLAIN budgets on journal_lines) — acceptance
#9's proof arms, then #1…#9 ALL GREEN. NOT production approval —
تسليم لا قبول.
