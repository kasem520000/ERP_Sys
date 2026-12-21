# PHASE-068 W-325 — RECURRING INVOICE TEMPLATES + GENERATION RUNS (T-07, CR-44)

The seventh 068 writer wave (the master plan's W-325 row over the W-319
0268 registers, at the parent head `c6fda47f` — W-324): the GENERIC
recurring sales-invoice register (customer + lines + cycle + validity —
never tied to a service contract) + the generation runs idempotent per
period key + the API family. This envelope holds the wave's own gates log
(`gates-w325.log` — every number from a live same-session run at the
delivered tree).

## The delivered flow (bound to the standing machinery + the master plan — disclosed)

**THE REGISTER (the spec §2.6's own letter)** — a recurring invoice
template is customer + lines + cycle + validity + currency, **NOT tied to
a service contract** (the contract-bound recurring billing stays the
shipped 012/019 `contract_invoices` machinery — extended, never
re-implemented; this register is the generic surface). The lines payload
is **THE SAME LINE SHAPE THE INVOICE AUTHORING CONSUMES** minus the
one-shot links (the copy-document floor's own law: `deliveryLineId` ·
`serialIds` · `batchId`) — the recurring line is the durable charge
(item-or-account xor, positive qty, non-negative price — the create's own
floors re-run at generation). The status ladder
DRAFT → ACTIVE ⇄ PAUSED → RETIRED (the terminals UPDATEs, never deletes —
D-03; the sweep scans ACTIVE; pause stops FUTURE generations, never the
standing ledger). The next_run cursor through **THE HOUSE CALENDAR LAW**
(the clipped-cadence advance — exactly one run per period, never a
skipped month: 2026-01-31 MONTHLY → 2026-02-28, never the JS month-end
overflow).

**THE GENERATION RUNS IDEMPOTENT PER PERIOD KEY (D-06 — the
`contract_invoices` precedent GENERALIZED, never duplicated)** — the runs
ledger (the 0268-shipped `recurring_invoice_runs` register, the partial
unique floor `uq_recurring_invoice_runs_tenant_period`) is the gate: one
row per (template, period_key) EVER:
- **THE REPLAY A GRACEFUL SKIPPED** — the standing-row scan precedes
  every other floor (the verdict names the standing row's invoice, never
  a duplicate document), and the sweep's standing-row arm keeps a
  replayed sweep surfacing it — never the silent empty sweep (the W-324
  already-generated lesson, built in from the start);
- **THE CONCURRENT DOUBLE-FIRE THE PARTIAL-UNIQUE SKIP** — the per-period
  SAVEPOINT isolates the 23505 violation: exactly the loser's own draft
  rolls back, the graceful skip recorded in the run result, zero invoice
  residue;
- **THE FAILED RUN ROW** — the standard path's own typed refusal recorded
  on the ledger (the savepoint discarded the partial draft) + the cursor
  advances past the failed period — the next period is the clean retry;
- **THE PERIOD-LOCK FLOOR (INV-011)** — a LOCKED (or uncovered) run date
  never drafts: no row, no cursor advance; the period retries once
  unlocked.

**THE INVOICES THROUGH THE STANDARD AUTHORING CHAIN (the D-04 monopoly
respected at the document layer)** — every generated invoice rides the
ordinary `SalesInvoiceService.create` (POLICY_ACTOR_ID, the tenant
branch, BR-026 terms from the invoice date): every validation, every
policy, every custom-field floor re-runs — the generated document is a
FRESH document (a DRAFT that then follows the normal posting/approval
chain), never a clone of state. **ZERO direct invoice INSERTs and ZERO
direct journal INSERTs in the family** (the store's only INSERTs are the
template register + the runs ledger themselves).

**THE TEN ROUTES on sales.recurring.manage** (+ the 0270-seeded family
flag `sales.recurring_billing` — the keys CONSUMED, never re-registered,
the drift 512 stays): POST /api/v1/sales/recurring-invoices — **THE
AUTHORING ACT** · GET /recurring-invoices — **THE REGISTER BOARD** (the
status + customer filters) · GET /recurring-invoices/:id — the template
read + its own run history · POST /:id/activate — **THE DRAFT → ACTIVE
GATE** · POST /:id/pause — **THE PAUSE** · POST /:id/resume · POST
/:id/retire — **THE RETIRED TERMINAL** (D-03) · POST /:id/run — **THE
SINGLE-TEMPLATE RUN** (the catch-up) · POST
/api/v1/sales/recurring-invoice-runs — **THE TENANT SWEEP** · GET
/api/v1/sales/recurring-invoice-runs — **THE RUNS BOARD** (the append-only
ledger walk, the failure watch). The typed taxonomy rides the standing
error filter: `RECURRING_TEMPLATE_INPUT_INVALID` (422) ·
`RECURRING_TEMPLATE_NOT_FOUND` (404, the A7 parity class) ·
`RECURRING_TEMPLATE_STATUS_INVALID` (409).

**ROUTE_PERMISSIONS 1,994 → 2,004** (+10 with the dated note
[2026-12-21] at the rows). The standing pin sites re-anchored in the SAME
increment: **the TWENTY-FOUR re-anchored files** (the sixteen ifrs family
specs + jofotara + the W-320/W-321/W-322 accounting specs +
prepaid-routing + deferral-routing + the W-324 accrual-auto-reversal
spec) — ALL to `2_004` with the dated note prepended; this wave's own
spec carries the twenty-fifth pin (25 files at
`toHaveLength(2_004)`, zero stragglers — no 1_99x pin anywhere).

## The gates (parsed verdicts — `gates-w325.log`, every number the live CLI output)

- THE NEW UNIT SPEC: 1 file, **17 tests GREEN** (recurring-invoices.spec —
  the pure cycle domain [the clipped calendar + the period keys across
  all five cycles + the line payload floors + the typed errors] + the
  authoring act + the status ladder + the generation core [the standard
  authoring call with the template's lines · the standing-row skip · the
  concurrent double-fire's savepoint skip · the FAILED row + the clean
  retry · the LOCKED period floor] + the sweep's replay surface + the
  runs board + the route registration & the count pin).
- THE NEW DB SPEC (the embedded-PG battery): **3 tests GREEN at the
  final tree state** (re-run after the floorDiv repair — the spec's own
  expected `uq_recurring_invoice_runs_tenant_period` 23505 probe appears
  in the PG log by design, the concurrent double-fire arm): the
  generation run end-to-end over real PostgreSQL 16 (template → activate
  → the catch-up sweep → the DRAFT invoice through the standard chain +
  the runs ledger row) + the replay's graceful skip naming the standing
  invoice + the concurrent double-fire's unique-floor skip.
- THE COLOCATED FAMILY GREEN: **12 files / 179 tests** (the 5 re-anchored
  accounting pin specs + prepaid-routing + jofotara + the sales family
  sweep: deferral-routing + dunning-ladder + portal-session + rma-bounding
  + the new battery).
- THE IFRS PIN FAMILY GREEN at 2,004: **17 files / 452 tests** (the 16
  re-anchored pin sites + the combination-posting sibling riding the same
  directory sweep — all green).
- typecheck EXIT=0 zero errors (`tsc --noEmit`, the heap-2560 memory law)
  — after the two first-run repairs below; lint **zero problems on ALL 34
  touched apps/api files** (the apps/api cwd, the W-302/W-319/W-324
  precedent).
- The fast CLIs: drift **512 = 512** · id-ledger **0 errors 0 warnings**
  (implemented G 87 · INV 45 · BR 116 — UNCHANGED, the engine consumes no
  new bound ids) · docs **35/35** · i18n **12,267 = 12,267**.

## The honesty record (the catches — disclosed + repaired + re-proven in the same increment)

The payload was authored by the prior agent but never run before this
wave's gates (the W-324 precedent's own disclosure class) — the first
gate runs caught the following, ALL in-increment repairs, none
structural:

