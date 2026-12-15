# PHASE-062 W-226 (T-17 — THE FULL LOCAL GATES) — THE EVIDENCE ENVELOPE

The wave's evidence index: every file in this directory + what it proves.
**115 evidence files — 88 committed at steps 1–3 (commits `37473640` ·
`20a0e82e` · `b4becb6d`) + 27 landed by the step-4 closure (this commit)** —
plus the two closing files (`GATES-SUMMARY.md` — the full-wave gate table, and
this `README.md`). Wave head: `b4becb6d`; step-4 timestamps 02:37–03:06 UTC
2026-12-15; the wave's own narrative log: `../phase062-plan/w226-full-local-gates.log`.

## A. Step 1 — the boot check (commit `37473640`) — 1 file

| file | proves |
|---|---|
| `boot-check-w226.log` | the W-208 §0a fresh-container boot: `pnpm install --frozen-lockfile` +1,488 packages all REUSED from the 1.3G store (6.2s, ~62 MB disk cost, node_modules 1.4G) · the chromium-headless-shell-1248 floor + the headless LAUNCH PROOF · the binary floor (tsx 4.23.15 · drizzle-kit 0.31.11 · embedded-postgres 16.14.0-beta.17 + native pkg · vitest 3.2.7 · turbo 2.11.10 · eslint 9.39.5 · dependency-cruiser 16.10.4 · tsc 5.9.3) · the REPORT_CONTRACTS 156 recount (window 61 — the W-225 deferral discharged) · the honest disclosures (the §0a preview law assessed, the /tmp probe wrinkle, the headful-chromium note) |

## B. Step 2 — the DB gates (commit `20a0e82e`) — 86 files

### B1. The chain-from-zero proofs — 4 files

| file | proves |
|---|---|
| `chain-from-zero-preflight.log` | the scratch-PG boot + journal preconditions before run 1 |
| `chain-from-zero-1.log` | RUN 1: CHAIN_228_APPLIED — applied 228 = journal 228 = schema_version 228 from zero · 0228 grants permissions_total=467, eight_keys=8, owner=8/accountant=1/sales=1 · FOUR flags (business + enterprise each the ux/platform quartet, starter the F1 zero) · UX tables 12/12 · check:rls OK 484 catalog tables · SCRATCH_STOPPED exit=0 |
| `chain-from-zero-2.log` | RUN 2: the identical proof — CHAIN_228_APPLIED · 228 = 228 = 228 · 467 · 8 keys · 12/12 · 484 · exit=0 (the ×2 law: the chain is deterministic, twice in a row) |
| `chain-from-zero-w226.mjs` | the harness itself (scratch embedded-PG boot → migrate → journal/schema asserts → grants/flags/tables asserts → check-rls → clean shutdown) |

### B2. The 20 isolates, post-fix GREEN — 20 files (`db-isolate-<name>.log`)

Each proves its isolated subsystem standalone against embedded PG (the
pre-isolation mandate): `db-isolate-soak.log` (1) · `db-isolate-fcm.log` (8)
· `db-isolate-email.log` (5) · `db-isolate-cmms-sweep.log` (4) ·
`db-isolate-quality-sweep.log` (4) · `db-isolate-trade-sweep.log` (6) ·
`db-isolate-workflow-sweep.log` (9) · `db-isolate-guarantees-sweep.log` (5)
· `db-isolate-tax-sweep.log` (4) · `db-isolate-webhook-sweep.log` (11) ·
`db-isolate-store-import.log` (12) · `db-isolate-carrier-poll.log` (8) ·
`db-isolate-bank-feed-fetch.log` (5) · `db-isolate-schedule-delivery-sweep.log`
(6) · `db-isolate-alert-eval-sweep.log` (6) · `db-isolate-kpi-snapshot-sweep.log`
(4) · `db-isolate-retention-sweep.log` (7) · `db-isolate-ldap-sync.log` (13)
· `db-isolate-fraud-eval-sweep.log` (6) · `db-isolate-pos-explain.log` (8) —
**20/20 GREEN, 132/132 tests**.

