# PHASE-062 W-226 (T-17 — THE FULL LOCAL GATES) — THE GATES SUMMARY

The full-wave gate table: every gate the wave ran, every parsed number, every
log cited. House law throughout: every verdict is parsed from the vitest/CLI
summary lines of the named log — NEVER the exit codes alone (the W-170 law,
the vitest 3.2.7 exit-0 pathology; see `db-chunk-a2-RED2.log` for the proof:
`EXIT=0 VERDICT=RED(exit=0 summary=1)` — the summary parse catches what the
exit code lies about). All logs live in this directory unless a commit is
cited. Wave date: 2026-12-15. Gates head: `b4becb6d` (steps 1–3 committed as
`37473640` · `20a0e82e` · `b4becb6d`; step 4 — the CLI family + this closure —
lands this file).

## THE WAVE IN ITS FOUR STEPS (all committed + pushed)

| step | commit | scope | verdict |
|---|---|---|---|
| 1 — boot-check | `37473640` | install + binary floor + the 156 recount | GREEN |
| 2 — DB gates | `20a0e82e` | 20 isolates + chain-from-zero ×2 + 30 chunks + THE CATCH + the fix | 6,304/6,304 GREEN |
| 3 — battery/typecheck/lint | `b4becb6d` | 8-package unit battery + tsc + eslint | 3,394/3,394 · 8/8 · 8/8 GREEN |
| 4 — CLI family + boundary negatives + closure | this commit | every CLI incl. depcruise + the 3 boundary negatives + the evidence envelope | 20 gates GREEN · teeth proven |

## [1] STEP 1 — THE BOOT CHECK (log: `boot-check-w226.log`, commit `37473640`)

- **THE INSTALL**: `pnpm install --frozen-lockfile` — +1,488 packages, REUSED
  1,488, DOWNLOADED 0 (every package hardlinked from the 1.3G store; the
  lockfile verified byte-identical to the sibling clone first), Done in 6.2s;
  node_modules 1.4G at a ~62 MB disk cost; RAM 2,410 MB available unchanged.
- **THE CHROMIUM FLOOR**: chromium-headless_shell-1248 (the 1.64.1 pin's
  revision) present, cache steady 891M, INSTALLATION_COMPLETE exit 0 + the
  LAUNCH PROOF — a headless `chromium.launch()` through the api's own
  playwright booted, rendered, closed clean (the zatca-qr-decode §0a RED class
  cannot re-hit).
- **THE BINARY FLOOR**: tsx v4.23.15 · drizzle-kit v0.31.11 (drizzle-orm
  v0.45.4) · embedded-postgres 16.14.0-beta.17 + its linux-x64 native package
  (the chain-from-zero ×2 + the full DB sweep have their engine) · vitest
  3.2.7 · turbo 2.11.10 · eslint 9.39.5 · dependency-cruiser 16.10.4 ·
  prettier 3.9.10 · tsc 5.9.3 — every gates-wave binary resolves.
- **THE 156 RECOUNT** (the W-225 step-3 deferral discharged exactly as its log
  scheduled): REPORT_CONTRACTS **156** · unique ids **156** ·
  REGISTERED_PHASE_WINDOW **61** — the doc-pinned numbers verified at code
  level, zero drift.

## [2] STEP 2 — THE DB GATES (commit `20a0e82e`; harness: `sweep-w226.sh` / `run-part.sh` / `parts.json`; progress: `progress-w226.log`; the run: `sweep-w226.out`)

### Phase 1 — the 20 isolates, standalone-first: 20/20 GREEN, **132/132** tests
(logs: `db-isolate-*.log` ×20 — soak 1 · fcm 8 · email 5 · cmms-sweep 4 ·
quality-sweep 4 · trade-sweep 6 · workflow-sweep 9 · guarantees-sweep 5 ·
tax-sweep 4 · webhook-sweep 11 · store-import 12 · carrier-poll 8 ·
bank-feed-fetch 5 · schedule-delivery-sweep 6 · alert-eval-sweep 6 ·
kpi-snapshot-sweep 4 · retention-sweep 7 · ldap-sync 13 · fraud-eval-sweep 6 ·
pos-explain 8).

