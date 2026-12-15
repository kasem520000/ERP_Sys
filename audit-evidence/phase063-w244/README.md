# PHASE-063 W-244 (T-14 — THE FULL LOCAL GATES) — THE EVIDENCE ENVELOPE

The wave's evidence index: every file in this directory + what it proves.
**132 evidence files — 107 committed at the wave's first three parts
(commits `f75ea55b` · `1a9d81ac` · `44dd303c`) + 25 landed by this closeout
commit (the 22 part-3 CLI logs + the history-secrets state file + the two
closing files)** — plus the wave's own narrative log
`../phase063-plan/w244-full-local-gates.log` (this commit). Wave heads: the
DB sweep + the 0232 fix at `f75ea55b` · the battery/typecheck/lint at
`1a9d81ac` · the depcruise catch + the extraction + the boundary negatives
at `44dd303c` · the CLI evidence + the closure at this commit. Wave date:
2026-12-15. Every verdict parsed from the vitest/CLI summary lines of the
named log — never the exit codes alone (the W-170 law).

## A. Part 1 — the DB sweep + THE CATCH + the 0232 fix (commit `f75ea55b`) — 87 files

### A1. The sweep harness + the run ledgers — 10 files

| file | proves |
|---|---|
| `sweep-w244.sh` | the 3-phase sweep driver (isolates-first → chain ×2 → the 36 chunk parts) |
| `run-part.sh` | the part-runner (embedded-PG boot per part, the hardened parsed-summary verdict law — `VERDICT=GREEN/RED(exit=N summary=M)` appended by the same parse, the vitest-under-DB-config exit-code pathology hardened against) |
| `parts.json` | the 56-part discipline (the 20 isolates + smoke + a1–a18 + b1–b3 + c1–c2 + d1–d4 + e1–e8) |
| `sweep-w244.out` | the FIRST full master sweep 21:41:02–22:03:16 — the parsed per-part verdicts incl. the EIGHT RED chunks |
| `sweep-w244-fixed.out` | the SECOND full master sweep at the fixed head 22:28:16–22:51:36 — every part's parsed GREEN line (the 36 chunks 6,257/6,257 · the chain 232 ×2 · the isolates 19/20 with the soak red) |
| `confirm-red-w244.sh` + `confirm-red-w244.out` | the confirmation pass driver + its verdicts: all EIGHT RED chunks DETERMINISTIC standalone at the untouched head, "flakes: NONE" |
| `rerun-red-w244.sh` + `rerun-red-w244.out` | the post-fix rerun pass 22:20:47–22:28:09 — ALL 8/8 GREEN standby-style at the fixed head |
| `progress-w244.log` | the wave's running ledger (the full timeline 21:41→23:44): both sweeps, the catch triage, the fix, the soak adjudication VERBATIM, the evidence-slip disclosure, the part-2/3 closures |

### A2. The chain-from-zero proofs — 4 files

| file | proves |
|---|---|
| `chain-from-zero-preflight.log` | the scratch-PG boot + journal preconditions before run 1 |
| `chain-from-zero-1.log` | RUN 1 (fixed head): CHAIN_232_APPLIED — schema_version=232 = journal=232 · the 0231 grants permissions_total=472, five_keys=5, owner=5/accountant=2/sales=0 · the flags proof (business + enterprise each the six-key localization family incl. `localization.hijri.prayer_hints`; starter the F1 zero `[]`; hyphenated-0231-key-remains-on=[NONE]) · check-rls OK 489 catalog tables · SCRATCH_STOPPED exit=0 |
| `chain-from-zero-2.log` | RUN 2: the identical proof — CHAIN_232_APPLIED · 232 = 232 (the ×2 law: the chain is deterministic, twice in a row) |
| `chain-from-zero-w244.mjs` | the harness itself (scratch embedded-PG boot → migrate → journal/schema asserts → grants/flags asserts → clean shutdown) |

### A3. The 20 isolates (post-adjudication GREEN) + the soak RED2 specimen — 21 files

