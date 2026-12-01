# PHASE-053 — W-61 THE EMPLOYEE SPEND + THE RECONCILIATION SURFACES — the wave's evidence envelope

**Delivered 2026-12-03** (T-11 + items 13–15 + T-13/T-09/T-10, D-13;
the FOUR steps' pushes `53c7df1` + `6191c1e` + `df86f2c` + `42aeaf6`
under the standing order «عند الانتهاء من أي خطوة ادفعها إلى
المستودع»):

- **STEP 1 — THE EMPLOYEE CUSTODY DOCUMENTS + THE TRAVEL ADVANCES
  (T-11/D-13)**: **MIGRATION 0145** (the cash_accounts CARD-type
  widening — the union law, the 0144 precedent; the cash_movements
  `custody_document` source widening — the union 16 → 17, WITH THE
  WRITER; the `custody_settlements` applications ledger — the 038
  supplier-advance pattern applied to employees: the posted claims +
  the refunds settle the custody, ONE application per source; the
  `card_charge_splits` statement-line → claim splitting evidence; the
  claims engine's mileage + travel-link additive family on expenses —
  claim_kind EXPENSE/MILEAGE with the kind↔evidence shape law + the
  odometer pair law + the vehicles registry evidence; ENTITY_CATALOG
  382 → 384, the tables.registry + the A-suite fixtures) + **THE
  CUSTODY SERVICE**: the issue (the G-33 disbursement shape — DR the
  tenant-mapped `treasury.employee_custody_control_account`
  (fail-closed CUSTODY_ACCOUNT_UNMAPPED, never a fabricated account)
  · CR CASH through the ONE posting engine + the movement on the
  widening's own member + the pre-generated uuid docId (the journal
  source column law — the id exists before the row, both share it in
  the one transaction)); THE TRAVEL-ADVANCE GATE (only an APPROVED
  request of the SAME employee, ONE advance per request — the link
  lands on the request's own advance_custody_id); THE APPLICATION
  (the 038 application leg adapted to the frozen claims engine: DR
  the claim's own cash account · CR the control — the G-11 payout
  washes back, the net over the pair is DR EXPENSE · CR the control;
  same-currency only — the cross-currency a declared future
  composition); THE REFUND (the variance's return leg — the custody
  settles IN FULL, the 0137 ceiling floor); THE CANCEL (INV-014 —
  only a zero-settlement custody, the engine's reversal machinery +
  the IN movement) + the seven routes on the W-52-seeded
  `treasury.custody.manage` key;
- **STEP 2 — THE TRAVEL REQUESTS + THE PER-DIEM + MILEAGE REGISTERS
  (items 13–15/D-13)**: **THE BR-023 BRIDGED LIFECYCLE** (the 052
  compatibility law: travel_request is NOT a trigger-registry member
  per the phase doc's own letter, so the approval POLICY gates — the
  `approval_policies` DISTINCT ON read on doc_type `travel_request`;
  a `none` policy approves at submit; any other mode (or NO policy
  row at all — the fail-closed default) routes PENDING_APPROVAL;
  the SoD-guarded approve/reject; the terminal-state floors; the
  cancel refuses over a linked advance — the custody's own lifecycle
  owns the unwind) + **THE COMPLETION GATE** (a request never
  completes over an open advance — the settled custody unlocks the
  stamp) + **THE RATE REGISTERS** (BR-055's own law: the per-diem
  upsert with the MANDATORY documented source + the effective-dated
  lookup walking the window; the mileage register's default/kind AXIS
  PAIR with the two partial-unique conflict targets; the
  audited-configuration upsert — effective dating, never deletion) +
  **THE SETTLEMENT RECONCILIATION READ** (the 038 variance law:
  advance ↔ claims ↔ entitlement — the claims through the 0145
  travel_request_id join with the POSTED face separate from the
  in-flight faces (canonical 4-dp on every figure); the entitlement =
  the trip's calendar days (inclusive, pure-integer UTC arithmetic)
  × the resolved rate at the departure date, the grade
  caller-declared — the employees registry carries no grade, never
  invented; the variance figures claimsVsAdvance / refundDue /
  entitlementVsClaims, same-currency only) + the thirteen routes on
  the W-52-seeded `treasury.employee_spend.manage` key;
- **STEP 3 — THE MILEAGE CLAIM KIND ON THE CLAIMS ENGINE** (L1-08):
  the amount COMPUTES server-side (distance × the tenant's effective
  rate at the claim date — the 0140 register's own walk with the
  vehicle-kind axis; an unresolvable rate is the typed
  SPEND_RATE_UNRESOLVED refusal, never a fabricated one); **THE
  ODOMETER LAW** (the pair is both-or-neither; end > start; when
  present the distance MUST equal end − start EXACTLY — the evidence
  and the claim agree); the rate's own snapshot rides the claim
  (mileage_rate_id + the register's currency); the vehicles registry
  link + the route evidence family; the submit/approve/post acts ride
  the STANDING G-11 engine unchanged (the frozen 0012 shape
  preserved) + the `POST /expenses/mileage` route on the standing
  `treasury.expenses.create` key (the amount never trusted from the
  wire);
- **STEP 4 — THE CORPORATE CARDS + THE RECONCILIATION SURFACES**
  (L1-09 + T-13 + T-09/T-10): the register (the MASKED number only —
  the PCI floor typed before the 0140 CHECK; the holder; the issuer;
  the limit; the linked CARD-type cash account — a non-CARD account
  refuses typed + the same-currency law; the ACTIVE → SUSPENDED /
  CANCELLED ladder) + **THE STATEMENT IMPORT WIDENING** (the
  bank_statements machinery rides UNCHANGED — the CARD class joins
  the BANK class at the import floor) + **THE SPLIT ACT** (the
  statement-line → expense-claim splitting: the business/personal
  pair MUST sum to the line's own magnitude — the typed refusal,
  never a silent remainder; the business share becomes a REAL expense
  claim through the claims engine's G-11 path with the VAT per the
  claim's tax code; ONE split per line — the partial unique's own
  floor; the owning card resolves through the statement's account) +
  **THE CARD-CHARGE RECONCILIATION SURFACE** (the spend side: every
  line with its split state + the created claim's status + the
  unsplit outstanding) + **THE SETTLEMENT-STATEMENTS RECONCILIATION**
  (T-09/T-10 extended from acquiring to the spend program: the
  CARD-tender allocments grouped by their gateway reference matched
  against the settlement statement lines carrying the same reference —
  the per-reference totals with the variance, never absorbed; the
  live gateway event ingestion stays 056's) + **THE SPLIT-PAYMENT
  ALLOCMENTS** (T-13: the tender allocations across paying documents
  — one allocment per (document, tender, account); the card/gateway
  reference the settlement statements reconcile by; the by-reference
  read) + the eleven routes on the two W-52-seeded keys
  (`treasury.employee_spend.manage` + `treasury.card_reconciliation.manage`).

## The wave's exit battery (re-proven at the final head)

| Check | Result |
| --- | --- |
| The standing isolates standalone FIRST | ALL GREEN (re-proven at the closure) |
| The isolation family (the A-suite over the two new tables) | **2,160/2,160** |
| The treasury family (the custody 9 + the spend-registers 14 + the cards 6 join) | **15 files · 131 tests · 0 failed** |
| The accounting family | **16 files · 166 tests · 0 failed** |
| typecheck | clean |
| lint | clean |
| depcruise | clean (**2,399 modules · 17,988 dependencies**) |
| The api unit battery | **1,250/1,250** |
| THE 145-CHAIN FROM ZERO TWICE | both boots `CHAIN_145_APPLIED` → `[check-rls] OK — 384 catalog tables` (the chain 144 → 145, the wave's ONE migration) |
| ROUTE_PERMISSIONS | **1,326** (the tsx recount: 1,294 + 7 + 13 + 1 + 11) |
| Permissions drift | **380 = 380** (zero-drift — zero new keys; the routes bind the W-52-seeded keys) |
| docs:validate | **34/34** |
| id-ledger | **0 errors** (implemented G 67 · INV 37 · BR 108 — the 053 flip is W-66's) |
| i18n | **7,748 = 7,748** (an API wave — no delta) |
| manifests | **13/13** |

## The acceptance arms (the employee-spend exit — criterion #8's W-61 share)

- **The employee custody** (T-11): the issue lands the G-33-shaped
  journal + the movement on the 0145 source widening with **INV-019
  probed at every act** (the spec's own GL == Σ movements after the
  issue, the application, and the cancel); the fail-closed control
  (the unmapped account refuses typed); the travel-advance gate (the
  DRAFT refuses · the APPROVED issues + the link lands · the second
  advance refuses); the application (a POSTED claim settles — the
  washback journal + the IN movement; the one-per-source idempotence);
  the refund (the remainder returns — SETTLED in full, the
  wrong-side acts refuse); the ceiling law; the cancel (the reversal
  journal + the IN movement; a settled custody is ledger history);
- **The travel requests** (the BR-023 bridged path): the DRAFT →
  PENDING_APPROVAL (no policy — the fail-closed default) → the SoD
  approve; the `none` policy approves at submit; the window + the
  estimate-pair laws typed; the completion gate (the open advance
  refuses; the settled custody unlocks the COMPLETED stamp; the
  terminal floor);
- **The per-diem settlement** (NO fabricated rates): the entitlement =
  the calendar days × the resolved rate (5 days × 800 = 4000 EXACT);
  the full variance read over the REAL claims + custody machinery
  (the advance 5000 → the claim 3000 applied + the refund 2000 → the
  custody SETTLED; claimsVsAdvance −2000 · refundDue 0 ·
  entitlementVsClaims 1000); the unresolvable rate the typed
  SPEND_RATE_UNRESOLVED refusal;
- **The mileage kind**: the computed amount (120.5 km × 2.5000 =
  301.2500 EXACT) with the evidence family + the rate snapshot; the
  odometer agreement + the half-pair refusals; the no-fabricated-rate
  arm; the posting through the standing engine (EXP-2026-xxxxxx) with
  the settlement's claims face separating mileageTotal 200.0000 from
  expenseTotal 0.0000;
- **The corporate cards** (the register + the statement import + the
  splitting + the surfaces): the PCI floor + the wrong-account-type
  refusals + the ladder; the card statement import on the CARD-type
  account (the machinery unchanged); the split act (the pair law +
  the one-split floor + the REAL claim on the card account); the
  spend-side surface (the split state + the unsplit outstanding
  250.0000); the acquiring-side reference matches (BATCH-77
  reconciled at variance **0.0000** EXACT + BATCH-88 honestly
  outstanding at **−300.0000** — never absorbed); the allocments'
  by-reference read.

## The honest disclosures

1. **The cross-currency custody application + the cross-currency
   settlement variance** (declared): the custody application and the
   settlement reconciliation are same-currency only this wave — the
   typed refusals (never a fabricated conversion); the cross-currency
   compositions are declared future work, honestly refused rather
   than silently converted.
2. **The personal share's collection surface** (declared): the split
   records the holder's personal outstanding (the 0145 split row);
   the COLLECTION surface (the payroll-deduction class, the direct
   settlement) is a future composition — the outstanding surfaces on
   the reconciliation read, never silently absorbed.
3. **The acquiring-side semantics** (declared): the gateway
   settlement statement lives on the BANK account (the gateway
   settles the card sales INTO the bank — positive lines matched by
   reference against the CARD-tender allocments); the corporate-card
   SPEND account carries the NEGATIVE charges the split act divides.
   The two planes are distinct by design; the reconciliation surface
   covers both (the spend side on the card account, the acquiring
   side on the bank account).
4. **The reports contracts** (D-17): the spend family's registry
   contracts are W-64's own increment (ALL PIN SITES TOGETHER) — the
   W-61 data planes (the reads + the routes) stand; declared, never
   silently deferred.
5. **The web plane** (the spend family's screens — the custody
   console, the travel requests board, the settlement statement, the
   cards + the reconciliation surfaces) is W-63's own increment (the
   DATA-SLOT shape over this wave's reads).

**Exit:** the spend arms GREEN (the employee custody + the travel
requests + the per-diem settlement + the mileage kind + the corporate
cards + the split allocments + the two reconciliation surfaces).
**NEXT: W-62 — the closing checklist + the group close (T-12: PP-09's
tasks + verification steps driving the period close with its own state
machine + the group period-close orchestration across tenants through
the platform-plane reader — A-04, zero cross-tenant writes).** NOT
production approval — تسليم لا قبول.
