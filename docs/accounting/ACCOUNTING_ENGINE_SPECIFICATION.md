# ACCOUNTING_ENGINE_SPECIFICATION — Double-Entry Core, Posting, and Financial Integrity

> **Status:** STABLE · **Owner:** Accounting Architecture · **Updated:** 2026-12-21 (PHASE-068 W-331 — §14 the accrual & recurring-commerce postings: the family's five posting surfaces over the 0267–0269 registers — the deferred-release slice (G-89) + the prepaid amortization slice (G-90) + the accrue/reverse pair on the standing recurring-journal machinery (G-91) + the recognition entry (G-92) + the contract-balance derivation stamps posting NOTHING (G-93) — every posting through the ONE engine, registers GATE and RECORD (D-04), the exactly-once law at every period-keyed generation (D-06), the goldens binding at JOURNAL_RULES §7) · 2026-12-20 (PHASE-067 W-315 — §13 the IFRS transaction postings: the ownership family's four posting surfaces over the 0260–0263 purpose slots — the IFRS 3 combination entry landing the goodwill in the 066 register + the acquisition-time consolidation entry (D-07/D-10) · the IFRS 2 equity/cash-settled vesting slices + the cash-settled remeasurement discipline · the IAS 19 service/interest in P&L + the remeasurements in the equity reserve · the IAS 29 designation-gated restatement with the net-monetary posting — every posting through the ONE engine, registers GATE and RECORD (D-04/D-05), the goldens G-85…G-88 binding at JOURNAL_RULES §7) · 2026-12-20 (PHASE-066 W-298 — §12 the IFRS measurement postings: the four goldens G-81…G-84's posting shapes over the purpose-pair markers 0254–0259 — the family rides the ONE engine, registers GATE and RECORD, never a second posting path) · 2026-12-04 (PHASE-053 depth pass: INV-038 dimensions · G-68 revaluation · the depth engines' journal laws) · 2026-10-28 (consolidation pass)
> **Authority:** Consolidates the accounting rules. Normative detail remains in
> [ACCOUNTING_PRINCIPLES.md](ACCOUNTING_PRINCIPLES.md), [POSTING_ENGINE.md](POSTING_ENGINE.md),
> [ACCOUNTING_INVARIANTS.md](ACCOUNTING_INVARIANTS.md), [JOURNAL_RULES.md](JOURNAL_RULES.md),
> [CHART_OF_ACCOUNTS.md](CHART_OF_ACCOUNTS.md), [DOCUMENT_LIFECYCLE.md](DOCUMENT_LIFECYCLE.md),
> [PERIOD_CLOSING.md](PERIOD_CLOSING.md), [RECEIVABLES_AND_PAYABLES.md](RECEIVABLES_AND_PAYABLES.md),
> [INVENTORY_ACCOUNTING.md](INVENTORY_ACCOUNTING.md), [RECONCILIATION.md](RECONCILIATION.md).

## 1. Double-entry model

- `journal_entries` (1) → `journal_lines` (n); each line: account, direction
  (`DEBIT`/`CREDIT`), `amount > 0` (DB CHECK; sign lives in direction), document currency +
  stored FX rate + `base_amount`, optional `partner_id` (mandatory on AR/AP control lines),
  `tax_snapshot` reference.
- **A posted entry always balances** (ΣDr = ΣCr in document and base currency): enforced
  three ways — posting-engine validation #7 (INV-001/002), the **deferred DB constraint
  trigger** at commit (DEF-010), and the golden-test battery.
- Lines are one-sided by CHECK (`debit XOR credit` semantics via direction + positive amount).
- Manual journals require an explicit `manual` flag + approval (INV-003 class); no
  journal exists without a source document or that flag.

## 2. Posting engine (the only GL writer)

Contract, 8-step validation pipeline, typed error taxonomy, canonical 20-operation map:
[POSTING_ENGINE.md](POSTING_ENGINE.md). Key properties:

1. **Idempotency is structural:** `UNIQUE (tenant_id, source_type, source_id, operation)`
   — replays/duplicate sync deliveries return the original result (INV-013).
2. **Atomicity:** document state change + subledger rows + stock layers + tax summary +
   journal + audit event commit in **one transaction**; failures leave zero residue
   ("zero ledger residue" is a first-class test standard — [../testing/ACCOUNTING_TESTS.md](../testing/ACCOUNTING_TESTS.md) §1).
3. **Reversals mirror exactly, at most once**, via linked `reversal_of` documents
   (INV-014 class); posted rows are immutable.
4. **Purposes, not hard-coded accounts:** the engine resolves account **purposes**
   (`AR_CONTROL`, `VAT_PAYABLE`, `CASH`, `OPENING_EQUITY`, …) to tenant accounts via the
   one-active-account-per-purpose mapping and fails closed (`PURPOSE_NOT_MAPPED`) — never
   posts to a fallback. Canonical registry: [CHART_OF_ACCOUNTS.md](CHART_OF_ACCOUNTS.md) §2
   (DEF-006 aligned: golden tests seed exactly these keys).
5. **Effect-matrix gate (adopted from Folder 1):** every NEW operation must complete a
   seven-way effect matrix row — doc state, inventory, AR/AP, cash/bank, GL, tax, audit —
   before implementation approval ([POSTING_ENGINE.md](POSTING_ENGINE.md) §4 extension gate).
6. **Analytic-dimension completeness (INV-038, PHASE-053):** every line may carry dimension
   stamps — the FOUR platform hot slots through dedicated `journal_lines` columns
   (`department_id`/`region_id`/`channel_id`/`employee_id`) and the tenant-defined bag
   through the `dimensions` jsonb; an account whose `required_dimensions` array names a
   dimension REFUSES a line missing it — the typed `DIMENSION_REQUIRED` naming the missing
   dimension BY PATH (`line[n].department_id` / `line[n].dimensions.{code}`), zero residue;
   the check is flag-gated at the declared neutral zero (the `accounting.dimensions`
   entitlement — the entitlement precedent; tenant DATA, never a seed) and the
   budget-availability option (A-11) enforces per-account when configured; the EMPLOYEE
   slot's value source is the employees registry, never a tenant list.

## 3. Invariants

38 numbered invariants INV-001…INV-038 with per-invariant enforcement layers and named
tests: [ACCOUNTING_INVARIANTS.md](ACCOUNTING_INVARIANTS.md). Notable:

- **INV-022 (configuration cannot override accounting):** the config-fuzz suite runs 50
  entitlement/template/flag permutations and requires byte-identical journals.
- **INV-038 (dimension completeness at posting, PHASE-053):** the missing-required-
  dimension posting refused typed BY PATH with zero residue (the RED side); the very same
  posting with the dimension stamped lands POSTED through the engine's own line assembly
  (the GREEN side) — never a post-hoc rewrite.
- Subledger ties: AR/AP partner sums == control accounts (INV-009 class), inventory
  layers == inventory control (INV-010 class) — continuously reconciled, drift = SEV-1
  ([../security/INCIDENT_RESPONSE.md](../security/INCIDENT_RESPONSE.md) §1).

## 4. Document lifecycle (unified)

```
DRAFT → PENDING_APPROVAL → APPROVED → POSTED → (REVERSED by linked credit/debit note)
                (policy may skip stages; approval thresholds per role/limits)
```
- Official document numbers are allocated at **approval-reserve or posting** per policy
  (BR-029), immutable once assigned; voided numbers stay reserved (INV-021).
- Posted documents are never edited; corrections are new reversal documents.
- Full transition matrix + per-document financial effects:
  [DOCUMENT_LIFECYCLE.md](DOCUMENT_LIFECYCLE.md).

## 5. Periods, closing, year-end