### B3. The first-sweep failures, preserved RED — 3 files

| file | proves |
|---|---|
| `db-isolate-soak-RED.log` | the DI-regression specimen: ERR_IPC_CHANNEL_CLOSED, the tinypool worker dead, NO test summary (the crash class the explicit `@Inject` fixed) |
| `db-isolate-fcm-RED.log` | the same crash class at the fcm isolate (pre-fix) |
| `db-isolate-webhook-sweep-RED.log` | the same crash class at the webhook isolate (pre-fix) |

### B4. The 30 chunk parts, post-fix GREEN — 30 files

`db-chunk-smoke.log` (2,754 — incl. the identity-isolation A1–A10 re-proof
2,735 over the 484-table registry) · `db-chunk-a1.log` (188) ·
`db-chunk-a2.log` (146 — the post-pin-fix standalone re-run: Test Files 20/20
· Tests 146/146, the file that carried the second catch) · `db-chunk-a3.log`
(178) · `db-chunk-a4.log` (143) · `db-chunk-a5.log` (156) · `db-chunk-a6.log`
(190 — the 0228-reconciled identity-flows, pin 459 → 467 + the white-label
pair exclusion) · `db-chunk-a7.log` (115) · `db-chunk-a8.log` (105) ·
`db-chunk-a9.log` (140) · `db-chunk-a10.log` (171) · `db-chunk-a11.log` (167)
· `db-chunk-a12.log` (178) · `db-chunk-a13.log` (204) · `db-chunk-a14.log`
(157 — incl. rls-attacks 9/9) · `db-chunk-a15.log` (172) · `db-chunk-a16.log`
(140) · `db-chunk-a17.log` (158) · `db-chunk-a18.log` (213) · `db-chunk-b1.log`
(111) · `db-chunk-b2.log` (63) · `db-chunk-b3.log` (64) · `db-chunk-c1.log`
(70) · `db-chunk-c2.log` (15) · `db-chunk-d1.log` (28) · `db-chunk-d2.log`
(21) · `db-chunk-d3.log` (23) · `db-chunk-d4.log` (21) ·
`db-e1-pos-retail.log` (60) · `db-e2-ux-foundation.log` (21 — U1–U8: the
A1–A10 registry arm, the FOUR extensions, the category widening, the
constraint floors, RLS A2/A3, the grants A5, the 0228 EIGHT keys + FOUR flags
at drift 467, the OA-06 EXPLAIN budgets P1–P5) — **30/30 GREEN, 6,172/6,172**.

### B5. The first-sweep failures, preserved RED — 13 files

`db-chunk-a1-RED.log` · `db-chunk-a2-RED.log` (the pre-fix DI crash — no
summary) · `db-chunk-a2-RED2.log` (the post-DI-fix red: the second catch —
`api-key-lifecycle.db.spec.ts:249` expected 467 to be 459, 1 failed | 145
passed (146), `EXIT=0 VERDICT=RED(exit=0 summary=1)` — the W-170 law's own
specimen: the exit code lies, the summary parse catches it) ·
`db-chunk-a4-RED.log` · `db-chunk-a5-RED.log` · `db-chunk-a6-RED.log` ·
`db-chunk-a9-RED.log` · `db-chunk-a10-RED.log` · `db-chunk-a11-RED.log` ·
`db-chunk-a14-RED.log` · `db-chunk-a17-RED.log` · `db-chunk-c1-RED.log` ·
`db-chunk-c2-RED.log` — all the pre-fix DI-crash class (ERR_IPC_CHANNEL_CLOSED,
no summaries), preserved per the re-run discipline so the green logs above
all sit at the fixed tree.

### B6. The sweep harness + progress — 7 files

