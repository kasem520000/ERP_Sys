# PHASE-068 W-322 — REVENUE RECOGNITION (T-04, CR-44)

The fourth 068 writer wave (over the W-319 0267 registers + the W-320
allocation-schedule engine + the W-321 deferral precedent, at the
parent head `88a25799`): the IFRS-15 five-step operational layer — the
performance-obligation model, the recognition schedules (over time /
milestones / deliverables), the five-step alignment hooks, and the
D-15 048 interface contract. This envelope holds the wave's own gates
log (`gates-w322.log` — every number from a live same-session run at
the delivered tree).

## The model bound (the plan's own letter — READ FIRST item 4)

**ONE schedule with obligation-labeled lines** — the five-step data
model binds OVER the 0267 registers, no new table, no second authoring
path, no second posting path:

- **STEP 1 — THE CONTRACT** = the schedule register's source-document
  link (`SERVICE_CONTRACT` → the service-contract id; floored REAL
  through the sales-store probe — the 404-shaped typed refusal, A7).
- **STEP 2 — THE OBLIGATIONS** = the grid lines with their labels:
  BY_MILESTONES / BY_DELIVERABLES carry one obligation-labeled line per
  obligation (each due in its own monthly period — the partial unique's
  own law); the over-time rule (RATABLY_OVER_PERIODS) carries THE
  WINDOW ITSELF as the single over-time obligation (its monthly rows
  are satisfaction slices, never obligations — the authoring refuses
  obligation labels on this rule; sibling over-time obligations author
  sibling schedules).
- **STEP 3 — THE TRANSACTION PRICE** = the register's amount.
- **STEP 4 — THE ALLOCATION** = the obligation line weights: the price
  allocated as price × weight ÷ Σweights per obligation (the standing
  `splitByShares` residue law — the LAST obligation absorbs the
  rounding residue); the completeness fold Σ slices = the price EXACTLY
  (the typed SCHEDULE_GRID_INCOMPLETE refusal — never a partial
  allocation).
- **STEP 5 — THE RECOGNITION** = the standing W-320 period-run's
  postings (BR-117 exactly-once per (schedule, period)): DR the
  register's debit account — **the contract-asset / unearned clearing
  position** (the house chart carries no CONTRACT_ASSET purpose: the
  0269 `contract_balances` register is the IFRS-15 DERIVED disclosure
  plane, W-328, never a GL purpose — the caller binds the position
  account) / CR **revenue** (explicit, or the purpose-resolved
  SERVICE_REVENUE default — fail-closed PURPOSE_NOT_MAPPED). The
  service COMPUTES AND NEVER POSTS (D-04 — the W-320 PeriodRunService
  is the recognition entry's only posting path, re-used never
  re-implemented).

## The delivered surface

- `accounting/application/revenue-recognition-service.ts` — THE
  FIVE-STEP AUTHORING ACT (`author`: through the STANDING
  `AllocationScheduleService.create` — kind REVENUE_RECOGNITION,
  source SERVICE_CONTRACT, the obligations as the explicit lines) +
  THE FIVE-STEP READ (`fiveStep`: the IFRS-15 alignment view — the
  contract · the obligations · the price · the allocation tie · the
  recognition fold + the certificate reconciliation) + THE RECOGNITION
  BOARD (`board`: the kind-filtered register rows + the per-schedule
  step-5 fold, the tie re-proven per row) + **THE D-15 048 INTERFACE
  CONTRACT** (the exported `RecognitionProgressCertificate` + the pure
  `reconcileProgressCertificate` — the output-method consistency:
  price × measuredProgress must equal the recognized-to-date through
  the certificate's period EXACTLY; a disagreement is the typed
  PROGRESS_CERTIFICATE_MISMATCH refusal naming BOTH figures; the
  recognition NEVER auto-adjusts; without a certificate the schedule's
  own grid stands — parallel-safe, never a blocker).
- The additive `scheduleKind` filter on the standing store/service
  board scan (absent = the standing behavior unchanged).