Fiscal years → non-overlapping periods (DB `EXCLUDE`); posting into LOCKED periods is
rejected (INV-011 class); soft-close vs hard-lock; year-end closing entry posts through
the engine (revenue/expenses → CLOSING → RETAINED_EARNINGS), idempotent, reversible as a
unit; period reopen is a rare, elevated, audited action with anti-fraud alert when
older than 2 months ([PERIOD_CLOSING.md](PERIOD_CLOSING.md)).

## 6. Money, FX, and rounding

- Storage/transport per [../architecture/ADR/ADR-0009-money-precision.md](../architecture/ADR/ADR-0009-money-precision.md)
  (as corrected by DEF-001); rounding: half-up at currency minor units per line, per tax
  code; document totals = Σ rounded lines; FX converts at final posting step; realized
  FX gain/loss posts explicitly on settlement; unrealized via dated revaluation run.
- Rounding residuals (FX/tax-only cases) post to `ROUNDING_GAIN`/`ROUNDING_LOSS`
  purposes — **never dropped**. Worked examples W-1/W-2/W-3
  ([../testing/ACCOUNTING_TESTS.md](../testing/ACCOUNTING_TESTS.md) §3) are the canonical
  numeric reference, including the explicit FX residual line.
- **FX revaluation runs (G-68, PHASE-053):** the period-end unrealized engine computes
  per-account unrealized by currency at the period-end rates (the delivered FX core's
  own rate rows — fail-closed on a missing rate, never a fabricated one), with the hedge
  contracts netting in per currency; every run's journal balances EXACTLY on the source
  key `fx_revaluation:{run}:post` (each per-account leg carries its own counterpart) and
  **auto-reverses in the next period** on the `reversal_of` linkage (the paired inverted
  journal — the original stays POSTED); the run lifecycle gates through the approval
  chains (`DRAFT → PENDING_APPROVAL → POSTED`); **the default stays OFF** — the settings
  key `accounting.fx_revaluation_enabled` fail-closed false (the G-19 policy preserved;
  a tenant's enablement is tenant DATA, never a seed).

## 7. Inventory costing

Per-tenant policy: **WAC default** or FIFO (locked once transactions exist); cost layers
at 6-dp internal precision; COGS at issue; returns consume original layers when
traceable; landed costs into layer cost (PHASE-011); **costing is decoupled from picking**
(FEFO/serial/IMEI picking changes which units move, never the valuation math —
[INVENTORY_ACCOUNTING.md](INVENTORY_ACCOUNTING.md) §5, consolidated from Folder 4).
Negative stock requires explicit audited tenant opt-in.

## 8. Authoritative balances (no competing sources of truth)

| Balance | Source of truth |
|---------|-----------------|
| GL account balances | `journal_lines` (posted only) |
| AR/AP per partner | partner subledger rows (reconciled to control accounts, INV-009 class) |
| Stock on hand / value | `stock_layers` + `item_stock` (reconciled to inventory control) |
| Cash/bank | GL cash accounts themselves (cash accounts ARE GL accounts) |
| Tax liabilities | per-treatment tax summaries (reconciled to VAT purposes) |

Reports must compute from these sources or tie to them via assertions
([../reporting/REPORT_RECONCILIATION.md](../reporting/REPORT_RECONCILIATION.md));
stored aggregates are caches and are rebuildable on demand.

## 9. Corrections and error handling

Erroneous postings: reversal document (mirror), never un-post; reconciliation failures
are SEV-1 incidents with a defined investigation workflow
([RECONCILIATION.md](RECONCILIATION.md), [../security/INCIDENT_RESPONSE.md](../security/INCIDENT_RESPONSE.md) §1).
Jurisdiction-dependent treatments (e.g., VAT on returns) are pack configuration, never
engine hard-coding — unknown cases fail closed and are escalated, never guessed
([../localization/TAX_ENGINE.md](../localization/TAX_ENGINE.md)).

## 10. Opening balances and historical migration

Opening-balance drafts post against the OPENING period with per-partner/per-item detail
(subledgers and stock layers populated from entry #1 — INV-009/010 class hold from the
first entry); the balancing line targets `OPENING_EQUITY` (purpose added by DEF-006).
Bulk historical-migration tooling is a PHASE-006 import concern with its own acceptance
tests; migrated data is never marked POSTED without passing the invariant battery.

## 11. Analytic depth and the depth engines (PHASE-053)

The 053 depth layer rides the ONE engine — no parallel ledger, no second posting path:

- **The segment slice:** the `SegmentClause` threads the dimension engine's own reads
  (`statementAccountWindow`/`accountBalancesAt`) — the whitelisted hot-column fragments
  for the four 0132 slots and the BAG jsonb path, the value a bound parameter, the clause
  ABSENT = the consolidated book byte-identical to the pre-053 behavior. Segment P&L
  statements carry ONLY the lines stamped with the segment's value; the tie-out holds
  over the STAMPED book (consolidated = Σ(segments) + the dimensionless remainder); the
  balance sheet, trial balance, and GL stay consolidated-only.
- **Cost-center rollups:** the recursive aggregation is a READ over the existing
  `cost_centers.parentId` substrate (the transitive closure maintained on writes; the
  materialized snapshot rebuildable and equivalent to the live computation).
- **The dual-book layer:** the optional `book` tag on entries — IFRS the default (the NULL
  tag IS the IFRS pillar); a book-tagged entry is a tenant-authored RECONCILING adjusting
  journal (the manual `journal_entry` source ONLY — operational posting sources refused
  BY NAME with the typed `BOOK_TAG_INVALID`); the ZAKAT rows are tenant-authored
  reconciling entries only, never auto-created — never a parallel ledger copy.
- **The netting offset journal (G-69):** every application a PAIRED AR+AP subledger row
  sharing the pair key in ONE transaction; a netting document's applications sum to
  ZERO on both subledgers (the header figures the engine stamps); the POST journal is
  the balanced OFFSET (AP control DR + AR control CR + the realized-FX line absorbing
  the net control imbalance D = X_ap − X_ar); partial application carries the remaining
  balances on — the over-application floor typed.
- **The intercompany pair (G-70):** a voucher between two group tenants creates exactly
  TWO independent tenant-local journals — IC AP (CREDIT) in the issuer and IC AR (DEBIT)
  in the counterparty — MIRRORED and SIGN-INVERTED, coordinated by the voucher's pair
  record with the CAS completion stamp, **ZERO cross-tenant writes** (the RLS wall, the
  bare-uuid pointer, the tenant-scoped pair unique); approval-gated before either leg
  posts; the counterparty resolution rides the issuer's own consolidation group
  registry (the multi-entity substrate — the platform-plane reader UNCHANGED).
- **The treasury depth surfaces** (the forecasts from the three feeds — AR/AP aging,
  recurring cash legs, budget schedules — the daily position, the registers, the
  employee spend family, the closing checklist + the group close) never post on their
  own: the registers GATE and RECORD; the ledger surfaces are the depth engines' own
  journals ([JOURNAL_RULES.md](JOURNAL_RULES.md) §7 G-68…G-70 + note 23).

## 10. Opening balances and historical migration

Opening-balance drafts post against the OPENING period with per-partner/per-item detail
(subledgers and stock layers populated from entry #1 — INV-009/010 class hold from the
first entry); the balancing line targets `OPENING_EQUITY` (purpose added by DEF-006).
Bulk historical-migration tooling is a PHASE-006 import concern with its own acceptance
tests; migrated data is never marked POSTED without passing the invariant battery.

## 12. IFRS measurement postings (PHASE-066)

The IFRS Advanced Compliance I family rides the ONE engine — every measurement posts
through the posting-engine monopoly over the tenant's own ledgers, the journal legs
resolving through the purpose-pair template markers of `0254`–`0259` (additive rows;
existing tenants map once — fail-closed `PURPOSE_NOT_MAPPED` until then; never a
direct journal INSERT, never a second posting path). The four goldens
([JOURNAL_RULES.md](JOURNAL_RULES.md) §7 G-81…G-84, W-296 ATOMIC with the canon
writer):

- **G-81 the impairment loss:** the IAS 36 test's computed loss posts as ONE balanced
  journal on the 0256 purpose pair — DR IMPAIRMENT_LOSS (5930) · CR
  ACCUMULATED_IMPAIRMENT (1225) — the loss ON THE ASSETS (the allocation ladder:
  goodwill FIRST, then the assets pro-rata by carrying, Σ = the loss EXACTLY), never
  on the CGU of the moment, NEVER the category FA/ACCUM accounts (the RC-10
  register↔GL algebra intact by construction). The worksheet act records the
  measurement (the indicator checklist + the recoverable amount = the HIGHER of
  FVCTS and the evidenced VIU + the proposed ladder) with NO journal; the posting act
  is the approver's (the SoD floor — the worksheet's own author never posts it, the
  typed `IMPAIRMENT_SOD_REFUSED`); a no-loss measurement completes WITHOUT a journal
  — the honest no-impairment fact. ZERO PARTIAL WRITES: the journal + the COMPLETED
  fact row + the goodwill rows' accumulated adjustments land in ONE ambient
  transaction.