| file | proves |
|---|---|
| `parts.json` | the 50-part partition (20 isolates + smoke + a1–a18 + b1–b3 + c1–c2 + d1–d4 + e1 + e2) the sweep ran |
| `run-part.sh` | the part-runner (embedded-PG boot per part, the summary-line verdict parse — `VERDICT=GREEN(exit=… summary=N)` appended by the same parse) |
| `sweep-w226.sh` | the 3-phase sweep driver (isolates-first → chain ×2 → the chunks) |
| `sweep-w226.out` | the post-fix full re-sweep 01:05–01:27 UTC — every part's parsed GREEN line + the ONE red (chunk-a2, the second catch) |
| `rerun-red-w226.sh` + `rerun-red-w226.out` | the W-205 standalone-rerun discipline pass: all 15 first-sweep-red parts STILL RED standalone (a real failure, not a flake — the proof that motivated the DI root-cause hunt) |
| `progress-w226.log` | the step-2/step-3 window's running ledger: the fix set (four code sites), the second catch disclosed verbatim, the parsed per-phase totals, the step closures |

## C. Step 3 — the unit battery + typecheck + lint (commit `b4becb6d`) — 10 files

| file | proves |
|---|---|
| `unit-api-w226.log` | api **1,643/1,643** (133 files, 70.10s) |
| `unit-web-w226.log` | web **893/893** (148 files, 155.28s) |
| `unit-mobile-w226.log` | mobile **398/398** (28 files, 28.99s) |
| `unit-desktop-w226.log` | desktop **274/274** (16 files) |
| `unit-contracts-w226.log` | contracts **64/64** (3 files) |
| `unit-ui-w226.log` | ui **48/48** (3 files) |
| `unit-domain-core-w226.log` | domain-core **38/38** (6 files) |
| `unit-sync-core-w226.log` | sync-core **36/36** (5 files) |
| `typecheck-w226.log` | **8/8 successful** (1m24.127s, 0 cached, zero error lines, zero exit-137 — heap-2560, --concurrency=1, the preview non-resident) |
| `lint-w226.log` | **8/8 successful** (1m0.020s, 0 cached, zero error lines — no lint catch this window) |

— battery grand total **3,394/3,394**, 0 failed · 0 skipped · 0 todo, every
per-package number EXACTLY at the W-224 expectation.

## D. Step 4 — the CLI family + the boundary negatives (this closure commit) — 27 files

### D1. The standing CLI gates — 17 files

| file | proves |
|---|---|
| `cli-docs-validate-w226.log` | **35/35 docs checks passed** (links, manifests, phase refs, DEF/CD/AD registers, the 68-phase corpus, v3.0/v3.1/v3.2 layers) |
| `cli-id-ledger-w226.log` | **0 errors** — implemented **G 78 · INV 44 · BR 108**, reservations 8 phases/2 ids, 68 phase docs scanned, 95 claim ids, 2,517 reference ids |
| `cli-permissions-drift-w226.log` | **matrix 467 = seed 467** — zero drift (the §3.38 number) |
| `cli-i18n-parity-w226.log` | **ar = en = 10,818 keys**, no empty values |
| `cli-mobile-i18n-w226.log` | **ar = en = 371 keys**, no empty values |
| `cli-mobile-tokens-w226.log` | **parity 130/130 + derivations 50/50** — canonical ⊆ mobile, RN adaptations derive from canonical values |
| `cli-token-contrast-w226.log` | **all §16 pairs pass the AA floor** (29 PASS pairs; gray-400 placeholder 2.54:1 the documented EXEMPT-inactive; two informational WARNs on documented-vs-computed drift for danger-700 6.47:1 / info-700 6.7:1 — decision-record notes, both still PASS) |
| `cli-ui-catalog-w226.log` | **39 component exports ↔ 62 catalog rows** — export↔row parity green |
| `cli-capabilities-matrix-w226.log` | rows **PASS 25 · DEFERRED 3 · n/a 16**; cells **PASS 42 · DEFERRED 8 · online-only 18** — matrix ↔ fixture agree |
| `cli-observability-w226.log` | **19 alerts linked / 11 dashboards / 37 metrics conformant** / retention documented / **redaction fail-closed** |
| `cli-deps-w226.log` | **11 manifests · 0 prod violations · 0 dev warnings** |
| `cli-no-fabricated-rates-w226.log` | **0 numeric rate literals** across **63 files / 16,140 lines** (statutory-zero carriers exempt) |
| `cli-validate-manifests-w226.log` | **13/13 industry manifests valid** against industries/README §3 (unique ids, semver, non-empty feature keys) |
| `cli-desktop-shell-w226.log` | **desktop-shell PASS** — 16 DesktopBridge members ↔ 15 Rust `#[tauri::command]` fns ↔ 15 generate_handler! registrations, reverse parity, 2/2 manifest routes, no key material (the Rust crate compiles in the desktop-release CI job) |
| `cli-mobile-shell-w226.log` | **mobile-shell PASS** — 9 toolchain packages at the DR-P22-01 pins, 11/11 screens registered (no orphans), 139 imports validated, native/ never in the lockfile (the expo toolchain compiles in the mobile-release CI job) |
| `cli-depcruise-w226.log` | **0 dependency violations — 3,259 modules / 24,208 dependencies cruised** |
| `cli-history-secrets-w226.log` | the FINALIZE verdict: **0 violations · 14,206 allowlisted fixture hits across 13 documented allowlist paths** — 207/581 commits sampled (last 200 + 16 tag anchors phase/046–061), coverage asserted EXACT; the authoritative full-history gate = the CI gitleaks job |

