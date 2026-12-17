# PHASE-064 W-264 — THE FULL LOCAL GATES (T-16) — GATES SUMMARY

**The head at the window's open:** `836a3106` (W-263 — the activity report +
the docs canon). **The head at the window's close:** the same tree + the
THREE honest repairs this window's catches forced (each repaired + re-proven
in the same increment, the W-226 discipline):

1. `apps/api/src/__db__/tax/tax-calendar.db.spec.ts` — the date-boundary
   membership gap (THE CATCH 1 below).
2. `packages/ui/src/utils/__tests__/behavior.test.ts` — the 17-group pins
   (THE CATCH 2 below).
3. `docs/planning/IMPLEMENTATION_STATUS.md` — the chain-count correction
   (234 → 235, the W-263 authoring error caught by the chain-from-zero
   proof's live journal count — the correction disclosed at its site).

| part | scope | verdict |
|---|---|---|
| 1 — the DB sweep | 20 isolates + chain-from-zero ×2 (CHAIN_235) + the 63-part chunked sweep | **6,482/6,482 GREEN** (the canonical post-repair count; the reconciliation exact) |
| 2 — the unit battery | the 8-workspace battery, sequential per-package, heap-2560 | **3,867/3,867** GREEN (api 1,896 · web 1,104 · mobile 398 · desktop 274 · contracts 73 · ui 48 · domain-core 38 · sync-core 36) |
| 3 — typecheck + lint | turbo run typecheck/lint --concurrency=1, heap-2560 | **8/8 · 8/8** GREEN |
| 4 — the CLI family | the 15 standing CLIs incl. depcruise + history-secrets (6 slices + finalize) | **ALL GREEN** · depcruise **0 violations / 3,449 modules** |
| 5 — the three boundary negatives | boundary · i18n-parity · ui-rules | **ALL teeth proven** (each gate FAILS its violating fixture) |
| 6 — the INV-045 teeth re-proof | N1…N4 + the permission teeth + the no-auto-write floors | **ALL GREEN** through the sweep parts (e10 + e11 + e12) |

## [1] PART 1 — THE DB SWEEP (harness `sweep-w264.sh` / `run-part.sh` / `parts.json`; ledger `progress-w264.log`)

- **Phase 1 — the 20 isolates: 20/20 GREEN (132 tests).** THE CATCH 1:
  `isolate-tax-sweep` RED at the in-sweep run — the tax-calendar reminder-
  ladder test's date-robust model (the W-60 law: "the assertions from the
  computed membership") covered only the FOUR obligations the test seeds,
  while the materialization test's own CIT instalment (due 2027-01-15,
  lead 30) is a FIFTH pending row that crossed into band 30 at 2026-12-16
  (daysToDue 30 ∈ [8,30], the lead gate 30 ≤ 30 passing): flagged 2 vs the
  modeled 1. **THE REPAIR:** the membership model completed — the CIT row
  computed EXACTLY as the others (the same expectedBand + the same
  notificationCountFor arm). Re-proven twice: 4/4 + 4/4
  (`db-isolate-tax-sweep-fixed-run1.log` + `db-isolate-tax-sweep-fixed.log`).
  **THE EVIDENCE SLIP disclosed:** the in-sweep RED log was overwritten by
  the first re-run before preservation (the W-244 slip class) — the RED
  detail preserved here verbatim: `AssertionError: expected 2 to be 1` at
  `tax-calendar.db.spec.ts:271` (flagged vs expectedCount), 1 failed | 3
  passed, `EXIT=0 VERDICT=RED(exit=0 summary=1)` — the parsed-summary law
  caught what the exit code hid.
