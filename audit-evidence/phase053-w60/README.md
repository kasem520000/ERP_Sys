# PHASE-053 — W-60 THE TREASURY REGISTERS — the wave's evidence envelope

**Delivered 2026-12-03** (T-10 + T-07/T-08 + T-04 + T-06, D-12/D-20; the
FOUR steps' pushes `1e4c081` + `73ffed0` + `b9f1d6d` + `19b5680` under
the standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»):

- **STEP 1 — THE BANK GUARANTEES (T-03/D-12) + THE EIGHTH STANDING
  ISOLATE**: the register (the bilingual kind vocabulary BID ·
  PERFORMANCE · ADVANCE_PAYMENT · CUSTOMS · WARRANTY · OTHER, the
  beneficiary + the issuer bank, the issue/expiry window law typed
  before the 0137 CHECK, the amount + currency + the never-fabricated
  rate (a foreign-currency guarantee REQUIRES its rate against the
  base) + the margin held (non-negative — a marginless guarantee is
  legal), the ladder ACTIVE → RELEASED (the stamp law: only a RELEASED
  row carries its release stamp) / CANCELLED with the wrong-side
  refusals typed; ledger-free by design — the register GATES and
  RECORDS) + THE EXPIRY SWEEP (the 049/051 ladder pattern verbatim:
  the DISJOINT 30/14/7/1 bands over the ACTIVE guarantees · THE
  DB-CLOCK LAW (every date derives from CURRENT_DATE inside the
  probes' SQL — NO Date.now()+delta anywhere) · THE STRUCTURAL DEDUPE
  (uq_notifications_dedupe — the key `treasury:{guaranteeId}:{threshold}`;
  re-runs and the raced nightly cron all CONVERGE, nothing fires
  twice) · the severity ladder (info at 30/14 · warning at 7/0 ·
  critical at the terminus) · THE TERMINUS (the expired ACTIVE rows
  stamped EXPIRED + alerted once) · THE SEAL (the audit record
  `treasury.guarantees_sweep_run` — the entityId the tenant id, the
  W-53 uuid law — after the whole pass, in the same ambient
  transaction)) + **MIGRATION 0143** (the treasury
  notifications-category widening — the union 20 → 21, WITH THE
  WRITER; the 0118/0123/0131 same-increment law; the shared-scope
  union law re-proven at the cmms-schema arm's dated enumeration) +
  the pg-boss job (queue `guarantees-expiry-sweep`, cron
  `30 5 * * *` UTC — the nightly ladder's free window after the
  03:30–04:30 cluster; the entitlement gate on the `treasury.guarantees`
  flag; the idempotent registration) + the six routes on the
  W-52-seeded `treasury.guarantees.manage` key;
- **STEP 2 — THE VAULT REGISTERS + THE VAULT TRANSACTIONS
  (T-07/T-08/D-12)**: the safes with custody assignment (the code uq
  per tenant, the bilingual names, the location, the custodian
  employees-registry composite FK, the ACTIVE → CLOSED ladder with the
  wrong-side refusals typed) + the multi-currency cash boxes (the
  IN/OUT direction law, the per-currency amount + rate + base with the
  decimal discipline preserved (ADR-0009), the never-fabricated rate,
  the value-date law) + **THE LEDGER-FACE LAW** («the movements ride
  the cash_movements source widening — never a parallel ledger»): a
  vault transaction is a REAL treasury movement — its ledger face
  lands on cash_movements with source_type `vault_transaction`
  (**MIGRATION 0144** — the cash-moves source widening, the union
  15 → 16, WITH THE WRITER; the 0117/0123 same-increment law; the
  shared-scope union law) + source_id the transaction's OWN id (the
  self-sourced pair), WITH ITS JOURNAL through the posting engine in
  the SAME ambient transaction (the box side DR on IN / CR on OUT +
  the caller-named counter GL account — never a fabricated
  counter-party; INV-019 holds by construction: the movement's base
  equals the journal's box-side leg; the uq laws on BOTH tables make
  each face write exactly one row per source-side) + the
  multi-currency box balances read (per currency per box — Σ IN −
  Σ OUT, never a stored counter that could drift) + the seven routes
  on the W-52-seeded `treasury.vaults.manage` key;
- **STEP 3 — THE BANKING COLUMNS' SURFACES (T-04)**: the 0139
  additive family — IBAN (the ISO-13616 shape, up to 34) · SWIFT (the
  BIC shape — 8 or 11) · bank name · branch name · account number —
  LIVE on the open path (all nullable — a petty-cash box carries
  none; the shapes typed BEFORE the migration's own CHECKs — the
  backstop stays; the normalization trims + upper-cases the codes) +
  the dedicated banking-update path (POST
  `cash-accounts/:id/banking` — the full-family replace on an existing
  account: the bank relationship changes, the history stays; the actor
  rides the audit record's own face — cash_accounts carries no
  updated_by column, the 0012 shape frozen) + the read surfaces
  return the family + the typed `BANKING_DETAILS_INVALID` (422,
  registered at the error filter) + the one route on the existing
  `treasury.accounts.manage` key;
- **STEP 4 — THE INTER-ACCOUNT TRANSFER NETTING WITH THE IN-TRANSIT
  CLEARING ACCOUNT (T-06)**: the G-12 machinery EXTENDED (no schema
  change — the frozen 0012 shape; the existing ladder stays):
  **THE DISPATCH LEG** (post with the optional `viaClearing` body on
  the existing `cash-transfers/:id/post` route): DR
  IN_TRANSIT_CLEARING (A) · CR CASH(src) A through the posting engine
  — the money leaves the source into the **PURPOSE-MAPPED CoA SLOT**
  (the `IN_TRANSIT_CLEARING` purpose resolved fail-closed —
  PURPOSE_NOT_MAPPED, the DR-016-02 precedent; never a fabricated
  clearing account); ONE movement (OUT A from source — INV-019 holds:
  the movement equals the journal's source leg); the destination's
  receipt PENDING + **THE SETTLEMENT LEG** (POST
  `cash-transfers/:id/settle-clearing` on `treasury.transfers.clearing`):
  DR CASH(dest) (A−F) · [DR BANK_CHARGES F — the fee posts at ARRIVAL]
  · CR IN_TRANSIT_CLEARING A — the two-operation posting pair (the
  dispatch at `post` + the settlement at `clearing_settle` — the
  posting source's own uq is the idempotence, a double-settle
  impossible); ONE movement (IN (A−F) to destination — the uq holds: a
  clearing transfer wrote NO IN at dispatch); the ledger's own
  outstanding probe gates the settle (the typed
  `TRANSFER_CLEARING_INVALID` 409 refusals: the double-settle · the
  direct-posted transfer · the DRAFT) + **THE NETTING READ** (GET
  `cash-transfers/clearing-outstanding` — declared BEFORE the :id
  routes so the static segment wins): the open legs from the in-transit
  account's journal lines per transfer, Σ(DR − CR) > 0, the LEDGER the
  truth never a stored counter (the purpose unmapped → an honest EMPTY
  list) + the audit actions (`cash_transfer_posted_in_transit` ·
  `cash_transfer_clearing_settled` with the settle journal id — the
  audit plane IS the log; POSTED stays the document's own state);
- **THE ROUTES**: ROUTE_PERMISSIONS **1,284 → 1,294** across the wave
  (the guarantees six + the vaults seven + the banking one + the
  clearing two; zero new keys — every surface binds its W-52-seeded
  key; the drift stays 380 = 380);
- **THE TYPED ERROR SET**: `GUARANTEE_NOT_FOUND` (404, A7 parity) ·
  `GUARANTEE_STATE_INVALID` (409) · `GUARANTEE_INPUT_INVALID` (422) ·
  `VAULT_NOT_FOUND` (404, A7 parity) · `VAULT_STATE_INVALID` (409) ·
  `VAULT_INPUT_INVALID` (422) · `BANKING_DETAILS_INVALID` (422) ·
  `TRANSFER_CLEARING_INVALID` (409), all registered at the error
  filter.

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

(Re-proven at the wave's closure — the same 7 · 44 · 0 failed.)

### The affected families re-run

- the treasury family + the cmms arm **13 files · 138 tests · 0
  failed** (the four new specs join the family 8 → 13: the guarantees
  5/5 · the vaults 6/6 · the banking 3/3 · the clearing 4/4 — with
  the cmms-schema standing proof re-proven at the 0143 category
  union);
- the accounting family **16 files · 162 tests · 0 failed** (the
  posting-engine paths the new journals ride re-proven alongside);
- the insertCashAccount callers re-run at step 3 (treasury + cmms +
  payroll + tax + purchasing — **46 files · 416 tests · 0 failed**).

### The standing battery

- typecheck **8/8** · lint **8/8** · depcruise clean (**2,391 modules
  · 17,883 dependencies** — +9/+87 over the W-59 figures);
- the api unit battery **1,250/1,250**;
- **THE 144-CHAIN FROM ZERO TWICE** (the closure runs `60g` + `60h` —
  the step runs 60c/60d/60e/60f preceded them): both
  `CHAIN_144_APPLIED — schema_version=144 · journal=144` →
  `[check-rls] OK — 382 catalog tables` → `SCRATCH_STOPPED exit=0`
  (the chain 142 → 143 → 144 — the category widening at 0143 + the
  source widening at 0144, ZERO table delta over the wave);
- ROUTE_PERMISSIONS **1,294** (the tsx recount) · permissions drift
  **380 = 380** (zero-drift) · docs:validate **34/34** · id-ledger
  **0 errors** (implemented G 67 · INV 37 · BR 108 — the 053 flip is
  W-66's) · i18n **7,748 = 7,748** (an API wave — no delta) ·
  manifests **13/13** · capabilities agree.

## The acceptance arms (the treasury registers exit — criterion #8's W-60 share)

- **The guarantees** (the register + the expiry sweep): the issue
  lands with the window + the margin + the base-currency default; the
  window-law / never-fabricated-rate / wrong-side refusals typed; the
  30/14/7/1 ladder alerts each ACTIVE guarantee at its tightest band;
  the terminus stamps EXPIRED + alerts once; a re-run CONVERGES
  (nothing fires twice — the structural dedupe arm);
- **The vault transactions**: the IN/OUT with the per-currency
  amount + rate + base (the SAR 5000 in / 1200 out → the balances
  3800 exact); the foreign-currency box row (USD 100 @3.75 → base
  375 exact — both currency faces in one box); the typed floors (the
  non-positive amount · the un-rated foreign currency · the unknown
  counter); the state law (a CLOSED vault receives no movements,
  never re-closes);
- **The multi-currency boxes**: the per-currency balances Σ IN −
  Σ OUT EXACT with the base totals at the line's own rate;
- **The ledger face** (the 0144 writer's proof): the movement lands
  with source 'vault_transaction' + the journal through the REAL
  posting engine; **INV-019 holds on the box's account** (the spec's
  own probe: GL base balance == Σ movements after the movements);
- **The banking columns**: the open path carries the full family (the
  read-back exact); the update replace works; a petty box carries
  none (the all-nullable law); the bad-IBAN/bad-SWIFT refusals typed
  on BOTH paths;
- **The transfers with the clearing leg**: the dispatch (the OUT leg
  10000 + the destination's receipt PENDING + the outstanding exact
  10000); the settlement (the IN leg 9975 with the fee 25 at arrival
  + the outstanding EMPTIES + **INV-019 ON BOTH ACCOUNTS end-to-end**
  + the double-settle typed); the direct-posted transfer's settle
  refuses typed; the DRAFT refuses typed.

## The honest disclosures

1. **The vault movements' DIRECT class** (declared): the vault
   transaction's service ships the DIRECT class this wave (the box's
   own operations: the funding in, the drawdown out, the handover
   pairs — each with its ledger face + journal); the DOCUMENT-LINKED
   placements (the custody documents' advances — the 0137 §3 source
   pair's 'custody_document' class) are the W-61 custody plane's own
   composition, never silently shipped here.
2. **The settlement journal id rides the audit plane** (declared):
   cash_transfers carries ONE posted_journal_id (the 0012 shape,
   frozen) — the dispatch journal owns it; the settlement's journal id
   lives in the audit record + the posting source's own idempotence
   (the uq on (source, operation)), never a schema change.
3. **The reports contracts** (D-17): the treasury registers' registry
   contracts are W-64's own increment (ALL PIN SITES TOGETHER) — the
   W-60 data planes (the reads + the routes) stand; declared, never
   silently deferred.
4. **The web plane** (the registers' boards + the clearing
   outstanding console) is W-63's own increment (the DATA-SLOT shape
   over this wave's reads).

**Exit:** the register arms GREEN (the guarantees with the expiry
alerts · the vault transactions · the multi-currency boxes · the
banking columns · the transfers with the clearing leg). **NEXT: W-61 —
the employee spend + the reconciliation surfaces (T-11 + items 13–15:
the travel requests with the BR-023 pre-approval bridged path + the
travel advances from treasury (the 038 pattern applied to employees) +
the per-diem settlement (NO fabricated rates) + the mileage kind on
the claims engine + the corporate cards + the card-charge
reconciliation surface extending T-09/T-10).** NOT production
approval — تسليم لا قبول.