`db-isolate-soak.log` (1 — the FINAL GREEN on the settled box: queue-health
baseline-depth=1 sampled max=3 last=0 failed 0/0, margin 2 BELOW the floor
· heap-drift ratio 1.000 · 5xx=0/449, total ops=745 over 200s) ·
`db-isolate-soak-RED2.log` (the adjudication's STILL-RED specimen — maxDepth
7 vs floor 5, `EXIT=0 VERDICT=RED(exit=0 summary=1)`, the W-170 law's own
proof) · `db-isolate-fcm.log` (8) · `db-isolate-email.log` (5) ·
`db-isolate-cmms-sweep.log` (4) · `db-isolate-quality-sweep.log` (4) ·
`db-isolate-trade-sweep.log` (6) · `db-isolate-workflow-sweep.log` (9) ·
`db-isolate-guarantees-sweep.log` (5) · `db-isolate-tax-sweep.log` (4) ·
`db-isolate-webhook-sweep.log` (11) · `db-isolate-store-import.log` (12) ·
`db-isolate-carrier-poll.log` (8) · `db-isolate-bank-feed-fetch.log` (5) ·
`db-isolate-schedule-delivery-sweep.log` (6) ·
`db-isolate-alert-eval-sweep.log` (6) · `db-isolate-kpi-snapshot-sweep.log`
(4) · `db-isolate-retention-sweep.log` (7) · `db-isolate-ldap-sync.log` (13)
· `db-isolate-fraud-eval-sweep.log` (6) · `db-isolate-pos-explain.log` (8) —
**132/132 isolate tests GREEN** across the two sweeps (sweep #1: 20/20;
sweep #2: 19/20 + the soak's adjudicated settled-box GREEN).

### A4. The 36 chunk parts, post-fix GREEN — 36 files

`db-chunk-smoke.log` (2,784) · `db-chunk-a1.log` (188) · `db-chunk-a2.log`
(146) · `db-chunk-a3.log` (178) · `db-chunk-a4.log` (143) · `db-chunk-a5.log`
(156) · `db-chunk-a6.log` (190) · `db-chunk-a7.log` (115) · `db-chunk-a8.log`
(105) · `db-chunk-a9.log` (140) · `db-chunk-a10.log` (171) · `db-chunk-a11.log`
(167) · `db-chunk-a12.log` (178) · `db-chunk-a13.log` (204) · `db-chunk-a14.log`
(157) · `db-chunk-a15.log` (172) · `db-chunk-a16.log` (140) · `db-chunk-a17.log`
(158) · `db-chunk-a18.log` (213) · `db-chunk-b1.log` (111) · `db-chunk-b2.log`
(63) · `db-chunk-b3.log` (64) · `db-chunk-c1.log` (70) · `db-chunk-c2.log`
(15) · `db-chunk-d1.log` (28) · `db-chunk-d2.log` (21) · `db-chunk-d3.log`
(23) · `db-chunk-d4.log` (21) · `db-e1-pos-retail.log` (60) ·
`db-e2-ux-foundation.log` (21) · `db-e3-localization-foundation.log` (18) ·
`db-e4-season-packs.log` (13) · `db-e5-season-comparison.log` (5) ·
`db-e6-islamic-finance.log` (8) · `db-e7-islamic-finance-g79.log` (5) ·
`db-e8-yemen-worksheets.log` (6) — **36/36 GREEN, 6,257/6,257** (0 failed ·
0 skipped · 0 todo, the W-205 skip floor).

### A5. The eight first-failure RED copies — 8 files

`db-chunk-a2-RED.log` (Tests 14 failed \| 111 passed \| 21 skipped (146) · 27
ck_entitlements_feature_key_shape occurrences) · `db-chunk-a4-RED.log` (84
passed \| 59 skipped (143) · 30) · `db-chunk-a5-RED.log` (14 failed \| 131
passed \| 11 skipped (156) · 45) · `db-chunk-a6-RED.log` (178 passed \| 12
skipped (190) · 3) · `db-chunk-a11-RED.log` (146 passed \| 21 skipped (167)
· 6) · `db-chunk-a14-RED.log` (140 passed \| 17 skipped (157) · 6) ·
`db-chunk-a17-RED.log` (18 failed \| 140 passed (158) · 14) ·
`db-chunk-c1-RED.log` (4 failed \| 66 passed (70) · 9) — **140
constraint-violation occurrences across the eight**, the hyphenated-key
cascade's own specimens, preserved per the re-run discipline so every green
log above sits at the fixed tree.

### A6. The confirmation-pass logs — 8 files

`confirm-red-chunk-a2.log` (14 failed \| 1 passed \| 21 skipped (36)) ·
`confirm-red-chunk-a4.log` (59 skipped (59)) · `confirm-red-chunk-a5.log`
(14 failed \| 1 passed \| 11 skipped (26)) · `confirm-red-chunk-a6.log` (12
skipped (12)) · `confirm-red-chunk-a11.log` (21 skipped (21)) ·
`confirm-red-chunk-a14.log` (17 skipped (17)) · `confirm-red-chunk-a17.log`
(18 failed \| 2 passed (20)) · `confirm-red-chunk-c1.log` (4 failed \| 1
passed (5)) — the standalone re-runs at the UNTOUCHED head proving all eight
DETERMINISTIC (never sweep-environment flakes) BEFORE any fix was written.

## B. Part 2 — the unit battery + typecheck + lint (commit `1a9d81ac`) — 10 files

| file | proves |
|---|---|
| `unit-api-w244.log` | api **145 files / 1,792 passed (1,792)** · 76.57s |
| `unit-web-w244.log` | web **175 / 1,069** · 184.73s |
| `unit-mobile-w244.log` | mobile **28 / 398** · 28.23s |
| `unit-desktop-w244.log` | desktop **16 / 274** · 5.55s |
| `unit-contracts-w244.log` | contracts **3 / 70** · 1.15s |
| `unit-ui-w244.log` | ui **3 / 48** · 2.83s |
| `unit-domain-core-w244.log` | domain-core **6 / 38** · 1.42s |
| `unit-sync-core-w244.log` | sync-core **5 / 36** · 2.18s |
| `typecheck-w244.log` | **Tasks: 8 successful, 8 total** · 1m24.101s · 0 cached (the --force law) · zero error lines |
| `lint-w244.log` | **Tasks: 8 successful, 8 total** · 59.89s · 0 cached · zero error/warning lines |

— the battery grand total **381 files / 3,725 passed / 3,725** (0 failed ·
0 skipped · 0 todo), every per-package number EXACTLY at the W-243+0232
baselines (vs W-226's 3,394: api +149 · web +176 · contracts +6 — the
061–063 increments, +331).

## C. Part 3a — the depcruise catch + the extraction fix + the boundary negatives (commit `44dd303c`) — 10 files

| file | proves |
|---|---|
| `cli-depcruise-w244-RED.log` | the catch's own specimen: `error no-circular: localization-errors.ts → season-packs.ts → umm-alqura.ts → localization-errors.ts` · 1 violation · **3,366 modules / 24,888 dependencies** · exit 1 — the W-236-introduced cycle first surfaced here (no 061–063 window had re-run the gate) |
| `cli-depcruise-w244.log` | the green re-run at the fixed head: `✔ no dependency violations found (**3,367 modules, 24,890 dependencies** cruised)` — the module-count move 3,366 → 3,367 (the new season-status leaf) · 24,888 → 24,890 (the two fresh edges into it) |
| `api-battery-w244-cycle-fix.log` | the re-proof FULL api battery at the fixed head: **Test Files 145 passed (145) · Tests 1,792 passed (1,792)** · 75.29s — EXACTLY the baseline, zero drift (the extraction's importers untouched, proven) |
| `api-typecheck-w244-cycle-fix.log` | the api typecheck re-proof: the pinned heap-2560 direct `tsc --noEmit -p tsconfig.json` — **exit 0, ZERO diagnostics, FIRST RUN** |
| `api-lint-w244-cycle-fix.log` | the api lint re-proof: `eslint .` — **exit 0, zero errors/warnings** |
| `localization-suites-w244-cycle-fix.log` | the touched localization suites standalone: season-packs.spec + prayer-times.spec together **2 files / 29 tests GREEN** exit 0 |
| `db-e3-foundation-w244-cycle-fix.log` | the e3 localization-foundation DB spec (the 0232 hyphen-pin owner) standalone on the sequential embedded PostgreSQL 16: **1 file / 18 tests GREEN** exit 0, the hyphen pins INTACT, clean boot + clean teardown, zero /tmp/erp-* orphans — the extraction never touches the DB plane |
| `boundary-negative-test-w244.log` | the ESLint boundary's teeth: "PASS: ESLint exited 1 on the violating fixture (expected failure)" + "Boundary enforcement is active (DEPENDENCY_RULES.md §3)" — the fixture's exit 1 BY DESIGN, HARNESS_EXIT 0 |
| `boundary-negative-ui-test-w244.log` | the four UI rules' teeth: "NEGATIVE-UI-RULES: all four rules fail their fixtures (proof complete)" |
| `boundary-negative-i18n-test-w244.log` | the parity checker's teeth: "NEGATIVE-I18N: parity checker fails its drifting fixture (proof complete)" |

(the code half of part 3a — the three tree files `season-status.ts` (new
leaf) + `season-packs.ts` (re-export) + `localization-errors.ts` (imports
the leaf) — rides the same commit outside this envelope.)

## D. The part-3 CLI family (this closeout commit) — 22 logs + the state file

### D1. The fifteen standing CLI gates — 15 files

| file | proves |
|---|---|
| `cli-docs-validate-w244.log` | **35/35 docs checks passed** (links, manifests, phase refs, DEF/CD/AD registers, the 68-phase corpus, the v3.0/v3.1/v3.2 layers, 495 markdown files under docs/) |
| `cli-id-ledger-w244.log` | **0 errors, 0 warnings** — implemented **G 79 · INV 44 · BR 108**, reservations 8 phases/1 id, 68 phase docs, 95 claim ids, 2,517 reference ids |
| `cli-permissions-drift-w244.log` | **matrix 472 = seed 472** — zero drift (UNCHANGED through the 0232 data-only fix) |
| `cli-i18n-parity-w244.log` | **ar = en = 11,104 keys**, no empty values |
| `cli-mobile-i18n-w244.log` | **ar = en = 371 keys**, no empty values |
| `cli-mobile-tokens-w244.log` | **parity 130/130 + derivations 50/50** — canonical ⊆ mobile, RN adaptations derive from canonical values |
| `cli-token-contrast-w244.log` | **all §16 pairs pass the AA floor** (29 PASS pairs; gray-400 placeholder 2.54:1 the documented EXEMPT-inactive; two informational WARNs on documented-vs-computed drift — danger-700 6.47:1 / info-700 6.7:1, decision-record notes, both still PASS) |
| `cli-ui-catalog-w244.log` | **39 component exports ↔ 62 catalog rows** — export↔row parity green |
| `cli-capabilities-matrix-w244.log` | rows **PASS 25 · DEFERRED 3 · n/a 16**; cells **PASS 42 · DEFERRED 8 · online-only 18 · — 108** — matrix ↔ fixture agree |
| `cli-history-secrets-w244.log` | the FINALIZE verdict: **0 violations · 15,256 allowlisted** fixture hits across **13 documented allowlist paths** — **209/625 commits sampled** (last 200 + 17 tag anchors phase/046–062), coverage asserted EXACT; the authoritative full-history gate = the CI gitleaks job |
| `cli-observability-w244.log` | **19 alerts linked / 11 dashboards / 37 metrics conformant** / retention documented / **redaction fail-closed** |
| `cli-deps-w244.log` | **11 manifests · 0 prod violations · 0 dev warnings** |
| `cli-no-fabricated-rates-w244.log` | **0 numeric rate literals** across **63 production files / 16,140 lines** (the statutory-zero carriers exempt) |
| `cli-validate-manifests-w244.log` | **13/13 industry manifests valid** against industries/README §3 (unique ids, semver versions, non-empty required_feature_keys) |
| `cli-desktop-shell-w244.log` | **desktop-shell PASS** — 16 DesktopBridge members ↔ 15 Rust `#[tauri::command]` fns ↔ 15 generate_handler! registrations, reverse parity, 2/2 manifest routes, no key material (the Rust crate compiles in the desktop-release CI job) |
| `cli-mobile-shell-w244.log` | **mobile-shell PASS** — 9 toolchain packages at the DR-P22-01 pins, 11/11 screens registered (no orphans), 139 imports validated, native/ never in the lockfile (the expo toolchain compiles in the mobile-release CI job) |

### D2. The history-secrets slices + the resume state — 7 files

`cli-history-secrets-slice-1-w244.log` (35 commits · 0 raw hits · 2,977
allowlisted) · `…slice-2…` (35 · 0 · 2,921) · `…slice-3…` (35 · 0 · 2,710) ·
`…slice-4…` (35 · 0 · 2,366) · `…slice-5…` (35 · 0 · 2,252) · `…slice-6…`
(34 · 0 · 2,030) — the six cold-window slices whose parsed sums are the
finalize's **209 commits / 0 raw hits / 15,256 allowlisted**;
`history-secrets.state.jsonl` the resume state (209 per-commit records,
per-commit allowlist counts + hits, from the head back through the 17 tag
anchors phase/046–062).

## E. The closing files (this commit) — 2 files

| file | proves |
|---|---|
| `GATES-SUMMARY.md` | the full-wave gate table — every part's every parsed number, every row citing its log |
| `README.md` | this envelope index — every file + what it proves |

— plus the wave's narrative log `../phase063-plan/w244-full-local-gates.log`
(the house W-226 format: the header, the complete gates story, THE HONEST
DISCLOSURES verbatim — the hyphenated-key catch, the 0232 fix, the 140
violations, the confirm/rerun discipline, the soak load-flake adjudication,
the evidence-slip, the depcruise cycle catch + the extraction + the
module-count move, the STOP-branch history, the agent-expiry class, the
soak's forward margin note).

**The wave's totals at a glance**: the chain **232** ×2 from zero · the DB
suite **6,257/6,257** across the 36 chunk parts + **132/132** isolate tests
· the battery **3,725/3,725** (381 files) · typecheck **8/8** · lint **8/8**
· the 19-gate CLI family GREEN (incl. depcruise 0 violations — **3,367
modules / 24,890 dependencies**) · the 3 boundary negatives with their teeth
proven · TWO honest catches (the 0231 hyphenated key + the W-236 cycle), both
fixed inside the wave. NOT production approval — تسليم لا قبول.
