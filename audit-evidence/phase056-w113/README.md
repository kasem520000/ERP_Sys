# PHASE-056 W-113 — THE FULL LOCAL GATES (T-17) — evidence envelope

Delivered 2026-12-07 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs. §0a first: the
remote verified — `main @ 0aafb19` = the W-112 head (local = remote; the
working tree carried only this wave's fixes + this envelope at commit time).

## THE PRE-ISOLATION MANDATE (honored — the isolates standalone FIRST)

The TEN standing isolates + **THE THREE PHASE-056 CANDIDATES** (the store-order
import sweep · the carrier tracking poll sweep · the bank-feed fetch sweep —
this phase's own specs, standing for the W-114 closure's promotion review),
each standalone on its own fresh embedded-PG boot before any heavy envelope:

| Isolate | Result | Log |
|---|---|---|
| soak | GREEN (re-run after the catch below) | `db-isolate-soak.log` |
| fcm | GREEN (re-run after the catch below) | `db-isolate-fcm.log` |
| email | GREEN | `db-isolate-email.log` |
| cmms sweep | GREEN | `db-isolate-cmms-sweep.log` |
| quality calibration sweep | GREEN | `db-isolate-quality-sweep.log` |
| trade expiry sweep | GREEN | `db-isolate-trade-sweep.log` |
| workflow escalation sweep | GREEN | `db-isolate-workflow-sweep.log` |
| treasury guarantees sweep | GREEN | `db-isolate-guarantees-sweep.log` |
| tax obligation-reminder sweep | GREEN | `db-isolate-tax-sweep.log` |
| webhook delivery retry sweep | GREEN | `db-isolate-webhook-sweep.log` |
| **the store-order import sweep (the 056 candidate)** | GREEN | `db-isolate-store-import.log` |
| **the carrier tracking poll sweep (the 056 candidate)** | GREEN | `db-isolate-carrier-poll.log` |
| **the bank-feed fetch sweep (the 056 candidate)** | GREEN | `db-isolate-bank-feed-fetch.log` |

## THE THREE HONEST CATCHES (the sweep's own — caught, fixed in the same increment)

1. **THE REPORTING-MODULE KNOWN-PERMISSION LAG** (the 054 W-81 / 055 W-95
   class, exactly): the FIRST isolate run (soak) was RED — the app module's
   boot validation refused the registry: the three W-111 report contracts
   require `billing.payment_links.manage` · `integrations.staging.manage` ·
   `integrations.carriers.manage`, and the unit specs' KNOWN_PERMISSIONS
   copies were flipped at W-111 while the PRODUCTION module's own catalog
   (`reporting.module.ts`) was not — only a spec that boots the REAL app
   module surfaces it. Fixed in the same increment (the module's catalog +3
   with the dated note); the re-runs GREEN (the RED logs superseded by the
   GREEN logs at the same paths, the re-run law).
2. **THE API-KEY-LIFECYCLE MATRIX PIN** (the same class): the chunk-a2 run
   was RED — the spec pins the seeded permissions matrix at **402** (the
   PHASE-055-era count) while the matrix is **410** (the 0169 grants block's
   eight keys at W-97); the scope-label law left the spec unexercised since
   its wave. Fixed in the same increment (the pin 402 → 410 with the dated
   note); the chunk re-run GREEN at the same path.
3. **THE MIGRATION REGRESSION — 0172's narrowing of the cash-movements
   source vocabulary (THE HEADLINE CATCH, the 0162 latent class verbatim)**:
   the chunk-a4/a5 runs were RED — the cash-invoice arms refused with
   `ck_cash_movements_source_shape` violations. Migration 0172's constraint
   re-expression carried only the base five + 'payment_link_refund' — it
   NARROWED the accumulated vocabulary, dropping the TWELVE sources the
   chain had accumulated through 0145 ('sales_invoice' · 'rep_settlement' ·
   'note' · 'payroll_payout' · 'employee_loan' · 'supplier_advance' ·
   'return_authorization' · 'letters_of_credit' · 'lc_amendment' · 'lc_fee' ·
   'vault_transaction' · 'custody_document'). THE LATENT CLASS (0162's own
   law): the DDL itself SUCCEEDS — PG validates a re-expressed CHECK against
   EXISTING rows only, and the existing rows all carry the base five — so
   every chain-from-zero boot stayed green (the chain proofs included) while
   the FIRST post-0172 insert of a dropped source surfaced it. **THE FIX:**
   the dated slot **`0175_cash_movement_source_vocabulary_restore`** (never
   a 0172 edit — the journal's append-only law; the 0162 dated-slot
   precedent): the constraint re-expressed with the FULL UNION — the 0145
   seventeen + PHASE-056's pair = **nineteen sources**; the rows untouched;
   **the chain 174 → 175** (the journal + the manifest + the last-tag pin +
   the D-02 disclosure in the same increment). The chunk re-runs GREEN at
   the same paths.

**THE ONE HONEST FLAKE (the W-91/W-110 class, disclosed)**: the chunk-a10
run hit ONE wall-clock failure — the perf spec's standard-statement tier p95
(41.76 s vs the < 10 s budget) under the sweep's own machine load. Re-proven
per the standing law: the spec standalone **13/13 GREEN**
(`perf-ga-full-load-isolated.log`) + the chunk re-run GREEN at the same path
(`db-chunk-a10.log`). Both logs kept.

**THE PROBE'S ELEVENTH MOVE (the checker's own law, made HERE — the W-114
plan's own duty surfaced at the first full self-test run)**: the id-ledger
self-test was RED at probe (7) — the probe pinned G-73 (owned by PHASE-056)
while W-101's writer-atomic flip made G-73 IMPLEMENTED (an implemented id
referenced by a future phase is a legitimate reference, never a mismatch).
The probe moved per its own law: **G-75, reserved for PHASE-060; the
mismatched claimant 057** (`scripts/check-id-ledger.ts`, the dated note
append; the W-15 precedent's ELEVENTH move). The re-run: the main check 0
errors + **the self-test ALL 14 PROBES OK** (`id-ledger-w113.log`).

**THE RECOUNT CORRECTION OF RECORD (disclosed)**: the tsx constants recount
(the W-95 pattern, `route-permissions-recount.ts`) — ROUTE_PERMISSIONS
**1,428** · SESSION_ROUTES **31** · PUBLIC_ROUTES **18** · NAV_ITEMS
**151** all per the W-110 letter; **PUBLIC_ROUTE_TABLE 1,349** is the TRUE
current count — the W-104…W-109 session-plane waves added mirror rows after
the last recorded 1,329 (their own letters tracked ROUTE_PERMISSIONS, never
the auto-derived mirror), and this recount is the correction of record.

## THE FULL DB SWEEP (every part on its own fresh embedded-PG boot = the full 175-chain from zero)

**33 parts · 379 files · 5,428/5,428 GREEN** — the chunking plan
`parts.json` (the W-95/W-110 boundaries re-derived: chunk-smoke + 19
alphabetical 20-file chunks + the 13 isolates), every part's file count
verified against the plan:

| Part | Files | Part | Files |
|---|---|---|---|
| chunk-smoke | 3 | chunk-a1…a13 | 259 |
| chunk-b1…b6 | 123 | **THE 13 ISOLATES** | 13 |
| (each part's own `db-*.log`; the totals tallied across all 33 logs) | | | |

## The wave's battery (every log this folder, this session's own runs)

| Check | Result | Log |
|---|---|---|
| **THE 175-CHAIN FROM ZERO TWICE** | `CHAIN_175_APPLIED — schema_version=175 · journal=175` → `[check-rls] OK — 412 catalog tables` → `SCRATCH_STOPPED exit=0` (BOTH runs; the new 0175 slot included) | `chain-from-zero-1.log` + `chain-from-zero-2.log` |
| **THE FULL UNIT BATTERY (8/8)** | **241 files · 2,591/2,591 GREEN** (api 105·1,323 · web 77·428 · mobile 27·393 · desktop 16·274 · ui 3·43 · contracts 2·56 · domain-core 6·38 · sync-core 5·36 — the arithmetic EXACT, zero unit delta; the migrations.spec pin at 0175) | `unit-battery-w113.log` |
| the affected unit specs standalone | 2 files · 46 GREEN (migrations.spec + reporting-unit) | `unit-affected-w113.log` |
| typecheck (turbo `--force`, 0 cached — the FINAL head) | **8/8 clean** | `typecheck-w113.log` |
| lint (turbo `--force`, 0 cached — the FINAL head) | **8/8 clean** | `lint-w113.log` |
| depcruise | **clean — 2,629 modules · 19,966 dependencies** | `depcruise-w113.log` |
| i18n AR/EN parity + mobile | **8,629 = 8,629 · mobile 371 = 371 (100%)** | `i18n-parity-w113.log` |
| tokens + contrast + manifests | **OK · all §16 pairs AA · 13/13 valid** | `tokens-contrast-w113.log` + `manifests-w113.log` |
| docs:validate | **35/35** | `docs-validate-w113.log` |
| id-ledger + the self-test | **0 errors (implemented G 74 · INV 41 · BR 108) · ALL 14 PROBES OK** (after the ELEVENTH move) | `id-ledger-w113.log` |
| permissions drift | **410 = 410** | `permissions-drift-w113.log` |
| capabilities | **agree** | `capabilities-shells-w113.log` |
| the shells + the boundary + the three negative proofs | **PASS · PASS · GREEN · GREEN · GREEN** | `capabilities-shells-w113.log` + `boundary-w113.log` |
| history-secrets | **0 violations** (the anchors walked) | `history-secrets-w113.log` |
| the no-fabricated-rates check | **OK — 63 files · 16,140 lines · zero numeric rate literals** | `no-fabricated-rates-w113.log` |
| **THE CONSTANTS RECOUNT** (the tsx recount) | **ROUTE_PERMISSIONS 1,428 · SESSION_ROUTES 31 · PUBLIC_ROUTES 18 · PUBLIC_ROUTE_TABLE 1,349 (the correction of record) · NAV_ITEMS 151** | `recount-w113.log` + `route-permissions-recount.ts` |

## THE CONSTANTS (the wave's close)

**the chain 175** (the 0175 vocabulary-restore slot) · the catalog **412** ·
the drift **410 = 410** · the report registry **146** · ROUTE_PERMISSIONS
**1,428** · PUBLIC_ROUTE_TABLE **1,349** · NAV_ITEMS **151** · i18n
8,629 = 8,629. NEXT: W-114 — docs + closure (the completion, orchestrator:
**THE ID_LEDGER FLIP verified** (implemented G 72 → 74 · INV 40 → 41 · BR
108 unchanged — NO BR this phase; the flips landed ATOMIC with the writers
W-101/W-103, the closure verifies against the tool) + **THE PROBE (7)'s
ELEVENTH move verified against the tool** (made at W-113 — the closure
re-verifies) + the completion report `reports/PHASE-056-COMPLETION.md` (the
cumulative wave ledger with every commit + the ten criteria CLOSED + the
open-items log transferred explicitly) + **THE TRIPLE FLIP** (the
IMPLEMENTATION_STATUS row → COMPLETE · the phase doc header → COMPLETE ·
NEXT_ACTION → PHASE-057 with its prerequisites) + the archive
`ERP_PLATFORM_PHASE056.zip` (OA-07 — FLAT, the commit-hash first,
additive-only, every member byte-verified, excluding every standing zip —
أرشفة الأرشيف ممنوعة, the TWENTY-THREE standing zips 034_FINAL…055 verified
untouched 23/23) + the tag `phase/056`). NOT production approval — تسليم لا
قبول.