### Phase 2 — the chain-from-zero proofs ×2: BOTH GREEN, BOTH IDENTICAL
(logs: `chain-from-zero-preflight.log`, `chain-from-zero-1.log`, `chain-from-zero-2.log`; harness: `chain-from-zero-w226.mjs`)
- **CHAIN_228_APPLIED — applied 228 = journal 228 = schema_version 228**, in
  BOTH runs, from a zero scratch database.
- The **0228 EIGHT-keys + FOUR-flags proof**: permissions_total=**467** ·
  eight_keys=**8** · owner=8 / accountant=1 / sales=1 · business and
  enterprise each [ux.excellence_suite, ux.print_studio,
  platform.theming.branding, platform.theming.locales] · starter the declared
  neutral zero (the F1 law).
- UX tables live **12/12** (ALL TWELVE) · `[check-rls] OK — 484 catalog
  tables` · SCRATCH_STOPPED exit=0, both runs.

### Phase 3 — the 30 chunk parts: 30/30 GREEN, **6,172/6,172** tests
(logs: `db-chunk-*.log` + `db-e1-pos-retail.log` + `db-e2-ux-foundation.log`)

| part | tests | part | tests | part | tests |
|---|---|---|---|---|---|
| smoke | 2,754 | a9 | 140 | a18 | 213 |
| a1 | 188 | a10 | 171 | b1 | 111 |
| a2 | 146 | a11 | 167 | b2 | 63 |
| a3 | 178 | a12 | 178 | b3 | 64 |
| a4 | 143 | a13 | 204 | c1 | 70 |
| a5 | 156 | a14 | 157 | c2 | 15 |
| a6 | 190 | a15 | 172 | d1 | 28 |
| a7 | 115 | a16 | 140 | d2 | 21 |
| a8 | 105 | a17 | 158 | d3 | 23 |
| e1-pos-retail | 60 | e2-ux-foundation | 21 | d4 | 21 |

- smoke 2,754 **incl. the identity-isolation A1–A10 re-proof 2,735** (over the
  484-table registry) · a14 157 **incl. rls-attacks 9/9** · e2-ux-foundation
  21 carries **U1–U8** (the A1–A10 registry arm, the FOUR extensions, the
  category widening, the constraint floors, RLS A2/A3, the grants A5, the 0228
  EIGHT keys + FOUR flags at drift 467, **the OA-06 EXPLAIN budgets P1–P5**).

### The grand total (phases 1+3): **6,304 / 6,304** — 0 failed · 0 skipped · 0
todo (the W-205 skip floor) · 50/50 parts GREEN · plus the two chain proofs
with all their assertions.

### THE CATCH — the W-216 RecordPlaneController DI regression (the fix story)
- **The red**: 15 parts RED at the first sweep (isolate-soak, isolate-fcm,
  isolate-webhook-sweep + chunks a1 a2 a4 a5 a6 a9 a10 a11 a14 a17 c1 c2 —
  first logs preserved as `*-RED.log`; the standalone rerun pass preserved at
  `rerun-red-w226.sh` + `rerun-red-w226.out`, all 15 STILL RED — a real
  product failure, not a flake).
- **The root cause**: RecordPlaneController's constructor injection WITHOUT an
  explicit `@Inject(RecordPlaneService)` — emitDecoratorMetadata is absent
  under vitest/vite esbuild, the DI token resolved undefined, NestJS init
  crashed the worker (ERR_IPC_CHANNEL_CLOSED, no summaries — see
  `db-isolate-soak-RED.log` for the class specimen).
- **Why it slipped**: NO DB window ran in the W-209…W-224 waves (the
  W-221/W-223/W-224 no-local-PostgreSQL class — every wave disclosed its DB
  gates as riding W-226; this wave was the first DB window since the W-216
  record-plane code landed).
- **The fix** (four code sites, committed with step 2): (1) the explicit
  `@Inject` at the controller; (2) the W-220 WS-adapter harness mount — 36
  `__db__` spec files mount the WsAdapter (the app bootstrap mounts it, the
  test harness did not — the realtime requirement); (3) the a6
  identity-flows **459 → 467** grants-pin reconciliation + the tenant
  white-label pair exclusion (matrix §3.38); (4) the second catch below.