- **G-82 the capped reversal:** the recovery posts the mirror journal — DR
  ACCUMULATED_IMPAIRMENT · CR IMPAIRMENT_LOSS — LIMITED TO Σ the accumulated
  impairment (the carrying-value-absent-impairment, IAS 36.114's own letter); an
  above-cap recovery REFUSES typed `IMPAIRMENT_REVERSAL_CAP_EXCEEDED` with ZERO
  residue — never a silent clamp; the reversal fact row is a NEW row on the
  append-only ledger and a reversal fact never reverses (BR-109).
- **G-83 the provision movements:** every IAS 37 movement posts its balanced journal
  on the 0258 purpose pair — the recognition DR PROVISION_EXPENSE (5940) · CR
  PROVISION_LIABILITY (2192) gated by the BR-110 checklist trio (the incomplete trio
  the typed `PROVISION_CHECKLIST_INCOMPLETE`, the row stays DRAFT, ZERO journals);
  the USE/RELEASE the mirror DR PROVISION_LIABILITY · CR PROVISION_EXPENSE; the
  over-draw the typed `PROVISION_BALANCE_INVALID` with ZERO writes (never a negative
  provision); the REVERSAL re-posts the reversed row's computed negation. The
  provision's balance IS the append-only ledger's fold, EXACT at every step (the SUM,
  never a mutated column); the RELEASED terminal posts NOTHING itself (the completion
  requires the balance EXACTLY zero).
- **G-84 the ECL charge/release:** the IFRS 9 run posts ONE journal on the 0259
  purpose pair — the charge DR ECL_EXPENSE (5950) · CR ECL_ALLOWANCE (1196), or the
  release the mirror — NEVER both, NEVER zero (the unchanged matrix the typed
  `ECL_RUN_NO_OP`); the run folds the ar.aging buckets × the evidenced rates inside
  its own SQL (the D-13 law — never a second aging derivation); the unrated bucket
  the typed `ECL_RUN_EVIDENCE_MISSING` with ZERO journals and ZERO run rows (BR-113
  — the worksheet law at its strongest); the standing allowance = the append-only
  fold Σ charges − Σ releases = the last run's own totalAllowance EXACTLY; the
  movement is disclosed in the provisions family's schedule (one ECL_CHARGE/
  ECL_RELEASE line per COMPLETED run — never a second provisions ledger).

