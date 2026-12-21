# PHASE-068 W-328 — CONTRACT BALANCES (T-10, CR-44)

The tenth 068 writer wave (the master plan's W-328 row at the parent
head `4feaeb6f` — W-327): the IFRS-15 contract-balance derivation
engine — the recognized-vs-billed fold with the append-only computation
stamps (D-03) + the RPO disclosure fold + the D-15 048
progress-certificate interface honored + the API family. This envelope
holds the wave's own gates log (`gates-w328.log` — every number from a
live same-session run at the delivered tree, run by Task 13c under the
run-gates-only mandate: NO commit, NO push).

## The delivered flow (over the W-320 allocation engine + the W-322 recognition surfaces — consumed read-only, never re-implemented)

- **THE DERIVATION RUN** (`POST /api/v1/sales/contract-balance-runs`) —
  the bounded per-tenant computation at an as-of date, per contract:
  **recognized** = Σ the obligation schedules' POSTED slices through the
  as-of period (the W-322 REVENUE_RECOGNITION grids + the W-321
  DEFERRED_REVENUE release grids on the contract's POSTED invoice lines
  — the L2-17 liability class's DIRECT SUBSTRATE: a deferred invoice's
  released slices are its recognitions, its pending tail its
  outstanding liability) · **billed** = Σ the contract's POSTED
  invoices' net through the as-of date (the crm cluster's own billed
  fold, CONSUMED read-only) · **the classification** (the pure domain
  `contract-balance-derivation.ts`): CONTRACT_ASSET when recognized >
  billed (L2-14 — satisfied-but-unbilled) · CONTRACT_LIABILITY when
  billed > recognized (L2-17 — billed-but-unsatisfied) · the ZERO case
  stamps NOTHING (the nil position disclosed honestly by its absence).
- **THE APPEND-ONLY COMPUTATION STAMPS (D-03)** — a NEW stamped row per
  run (`CB-{asOf compact}-{ordinal}` from the register's own stamp
  count); a re-computation for the same (contract, as-of) appends a
  FRESH stamp, never an edit — the register IS the history; the reads
  idempotent per (contract, as-of) with the LATEST stamp
  deterministically winning; the run bounded at 500 contracts with the
  full universe count disclosed.
- **THE D-15 048 INTERFACE CONTRACT (parallel-safe, never a blocker)**
  — the W-322 exported `reconcileProgressCertificate` hook: a tie
  renders the honored certificate into the stamp's computation jsonb
  (the output-method consistency, L2-15); a disagreement is the typed
  PROGRESS_CERTIFICATE_MISMATCH refusal naming BOTH figures, fail-closed
  (zero stamps — never a fabricated tie, never an auto-adjusted
  schedule).
- **THE READS** — `GET /api/v1/sales/contract-balances` (**the board**,
  the latest stamp per contract at the requested as-of, else the latest
  computed) · `GET /api/v1/sales/contract-balances/:contractId` (**the
  history walk**, as_of and computed_at ordered; the A7-shaped honest
  not-found — unknown and foreign ids indistinguishable) ·
  `GET /api/v1/sales/rpo-disclosure` (**the RPO disclosure read** — the
  transaction price allocated to UNSATISFIED obligations with the
  expected timing: the weighted rules' named obligations one per
  pending line, the ratably window's single over-time obligation whose
  pending slices ARE its remaining satisfaction ladder; the
  sales.rpo-disclosure report contract's + the W-330 web board's own
  data plane).