- **THE SECOND CATCH** (preserved at `db-chunk-a2-RED2.log` +
  `progress-w226.log`): the post-fix re-sweep's ONLY red —
  `api-key-lifecycle.db.spec.ts:249` "expected 467 to be 459" — NOT a product
  failure (the catalog IS 467: matrix §3.38, the 0228 seed, the drift CLI
  467 = 467, both chain runs, and the sibling identity-flows pin all hold
  467). The site lagged the same no-DB-window waves AND sat MASKED behind the
  DI worker crash (the pin never even ran pre-fix — `db-chunk-a2-RED.log`
  shows ERR_IPC_CHANNEL_CLOSED, no summary). The W-157/W-170/W-205
  pin-site-lag class, this site's FIFTH lag — fixed at the claim site with
  the dated note, repo-scanned clean of any other 459 pin, re-run strictly
  sequentially standalone: **GREEN — Test Files 20/20 · Tests 146/146**.
- **The re-run discipline**: the post-fix FULL re-sweep re-ran all 50 parts
  fresh (01:05–01:27 UTC, ~22 min, `sweep-w226.out`) so every green log sits
  at the fixed tree; the pre-fix failures preserved as `*-RED.log` ×16.

## [3] STEP 3 — THE UNIT BATTERY + TYPECHECK + LINT (commit `b4becb6d`)

**THE BATTERY — 8 packages, SEQUENTIAL, 3,394/3,394 GREEN, 0 failed · 0
skipped · 0 todo** (logs: `unit-<pkg>-w226.log` ×8):

| package | verdict | files | duration |
|---|---|---|---|
| api | 1,643/1,643 | 133 | 70.10s |
| web | 893/893 | 148 | 155.28s |
| mobile | 398/398 | 28 | 28.99s |
| desktop | 274/274 | 16 | 5.63s |
| contracts | 64/64 | 3 | 1.10s |
| ui | 48/48 | 3 | 2.67s |
| domain-core | 38/38 | 6 | 1.44s |
| sync-core | 36/36 | 5 | 2.02s |

Every per-package number EXACTLY at the W-224 expectation (the step-2 fix
touched 1 production controller + DB-only spec files — the unit counts held,
zero drift); the known flake classes did NOT re-hit (print-studio GREEN on
the first window; web clean with its memory headroom).

**TYPECHECK 8/8 GREEN** (log: `typecheck-w226.log`) —
`NODE_OPTIONS=--max-old-space-size=2560 pnpm typecheck --force
--concurrency=1` → Tasks: 8 successful, 8 total, 1m24.127s, 0 cached, zero
error lines, ZERO exit-137 (the W-170/W-192 SIGKILL class did not re-hit with
the preview non-resident).

**LINT 8/8 GREEN** (log: `lint-w226.log`) — the same shape → Tasks: 8
successful, 8 total, 1m0.020s, 0 cached, zero error/failed lines (the W-224
repaired classes stayed fixed).

## [4] STEP 4 — THE CLI FAMILY (20 gates, every verdict line parsed from its log's tail; timestamps 02:37–03:06 UTC)