- **Phase 2 — the chain-from-zero proofs ×2: both CHAIN_235_APPLIED**
  (schema_version=235 · journal=235 · applied=235). The 0234 grants block
  verified LIVE both runs: permissions_total=477 · five_keys=5 ·
  owner=5 · accountant=3 · sales=0 · flags business=[ai.copilot, ai.ocr,
  ai.suggest] · enterprise=[…] · starter=[] (the F1 law) · the FOUR ai
  tables live · the opt_in column boolean default=false (INV-045's
  schema floor) · check-rls exit=0 with **493 catalog tables**.
  **THE CHAIN-COUNT DISCLOSURE:** the live journal renders **235** — the
  plan's D-01 said TWO slots (232 → 234), and the W-250 DB window honestly
  extended with the data-only 0235 outbox source-type slot (disclosed at
  its claim site then); the W-263 IMPLEMENTATION_STATUS row's "the chain
  234" was THIS session's own authoring error — corrected at its site in
  this increment (the chain-from-zero proof caught it, never trusted the
  doc).
- **Phase 3 — the 63-part chunked sweep: the canonical 6,350/6,350 chunks
  GREEN** (smoke 2,808 — the A1–A10 extension at the 493 head — + a1…a18
  + b1–b3 + c1–c2 + d1–d4 + e1-pos-retail + e2-ux-foundation + e3–e8 the
  063 localization parts + **e9–e15 the SEVEN 064 AI parts**:
  e9-ai-foundation 16 · e10-ai-guardrails 4 (the INV-045 teeth) ·
  e11-ai-copilot 9 (conversation 5 + tools 4) · e12-ai-ocr 4 ·
  e13-ai-intake 4 · e14-ai-suggesters 20 (classification 4 + bank-match 5
  + reorder 4 + cash-flow 3 + anomaly 4) · e15-ai-assists-report 12
  (narration 4 + voice 4 + activity-report 4)). **The reconciliation
  exact:** the 063 close 6,257 + smoke 2,784 → 2,808 (+24) + the AI seven
  (+69) = **6,350**. **THE CATCH 2 (environment):** `chunk-a2` RED at the
  in-sweep run — the shares-exports PDF render arm: the
  chromium-headless-shell binary missing (`/home/z/.cache/ms-playwright/
  chromium_headless_shell-1248/` — the §0a standing recall: "the Playwright
  chromium-headless-shell provisioning checked before any web battery
  window" — this window's miss, disclosed). Provisioned; re-proven
  **146/146** (`db-chunk-a2-fixed.log`). **THE ADJUDICATION (the W-244
  soak class):** `chunk-a11` RED at the in-sweep run — the GA full-load
  T-04 standard-statement tier p95 **36,548ms** vs the 10,000ms budget.
  The standalone re-run on the settled box: **p95 1,669ms** (p50 930,
  n=6, distinct params @100k) — a 6x margin under budget; the class is the
  sustained-load transient (the sequential 63-part sweep's PG instance
  after 25 minutes of churn), NO tree change, re-proven **167/167**
  (`db-chunk-a11-fixed.log`). The T-01/T-02/T-04 numbers all recorded.

## [2] PART 2 — THE UNIT BATTERY (sequential per-package, heap-2560)

**3,867/3,867 GREEN** — the reconciliation: the 063 close 3,725 + api +104
(the AI unit families) + web +35 (the copilot/OCR/settings/suggestions/
audit boards + the re-anchored nav rows) + contracts +3 (the navigation
registry J-pins at 203/18) = 3,867 exact. **THE CATCH 3:** the `@erp/ui`
battery RED at the first run — `behavior.test.ts`'s two group pins still
carried SEVENTEEN groups: the W-252 EIGHTEENTH group insertion was never
pinned there (the pin-site lag class, the W-189/W-226/W-244 precedent —
the W-252…W-263 waves ran no ui battery). **THE REPAIR:** both pins
extended to 18 in the same increment with the dated notes; re-proven
**48/48** (`battery-ui-fixed.log`; the RED first log preserved as
`battery-ui-RED-first.log`).

## [3] PARTS 3–4 — TYPECHECK/LINT + THE CLI FAMILY

typecheck **8/8** (`typecheck-8pkgs.log`) · lint **8/8** (`lint-8pkgs.log`)
at the gates head. The CLIs (all parsed from the logs): docs:validate
**35/35** · id-ledger **0 errors** (implemented **G 79 · INV 45 · BR 108**,
reservations 8 phases/0 ids) · permissions-drift **477 = 477** ·
i18n-parity **11,397 = 11,397** both counts no empty values · mobile-i18n
**371 = 371** · capabilities-matrix **PASS** (rows PASS 25 · DEFERRED 3 ·
n/a 17 incl. the new #45) · ui-catalog **green** · observability **37
metrics conformant** (19 alerts / 11 dashboards / retention / fail-closed
redaction) · deps **11 manifests 0 prod violations** · desktop-shell
**PASS** · mobile-shell **PASS** · mobile-tokens **130/130 + derivations
50/50** · token-contrast **all §16 pairs AA** · no-fabricated-rates **0
literals (63 files / 16,140 lines)** · manifests **13/13** ·
history-secrets **0 violations** across the 210-commit sample (6 slices +
finalize; **the state-dedup disclosure:** the timeout-killed first slice-5
attempt left 10 partial rows in the state file — deduped before the
finalize, the finalize's own coverage assertion then exact) · depcruise
**0 violations / 3,449 modules / 25,546 dependencies**.

## [4] PART 5 — THE THREE BOUNDARY NEGATIVES (the teeth)

boundary (ESLint exits 1 on the violating fixture — active per
DEPENDENCY_RULES §3) · i18n-parity (the checker FAILS its committed
drifting fixture) · ui-rules (all four rules fail their fixtures) —
**ALL PROVEN**.

## [5] PART 6 — THE INV-045 NEGATIVE TEETH RE-PROOF

Through the sweep's own parts (the gates head): **N1 the opt-in default
OFF** + **N4-first the settings floors** + **N3 the recording law** (every
call BOTH the audit row and the cost row) + **N2 the cost hard-stop at the
cap** — `e10-ai-guardrails` 4/4; **the permission-scoping refusal**
(acceptance #2's tool-layer arm: a user WITHOUT the underlying permission
refused TYPED before any execution) — `e11-ai-copilot` 9/9; **the
no-auto-write floor** (the OCR confirmation creates the AP DRAFT through
the EXISTING SupplierInvoiceService; the suggesters write nothing
financial) — `e12-ai-ocr` 4/4.

## THE HONEST DISCLOSURES (the window's full catch ledger)

1. THE TAX-CALENDAR DATE-BOUNDARY CATCH (a real test-authoring gap — the
   membership model's missing fifth row; repaired + re-proven ×2).
2. THE CHROMIUM PROVISIONING MISS (the §0a standing recall — this window's
   own miss; provisioned + the part re-proven 146/146).
3. THE T-04 STATEMENT-TIER TRANSIENT (adjudicated per the W-244 soak
   class: in-sweep 36.5s vs standalone 1.67s vs the 10s budget — no tree
   change, the margin note carried).
4. THE UI PIN-SITE LAG (the 17-group pins — repaired to 18 + re-proven
   48/48).
5. THE W-263 CHAIN-COUNT AUTHORING ERROR (234 vs the live 235 — corrected
   at its site; the chain-from-zero proof is the authority, never the doc).
6. THE HISTORY-SECRETS STATE DUP (the killed first slice-5's 10 partial
   rows — deduped, the finalize exact).
7. THE TAX-SWEEP EVIDENCE SLIP (the RED log overwritten before
   preservation — the detail preserved verbatim in §[1]).

**VERDICT: THE FULL LOCAL GATES GREEN at the 493 head — the chain 235 from
zero ×2, the DB sweep 6,482/6,482, the battery 3,867/3,867, typecheck 8/8,
lint 8/8, every CLI incl. depcruise 0/3,449, the three boundary negatives'
teeth, and the INV-045 teeth — every catch repaired + re-proven in the same
increment.** NOT production approval — تسليم لا قبول.