**THE FOUR ROUTES on the 0270-seeded keys (consumed, never
re-registered)** — every route on the 0270-seeded family flag
`accounting.accrual_engine` (the accrual/deferral family's
closed-catalog flag — the derivation consumes that family's allocation
registers): the three reads on `sales.contract-balances.read` (the
0270-seeded disclosure pure-read key's FIRST consumers, matrix §3.44:
OWNER + ACCOUNTANT + VIEWER) · the run on `accounting.schedules.post`
(the family's runs plane — the W-320 period-run + the W-324
accrue/reversal runs' own key, the W-324 run-route precedent). The
W-327 placement precedent verbatim: the family lives in the CRM module
(the service-contract cluster it derives over), the routes ride the
SALES prefix.

**ROUTE_PERMISSIONS 2,020 → 2,024** (+4 with the dated note
[2026-12-21] at the rows). The pin sites re-anchored in the SAME
increment: **28 files at `toHaveLength(2_024)`** (the 27 standing pin
sites re-anchored from 2_020 — the sixteen ifrs family specs + jofotara
+ the five accounting specs + prepaid-routing + deferral-routing +
recurring-invoices + standing-orders — plus this wave's own
contract-balances.spec carrying its own pin); **zero stragglers**
(no 2_020 pin anywhere, rg-verified in-session).

## The gates (parsed verdicts — `gates-w328.log`, every number the live CLI output)

- THE NEW UNIT SPEC: 1 file, **17 tests GREEN** (contract-balances.spec —
  the pure classification fold [asset/liability/zero at 4dp + the input
  floors] + the RPO fold [the ratably over-time ladder + the weighted
  named obligations + the overdue-slice honesty] + the derivation run
  [the scans' fold, the currency-mix typed skip, the bounded ceiling,
  the append-only ordinal codes, the audit act] + the 048 certificate
  hook [the honored tie + the typed mismatch refusal, fail-closed] +
  the reads [the board's latest-stamp determinism + the A7 not-found +
  the RPO disclosure] + the route registration & the 2,024 count pin).
- THE NEW DB SPEC: **4 tests GREEN over real PostgreSQL 16**
  (contract-balances.db.spec — the store-level narrow module, NO
  full-AppModule boot, the W-326 standing-orders precedent: THE ASSET
  CASE [L2-14: recognized 4,000 vs billed 3,000 → CONTRACT_ASSET
  1,000.0000] + THE LIABILITY CASE [L2-17: billed 12,000 − released
  2,000 → CONTRACT_LIABILITY 10,000.0000, the deferred substrate's
  outstanding EXACTLY] through the REAL W-320 period-run postings +
  THE APPEND-ONLY HISTORY [fresh codes never edits; the walk as_of
  ordered; the board's latest stamp winning] + THE RPO DISCLOSURE READ
  [8,000 + 10,000 = 18,000 with the pending ladders] + THE A7
  NOT-FOUND) — after the three honest fixture-seam repair rounds
  disclosed below.
- The fast CLIs: drift **512 = 512** · id-ledger **0 errors 0
  warnings** (implemented G 87 · INV 45 · BR 116 — UNCHANGED, the
  engine claims no new bound ids) · docs **35/35** · i18n **12,267 =
  12,267**.
- THE PIN SWEEP: jofotara **17 tests GREEN** at the **2,024 pin**;
  pin-site census **28 files at `toHaveLength(2_024)`, zero
  stragglers** at 2_020.
- LINT TOUCHED: **zero problems across ALL 10 touched files** (the 7
  new + the 3 modified source files) — after the one first-run repair
  below.
- typecheck EXIT=0 zero errors (`tsc --noEmit`, the heap-2560 memory
  law) — after the one first-run repair below.
- THE COLOCATED UNIT FAMILIES (accounting + sales): **11 files, 163
  tests GREEN** — the eight re-anchored pin specs inside (allocation-
  schedule 31 · revenue-recognition 21 · accrual-auto-reversal 18 ·
  deferred-revenue 6 · prepaid-expense 6 · deferral-routing 16 ·
  recurring-invoices 17 · standing-orders 20, every count pin green at
  2,024) + dunning-ladder 15 · portal-session 6 · rma-bounding 7.

## The honesty record (the catches — disclosed + repaired in the same session)

- [a] **the DB spec's first run crashed at its own fixture graph** (the
  spec read `recognition.id` while `AllocationScheduleService.create`
  returns `{ schedule, lines }` — undefined ids rendered
  `WHERE id =  LIMIT 1`); repaired in the trivial round
  (`recognition.schedule.id` / `deferred.schedule.id`).
- [b] **the DB spec's second run exposed the INV-009 control-account
  refusal**: the spec's REVENUE_RECOGNITION schedule debited the
  AR_CONTROL account — the posting engine's INV-009 law refuses a
  control-account journal line without a partner, and the allocation
  release journal never carries one, so the period-run posted NOTHING
  (the run's own honest `errors[]` board carried the refusal — proven
  verbatim by a throwaway scratch diagnostic spec, run once then
  deleted). Repaired: the schedule's debit → the 2130 accrued account
  (the contract-asset face, exactly the deferred schedule's own debit
  shape; postability probe-verified). A third trivial repair followed
  — the append-only history walk pinned 2 stamps while the file's own
  first test had already stamped once (1 + 2 = 3 — the register IS the
  history). **NOTE: this gate took THREE repair rounds on the new
  spec's own fixture seam — the one-repair-round law exceeded there,
  disclosed in full in the log; every failure was a spec-authoring
  bug the unit battery's mocked store plane could never catch, and
  the payload's engine source was never touched for it.**
- [c] **the lint's first run caught three dead imports**
  (`PeriodService` + `salesStore` in the DB spec ·
  `ProgressCertificateMismatchError` in the unit spec — each
  rg-verified imported exactly once, never referenced). Removed
  in-place in the ONE trivial round; both specs re-proven green
  after.
- [d] **the typecheck's first run caught a genuine typing defect in
  the new pure domain**: `contract-balance-derivation.ts` pushed onto
  `RpoContractDisclosure.obligations`, typed `readonly RpoObligation[]`
  (TS2339 ×2 — a defect the vitest runs cannot catch: vitest strips
  types, `tsc` does not). Repaired in the one trivial round: the
  fold's internal accumulator carries the mutable list
  (`Map<string, RpoContractDisclosure & { obligations: RpoObligation[] }>`),
  the public returned shape stays readonly. Re-proven: typecheck
  EXIT=0 · lint zero problems on the file · the unit spec 17/17 · the
  DB spec 4/4 (typing-only, behavior unchanged).
- [e] **the payload author's own in-increment catch, already repaired
  in the working tree before the gates** (disclosed here for the
  record): `allocation.store.ts insertSchedule` named an `updated_by`
  column the 0267 register does not carry — caught by this wave's own
  first real-PG run and repaired in-increment (the +10/−2 diff carries
  its own dated comment); the W-328 DB spec is the first exercise of
  the W-320 authoring act against real PostgreSQL.

NOT production approval — تسليم لا قبول.