### D2. The history-secrets slices + state — 7 files

`cli-history-secrets-slice-1-w226.log` (35 commits · 0 raw hits · 2,895
allowlisted) · `…slice-2…` (35 · 0 · 2,618) · `…slice-3…` (35 · 0 · 2,308) ·
`…slice-4…` (34 · 0 · 2,179) · `…slice-5…` (34 · 0 · 2,176) · `…slice-6…`
(34 · 0 · 2,030) — the six cold-window slices whose parsed sums are the
finalize's 207 commits / 14,206 allowlisted; `history-secrets.state.jsonl`
the resume state (207 per-commit records, per-commit allowlist counts + hits,
from the head `b4becb6d` back through the 16 tag anchors).

### D3. The boundary negatives (the teeth proofs) — 3 files

| file | proves |
|---|---|
| `boundary-negative-eslint-w226.log` | the ESLint boundary's teeth: the linter exits **1** on the committed violating fixture (`✖ 1 problem — boundaries/element-types`, apps-web→apps-api), HARNESS_EXIT 0 — enforcement ACTIVE (DEPENDENCY_RULES.md §3) — the W-225 deferral closed |
| `boundary-negative-i18n-w226.log` | the parity checker's teeth: it FAILS its committed drifting fixture — `missing in en: shell.empty` + `empty values: shell.empty`, **2 parity violations, CHECKER_EXIT=1** (NFR-001), HARNESS_EXIT 0 |
| `boundary-negative-ui-w226.log` | the four UI rules' teeth: the UI fixture's **8 errors** (no-raw-radix · no-physical-direction ×4 · no-raw-design-values ×2 · no-unused-expressions, exit 1) + the app fixture's **1 error** (erp-ui/import-path deep import, exit 1) — all four rules fail their fixtures, HARNESS_EXIT 0 |

## E. The closing files (this commit) — 2 files

| file | proves |
|---|---|
| `GATES-SUMMARY.md` | the full-wave gate table — every step's every parsed number, every row citing its log |
| `README.md` | this envelope index — every file + what it proves |

**The wave's totals at a glance**: DB 6,304/6,304 (50/50 parts + the ×2 chain
proofs) · battery 3,394/3,394 · typecheck 8/8 · lint 8/8 · 20 CLI gates GREEN
· 3 boundary negatives with their teeth proven. NOT production approval —
تسليم لا قبول.