The measurement family's registers GATE and RECORD (the D-05 evidence law on every
rate and measurement input); the disclosure contracts fold the standing registers —
every figure the registers' own read. The SoD approval key `ifrs.impairment.approve`
(OWNER ONLY) gates the CGU definitions and the impairment conclusions — the
approver never the author class.

## 13. IFRS transaction postings (PHASE-067)

The ownership family's posting surfaces (W-303…W-311 over the W-302 foundation) —
the same engine monopoly and the same register-then-post discipline as §12; every
067 posting rides the ONE engine through the journal_id links, registers GATE and
RECORD, never a second posting path. The purpose families (the 0260–0264 slots;
existing tenants map once — fail-closed `PURPOSE_NOT_MAPPED` until then, the
0254/0259 purpose-pair precedent):

| Family | Purpose constants | Posting act (the canon row binding) |
|--------|-------------------|--------------------------------------|
| IFRS 3 combinations (0260) | `ACQUISITION_ASSETS` 1140 · `ACQUISITION_LIABILITIES` 2130 · `GOODWILL` 1210 · `BARGAIN_PURCHASE_GAIN` 4900 · `CONSIDERATION_CASH` 1121 · `CONSIDERATION_EQUITY` 3100 · `CONSIDERATION_OTHER` 2140 · `CONTINGENT_CONSIDERATION` 2120 · `NCI_EQUITY` 3110 + `CONSOLIDATION_ADJUSTMENT` (the elimination entry's own purpose — the 034 `INVESTMENT_EQUITY` kind's ONLY legal purpose) | The SoD-approved combination posts ONE balanced acquisition journal (INV-013 single-use): net identifiable assets = Σ the live PPA fold (`ORIGINAL − REVERSAL` — the BR-114 gate refuses the incomplete allocation typed with ZERO residue); goodwill = consideration − the election's net-asset share (FULL the whole; PARTIAL the acquirer's share with the NCI complement on its own `NCI_EQUITY` leg); a NEGATIVE difference posts `BARGAIN_PURCHASE_GAIN` with NO goodwill record (IFRS 3.34). The goodwill lands in the 066 register (D-07 — gross at the goodwill, accumulated 0, the D-15 initial allocation window to the acquiring CGU) + the acquisition-time consolidation entry into the 034 elimination register (D-10 additive) + the COMPLETED flip with BOTH links in ONE ambient transaction — a superseded purpose mapping refuses `PURPOSE_NOT_MAPPED` with the journal + the goodwill row + the elimination document ALL rolled back (G-85) |
| Contingent consideration (W-305) | rides the 0260 `CONTINGENT_CONSIDERATION` purpose | Initial recognition at the acquisition-date fair value (source-evidenced — D-05) inside the G-85 entry; the subsequent remeasurement per instrument class: the IFRS 3.32 LIABILITY class remeasures through the engine (P&L, the instrument-class law), the EQUITY class NEVER remeasures after acquisition — the schema-disciplined law (`SBP_EQUITY_SETTLED_REMEASURE`'s own class) |
| IFRS 2 SBP (0261) | `SBP_EXPENSE` 5900 · `SBP_EQUITY_RESERVE` 3100 · `SBP_LIABILITY` 2130 · `SBP_REMEASUREMENT_PNL` 4900 | Each recognize act ONE journal over the grant's sourced fair value spread on the vesting schedule (equity-settled DR `SBP_EXPENSE` · CR `SBP_EQUITY_RESERVE`; cash-settled DR `SBP_EXPENSE` · CR `SBP_LIABILITY` — both legs the SAME slice amount) with the DRAFT → ACTIVE flip riding the same transaction; the VESTED terminal requires the complete schedule + the recorded conditions (`SBP_VESTING_INCOMPLETE` before); the forfeiture law — the reversal touches ONLY the posted UNVESTED slices (a slice posted AT its vesting date is VESTED, its journal NEVER reverses), the unposted rows close; the cash-settled remeasurement discipline through P&L (the increase DR `SBP_REMEASUREMENT_PNL` · CR `SBP_LIABILITY`, the decrease the mirror, the no-op typed) and THE EQUITY CLASS NEVER REMEASURES (IFRS 2.13 — zero residue) (G-86) |
| IAS 19 DB plans (0262) | `DB_SERVICE_EXPENSE` 5900 · `DB_NET_INTEREST_EXPENSE` 5240 · `DB_LIABILITY` 2130 · `DB_REMEASUREMENT_RESERVE` 3100 | Each valuation run posts its P&L journal (DR `DB_SERVICE_EXPENSE` at the service · DR `DB_NET_INTEREST_EXPENSE` at the opening × the discount rate / CR `DB_LIABILITY` at their sum; a zero-opening first run the service leg alone) and its remeasurement journal INTO THE EQUITY RESERVE NEVER P&L (a LOSS DR `DB_REMEASUREMENT_RESERVE` · CR `DB_LIABILITY`, a GAIN the mirror); the opening = the ENGINE'S OWN journal fold (never a stored balance); the remeasurement residual = the measured closing DBO − opening − service − interest; both journals + the run row (COMPLETED ⇔ journal at the 0262 CHECK, the frozen assumptions snapshot) in ONE ambient transaction (G-87) |
| IAS 29 hyperinflation (0263) | `HYPERINFLATION_NET_MONETARY_LOSS` 5900 · `HYPERINFLATION_MONETARY_POSITION` 3100 (the gain mirror) | THE VERIFIED-DESIGNATION GATE (D-08/BR-115: `HYPERINFLATION_NOT_DESIGNATED` unless the entity's functional-currency economy carries an ACTIVE series) then the bounded run: the engine's OWN historical-cost journals folded by monetary class (the hyperinflation source EXCLUDED — the historical-cost law), each line restated by the index from its own transaction date to the reporting date within the frozen observed band (`HYPERINFLATION_RUN_NOT_BOUNDED` beyond it, never an extrapolated index); the net-monetary gain/loss = the historical net − the restated net posted as ONE journal (the `release_{seq}` single-use ladder, INV-013); the second run at the same reporting date folds the IDENTICAL figures (the G-88 journals excluded from the fold — the law holds by construction) (G-88) |

The 066 discipline stands for the whole family: registers gate (the SoD approval
floors, the designation gate, the BR-114/115/116 typed refusals), the engine posts,
no journal outside the monopoly (D-04), no fair value without its cited source
(D-05), no second register where reuse is the law (D-07/D-10/D-16 — the goodwill
register, the consolidation machinery, the payroll EOS feed all consumed, never
duplicated).

## 14. Accrual & recurring-commerce postings (PHASE-068)

The accrual/recurring family's posting surfaces (W-320…W-328 over the W-319
foundation) — the same engine monopoly and the same register-then-post discipline as
§12/§13: every 068 posting rides the ONE engine through the `journal_id` links,
registers GATE and RECORD, never a second posting path. The purpose mappings (the
tenant's own `DEFERRED_REVENUE` / `PREPAID_EXPENSE` / revenue purposes —
fail-closed `PURPOSE_NOT_MAPPED` until mapped, the standing convention) and the
INV-013 single-use source keys (`allocation_schedule:{lineId}:release` for every
schedule slice; `recurring_journal:{template}:reverse_{period}` for the reversal
leg — the 0011 operation band):

| Family | Purpose constants / routing | Posting act (the canon row binding) |
|--------|---------------------------|--------------------------------------|
| Deferred revenue (0267, G-89) | The tenant's `DEFERRED_REVENUE` purpose (fail-closed; the J-DEF convention — neither partner nor project rides the deferred leg) | The deferred invoice line's net posts CR the DEFERRED_REVENUE liability inside the invoice's own `sales_invoice:post` entry (ONE post through the standing engine — the revenue leg carries ONLY the non-deferred lines' nets) and the linked schedule ACTIVATES in the same UoW; then the standing period-run releases per slice — ONE journal per period: **DR the register's deferred-liability account / CR its revenue account** at the slice amount, the 4dp HALF_UP residue law (Σ grid = the amount EXACTLY), the (schedule, period) pair exactly once (BR-117's typed `SCHEDULE_PERIOD_ALREADY_POSTED` on replay), the liability fold Σ released + Σ pending = the amount EXACTLY at every step (G-89) |
| Prepaid expense (0267, G-90) | The J-PRE convention (neither partner nor project rides the prepaid leg; the terms' prepaid-asset account — the CALLER binds the position, never a guessed fallback near money) | The prepaid supplier-invoice line's net posts DR the prepaid asset inside the invoice's own `supplier_invoice:post` entry (the expense leg carries ONLY the non-prepaid lines' nets; an ITEM line never flags prepaid — the stock revalue + GRNI journal is a different shape); then the standing period-run amortizes per slice — ONE journal per period: **DR the line's expense account / CR the prepaid-asset account** at the slice amount, the coverage fold Σ amortized + Σ outstanding = the premium EXACTLY (G-90) |
| The accrue/reverse pair (0267 §3 + the standing `recurring_journals` machinery, G-91) | rides the STANDING recurring-journal generation + the approval path (a DRAFT through submit → approve → post — the SoD law creator ≠ poster holds on the approval plane); the reversal leg's INV-013 operation `reverse_{YYYYMM}` | An AT_CLOSE template accrues at period close (the (template, period) pair exactly once — the typed `ACCRUAL_PERIOD_ALREADY_GENERATED` on replay, the guarded next-run claim making the concurrent double-fire's loser never match twice) and the EXACT MIRROR posts on the first day of the next period through the standing PostingService: every leg swapped, NOTHING else touched, Σ DR == Σ CR, the `reversal_of` linkage + the pair stamps in ONE ambient transaction — the reversal NEVER posts without its posted accrual (the still-DRAFT accrual the typed `ACCRUAL_REVERSAL_ORPHANED` + the BLOCKED listing; the replay `ACCRUAL_REVERSAL_ALREADY_POSTED`) — the pair nets ZERO on every account it touches (BR-119, G-91) |
| Revenue recognition (0267, G-92) | The contract-position → revenue account pair (the debit is the CONTRACT-POSITION face — the 2130 accrued account in the standing fixtures, NEVER the AR control account the INV-009 law refuses without a partner); the revenue side resolves fail-closed `PURPOSE_NOT_MAPPED` (an explicit revenue account bypasses) | The five-step authoring (contract → obligations → price → the allocation tie [the explicit weights' Σ = the price EXACTLY] → the recognition grid) then the standing period-run recognizes per slice — ONE journal per period: **DR the contract-position account / CR the revenue account** at the slice amount — the over-time slice the ratably quotient (the residue law), the milestone slice its EXPLICIT WEIGHT, the deliverable slice its named line; Σ the recognition journals = the transaction price EXACTLY; the amendment is future-only (BR-118 — the posted grid immutable); the 048 interface certificate ties into the fold (a disagreement the typed `PROGRESS_CERTIFICATE_MISMATCH`, fail-closed — D-15) (G-92) |
| Contract balances (0269, G-93) | Posts NOTHING — the D-04 monopoly unviolated: the register derives APPEND-ONLY computation stamps, never journals | The bounded per-tenant derivation run at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period · billed = Σ the contract's POSTED invoices' net through the as-of date → **CONTRACT_ASSET** at recognized − billed when recognized > billed · **CONTRACT_LIABILITY** at billed − recognized when billed > recognized (the deferred substrate: the stamp = the deferred schedule's outstanding balance EXACTLY) — a NEW stamped row per run (never an edit; the register IS the history; the reads idempotent per (contract, as-of), the LATEST stamp deterministically winning) + the RPO disclosure fold (the unsatisfied obligations' pending ladders with their expected timing) (G-93) |

The standing discipline holds for the whole family: registers gate (the BR-117/118/119
typed refusals, the rating floor BR-120), the engine posts, no journal outside the
monopoly (D-04), no second register where reuse is the law (the `recurring_journals`
backbone extended never re-implemented, the `contract_invoices` idempotency pattern
generalized never duplicated, the `blanket_orders` discipline mirrored), the
exactly-once law at every period-keyed generation (D-06), and the goldens G-89…G-93
bind at [JOURNAL_RULES.md](JOURNAL_RULES.md) §7 with their worked examples pinned by
the writer waves' own suites (`__db__/accounting/accrual-goldens.db.spec` the W-329
goldens DB family).