- `presentation/allocation.controller.ts` — the three routes (the
  family's standing controller): POST
  `/api/v1/accounting/revenue-recognition` (the five-step authoring,
  accounting.schedules.manage) · GET `/api/v1/accounting/revenue-recognition`
  (the board, accounting.allocation.read) · GET
  `/api/v1/accounting/revenue-recognition/:id` (the five-step read +
  the optional `progressPeriodKey`/`progressMeasured` certificate
  query pair, accounting.allocation.read) — every route on the family
  flag accounting.accrual_engine. **ROUTE_PERMISSIONS 1,983 → 1,986**
  (the dated note at the rows; ALL TWENTY standing pin sites re-anchored
  in the SAME increment + this wave's own new spec carries the
  twenty-first).

## The honest floors (all typed, fail-closed, zero residue)

The three-pattern ladder (STRAIGHT_LINE_UNITS is the prepaid
amortization pattern, W-323 — never a recognition pattern) · the
over-time act with obligation labels refuses (the window IS the
obligation) · the weighted rules without obligations refuse
(SCHEDULE_GRID_INCOMPLETE) · a weightless/undated/zero-weight
obligation refuses (step 2/step 4) · an unknown/foreign contract
refuses (RECOGNITION_CONTRACT_NOT_FOUND — A7 parity) · a
foreign-currency transaction price refuses at authoring (the
base-currency law — the slices post at the tenant's base, never a
guessed rate) · the degenerate account pair refuses (0267's own ck) ·
the revenue purpose resolves fail-closed (PURPOSE_NOT_MAPPED) · the
certificate's shape/identity/consistency floors
(PROGRESS_CERTIFICATE_MISMATCH). The amendments ride the standing
W-320 future-only law verbatim (BR-118/D-05) — nothing re-implemented:
**the pinned amendment test** proves a posted slice shifts NOTHING, the
future slices re-grid, and Σ tail + Σ posted = the amended price
EXACTLY.

## The gates (gates-w322.log — parsed-summary verdicts, the W-170 law)

- The NEW spec `accounting/__tests__/revenue-recognition.spec.ts`
  **21/21 GREEN** (the five-step authoring [8] · the recognition entry
  shape through the PostingService mock — the over-time slice + the
  milestone slice + the BR-117 replay refusal [3] · THE PINNED
  AMENDMENT TEST [3] · the D-15 048 interface hook [4] · the board +
  the route registration + the 1,986 pin [3]).
- The colocated allocation/deferred family GREEN: accounting + sales +
  localization **24 files / 312 tests** (incl. allocation-schedule 21 ·
  deferred-revenue 6 · deferral-routing 16) — nothing broken.
- The re-anchored ifrs family pins GREEN: **17 files / 452 tests** at
  the new count.
- `pnpm --filter api typecheck` EXIT=0 zero errors (tsc --noEmit, the
  heap-2560 memory law) · lint zero problems on the touched scope.
- The fast CLIs: drift **512 = 512** · id-ledger **0 errors 0 warnings**
  (implemented G 87 · INV 45 · BR 116 UNCHANGED — the G-92
  recognition-entry golden's ID_LEDGER claim binds at the W-329 goldens
  writer, D-08 لا كتابة خارجها) · docs **35/35** · i18n
  **12,267 = 12,267** (no web keys this wave — the board rides W-330).

## The catches (disclosed + repaired + re-proven in the same increment)

- The typecheck's first run caught TWO narrowing shapes in the new
  service (the `readonly` tuple `.includes` on a `string` input —
  mirrored the standing service's `as readonly string[]` cast) —
  repaired, EXIT=0.
- The new spec's first run: 20/21 green; ONE fixture echo miss (the
  insertSchedule mock didn't echo the account pair, so the
  explicit-revenue-account arm read the fixture default) — the echo
  repaired, **21/21 GREEN**. NO CATCHES IN THE ENGINE MATH: the
  allocation completeness, the residue law, the entry shape, the
  amendment tie, and the 048 reconciliation all green at the first
  attempt.

NEXT: W-323 (T-05 — the prepaid expenses: the supplier-invoice prepaid
flagging + the amortization slices + the coverage balance report data).
NOT production approval — تسليم لا قبول.