- [a] **the typecheck's first run caught two unused declarations**
  (TS6133 under `noUnusedLocals`): `DATE_RE` in the service (the
  `recurringIsoDateFloor` domain floor owns the date validation — the
  local regex was dead code) and `RUN_2` in the unit spec's fixture
  block (a fixture never asserted). Both removed; typecheck re-run
  EXIT=0; the unit spec re-run 17/17.
- [b] **the lint's first run caught two ADR-0009 violations** in the pure
  cycle domain (`recurring-cycle.ts`): `Math.round` at the ISO-week
  distance and `Math.floor` at the quarter index — both restricted by
  the house `no-restricted-properties` law. Both replaced with the house
  **floorDiv integer-division law** (the W-224 map-canvas /
  umm-alqura-construction precedent, the negative arm included) — both
  operands were whole multiples (two midnight-UTC Thursdays; a month
  index 0…11), so the quotient is IDENTICAL: the week/quarter period-key
  math re-proven identical by the unit battery 17/17 (the WEEKLY
  `YYYY-Www` + QUARTERLY `YYYY-Qn` assertions), and the DB spec re-run
  3/3 at the final tree state.
- No catches in the engine math: the idempotency law (the standing-row
  scan + the unique-floor double-fire skip), the clipped-calendar
  advance, the graceful-skip shapes, the period-lock floor, and the
  standard authoring call all held on their FIRST runs (the unit battery
  17/17 first run; the DB pair/replay/double-fire arms 3/3 first run).

NOT production approval — تسليم لا قبول.
