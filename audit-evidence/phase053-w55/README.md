# PHASE-053 — W-55 THE SEGMENT STATEMENTS + THE COMPARE — the wave's evidence envelope

**Delivered 2026-12-02** (T-06; the wave's push under the standing order
«عند الانتهاء من أي خطوة ادفعها إلى المستودع»):

- THE SEGMENT SLICE at the dimension engine's OWN reads: the
  `SegmentClause` (a RESOLVED filter the service layer hands the store —
  the whitelisted hot-column fragments for the four 0132 slots, the BAG
  jsonb path `l.dimensions->>code = value`, the value a bound parameter,
  the clause ABSENT = the consolidated book byte-identical to the
  pre-W-55 behavior) threaded through `statementAccountWindow` +
  `accountBalancesAt` (the cash-flow's start/end deltas ride the same
  slice);
- THE SEGMENT STATEMENTS SERVICE: the segment report picker (the ACTIVE
  definitions with their registered values, the INACTIVE ABSENT, the
  EMPLOYEE slot's `valueSource: EMPLOYEES_REGISTRY` declared per the
  0132 law) + the typed fail-closed filter resolution
  (SEGMENT_DIMENSION_UNKNOWN · SEGMENT_VALUE_UNKNOWN ·
  SEGMENT_DIMENSION_INACTIVE — all 422-class, NEVER a silent
  consolidated fallback) + the segment P&L + the segment indirect
  cash-flow through the ONE StatementQueries machinery (the segment
  slices the period window AND the YTD column) + THE ONE-CLICK
  PERIOD-VS-PERIOD COMPARISON (PP-05 — one call: the current window +
  the prior window + the per-line and per-total variance, exact decimal
  strings, the same optional segment slice);
- THE SURFACES: four GET routes on the GL-view class
  (`/accounting/statements/segments` · `segment-pnl` · `cash-flow` ·
  `compare` — ROUTE_PERMISSIONS 1,240 → 1,244, the dated note at the
  ledger block, zero new keys, zero-drift 380 = 380) + the edge zod
  guards (the window dates required + from ≤ to; the segment pair
  comes together or neither);
- THE DB SPEC (`segment-statements.db.spec.ts`) — **15/15** over real
  PG16 through the REAL PostingService and the REAL service on a
  DEDICATED TENANT (the W-54 isolation precedent — the tie-out's
  consolidated read sees only the controlled world).

## The wave's battery (this session's own runs)

### The SEVEN standing isolates standalone FIRST

| isolate | files · tests | verdict |
| --- | --- | --- |
| soak-shaped.db | 1 · 1 | GREEN |
| fcm-channel | 1 · 8 | GREEN |
| notifications-email.db | 1 · 5 | GREEN |
| cmms-expiry-sweep.db | 1 · 4 | GREEN |
| quality-calibration-sweep.db | 1 · 4 | GREEN |
| trade-lc-sweep.db | 1 · 6 | GREEN |
| workflow-escalation-sweep.db | 1 · 9 | GREEN |

### The affected DB family re-run

- the accounting family **12 files · 127 tests · 0 failed** (the eleven
  standing specs + the NEW segment-statements spec 15/15 — the golden
  family GREEN alongside; the ENTRY_NOT_BALANCED fatal log lines are
  the golden failure pack's expected negative arms, exactly as at
  W-53/W-54);

### The standing battery

