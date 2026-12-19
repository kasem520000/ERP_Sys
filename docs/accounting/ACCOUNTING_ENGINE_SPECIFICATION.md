# ACCOUNTING_ENGINE_SPECIFICATION — Double-Entry Core, Posting, and Financial Integrity

> **Status:** STABLE · **Owner:** Accounting Architecture · **Updated:** 2026-12-20 (PHASE-066 W-298 — §12 the IFRS measurement postings: the four goldens G-81…G-84's posting shapes over the purpose-pair markers 0254–0259 — the family rides the ONE engine, registers GATE and RECORD, never a second posting path) · 2026-12-04 (PHASE-053 depth pass: INV-038 dimensions · G-68 revaluation · the depth engines' journal laws) · 2026-10-28 (consolidation pass)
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