| gate | verdict (parsed) | log |
|---|---|---|
| docs:validate | **35/35 checks passed** | `cli-docs-validate-w226.log` |
| check:id-ledger | **0 errors, 0 warnings** — implemented **G 78 · INV 44 · BR 108** · reservations 8 phases/2 ids · 68 phase docs · 95 claim ids · 2,517 reference ids | `cli-id-ledger-w226.log` |
| check:permissions-drift | **matrix 467 keys = seed 467 keys** — zero drift | `cli-permissions-drift-w226.log` |
| check:i18n-parity | **ar = en = 10,818 keys**, no empty values | `cli-i18n-parity-w226.log` |
| check:mobile-i18n | **ar = en = 371 keys**, no empty values | `cli-mobile-i18n-w226.log` |
| check:mobile-tokens | **parity 130/130 + derivations 50/50** — canonical ⊆ mobile on every token family | `cli-mobile-tokens-w226.log` |
| check:token-contrast | **all §16 pairs pass the AA floor** (29 PASS pairs + the one documented EXEMPT: gray-400 placeholder 2.54:1, inactive use) | `cli-token-contrast-w226.log` |
| check:ui-catalog | **39 component exports ↔ 62 catalog rows** — export↔row parity green | `cli-ui-catalog-w226.log` |
| check:capabilities-matrix | rows: **PASS 25 · DEFERRED 3 · n/a 16**; cells: **PASS 42 · DEFERRED 8** (annotated 0 + matrix-derived 8) · **online-only 18** · — 108; matrix ↔ fixture agree (fixture 42 rows: implemented 42, deferred 0) | `cli-capabilities-matrix-w226.log` |
| check:history-secrets | **0 violations** · **14,206 allowlisted** fixture hits across **13 documented allowlist paths** · 207/581 commits sampled (last 200 + 16 tag anchors phase/046…061), coverage asserted EXACT | `cli-history-secrets-w226.log` |
| check:observability | **19 alerts linked / 11 dashboards / 37 metrics conformant** / retention documented (30 d hot / 1 y cold) / **redaction fail-closed** | `cli-observability-w226.log` |
| check:deps | **11 manifests · 0 prod violations · 0 dev warnings** | `cli-deps-w226.log` |
| check:no-fabricated-rates | **0 numeric rate literals** across **63 files / 16,140 lines** (statutory-zero carriers exempt) | `cli-no-fabricated-rates-w226.log` |
| validate:manifests | **13/13 manifests valid** against industries/README §3 (ids unique, versions semver, required_feature_keys non-empty) | `cli-validate-manifests-w226.log` |
| check:desktop-shell | **PASS** — 16 contract members ↔ 15 Rust commands ↔ 15 registrations, reverse parity, 2/2 manifest routes, no key material | `cli-desktop-shell-w226.log` |
| check:mobile-shell | **PASS** — 9 toolchain packages at the DR-P22-01 pins, 11/11 screens registered no orphans, 139 imports validated, native/ never in the lockfile | `cli-mobile-shell-w226.log` |
| lint:depcruise | **0 dependency violations** — **3,259 modules / 24,208 dependencies cruised** | `cli-depcruise-w226.log` |
| boundary:negative-test | **teeth proven** — ESLint exits **1** on the committed violating fixture (`✖ 1 problem`), HARNESS_EXIT 0 | `boundary-negative-eslint-w226.log` |
| boundary:negative-i18n-test | **teeth proven** — the checker FAILS its drifting fixture: `missing in en: shell.empty` + `empty values`, **2 parity violations, CHECKER_EXIT=1**, HARNESS_EXIT 0 | `boundary-negative-i18n-w226.log` |
| boundary:negative-ui-test | **teeth proven** — all **four rules** fail their fixtures (no-raw-radix · no-physical-direction · no-raw-design-values · import-path): UI fixture **8 errors** (exit 1) + app fixture **1 error** (exit 1), HARNESS_EXIT 0 | `boundary-negative-ui-w226.log` |

**history-secrets slicing** (the six slice logs, one cold window each — the
sum is the finalize's numbers): slice 1/6: 35 commits, 0 raw hits, 2,895
allowlisted · 2/6: 35 · 0 · 2,618 · 3/6: 35 · 0 · 2,308 · 4/6: 34 · 0 ·
2,179 · 5/6: 34 · 0 · 2,176 · 6/6: 34 · 0 · 2,030 — **total 207 commits, 0
raw hits, 14,206 allowlisted** (logs: `cli-history-secrets-slice-1…6-w226.log`;
resume state: `history-secrets.state.jsonl`, 207 per-commit records). The
authoritative full-history gate remains the CI gitleaks job (ci.yml); this
local substitute documents the pattern set + the fixture allowlist — the
finalize log says so itself.

## THE WAVE'S HONEST-DISCLOSURE INDEX (full text in `../phase062-plan/w226-full-local-gates.log`)

1. THE CATCH: the W-216 DI regression (above, §2) — including the waves it
   slipped through (NO DB window in W-209…W-224).
2. THE SECOND CATCH: the 459 → 467 pin reconciliation (above, §2).
3. The WS-adapter harness mounts (36 `__db__` specs).
4. The sandbox container RESET between step 3 and step 4 (the first step-4
   attempt left zero artifacts; the recovery verified remote main =
   b4becb6d, re-cloned, cold-reinstalled node_modules — 24.1s, store 1.3G).
5. The preview found already-down at step-3's window opening + the canonical
   `.zcripts/dev.sh` restoration (disclosed in step-3's commit `b4becb6d`).
6. The W-225 ESLint boundary-negative deferral closed here (the two
   ESLint-driven negatives needed the install; W-225's log scheduled them
   onto W-226 — both ran green this step).
7. The token-contrast WARNs (informational, both pairs still PASS AA):
   danger-700 computed 6.47 vs documented ~5.9 and info-700 computed 6.7 vs
   documented ~6.3 — token-drift decision-record notes, carried verbatim.

NOT production approval — تسليم لا قبول.