- typecheck **8/8** (0 cached) · lint **8/8** (0 cached) · depcruise
  clean (**2,366 modules · 17,618 dependencies** — +2/+19 over the W-54
  figures: the new service + the store's picker/employee reads);
- **THE 142-CHAIN FROM ZERO TWICE** (runs `55a` + `55b`,
  `apps/api/scripts/chain-from-zero.ts`): both
  `CHAIN_142_APPLIED — schema_version=142 · journal=142` →
  `[check-rls] OK — 382 catalog tables` → `SCRATCH_STOPPED exit=0` (the
  chain 142 untouched — this wave adds NO migrations);
- ROUTE_PERMISSIONS **1,244** (the tsx recount; 1,240 + 4, the dated
  note at the ledger block) · permissions drift **380 = 380**
  (zero-drift) · docs:validate **34/34** · id-ledger **0 errors**
  (implemented G 67 · INV 37 · BR 108 — the 053 flip is W-66's) · i18n
  **7,748 = 7,748** (an API wave — no delta) · manifests **13/13** ·
  capabilities agree (rows PASS 25 · DEFERRED 3 · n/a 16).

## The acceptance arms (criterion #5 GREEN)

- **THE PICKER**: the ACTIVE definitions listed with their registered
  values (branch: the two uuid values · product_line: retail ·
  sales_rep: EMPLOYEES_REGISTRY with empty values); the INACTIVE
  legacy_line ABSENT;
- **THE TIE-OUT (§6 #5)**: two branches' independent P&L sets — North
  grossRevenue 600 / expenses 400 / netIncome 200 · South 300 / 200 /
  100 — the consolidated single book 1,700 / 600 / 1,100; **the
  partition law NAMED**: the segment sets (200 + 100) + the
  dimensionless remainder (the unstamped entry's 100 + the BAG-only
  entry's 700) reconcile the consolidated EXACTLY — a line unstamped
  with the dimension belongs to NO segment;
- **THE BAG DIMENSION ARM**: the product-line jsonb filter slices the
  same windows — retail 700 / 0 / 700;
- **THE INDIRECT CASH-FLOW (A-07)**: the North segment's netIncome 200
  = the segment's own cash Δ +200, `difference 0.0000` (the cfCashTie
  law on the sliced scope); the consolidated ties identically
  (1,100 / 1,100 / 0);
- **THE YTD SEGMENT**: September's North P&L — the period column 200,
  the YTD column 400 (the SEGMENT's Aug+Sep movement, never the
  consolidated 1,300);
- **THE COMPARE (PP-05)**: September vs August on North — both windows
  + the exact variance (netRevenue −100 · expenses −100 · netIncome 0;
  the per-line deltas exact) + the consolidated compare (−900);
- **THE REFUSALS**: the three typed 422s (unknown code · unknown value
  · INACTIVE definition) + the lone-key guard (dimensionCode without
  valueId refuses at the service face; the route edge refuses it at the
  zod pair law).

## The honest disclosures

1. **THE W-54 LEDGER-FLIP OMISSION** (caught at this wave's own ledger
   pass): the W-54 delivery (the push `2f79e1c`) completed the code +
   the 5/5 spec + the evidence envelope + the battery, but SKIPPED the
   acceptance-ledger note, the status row, the phase-header flip, and
   NEXT_ACTION. The W-54 note is RECORDED LATE at W-55 (dated, at the
   acceptance ledger's §PHASE-053, the opening line carries the
   disclosure); nothing else backfilled. Every wave must deliver its
   ledger flips with its own exit battery (the W-53 step-3 pattern).
2. **THE SLICE SCOPE**: the balance sheet, the trial balance, and the
   general ledger stay consolidated-only this wave — the criterion's
   own letter is the P&L sets ("two branches produce independent P&L
   statement sets"); the segment BS/TB/GL is a future surface, declared
   here, never silently deferred.
3. **THE EMPLOYEE SEGMENT FILTER**: picker-only coverage this wave — the
   filter itself is implemented (the posting engine's own
   existence+ACTIVE check mirrored at the resolution face) but the DB
   spec arms cover the REGISTER-sourced HOT and BAG filters; the
   employees-registry value source rides the same code path.
4. **THE PARTITION SEMANTICS DECLARED**: the tie-out holds over the
   STAMPED book by construction — INV-038's per-account required-
   dimensions configuration is the enforcement lever that makes a
   dimension's book fully stamped when the tenant arms it; the
   dimensionless remainder is a FIRST-CLASS surface of the compare (it
   reconciles the consolidated exactly, never hides).
5. **The tie-out spec's arithmetic** uses Number() summation for the
   partition assertion only (the statement figures themselves are exact
   decimal strings asserted verbatim) — the summation shape mirrors the
   reporting layer's own display-level aggregations; every money figure
   the spec claims is asserted as the exact string.

**Exit:** acceptance #5 GREEN (the tie-out · the picker · the compare ·
the indirect cash-flow — all through the dimension engine's own reads).
**NEXT: W-56 — Netting (T-07: the G-69 zero-sum + the paired subledger
applications + the partial carry + the currency law + the period
guards).** NOT production approval — تسليم لا قبول.
