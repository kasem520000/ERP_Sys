# Journal Rules

> **Status:** STABLE · **Owner:** Accounting Domain Architecture · **Updated:** 2026-12-21 (PHASE-068 W-329 — goldens G-89…G-93 ATOMIC with the canon writer: the five accrual-engine rows + note 34, over the already-live W-320…W-328 machinery — zero new migration slots, the shapes pinned live by the writer waves' own suites + the W-329 goldens DB family; the BR-117…BR-120 rows bind in BUSINESS_RULES the same increment. Earlier: 2026-12-20 (PHASE-067 W-314 — goldens G-85…G-88 ATOMIC with the canon writer: the four IFRS-ownership rows + note 33, over the already-live W-303…W-311 machinery — zero new migration slots, the shapes pinned live by the writer waves' own DB suites; the BR-114…BR-116 rows bind in BUSINESS_RULES the same increment. Earlier: 2026-12-19 (PHASE-066 W-296 — goldens G-81…G-84 ATOMIC with the canon writer: the four IFRS measurement rows + note 32, over the already-live W-288…W-295 machinery — zero new migration slots, the shapes pinned live by the writer waves' own DB suites; the BR-109…BR-113 rows bind in BUSINESS_RULES the same increment. Earlier: 2026-12-15 (PHASE-063 W-238 — golden G-79 ATOMIC with the Islamic-finance writer, the 0230 registers, zero new migration slots. Earlier: 2026-12-13 (PHASE-061 W-194 — golden G-77, migration 0212 · PHASE-061 W-197 — golden G-78, migration 0213. Earlier: 2026-12-12 (PHASE-060 W-184 — golden G-76, migration 0210. Earlier: PHASE-060 W-179 — golden G-75, migration 0207 · 2026-11-12 (PHASE-039 — goldens G-35…G-39, migrations 0055–0059 · PHASE-042 — goldens G-40…G-42, migrations 0065–0066 · PHASE-044 — goldens G-43…G-46, migrations 0067–0073)

Rules governing manual journals, recurring entries, approvals, FX entries, and rounding
entries. Posted-entry mechanics (immutability, reversal) are defined in
[ACCOUNTING_PRINCIPLES.md](ACCOUNTING_PRINCIPLES.md) and [POSTING_ENGINE.md](POSTING_ENGINE.md);
this file covers the user-facing journal workflows.

## 1. Manual journal entries

1. Created by users with `accounting.journal_entries.create`; lines specify accounts
   (leaf), direction, amounts, optional partner/item/cost center/tax code and bilingual
   memo. Foreign-currency entries require a rate (from the rate table default or manual
   override, recorded).
2. **Save as draft** → submit → approval (per §3) → post via the posting engine
   (source: `journal_entry`). Draft journals may be edited/deleted before posting
   (audit-logged).
3. Templates: a journal can be saved as a **template** (line structure without amounts)
   for reuse; templates are documents, not postings.
4. **Constraints**: cannot post into locked periods (INV-011); cannot target group
   accounts (INV-004); AR/AP-control lines require a partner; balanced in both
   currencies (INV-001/002).

## 2. Recurring journal entries

1. Definition: template + schedule (monthly/weekly/custom), start/end dates, next-run
   date, amount policy (fixed amounts vs. re-enter at generation).
2. A scheduled job (pg-boss, ADR-0008) generates **draft** entries per schedule — never
   posts directly; approvals apply as normal. The job skips when: period locked
   (surfaces to notification), template inactive, or end date passed.
3. Generated entries reference the recurrence definition (`recurrence_id`) — editing a
   definition affects future generations only.

## 3. Approval workflow

1. Policies (per tenant, per document/journal type): none | single-approver |
   two-step | amount-threshold. Threshold rules compare **total base-currency amount**
   of the document.
2. Segregation of duties: the creator cannot approve their own document unless
   explicitly allowed by policy (`allow_self_approval`, default OFF) — enforced
   server-side (see [../security/AUTHORIZATION_MATRIX.md](../security/AUTHORIZATION_MATRIX.md)).
3. Approvers see the full document effect preview (expected journal lines) — generated
   by the same engine code that will post (no divergence between preview and posting).
4. Delegation & escalation (post-MVP): approver vacations handled by admin reassignment
   (audited), not silent auto-approval.

## 4. FX handling journals

1. **Rate source**: dated `exchange_rates` table (per currency, per date, editable by
   `accounting.multi_currency` permission); manual override at document level stored on
   the document and journal.
2. **Realized FX differences** post automatically at settlement: e.g., invoice at rate
   r1 (AR = 100 × r1 base), receipt later at r2 → base cash = 100 × r2; difference posts
   to `FX_GAIN`/`FX_LOSS` with the partner + original document references.
3. **Unrealized revaluation (optional run)**: dated procedure computing open-item
   revaluation at a chosen rate; posts a self-reversing (dated) adjusting entry pair;
   requires `accounting.multi_currency` + reports both pre/post views. Default OFF per
   tenant; runs are audited and reversible as a unit.
4. Rounding: per-currency minor units (e.g., KWD 3 decimals); residuals from
   document-level rounding post to `ROUNDING_GAIN`/`ROUNDING_LOSS` — never absorbed
   into revenue/tax silently (INV-007).

## 5. Corrective patterns

| Situation | Correct pattern |
|-----------|-----------------|
| Wrong amount, posted invoice | Credit note for the wrong portion + new invoice (or full reversal + reissue) |
| Wrong account, manual journal | Reversal entry with memo, then correct entry |
| Duplicate document | Reverse one; keep audit trail of both |
| Wrong period (unlocked) | Reverse + re-enter in correct period; if locked → period must be unlocked by authorized admin (audited, time-boxed) or correction posted in open period with memo |
| Wrong partner on invoice | Credit note + reissue (partner subledger must stay exact — INV-009) |

## 6. Journal metadata and reporting

- Every entry carries: entry no, date, period, source ref, description (bilingual),
  currency + rate, status, reversal links, created/by/agent, approved-by, posted-by,
  device/origin (web/desktop/POS/sync).
- GL listing and drill-down render from journal lines; filters mirror GL report
  parameters ([../reporting/REPORT_CATALOG.md](../reporting/REPORT_CATALOG.md)).
- Journal lines are **never edited**; corrections are new entries (INV-003/006).

## 7. Financial-depth postings (PHASE-026…029, 034 — Blueprint v2.0)

The golden postings below extend the posting canon for the v2.0 financial-depth modules —
fixed assets, notes & installments, payroll, and consolidation — per
[../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) §F (ED-14). Each row is the **only**
canonical shape for its event: every posting goes through the engine with its registered
source/operation keys ([POSTING_ENGINE.md](POSTING_ENGINE.md) §4.1) under INV-013
idempotency, purposes resolve per [CHART_OF_ACCOUNTS.md](CHART_OF_ACCOUNTS.md) §2
(fail-closed on `PURPOSE_NOT_MAPPED`), and each row is mirrored by a golden test with a
mandatory failure pack ([../testing/ACCOUNTING_TESTS.md](../testing/ACCOUNTING_TESTS.md)
§3).

| # | Event (source module) | Posting shape (DR · CR) | Phase |
|---|------------------------|--------------------------|-------|
| G-21 | Asset capitalization (from GRN/purchase or direct) — `fixed_assets` | DR `FIXED_ASSET` (category account) · CR `AP_CONTROL` or `CASH` | PHASE-026 |
| G-22 | Monthly depreciation run — `fixed_assets` | DR `DEPRECIATION_EXPENSE` · CR `ACCUM_DEPRECIATION` (per category account; run = one journal, lines per asset) | PHASE-026 |
| G-23 | Asset disposal — sale above NBV (loss mirror mandatory) — `fixed_assets` | DR `CASH` (proceeds) · DR `ACCUM_DEPRECIATION` (accumulated) · CR `FIXED_ASSET` (cost) · CR `ASSET_DISPOSAL_GAIN` (residual); loss mirror posts `ASSET_DISPOSAL_LOSS` | PHASE-026 |
| G-24 | Note received into custody (against an invoice) — `notes` | DR `NOTES_RECEIVABLE` · CR `AR_CONTROL` (settles open item) | PHASE-027 |
| G-25 | Note collected at maturity (deposited) — `notes` | DR CASH/BANK · CR `NOTES_RECEIVABLE` | PHASE-027 |
| G-26 | Note dishonored (received note bounces) — `notes` | DR `AR_CONTROL` (restore open item) · CR `NOTES_RECEIVABLE`; any bank fee via existing `BANK_CHARGES` | PHASE-027 |
| G-27 | Note issued (to supplier) — `notes` | DR `AP_CONTROL` · CR `NOTES_PAYABLE`; paid-at-maturity mirror: DR `NOTES_PAYABLE` · CR CASH/BANK | PHASE-027 |
| G-28 | Installment late-fee posting — `installments` | DR `AR_CONTROL` · CR `LATE_FEE_INCOME` (per plan policy; only via engine) | PHASE-027 |
| G-29 | Payroll run posting — `payroll` | DR component expense accounts (`SALARIES_EXPENSE`, `EMPLOYER_CONTRIBUTIONS`, `EOS_PROVISION_EXPENSE`) · CR `SALARIES_PAYABLE` (net) · CR `DEDUCTIONS_PAYABLE` (third-party deductions) | PHASE-029 |
| G-30 | Payroll payout — `payroll` | DR `SALARIES_PAYABLE` · CR CASH/BANK | PHASE-029 |
| G-31 | EOS settlement at termination — `payroll` | DR `EOS_PROVISION` (provision balance) · CR `CASH` (settled) — residual to `EOS_PROVISION_EXPENSE` | PHASE-029 |
| G-32 | Consolidation elimination (intercompany AR/AP) — `consolidation` | DR `AP_CONTROL` (entity B intercompany) · CR `AR_CONTROL` (entity A intercompany) — posted in the parent's consolidation books only | PHASE-034 |
| G-33 | Supplier advance disbursement + application — `purchasing` | DISBURSE: DR `ADVANCES_TO_SUPPLIERS` (the tenant-mapped control — `purchasing.supplier_advance_control_account`; fail-closed when unmapped) · CR CASH/BANK (the treasury movement, base at rate 1 — the G-30 pattern) · APPLY: DR `AP_CONTROL` (partner-stamped) · CR `ADVANCES_TO_SUPPLIERS` | PHASE-038 |
| G-34 | Early-payment discount capture — `purchasing` | DR `AP_CONTROL` (the discount share, partner-stamped — paid net early) · CR the tenant-mapped discount-income account (`purchasing.early_discount_income_account`; fail-closed when unmapped) — within the approved terms' window only (SoD: terms creator ≠ approver) | PHASE-038 |
| G-35 | RMA restock — the return-to-stock completion — `sales` | The RMA's INV-013 source family is `return_authorization:{id}:restock|scrap|refund` (migration 0055); the delivered RESTOCK leg posts **no separate journal** — completion drives the credit note create → approve → post in-transaction and re-shelves through the CN's OWN re-entry leg (`credit_note:{id}:reentry`): DR `INVENTORY` · CR `COGS` at the ORIGINAL issue cost snapshotted on the invoice line (W-3 — never a current-average recompute; batch preserved, the originally sold serial re-shelves, BR-017/BR-018); the RMA stamps the CN's journal + entry_no | PHASE-039 |
| G-36 | RMA scrap write-off — `sales` | DR the tenant-mapped scrap-loss account (`sales.scrap_loss_account`; fail-closed `SCRAP_LOSS_ACCOUNT_UNMAPPED` — the RMA stays INSPECTED, zero partial writes) · CR `COGS` at Σ qty × ORIGINAL issue cost (source `return_authorization:{id}:scrap`); the completion CN issues with re-entry SUPPRESSED — the goods never re-shelve; non-stock lines carry no cost (a zero-value scrap skips the journal) | PHASE-039 |
| G-37 | RMA refund — the cash-out leg — `sales` | DR `AR_CONTROL` (partner — reversing the CN's credit) · CR the refund cash account (source `return_authorization:{id}:refund`, at the CN's gross; the cash account is required at completion — fail-closed) + the treasury money movement OUT (`cash_movements.source_type = 'return_authorization'`, base at rate 1 — the G-33 disbursement pattern); the CN still re-enters stock exactly like G-35 (a refund puts the goods back) | PHASE-039 |
| G-38 | Supplier-return credit — the AP debit note — `purchasing` | SHIP (source `supplier_return_authorization:{id}:ship`): ONE inventory journal DR the tenant-mapped purchase-returns account (`purchasing.supplier_return_account`; fail-closed when unmapped) · CR `INVENTORY` at issue cost — the goods leave through the movement engine (no-negative-stock applies), the stock-move issues riding the generic `manual_issue` source with reason `SUPPLIER_RETURN` and source_id = the SRMA (the documented CHECK-domain deviation — 0059 did not widen the stock_moves source CHECK). CREDIT (source `supplier_return_authorization:{id}:credit`): DR `AP_CONTROL` (supplier, net) · CR the same mapped returns account (net — no VAT legs on a return credit); at cost == price the two journals net the returns account to zero, any cost/value difference stays in it (its documented purpose). The DN document is created + stamped POSTED against this journal in the same transaction — 0059's lifecycle CHECK requires `debit_note_id` at CREDITED (`debit_notes.ref_invoice_id` anchors it to the PO's earliest POSTED supplier invoice) | PHASE-039 |
| G-39 | Collection-agency commission at settlement — `sales` | DR the tenant-mapped collection-commission expense (`sales.collection_commission_account`; fail-closed `COMMISSION_ACCOUNT_UNMAPPED` — zero partial writes) · CR `AP_CONTROL` on the AGENCY's partner (source `collection_referral:{id}:commission`, posted exactly once at settlement); commission = PCT_OF_COLLECTED ? settled × pct/100 (4dp) : the flat fee — over the referral's snapshotted terms, never the register's live ones | PHASE-039 |
| G-40 | Operation completion — the conversion roll-up into WIP — `manufacturing` | Source `production_order`, operation `op_<seq>` (one journal per routing sequence, migration 0065): DR `WIP` (the conversion total — the typed sum of the two credit legs) · CR `PRODUCTION_LABOR` ((actual setup + run hours) × the FROZEN var rate) · CR `PRODUCTION_OVERHEAD` ((actual setup + run hours) × the FROZEN fixed rate) — the rates snapshot at release from the routing's per-operation overrides ?? the work center (later routing/work-center edits never move a live order, BR-068); a zero leg is skipped, an entirely uncosted operation (both legs 0) records its times WITHOUT a journal, and the credit sum MUST equal the debit at 4dp (typed `OPERATION_COST_ROUNDING` — rounding residuals explicit, never absorbed); the completion also stamps the per-operation setup/usage/rate variance columns (BR-071) | PHASE-042 |
| G-41 | Rework completion — the rework conversion roll-up — `manufacturing` | Source `rework_order`, operation `complete`: DR `REWORK_EXPENSE` (the rework roll-up = labor + overhead at the rework's frozen rates × actual setup + run hours) · CR `PRODUCTION_LABOR` · CR `PRODUCTION_OVERHEAD` — NEVER the parent FG layer (BR-069: the parent order's fg/wip/labor/overhead columns stay byte-identical before/after — pinned by the rework-costing db spec); a zero-conversion completion is the typed `REWORK_COST_ZERO` rejection (a rework that cost nothing did not happen); the COMPLETED row carries `rework_value > 0` + its `journal_id` (the `ck_rework_orders_completion` floor) | PHASE-042 |
| G-42 | Downtime close — the policy-gated non-value posting — `manufacturing` | Source `downtime_record`, operation `close` — GATED by the `manufacturing.downtime_posting` policy (enum `off`/`post`, default **off** — BR-070): with `post`, DR `DOWNTIME_EXPENSE` · CR `PRODUCTION_OVERHEAD` (idle capacity absorbed against applied overhead) at the work center's FULL hourly rate (fixed + var) × idle hours (duration_minutes/60, 4dp); under the default `off` the close is record-only — `cost_amount`/`journal_id` stay NULL (the `ck_downtime_records_window` floor), and an uncosted center (rate sum 0) never posts (the honest zero-value floor) | PHASE-042 |
| G-43 | Quarantine move — the policy-gated distinct-account leg — `inventory` | Source `bin_content`, operations `quarantine`/`release` — GATED by the `inventory.quarantine_posting` policy (enum `off`/`distinct`, default **off** — BR-077): with `distinct`, TO_QUARANTINE posts DR `QUARANTINE_INVENTORY` (1290) · CR the warehouse INVENTORY account at qty × avg cost, and the release mirrors it; under the default `off` the transition posts NOTHING (the G-15 policy-none mirror — the qty never economically moved, INV-029 folds ALL statuses); HOLD never posts (a legal hold, not a valuation state); an unmapped 1290 fails closed (`PURPOSE_NOT_MAPPED`, zero residue); the dispositions ride their own shapes (SCRAP = G-13 with the SCRAP serial event; RTV = the explicit-counter discipline; RELEASE structural) | PHASE-044 |
| G-44 | Consignment consumption settlement — `inventory` | Source `consignment_consumption:{id}:settle` (exactly-once per settlement): DR `COGS` · CR `CONSIGNATION_PAYABLE` (2135) at the AGREED unit price, the owner partner stamped on both legs; fail-closed `PURPOSE_NOT_MAPPED` until 2135 maps (the 038 discipline — BR-077); the receive/return legs are STRUCTURAL (owner rows never enter `item_stock`/`stock_moves`/the tenant ledger — BR-076; INV-010 stays the tenant's own) | PHASE-044 |
| G-45 | Warehouse kitting — the Σ-components roll-up — `inventory` | Source `kit_order` operation `post` (WK- numbering): the kit BOM snapshot lines issue from their directed bins (reason `KIT_CONSUMPTION`) and the kit receipts at Σ component costs EXACTLY — same-account by construction, so NO journal posts (the D-4/G-15 policy-none mirror); INV-029 holds on every leg (the plans ride the movement core — bins and `item_stock` move in the same transaction); serialized components/kits name their units at post (`KIT_OUT`/`KIT_IN` serial events — omitting them fails closed) | PHASE-044 |
| G-46 | Internal transfer-price valuation difference — `inventory` | The per-warehouse-pair policy (MARKUP % / FIXED price, migration 0070 — the operand discipline: exactly one of the two): the policy-priced transfer receipt posts the explicit valuation difference DR destination INVENTORY · CR `TRANSFER_PRICING_ADJUSTMENT` (4990) — fail-closed `PURPOSE_NOT_MAPPED` until 4990 maps; a policy-less transfer keeps the legacy G-15 shape byte-identical; the transit exceptions (I-22) post the G-13 shrinkage shape at the carried cost with their own exactly-once keys | PHASE-044 |
| G-47 | By/co-product completion — the joint WIP allocation — `manufacturing` | Source `production_order`, operation `complete` (the same exactly-once key as the single-output completion — the extension, never a second key): when the bound BOM carries `bom_outputs`, the actual WIP cost allocates across ALL outputs per the activation-validated percentages (main + Σ outputs = 100 EXACTLY — the typed `BOM_ALLOCATION_INVALID` rejects the BOM otherwise, G-47's activation floor): DR inventory(main, value × main%) · DR inventory(each output, value × its %) · CR `WIP` (the full balance) — the main product ABSORBS the outputs' rounding residue (each output's 6dp unit cost reconstitutes its 4dp value; Σ allocated = the WIP consumed EXACTLY — INV-030's sibling law); each allocation lands its own batch (the QC gate + the genealogy edge ride every batch); a BOM without outputs keeps the single-output shape byte-identical (additive-only 0075) | PHASE-043 |
| G-48 | Contract-manufacturing (tolling) round trip — `manufacturing` | Source `contract_mfg_order`: `issue_<n>` DR `TOLLING_MATERIALS` (1420) · CR inventory(component) at the issue WAC (the BOM explosion at planned qty; phantoms flatten — the custody moves to the processor, one move row per slice in `contract_mfg_moves`); `return_finished_<n>` DR inventory(FG at materials + fee) · CR 1420 (the materials content) · CR `TOLLING_CONVERSION_PAYABLE` (2136 — the fee accrual cleared by the fee PO's supplier invoice through the AP flow); `return_material_<n>` DR inventory · CR 1420 (unused materials at their issue cost); `yield_loss_<n>` DR `TOLLING_YIELD_LOSS` (5126) · CR 1420 (explicit loss, no stock move — the material is gone from custody); THE SETTLEMENT LAW: Σ issue = Σ return(material + finished-materials-content) + Σ yield EXACTLY — the typed `CONTRACT_MFG_SETTLEMENT_BROKEN` rejects any residue (never a partial settlement); all three purposes fail closed (`PURPOSE_NOT_MAPPED`) until mapped (BR-077's discipline) | PHASE-043 |
| G-49 | MTO completion at actual cost with the reservation chain — `manufacturing` | Source `production_order`, operation `complete` (the G-47/G-single shape carries it) + the MTO chain around it: binding a production order to its driving sales line creates the AVAILABILITY reservation (holder `PRODUCTION_ORDER`, the 0076 widening — the ACTUAL completed qty; an ATP-level hold that nets availability, never a physical pick lock — the soft model, proven in reservation-basis.spec test (c); the unreserved-demand POLICY is DECIDED — the owner's 2026-11-14 directive: the unreserved portion is ADVISORY ONLY and a BACKORDER STAYS LEGAL, no ATP gate exists at issue — with RISK-032 open for the review of the reservation-side defenses ONLY, never as a policy question. Corrected in place 2026-11-15 (the c537113 round): the former wording said “the hard-vs-soft POLICY choice stays OPEN — RISK-032” — the policy is not open; the shipped soft-model reservation with the decided advisory unreserved portion is the standing law); the reservation settles at the delivery (per shipped unit, MTO-first), at the fully-delivered finalization, and at the order's cancel/close — and is never created for a line whose order already died (the round-3 dead-line guard); completion receipts the FG batch at the MO's ACTUAL unit cost (the batch layer IS the MO cost) and lands it at the linked sales order's warehouse (the link's warehouse contract) so a delivery note pinning the produced batch (`orderLineId` + `batchId`, raised MANUALLY — there is no auto-draft hook) posts COGS at exactly the MO's actual unit cost (the batch layer the movement core consumes). **Corrected in place 2026-11-14 (audit round 3):** the original wording said "the HARD reservation (… planned qty, released only on unbind) … routes the output to the linked sales delivery — a DRAFT delivery note" — three misstatements of the shipped behavior (the hold is availability-level per the soft model with the policy choice open; the holder carries the actual completed qty, pinned by the round-3 probe planned 12/completed 9 → holder 9; the release paths are the delivery settlement/finalization/cancel-close, pinned by mto-surplus-cancel; no auto-draft delivery hook exists — the DN is raised manually with the batch pinnable per line) | PHASE-043 |
| G-50 | Period-end leave-accrual posting (policy-gated) — `hr` | Source `leave_accrual_run`, key `post_{YYYYMM}`: OFF by default (the typed `LEAVE_ACCRUAL_POSTING_DISABLED` while the `hr.leave_accrual_posting` policy is unset — the BR-055 discipline; a 0-accrual type and a zero-value run never post; the monthly law — a multi-month period is the typed refusal, the slice is monthly, never a prorated guess); with 'post': DR `SALARIES_EXPENSE` · CR `SALARIES_PAYABLE` (the payroll family's canonical pair — no new purposes) at Σ (accrual_days/12 × basic/30 — the 029 EOS daily-rate convention, exact 4dp); the roster law (hired ≤ period end — the hire month counts fully; not terminated before period start); EXACTLY-ONCE per (type, period month) under INV-013 — the replay returns the stored journal and audits nothing (CC-01); worked: monthly slice 2.0000 × 2 employees (9,000 + 6,000) = 1,000.0000 | PHASE-045 |
| G-51 | Leave encashment settlement through the payroll payout machinery — `hr` | Source `leave_encashment`, key `post` (each encashment mints its own key): INV-031 AT THE ENCASH BOUNDARY (days ≤ remaining — the typed refusal BEFORE the same-transaction decrement; the balance untouched on refusal); DR `SALARIES_PAYABLE` · CR CASH + the treasury movement (source `payroll_payout`, the EXISTING kind — INV-019 exact: movement.base == the journal's cash line); TERMINATED employees never encash (the 029 EOS machinery owns them); the charge lands on the entry date's year cell; worked: 2.50 days × 9,000/30 = 750.0000 settled, used 0 → 2.50, remaining 21.50 | PHASE-045 |
| G-52 | Statutory accrual + remittance settlement (one golden, two legs) — `payroll` | THE ACCRUAL LEG rides the run's own single `(payroll_run, runId, post)` INV-013 key (additive lines in the G-29 fold — the key is NOT split): the employee statutory share + PIT fold into the existing line set — CR `DEDUCTIONS_PAYABLE` grows by (employee share + PIT), net shrinks accordingly (INV-032(b): Σ statutory lines == the run totals == the independent jsonb breakdown re-fold, tolerance 0); THE SETTLEMENT LEG — source `payroll_remittance`, key `post` (each remittance mints its own key): DR `DEDUCTIONS_PAYABLE` · CR the cash account (explicit accountId) through the payout machinery + the treasury movement (source `payroll_payout`, the EXISTING kind — the G-51 precedent, no `cash_movements` CHECK widening), INV-019 exact (movement.base == the journal's cash line), INV-013's double-settle refusal; the `statutory_summary` liability tracks accrued → remitted (the over-remit typed refusal; the partial remittance allocates first-row-first); worked: the KSA run DR `SALARIES_EXPENSE` 12,000 · DR `EMPLOYER_CONTRIBUTIONS` 1,410 · CR `DEDUCTIONS_PAYABLE` 2,580 · CR `SALARIES_PAYABLE` 10,830, the remittance settles 2,580 | PHASE-046 |
| G-53 | Employer contribution pair — `payroll` | Source `payroll_run` (the same single fold/journal — additive lines, G-52's leg): DR `EMPLOYER_CONTRIBUTIONS` · CR `DEDUCTIONS_PAYABLE` at the employer statutory total (the G-29 account family — ZERO new purposes: BR-053's six-key `PAYROLL_PURPOSE_KEYS` pre-flight and the engine's journal_entry-source guard are untouched); the employer share never nets against the employee share (own lines, own direction — the balanced fold proven by INV-032(b)); worked: the Saudi employer total 1,410.0000 (pension 1,080 + SANED 90 + OH 240), the non-Saudi arm OH-only 240.0000 | PHASE-046 |
| G-54 | EOSB true-up, delta only — `payroll` | Source `eosb_calculation`, key `eosb_true_up` (each calculation mints its own key): the ACCRUE leg DR `EOS_PROVISION_EXPENSE` · CR `EOS_PROVISION` at (recalculated entitlement − standing provision) when positive; the RELEASE mirror DR `EOS_PROVISION` · CR `EOS_PROVISION_EXPENSE` when negative; ZERO lines when the delta is zero (the evidence row still records — never stamped POSTED; the `ck_eosb_calculations_delta` table-level law enforces delta = entitlement − provision IN SQL — a non-delta row cannot even be INSERTed); an explicit OPENING true-up on first adoption (BR-087), delta-only thereafter; the standing provision = the 029 `balanceFor` balance + the accumulated true-up deltas (the zero-delta law — a re-run with nothing changed posts NO journal, never a double true-up); settled employees never true-up again (G-31 owns them after the alignment); worked: 7 years × eosBase 9,000 → 135 days → 40,500.0000 OPENING; the release 27,000 − 40,500 = −13,500.0000 mirror | PHASE-046 |
| G-55 | Subcontractor retention hold at each certificate — `projects` | Source `subcontractor_certificate`, operation `approve` (the INV-013 key binds the approval act; the `ap_journal_entry_id` stamp — 0104 — writes ONLY after both postings succeeded, in the SAME ambient transaction, the single-consumption floor): TWO entries at each sub certificate's approval — **THE AP LINKAGE**: DR the purpose-mapped `PROJECT_SUBCONTRACT_COST` (the certificate's NET, PROJECT-STAMPED — the actuals' own GL carry) · CR `AP_CONTROL` (the net, PARTNER-STAMPED, INV-009) — **the approved extracts are the SOLE actuals source: the collector's read of the certificate rows' nets IS the GL project dimension (INV-033 green by construction, checked after EACH posting)** — and **THE HOLD**: DR the mapped subcontract-cost account (the withheld retention, NO project stamp — cost-family OUTSIDE the GL project dimension until G-56 releases it into AP; it NEVER re-enters AC) · CR the purpose-mapped `SUBCONTRACT_RETENTION` (the deferred liability, partner-stamped); both purposes fail-closed `PURPOSE_NOT_MAPPED` until mapped (the 038 discipline — the all-or-nothing rollback leaves the certificate DRAFT, nothing posted, nothing accrued); the retention/net pair is DERIVED from the AGREEMENT's own `retention_percent` (BR-092 per agreement — the caller supplies gross + progress only); a ZERO retention posts NO hold journal (the honest shape); worked: gross 10,000 · 10% → DR 5140 9,000 (project-stamped) · CR 2110 9,000 + DR 5140 1,000 (unprojected) · CR 2160 1,000 — **the presentation decision record (the D-18 wording's customer-side hold rides G-57's own retention leg — a separate customer-side G-55 posting would double-count; G-55's posting is the SUB side's)** | PHASE-048 |
| G-56 | Retention release at final acceptance — both sides, the schedule's gates — `projects` | Source `retention_release` (the register's release act): THE SCHEDULE'S GATES FIRST (the pure fold — taking-over SET and elapsed; a contracted defect-liability date also elapsed; else the typed `TAKING_OVER_MISSING`/`DEFECT_LIABILITY_NOT_ELAPSED` refusals, zero residue), then ONE ambient transaction — the postings + the single-use CAS (status ACTIVE → RELEASED with `released_amount` = the accrued balance in the SAME guarded statement); a zero accrued balance refuses (the honest refusal, never an empty posting). **THE CUSTOMER SIDE**: DR `AR_CONTROL` (partner-stamped — the customer now owes the released retention as ordinary AR) · CR the purpose-mapped `CONTRACT_RETENTION` (the receivable-side hold clears); **THE SUBCONTRACTOR SIDE** (the D-18 literal shape): DR `SUBCONTRACT_RETENTION` (the deferred liability clears) · CR `AP_CONTROL` (the sub collects, partner-stamped); `CONTRACT_RETENTION`/`SUBCONTRACT_RETENTION` fail-closed `PURPOSE_NOT_MAPPED` until mapped; NO project stamps on either side (INV-033 untouched by construction, checked anyway); worked: the customer release at the accrued 4,000 — DR 1130 4,000 · CR 1155 4,000 — beside the sub mirror DR 2160 · CR 2110 at the agreement's accrued balance; the replay of a RELEASED register is the typed refusal (the CAS law) | PHASE-048 |
| G-57 | Progress-certificate revenue — the fused billing entry with the in-transaction invoice — `projects` | Source `progress_certificate`, operation `approve` (the single-use `sales_invoice_id` stamp lands only after everything succeeded): at approval, through the REAL engine — **PROGRESS/FINAL**: DR `AR_CONTROL` (the NET, partner-stamped) · DR the purpose-mapped `CONTRACT_RETENTION` (the HELD — **the customer-side hold rides THIS leg**; the D-18 wording's own structure: a separate customer-side posting would double-count, see G-55's decision record) · CR the purpose-mapped `CONTRACT_REVENUE` (the approved cumulative value = the GROSS; the retention + net pair is DERIVED from the register's own hold %, BR-092 — no register, no billing, the typed fail-closed refusal at authoring AND approval); **ADVANCE**: DR `AR_CONTROL` (the GROSS, partner-stamped) · CR the purpose-mapped `CUSTOMER_ADVANCE` (the liability — the G-33 supplier DISBURSE mirror on the customer side; an ADVANCE carries NO retention — a دفعة مقدمة is pre-earning); **THE GENERATED INVOICE**: the POSTED sales invoice written in the same ambient transaction — its journal IS the G-57 entry (the certificate's approval IS the approval, `projects.certificates.approve`; SAL-numbered through the real numbering service; the contract's customer; the net for PROGRESS/FINAL, the gross for ADVANCE); **THE ADVANCE AMORTIZATION** (the G-33 APPLY mirror): each later PROGRESS/FINAL approval applies the remaining advances against its NET — oldest-first (certificate_date, then id), bounded by every remaining balance — DR `CUSTOMER_ADVANCE` · CR `AR_CONTROL` (the applied, partner-stamped), the slices on 0104's `advance_applied_amount`; no remaining advances → NO apply journal; **BR-093's ceiling checked BEFORE the CAS** (the refusal carries ALL five figures — no silent truncation; the re-baseline path is the approved change order through the REAL G-58 gate); the postings carry the contract's currency with the engine's own fail-closed `missingFxRate` (never a fabricated rate); worked: gross 50,000 · 10% held → DR 1130 45,000 · DR 1155 5,000 · CR 4210 50,000 with the POSTED invoice beside it; the amortization DR `CUSTOMER_ADVANCE` · CR `AR_CONTROL` at the applied slice | PHASE-048 |
| G-58 | Change-order delta — exactly once, on approval — `projects` | Source `change_order`, operation `apply_effect` (INV-013 idempotent — the replay is the typed refusal; the `effect_applied_at` stamp — 0102 — is SINGLE-USE: written only after the posting succeeded, in the SAME ambient transaction, the all-or-nothing rollback proven live: the unmapped refusal rolls the verdict back to SUBMITTED, nothing posted, nothing stamped): approval posts the price delta through the REAL PostingService — **DR/CR per the delta's sign on the mapped contract-WIP/revise accounts** (`CONTRACT_WIP` · `CONTRACT_REVISE` — the ENGINE resolves them fail-closed `PURPOSE_NOT_MAPPED` until the tenant maps the pair, the 038/0077 discipline); a ZERO price delta (a scope-only order) posts NOTHING — the honest shape — and still consumes its stamp; **THE POSTING CARRIES NO PROJECT STAMP** — the delta revalues the CONTRACT (a commercial revaluation between the WIP and revise accounts), it does not consume cost, so INV-033's reconciliation is untouched by construction (pinned green after every posting); **the ceiling re-baseline is the approval's own effect** (BR-093's effective contract value = the register's value + Σ the APPROVED deltas — recomputed on every read, no stored sum to go stale; the same ONE law serves the EVM's BAC, the gate's ceiling and the billing ceiling); worked: +500 → DR 1160 500 · CR 2150 500 exactly once; the re-baseline 150,000 → 170,000 at the +20,000 order (the refused certificate approves after it) | PHASE-048 |
| G-59 | Work-order maintenance expense at completion — the FUSED entry — `fixed_assets` | Source `maintenance_work_order`, operation `complete` (the single-use `completed_at` + `journal_entry_id` stamps — 0105's journal gate — write ONLY after the posting AND the WMS issues AND the branch flip of nothing succeeded, all in the SAME ambient transaction — the all-or-nothing rollback proven live: an unmapped purpose leaves the order IN_PROGRESS, the stock intact, zero journal rows, zero moves): ONE entry at completion carrying ALL THREE legs — **DR the purpose-mapped `MAINTENANCE_EXPENSE`** (labor + parts + external — the GRAND total) · **CR the per-warehouse inventory accounts** (the parts at the issue's OWN value — G-60's leg on the credit side, resolved through the warehouse's own account or the `INVENTORY` purpose, fail-closed) · **CR the purpose-mapped `LABOR_CLEARING`** (the snapshotted labor — hours × the line's OWN rate snapshot, ONE half-up 4dp rounding) · **CR the purpose-mapped `EXTERNAL_ACCRUAL`** (the external services — the supplier bill supersedes when it lands); **THE ASSET'S COST AND EVERY DEPRECIATION COLUMN ARE UNTOUCHED** — maintenance is an expense, never a capitalization (D-04's own law, pinned by the golden); a ZERO grand total refuses (`WORK_ORDER_ZERO_TOTAL` — the fused machine's own consequence); worked (D-04's example): labor 2.5h × 480 = 1,200 + parts 20 × 40 = 800 + external 500 → DR 5310 2,500 · CR 1140 800 · CR 2138 1,200 · CR 2137 500 — INV-034 balanced by construction (the fold's own verdict) | PHASE-049 |
| G-60 | Spares consumption — the REAL WMS issue at completion — `fixed_assets` | The parts legs of G-59's completion act: every PARTS line issues through the REAL inventory movement core (`planIssue`/`applyIssue` — never a direct stock write) IN THE SAME ambient transaction as the journal — the stock decremented under BR-099's no-negative-stock floor (re-asserted by planIssue itself at the completion moment, the cumulative claims honored), the move SOURCED `maintenance_work_order`/the order id, `value_amount` = the issue's OWN value (the WAC position — never a client figure), `posted_journal_id` = the G-59 entry; the per-line stamps (`amount` · `issue_unit_cost` · `issued_at`) land in the same transaction — the parts line is UNPRICED (NULL) until this moment (the 0109 pairing CHECK); the BOM (`asset_spares`) is the AUTHORING source only — its own lifecycle touches NEITHER `item_stock` NOR `stock_moves` (the exclusivity law, pinned); the inventory CREDIT leg of the fused entry carries exactly the issues' values per warehouse account | PHASE-049 |
| G-61 | Asset-transfer NBV reclassification — exactly once, on approval — `fixed_assets` | Source `asset_transfer`, operation `approve` (INV-013 idempotent — the replay is the typed refusal; the verdict stamps + the journal link land in ONE guarded UPDATE after the posting AND the branch flip — BR-100's exactly-once): the SECOND user's approval (the SoD — the creator never approves, §4) posts through the REAL engine — **DR the DESTINATION branch's mapped asset account · CR the SOURCE branch's mapped asset account** at the asset's NET BOOK VALUE (cost − accumulated, the pure fold — never a stored figure), the branch↔account pair resolved through the per-branch `FIXED_ASSET_{BRANCH_CODE}` purpose mappings (0108's declared mechanism — no new marker), fail-closed `PURPOSE_NOT_MAPPED` BEFORE the flip (the 038 discipline — the refused transfer stays SUBMITTED, the asset unmoved, zero journal rows); **a ZERO-NBV asset transfers with NO entry** (the 0107 gate's own NULL allowance — the honest shape, a fully-depreciated asset still moves); the asset's branch dimension carries the move — cost and accumulated are UNTOUCHED (D-01); worked: cost 100,000 · accumulated 25,000 → DR 1212 75,000 · CR 1211 75,000 exactly once | PHASE-049 |
| G-62 | NCR scrap write-off — the quality-plane inventory shrink — `quality` | Source `ncr_records`, the SCRAP disposition act (INV-013 single-use on `(ncr_record, disposition)` — the replay the typed refusal, one journal + one move standing; the single-use disposition stamp — BR-102's floor): **DR the purpose-mapped `INVENTORY_SHRINKAGE` · CR the per-warehouse `INVENTORY` accounts at the affected quantity's own value (aggregated per account)** — the affected quantity covered warehouse-by-warehouse (the per-warehouse on-hand mirror read, deterministic `warehouse_id` ASC; the on-hand floor checked at create AND at the act, the typed refusal naming BOTH figures, zero residue), through the REAL posting engine and the REAL WMS path (`planIssue`/`applyIssue`, sourced `ncr_record`, reason `QUALITY_SCRAP`; `value_amount` = the issue's OWN value, never a client figure; the move's `posted_journal_id` = this entry); fail-closed `PURPOSE_NOT_MAPPED` (the 038 discipline — the unmapped refusal leaves the record OPEN, the stock intact, zero journal rows, zero moves; the flip-and-restore re-run GREEN); only the SCRAP disposition of a BATCH-referencing NCR posts (REWORK/ACCEPT/RETURN_TO_SUPPLIER carry NO entry; the batch-less SCRAP stamps with NO journal — the 0114 gate's own NULL allowance, the declared interpretation); **the sole bypass of the INV-035 hold gate** — the write-off issues a HELD batch at the disposition while the investigating hold may still be ACTIVE (the ONE `allowHeldBatch` caller; BR-101's own ordering: the release comes after, justified by this very disposition); worked (the golden): 5 × 2.500000 = 12.5000 → DR `INVENTORY_SHRINKAGE` 5110 12.5000 · CR `INVENTORY` 1140 12.5000 balanced to the cent, the batch ledger 100 → 95 | PHASE-050 |
| G-63 | External quality costs — the CAPA leg and the calibration create act — `quality` | External quality costs (INV-013 single-use on `(capa_record, id, external_cost)` for the CAPA leg; `(calibration_record, id, external_cost)` for the create act): **DR the purpose-mapped `QUALITY_EXPENSE` (5320) · CR the EXISTING `EXTERNAL_ACCRUAL` (2137)** (the 049 G-59 external leg's own shape — ZERO new purposes; the cost line never double-counted with a maintenance work order's external leg, the source keys differing by construction), through the REAL engine, fail-closed `PURPOSE_NOT_MAPPED` (the zero residue — the unmapped `EXTERNAL_ACCRUAL` leaves NO row and NO journal at the calibration create act, the CAPA record keeps its pre-act state with the cost still 0; a tenant without the mapping keeps calibrating in-house — the honest shape; the flip-and-restore re-run GREEN), the cost + the journal link in ONE guarded CAS (`journal_entry_id IS NULL AND external_cost = 0` pinned; the replay the typed `CAPA_COST_ALREADY_RECORDED`), ONE ambient transaction — the calibration create act PRE-GENERATES the record id (uuidv7) so the INV-013 source key names the row before it exists, the posting + the insert all-or-nothing; the zero-cost in-house calibration shape carries NO entry (the 0115 gate's own allowance); worked (the golden): the external cost 480.0000 at IN_PROGRESS → DR `QUALITY_EXPENSE` 5320 480.0000 · CR `EXTERNAL_ACCRUAL` 2137 480.0000 exactly once | PHASE-050 |
| G-64 | LC margin deposit & retirement — the trade-finance custody pair — `trade` | Source `letters_of_credit`, the issue and the retirement acts (INV-013 single-use on `(letters_of_credit, issue)` / `(letters_of_credit, retirement)` — the replay the typed refusal, the duplicate delivery the STORED result (idempotentReplay, INV-013's own surface; one entry standing per key)): the issue's deposit **DR the purpose-mapped `LC_MARGIN_DEPOSIT` (1180) · CR the tenant's chosen bank account at the contract rate** (the landed-cost charge-account discipline's own shape — an explicit account at the act; the FX ride with INV-008's capture; the treasury movements INV-019-EXACT — the OUT movement at the deposit, the IN movement at the retirement, the movement bases tying the line bases by construction); an amendment that changes the margin adjusts through the SAME pair on its own single-use key `(lc_amendment, id)` (the decrease's REVERSED pair with its IN movement); the retirement (the settlement) REVERSES the CURRENT margin — **DR the bank · CR `LC_MARGIN_DEPOSIT`** — with the settled pair + the journal stamps landing TOGETHER in the ONE CAS retirement stamp (the 0119 retirement-shape floor satisfied by the same statement; the margin asset's net over the lifecycle EXACTLY ZERO); the LC FEES ride the EXISTING financial-charges discipline — **DR the purpose-mapped `BANK_CHARGES` · CR the bank** on the `fee_{seq}` single-use keys (the INV-028 `op_<seq>` precedent — each fee act its own entry and its own treasury movement; zero new machinery, zero new purposes, the reservations law); fail-closed `PURPOSE_NOT_MAPPED` with ZERO residue (the unmapped `LC_MARGIN_DEPOSIT` leaves the row DRAFT, no journal, no movement, no stamp; the flip-and-restore — the purpose re-mapped through the tenancy runtime surface — and the SAME act GREEN with the SAME transcript); **the margin exit law** — a margined cancellation is REFUSED (the deposit's only exit is the retirement pair) and a margin-free retirement is REFUSED (the margin-free exits are EXPIRED and CANCELLED, both typed); worked (the golden): margin 10,000.0000 → DR `LC_MARGIN_DEPOSIT` 1180 10,000.0000 · CR the bank 10,000.0000 at the issue, the retirement's REVERSED pair returning it, the margin-net over the lifecycle 0.0000 | PHASE-051 |
| G-65 | Customs duty + import VAT capitalization — the declaration completion into landed cost — `trade` | Source `customs_declarations`, operation `complete` (the completion CAS — the second complete refused from the COMPLETED rung; the DRAFT-only lines window and the DRAFT-only cancellation typed and wired BEFORE the CAS — «the submission stamp is monotone evidence that never un-stamps»): the fold's totals (Σ duty + Σ import VAT) computed from the declaration's OWN lines through `computeDeclarationTotals` — **never a stored parallel figure** (the zero-parallel-computation law; the report's read and the act's write ride the SAME fold) — flow into **the landed-cost document of kind `customs` created + posted through the REAL `LandedCostService` (the ONLY allocator — zero parallel computation)**: **DR `INVENTORY` (1140 — the on-hand allocation) · DR `COGS` (the issued portion, as allocated by value) · CR the purpose-mapped `CUSTOMS_DUTY_PAYABLE` (2145)** (the existing charge-account shape with the customs purpose — the 0122 §8 marker, fail-closed until mapped, the flip-and-restore re-run GREEN); the FX ride at the contract rate (the landed amount the BASE figure, the missing rate refused at the act); **the line-level tie rides the allocation rows** — the 0125 additive column `landed_cost_allocations.declaration_line_id`, the tie map resolved by the shared customs landed-cost floor (INV-036's own demand — the one-line-per-item exactness laws); **the linkage pair** (`landed_cost_id` + `landed_cost_no` on the declaration) lands in the SAME ambient transaction (INV-018 — an unmapped purpose or an invalid tie rolls the WHOLE completion back: the declaration stays ACCEPTED, zero landed-cost documents, zero journals); **the exactly-once** — the 0125 partial unique `uq_landed_costs_tenant_declaration` (ONE customs landed-cost document per declaration, ever — the INV-013-equivalent single-use) + the completion CAS; **the zero-duty completion's no-document shape** (the declared interpretation #6: an all-EXW/free set completes with NO landed-cost document — nothing to allocate, the linkage pair NULL); worked (the golden): 60 @ 5.000000 = customs value 300.0000 × 5% → duty 15.0000 + import VAT 15.0000 = the landed amount 30.0000 → DR `INVENTORY` 1140 30.0000 · CR `CUSTOMS_DUTY_PAYABLE` 2145 30.0000 (fully on hand → the COGS leg 0), the `LDC-{YYYY}-{SEQ:6}` numbering | PHASE-051 |
| G-66 | The bonded transfer & release — duty-suspended custody, the duty on release — `trade` | Source `bonded_warehouse_moves`, operation `execute` (the register S/I/U — no DELETE; the execution stamp MONOTONE, never un-stamps): **the in-bond move posts NO duty** (the 0121 `ck_in_bond_no_duty` floor — an IN_BOND move never carries a duty figure, a recognition stamp, or a release entry) — the physical transfer rides the REAL movement core (the OUT leg at WAC, the IN leg at the carried cost — value conservation), the G-15 policy journal the VALUE-NEUTRAL pair (DR 1141 · CR 1140 at the carried value — NEVER a duty line), the from-NULL initial deposit the CUSTODIAL entry (the declared interpretation #10: NO journal while suspended, the INV-010 trail exact — the goods enter the customs bond there); **the release into free circulation recognizes the duty EXACTLY ONCE** — **DR the released stock's value (`INVENTORY` 1140 — the revaluation discipline's own math, the WAC/layers uplift at the released quantity through the REAL `RevaluationService`, the adjust move carrying the journal link) · CR the purpose-mapped `CUSTOMS_DUTY_PAYABLE` (2145)**, INV-013 single-use on `(bonded_warehouse_moves, id, release)` (the typed replay refusal naming the move + the figures, ZERO residue), **the ATOMIC recognition-pair CAS** (the 0121 `ck_release_shape` floor — the pair lands or the whole act refuses), the duty the declaration's OWN line figure × (released ÷ declared) at 4dp ROUND_HALF_UP with the over-release guard (Σ per-line = the move's duty EXACTLY — never more duty than the declaration's own figure), the FX ride at the act's contract rate, the declaration link law — **IMPORT-type at the ACCEPTED rung only** (the honest bifurcation: a COMPLETED declaration's duties already flowed through G-65 — the double-recognition refusal; the customs office's acceptance precedes the duty's authority; SUBMITTED and EXPORT-type refuse BY NAME); **the zero-duty release's EMPTY pair** (the declared interpretation #6 extended: an all-EXW/free declaration's release executes with NO journal, NO revaluation, the WAC never moves — the pool still releases, the gate falls silent); **the blocking face — the ONE shared bonded gate inside the movement core's `planIssue`** (the INV-035 gate's own choke point; every issue/ship path passes it BY CONSTRUCTION; the typed `BONDED_STOCK_SUSPENDED` naming the stock + the bond + the figures, ZERO residue, the bond FOLLOWING the goods; the flag OFF = the gate silent, never restated narrower; the sole bypass the bonded engine's own `allowBondedStock` — the beneficiary discipline, never a silent bypass; **the block is G-66's own structural face — NO new invariant identifier, the reservations law**); worked (the golden): the deposit 100 @ 2.000000 + the ACCEPTED declaration (customs value 200 × 5% = duty 10.0000) → the release's recognition pair DR `INVENTORY` 1140 10.0000 · CR `CUSTOMS_DUTY_PAYABLE` 2145 10.0000, the WAC 2 → 2.1 through the REAL revaluation, the suspended pool 100 → 0 | PHASE-051 |
| G-67 | The self-approval block through delegation — the approval chain's SoD floor — `workflow` | Source `workflow_step_instances` (the act path — the engine's own `actOnCurrentStep`, the module's approve acts and the deep-link/email acts alike riding it VERBATIM): **an actor cannot approve their OWN document through a delegation chain — directly or transitively** — the EFFECTIVE ACTOR (the resolution chain's terminal over the assignee's ACTIVE in-scope absence windows at the moment of the act, the DB's own clock bounding the windows) is checked against the document's creator; the typed `WORKFLOW_SELF_APPROVAL_BLOCKED` refusal names the chain AND BOTH endpoints (the document creator and the acting user) with **ZERO RESIDUE** (the step still PENDING, the chain still ACTIVE, no acted stamp); the DIRECT shape (the assignee's window routing the step straight to the creator — the chain `[assignee, creator]`) and the TRANSITIVE shape (the routed-back chain `[manager, delegate, creator]` — the creator's AND the assignee's own acts BOTH blocked: the chain's terminal is the creator regardless of who physically acts) proven by the golden with its MANDATORY failure pack (the flip-and-restore — the offending window ended through the runtime surface, and the VERY act that was refused re-runs GREEN through the clean chain); **`allowSelfApproval` never flips without an explicit tenant decision record** (the BR-034 default-OFF discipline; the engine reads NO policy — the bridge's own surface, W-46); the LEGACY single-step policies keep their own SelfApprovalBlocked floor (the compatibility mode's parity, W-46); worked (the golden): the creator's journal under the two-step chain manager → finance — the creator's act through the direct window refused naming `[manager, creator]` both endpoints, the routed-back chain's acts refused naming `[manager, delegate, creator]`, the flip-and-restore's manager act GREEN, the chain completing with the document APPROVED at approval_step 2 | PHASE-052 |
| G-68 | The FX revaluation balancing + the auto-reversal pair — the period-end unrealized engine — `accounting` | Source `fx_revaluation_runs` + `fx_revaluation_lines` (per-account unrealized by currency at the period-end rates — the delivered FX core's own rows, fail-closed on a missing rate, never a fabricated one) + `fx_hedge_contracts` (the per-currency offset recorded on the runs' lines): **every run's journal balances EXACTLY (the Σ DR = Σ CR law) and posts through the golden journal rules on the source key `fx_revaluation:{run}:post`** — each per-account leg carries its OWN counterpart (gains DR the account + CR the unrealized-gain account; losses CR the account + DR the unrealized-loss account — the fold balances BY CONSTRUCTION) with the typed `FX_RUN_G68_REFUSED` floor at the sub-4dp rounding divergence (the only arithmetic that cannot balance; the 0134 storage CHECK `numeric(19,4) > 0` makes the divergence unreachable through data — the defense in depth proven LIVE at 23514); **THE AUTO-REVERSAL PAIR lands in the NEXT period as the run's own paired entry** (the fold's inverted journal on `fx_revaluation:{run}:reverse` + the `reversal_of` linkage — the platform's existing reversal machinery, the run table's `reversal_entry_id` the run's own record; the original stays POSTED — never an INV-014 flip); **the default stays OFF** (the settings key `accounting.fx_revaluation_enabled` fail-closed false — the G-19 policy preserved; a tenant's enablement is tenant DATA, never a seed); worked (the golden): the 1,000 USD position carried at 3.75 revalued at 3.80 — the +50 asset DEBIT vs the −50 cash CREDIT + the gain/loss counterparts → Σ DR = Σ CR = 100, the September reversal inverted line-for-line, the August original POSTED | PHASE-053 |
| G-69 | The netting zero-sum on both subledgers — the dual-role partner's AR/AP offset — `accounting` | Source `partner_netting_documents` + `partner_netting_applications` (the 0135 registers): **every application is a PAIRED subledger application on both sides** — the AR document's application row + the AP document's application row SHARING the pair key, inserted in ONE transaction (the pairing fold's structural walk + the G-69 zero-sum fold BOTH re-checked at create AND at post — the typed `NETTING_G69_REFUSED` naming the sums on a one-sided/tampered set, the 0135 CHECK the backstop) — and **a netting document's applications sum to ZERO on both subledgers** (the AR applications' Σ = the AP applications' Σ = the document's net figure, the header figures `arApplied`/`apApplied` the engine stamps); the POST journal is the balanced OFFSET (the AP control DEBIT + the AR control CREDIT + the realized-FX line absorbing the NET control imbalance D = X_ap − X_ar — the two-sided settlement nets the per-row document-rate gaps, the per-row Σ alone double-counts); partial application supported (the remaining balances age on — the over-application floor typed `NETTING_OVER_APPLICATION` on the carried-base axis); worked (the golden): the 600/600 pair — one AR row + one AP row sharing the pair key, the header figures 600/600, the offset journal Σ DR = Σ CR = 600; the failure pack — the one-sided tamper refused at post with zero residue, the flip-and-restore GREEN | PHASE-053 |
| G-70 | The intercompany pairing — mirrored, sign-inverted, ZERO cross-tenant writes — `accounting` | Source `intercompany_vouchers` + `intercompany_voucher_legs` (the 0136 pair registers): **the paired per-tenant journals are MIRRORED and SIGN-INVERTED** — the issuer's IC AP journal (CREDIT) in one tenant and the counterparty's IC AR journal (DEBIT) in the counterparty tenant, the same amounts, the opposite sides, **posted as TWO independent tenant-local postings coordinated by the voucher's pair record** (the per-operation tenant-scoped coordination with an audit row per read — ZERO cross-tenant writes: the RLS wall, the bare-uuid pointer pattern — the counterparty leg's `voucher_id` carries NO cross-tenant FK, EVER — and the tenant-scoped pair unique `uq_intercompany_voucher_legs_tenant_pair_role` together make the foreign leg unable to join the victim's pair); both legs post ATOMICALLY at the pair level (the pair's CAS completion stamp — one leg never orphans) and the voucher is approval-gated (D-10) before either leg posts; worked (the golden + the RLS matrix's dedicated cross-tenant attack): the 500.00 allocation — the issuer's IC_AP CREDIT + the counterparty's IC_AR DEBIT mirrored and sign-inverted, each tenant's journal count growing by EXACTLY its own leg (the census law); the attack — the forged leg INSERT into the victim's tenant rejected 42501 with zero residue, the attacker's dangling-pointer leg (its own tenant carrying the victim's bare voucher_id) never joining the victim's pair | PHASE-053 |
| G-71 | The CIT provision's balanced accrual journal — the rate-honesty floor at the post — `tax` | Source `tax_provision_runs` + `tax_provision_lines` (the 0147 registers — the run per (tenant, fiscal period, jurisdiction) with its ONE-LIVE partial unique, the lines the ordered evidence of the computed base): **every provision posts as a balanced accrual journal through the ONE posting engine on the source key `tax_provision:{run}:post` — DR the purpose-mapped `TAX_PROVISION_EXPENSE` (5970) · CR the purpose-mapped `TAX_PROVISION_LIABILITY` (2155)** (the 0153 template marker rows instantiate the pair — fresh tenants resolve from day one, the 0043 payroll law; Σ DR = Σ CR EXACTLY, the engine's own verification loop, the purpose-mapping machinery — never a parallel posting path); **THE RATE-HONESTY FLOOR (D-05 — the phase's headline promise)**: the rate profile ships `REQUIRES_VERIFICATION` — the post REFUSES typed `RATE_UNVERIFIED` naming the jurisdiction + the verification state with ZERO residue (no journal row at the source key; the run stays COMPUTED — the worksheet mode is its only mode), and the profile turns VERIFIED ONLY through the verification protocol with its archived evidence row (never a seed, never a guessed rate — the 0147 verified-shape CHECKs the backstop); **the one-shot worksheet law** (a second compute on a COMPUTED run refuses typed — the append-only ordered evidence; the amend path is the DRAFT window) + **the POSTED immutability** (a compute on a POSTED run refuses typed) + the unseeded jurisdiction refuses typed (never a silent default); worked (the golden + the proof pack's failure pack): the GL-derived base 2400 − 900 − 100 deduction = 1400.0000 × the tenant-entered 20% = 280.0000 → the balanced pair DR 5970 280.0000 · CR 2155 280.0000; the failure pack — the RATE_UNVERIFIED refusal with zero residue → the flip-and-restore: the in-test verification protocol act flips the profile VERIFIED and the VERY SAME post lands the balanced pair GREEN | PHASE-054 |
| G-72 | The WHT payable liability = the sum of deducted amounts — the posting-seam deduction — `tax` | Source `withholding_tax_rules` + `withholding_certificates` (the 0148 registers — the rule set with the most-specific-wins resolution `partner > jurisdiction+nature`, the certificate per deduction with the source-rule unique): **the rule-matched deduction rides the supplier-invoice posting's OWN seam (the posting adapter's WHT extension — never a parallel posting path)** — the AP credit reduced by the deduction + the WHT payable account (the rule's own `account_id` — the tenant's liability face) credited the SAME amount, the canonical order + the WHT leg (DR expense · CR AP net · CR WHT) with Σ DR = Σ CR preserved by construction; **the WHT payable liability ALWAYS EQUALS the sum of deducted amounts** (the payable's own trial-balance credit = the certificates' EXACT sum across the fixture set — the balance lives in the GL at posting, never recomputed); the certificate issued per deduction (G-72's evidence face, the 0148 source-rule unique the idempotence floor); **the failure packs**: the AMBIGUITY refusal (overlapping live partner-specific rules refuse the posting typed `WHT_RULE_AMBIGUOUS` with the full payload — fail-closed, never a guessed rate; a silent under-deduction is a compliance failure) + the one-sided tamper refusal (a certificate never stands without its liability face — `WHT_JOURNAL_LINK_INVALID`) + the over-application floor (`WHT_ALREADY_DEDUCTED` — the same source never deducts twice); worked (the golden + the proof pack's failure pack): the override 10% beats the general 5% — 100.0000 + 50.0000 = 150.0000 = the payable's credit EXACTLY; the failure pack — the ambiguity pair's posting refused with zero residue (no journal, no certificate, G-72's world unchanged) → the flip-and-restore: one member deactivated, the VERY SAME invoice posts GREEN (the surviving rule's 20.0000 deduction + its certificate; G-72 exact again over the grown world 170.0000) | PHASE-054 |
| G-73 | The payment reconciliation ledger tie — Σ PROCESSED provider events − Σ receipts = 0 — `payments` | Source `payment_provider_events` + `payment_links` + the EXISTING receipt posting (the 0165/0169 registers — the ingestion ledger with its `(provider_id, provider_event_id)` UNIQUE the idempotence axis, the link row the PAID reflection's own face): **every CONFIRMED provider payment posts EXACTLY ONE receipt through the EXISTING treasury receipt service** (D-08's one-posting-engine law — create → the AR open-item allocations (oldest first, the receipt's own control line) → post through the posting engine like every other money movement, NEVER a parallel posting path; the settlement destination the tenant's OWN designation `payments.links.settlement_cash_account` — fail-closed typed when unmapped, the sales.late_fee_item precedent, zero partial writes), and **the ingestion ladder carries INV-041's floor** (record BEFORE processing on the (provider, event) unique — a re-delivery re-reads the recorded outcome, NEVER re-posts; the signature verification leg the platform's documented HMAC scheme with a REJECTED outcome recorded, never dropped; the authoritative re-fetch leg never trusts the callback alone — an unconfirmed claim is IGNORED, recorded); **G-73's tie: every PROCESSED event carries EXACTLY ONE receipt** (`receipt_id ⇒ PROCESSED`, the 0165 shape floors) — **Σ PROCESSED provider events − Σ receipts = 0 across the platform**, the balance living in the GL at posting (the receipt's allocations settle the invoice's AR open items — the invoice balance side of the tie); worked (the golden + the proof pack's replay arms): the 250.00 SAR substrate invoice → the link's settled checkout → the signed paid event ingested → ONE POSTED receipt 250.0000 with the open item allocated to ZERO outstanding; the failure packs — the duplicate delivery INERT by replay (the recorded outcome re-read, Σ receipts unmoved) + the NEW event id on the paid link a recorded no-op (the already-paid floor — one link posts exactly once) + the forged signature REJECTED with its detail + the unconfirmed claim IGNORED | PHASE-056 |
| G-74 | The BNPL capture's fee/cost entries — the provider's fee at capture, the settlement net tie — `payments` | Source `payment_provider_events` (the envelope's `data.bnpl` block — the provider's payment response carrying the Tamara/Tabby-style installment plan + its OWN fee figure; **the honesty floor: the fee exists ONLY as the provider's response or a documented fixture, never a claimed tariff**): **every entitled BNPL capture (billing.bnpl — the 0169 seeded flag) posts the provider's fee through the ONE posting engine on its OWN source key** (`payment_bnpl_fee:{event}:post` — DR the purpose-mapped `BANK_CHARGES` (the provider's charges class — the G-26 bank-fee precedent) · CR the settlement cash GL at the receipt's own rate — never a parallel rate source) **+ the compensating cash movement OUT on its own provenance** (INV-019 — the settlement account's movements sum equals its GL balance); **the settlement statement tie: gross (the receipt) − fee (the entry) = net** — the settlement account's net movement sum equals the settlement statement fixture's net EXACTLY; **the plan's record**: the event payload preserves the provider's plan verbatim (installments + frequency — the evidence, INV-041's own discipline) + the audit row naming the plan's figures; **the flag-off floor**: a tenant without the entitlement processes the plain payment (the receipt + the paid reflection stand — the money arrived; the fee entry skips, the payload preserves the plan, the audit discloses the skip); worked (the golden): the 250.00 SAR BNPL capture (4 monthly installments, the provider's own 7.50 fee) → the receipt 250.0000 + the fee entry 7.5000 → the settlement account's net 242.5000 = the fixture's net EXACTLY; the replay arms — the re-delivered event INERT (no second fee entry), the flag-off skip disclosed | PHASE-056 |

| G-75 | The rebate-accrual liability tie — the accrued balance = Σ the OPEN accrual rows exactly, at each period close — `sales` | Source `rebate_agreements` + `rebate_accruals` (the 0203 registers — the append-only version ladder, one accrual row per agreement × period) + the 0207 purpose pair REBATE_ACCRUAL 2195 / REBATE_EXPENSE 5255 (the 0025 commission-pair precedent; existing tenants map once — fail-closed PURPOSE_NOT_MAPPED until then): **every period close posts ONE journal per agreement through the standing PostingService seam** (source `rebate_accrual:{accrualRowId}:accrual` — DR the purpose-mapped `REBATE_EXPENSE` · CR the purpose-mapped `REBATE_ACCRUAL` at round₄(the period's qualifying invoiced net × the tier rate in force), entry date = the period end; the row's fingerprints freeze the qualifying amount + the tier rate — the recomputation evidence): **the golden: the REBATE_ACCRUAL GL balance equals Σ the OPEN (ACCRUED-status) accrual rows' amounts EXACTLY at each period close** (settled rows no longer count — the settlement derecognizes); **the settlement rides the EXISTING sales credit-note plane (never a second posting path)**: the note (create → the POLICY_ACTOR_ID approval, the job-card warranty precedent → post) posts the plane's own DR SALES_RETURNS · [DR VAT_PAYABLE] · CR AR_CONTROL, then the companion release (source `rebate_settlement:{creditNoteId}:release`) posts DR REBATE_ACCRUAL · CR SALES_RETURNS at the settled net — the SALES_RETURNS leg nets to zero and the pair leaves the standard DR liability · CR AR derecognition — and the rows flip SETTLED with the note's id; **the one-row-per-(agreement, period) law**: the cross-version probe + the engine's source key are the double idempotence backstop (a re-closed period skips, INV-013); the tier ladder resolves from the CUMULATIVE YEARLY volume (from max(starts_on, Jan-1) through the period end — the highest min_qty ≤ cumulative; below the first threshold nothing accrues — no row, no journal) | PHASE-060 |
| G-76 | The drop-ship COGS timing — COGS recognized at the supplier's ship-confirm, never at order, never at billing — the three-distinct-timestamps proof — `sales` | Source `drop_ship_links` (the 0204 §1 chain register) + the 0210 axis `sales_order_lines.fulfillment_mode` (the DROP_SHIP flag the chain binds — the STANDARD default every historical line rides verbatim, never rewritten) + the 0210 purpose marker DROP_SHIP_TRANSIT 2196 (the 0207 precedent; existing tenants map once — fail-closed PURPOSE_NOT_MAPPED until then): **the link's creation act IS the supplier PO through the EXISTING PurchaseOrderService plane** (DRAFT → the BR-010 ladder → ISSUED — never a second PO path; the order's branch + the order's currency, ONE line at the REQUIRED supplier cost; the supplier's own typed floors surface verbatim); **the ship-confirm (source `drop_ship:{linkId}:ship_confirm`, INV-013 idempotent) posts ONE journal per link through the standing PostingService seam** — DR the purpose-mapped `COGS` · CR the purpose-mapped `DROP_SHIP_TRANSIT` at round₄(link qty × the PO line's unit cost), **entryDate = THE CONFIRM EVENT** (THE LAW: the COGS timestamp is the ship-confirm — never the order date, never the billing date), then the marks land TOGETHER (ship_confirmed_at + cogs_journal_id — the 0204 SHIPPED shape floor: SHIPPED ⇔ both non-null); the billing bind (the POSTED invoice line carrying the link's own item) flips BILLED and NEVER rewrites the journal — the billing is the chain's completion, never its COGS moment; **the golden: the order date < the ship-confirm journal entryDate < the billing date stay DISTINCT on the full-chain fixture** (2026-06-10 < 2026-06-20 < 2026-06-25, the journal's entry_date asserted EXACTLY at the confirm date); the transit leg is the honest drop-ship shape: no inventory row ever lands in the tenant's own warehouse for a drop-ship line (the credit rides the goods-in-transit liability until the supplier invoice settles it through the standing AP plane); the cancel refuses on the immutable shipped history | PHASE-060 |
| G-77 | The loyalty ledger balance — per account, earned = redeemed + expired + adjusted + outstanding at EVERY sweep, with the GL shadow tied by construction — `pos` | Source `loyalty_programs` + `loyalty_accounts` + the APPEND-ONLY `loyalty_transactions` (the 0212 registers — the earn/redeem/expire/adjust ledger with the source-document links and the balance_after stamps; the outstanding points DERIVED from the fold, never stored copies — the INV-043 no-cached-copies law) + the 0212 purpose pair LOYALTY_POINTS_LIABILITY 2197 / LOYALTY_EXPENSE 5256 (the 0207 precedent; existing tenants map once — fail-closed PURPOSE_NOT_MAPPED until then): **the earn (the POS checkout + the sales-invoice post hook, INSIDE the sale's UoW — the earn rides the sale, never a second transaction) posts `loyalty:{ledgerRowId}:earn` through the standing PostingService seam** — DR LOYALTY_EXPENSE · CR LOYALTY_POINTS_LIABILITY at round₄(points × the program's valuation rate — THE DOCUMENTED RATE POLICY the acceptance #3 reads: the points liability is valued at the program's rate at EARN time, the rate stamps the ledger row, never re-valued); **the redeem posts `loyalty:{ledgerRowId}:redeem`** — DR LOYALTY_POINTS_LIABILITY at the redeemed valuation (the ledger row's own stamp); **the expiry sweep (W-195) posts `loyalty:{ledgerRowId}:expire`** — DR LOYALTY_POINTS_LIABILITY · CR LOYALTY_EXPENSE (the expense un-booked); **G-77's golden: the per-account ledger equation earned = redeemed + expired + adjusted + outstanding holds at EVERY sweep** (the fold's own derivation — Σ EARN − Σ REDEEM − Σ EXPIRE − Σ ADJUST = outstanding; the balance_after stamps the running evidence, the ledger's own ORDER proves them), and **the GL shadow: the LOYALTY_POINTS_LIABILITY balance = Σ the outstanding points' valuations EXACTLY** (tied by construction — every journal posts at the SAME valuation as its ledger row; the redemption's liability release can never exceed the outstanding balance — the SELECT-FOR-UPDATE tail lock inside the sale UoW is the primary floor, the typed LoyaltyRedeemInsufficientError the refusal, never a negative balance) | PHASE-061 |
| G-78 | The gift-card liability tie — the GIFT_CARD_LIABILITY GL balance = Σ the ACTIVE cards' outstanding balances EXACTLY, at each period close — `pos` | Source `gift_cards` + the APPEND-ONLY `gift_card_transactions` (the 0213 registers — the ISSUE/TOP_UP/REDEEM/EXPIRE/VOID/REVERSAL ledger, INV-044's own evidence register; the balance a stored REGISTER state the ledger's balance_after stamps prove, never a derived-only fold) + the 0213 purpose pair GIFT_CARD_LIABILITY 2198 / GIFT_CARD_BREAKAGE 4930 (the W-193 4910-collision re-bind's own slot; existing tenants map once — fail-closed PURPOSE_NOT_MAPPED until then): **the issue/top-up posts `gift_card:{ledgerRowId}:issue|top_up` — DR the tender cash · CR GIFT_CARD_LIABILITY at the loaded amount (D-05's deferred-revenue shape — cash received, liability booked, INV-013 idempotent per row); the checkout redemption rides the sale's own four-way settlement journal (the G-02 split — the gift-card leg debits the liability at the redeemed amount, zero standalone journal, zero double-count by construction); the offline over-spend posts the companion `gift_card:{reversalRowId}:overspend_reversal` — DR AR_CONTROL · CR GIFT_CARD_LIABILITY at the excess (the tenant's honest receivable — the GL liability stays tied to the cards that actually exist); the expiry sweep (W-197) posts `gift_card:{ledgerRowId}:expire` — DR GIFT_CARD_LIABILITY · CR GIFT_CARD_BREAKAGE at the card's remaining balance (the unredeemed liability leaves the books as the documented breakage income; the register flips ACTIVE → EXPIRED — a ZERO-BALANCE card flips its status ALONE, no ledger row: the 0213 amount > 0 floor, nothing to release); G-78's golden: the GIFT_CARD_LIABILITY GL balance = Σ the ACTIVE cards' outstanding balances EXACTLY at each period close** (tied by construction — every journal posts at the same amount its ledger row stamped; the close checklist's own review item verifies against the `pos.gift-card-liability` report, whose `pos-gift-card-g78` block-on-fail tie reads the same equation — the period-close read the acceptance #3 reads) | PHASE-061 |
| G-79 | The murabaha non-interest consistency — every murabaha/tawarruq posting set is interest-free BY CONSTRUCTION: cost + fixed markup posts to the designated markup-receivable and Islamic-finance-profit accounts, ZERO postings to any interest-bearing purpose, and the deferred installment markup is NEVER re-valued with time — `localization` | Source `islamic_finance_products` + `islamic_finance_contracts` + `islamic_finance_installments` (the 0230 registers — the template pack binding THREE pairwise-distinct account refs to the chart of accounts: the cost account · the markup-receivable account · the Islamic-finance-profit account, G-79's own shape at the SQL CHECK floor; the contracts carrying cost + FIXED markup + the SoD stamps created_by ≠ posted_by; the schedule carrying the cost/markup/total split with the murabaha identity total = cost + markup per installment — the 0230 CHECK). **THE ACCOUNT REFS ARE PRODUCT-BOUND** (each product row binds its own designated trio — the CHART_OF_ACCOUNTS purposes rows ISLAMIC_FINANCE_COST/RECEIVABLE/PROFIT document the binding; never a tenant-level account_purposes key, never a hard-coded id — ADR-0007's letter holds). **THE ONE RECOGNITION JOURNAL** (the posting act, source `islamic_finance_contract:{contractId}:post`, INV-013 idempotent): DR the designated markup-receivable at cost + fixed markup · CR the designated cost account at cost · CR the designated Islamic-finance-profit at markup — ONE journal per contract post, balanced (INV-001/002 by the standing engine's own loop), a zero leg OMITTED (never a zero line). **THE SoD LAW (the phase doc's own law: creator ≠ poster) rides TWO floors**: the permission plane (the authoring key `localization.islamic-finance.manage` vs the poster key `localization.islamic-finance.post` — an accountant posting an owner-authored contract is exactly the SoD shape; the grants are 0231-seeded) + the register floor (the service refuses the contract's OWN AUTHOR typed ISLAMIC_FINANCE_SOD_REFUSED with ZERO residue — no journal at the source key, the register stays draft). **G-79's golden: EVERY generated journal set is interest-free by construction** — every line of every `islamic_finance_contract` entry touches ONLY the product's three designated accounts (the structural proof: no interest-bearing purpose exists anywhere in the set), the receivable leg = cost + markup EXACTLY, the profit leg = the fixed markup recognized ONCE, Σ the installment schedule = cost + markup EXACTLY (the Decimal-exact remainder-on-the-last split — never a rounding drift), and the GL is FROZEN from the post to the full settlement: the settle act (the register flip paid + paid_on; the LAST settle flips the contract active → completed) posts NOTHING — the deferred markup NEVER re-values with time (no revaluation entry, no accrual, no time-dependent line exists in the set). The platform ships ACCOUNTING STRUCTURES, not religious rulings — the Sharia-board disclaimer on every surface and document is the phase doc's own boundary (W-239's letter). Worked examples as pinned by `__db__/localization/islamic-finance-g79.db.spec.ts`: the murabaha 100,000.0000 + 15,000.0000 over 6 installments → the ONE journal DR receivable 115,000.0000 · CR cost 100,000.0000 · CR profit 15,000.0000, the schedule 5 × 19,166.6667 + 19,166.6665 = 115,000.0000 EXACTLY, the FULL settlement posts zero new entries; the tawarruq 50,000.0000 + 7,777.7700 over 13 installments → the same shape (the odd split's remainder law); the creator's own post attempt refused typed with zero residue, the accountant's post green | PHASE-063 |
| G-81 | The IAS 36 impairment loss — the test's computed loss posts through the engine as ONE balanced journal on the 0256 purpose pair, NEVER the category FA/ACCUM accounts, and the loss is ON THE ASSETS (the allocation ladder), never on the CGU of the moment — `ifrs` | Source `impairment_tests` (the APPEND-ONLY fact ledger, D-03 — re-tests and corrections are NEW rows, never edits) + `cgus` (the D-15 approval gate + the append-only allocation windows) + `goodwill_records` (the D-07 empty-capable register — READ/allocated against, never re-created) + the 0256 purpose pair IMPAIRMENT_LOSS 5930 / ACCUMULATED_IMPAIRMENT 1225 (existing tenants map once — fail-closed PURPOSE_NOT_MAPPED until then). **THE WORKSHEET ACT** (the D-05 worksheet mode — the measurement is recorded, the posting waits for the approver): the closed IAS 36.12 indicator checklist (the standard's own seven external/internal codes — every indicator recorded present/absent or the typed `IMPAIRMENT_CHECKLIST_INCOMPLETE` with ZERO writes) + the exactly-one-target shape law (ASSET → the asset ref; CGU/GOODWILL → the CGU ref — the 0250 CHECK) + the carrying fold (the asset's register basis − accumulated impairment; the CGU's Σ members + Σ goodwill) + **the recoverable amount = the HIGHER of FVCTS and VIU** (IAS 36.6 — the VIU from the documented cash-flow projections discounted at the evidenced rate, the 053 forecasting feed's own shape; at least one leg or the typed refusal; every leg carries its cited source — the D-05 evidence law) + the computed impairment max(carrying − recoverable, 0) + the PROPOSED allocation ladder (goodwill FIRST, then the assets pro-rata by carrying — IAS 36.104's own order) — the row lands DRAFT, NO journal. **THE POSTING ACT** (the SoD floor: the worksheet's own author never posts it — the typed `IMPAIRMENT_SOD_REFUSED` with zero residue; the double-post guard — a worksheet posts exactly once): the fresh re-derivation at the act's own moment, then **the loss journal** (source `impairment_test:{worksheetId}:post`, INV-013 single-use) — DR IMPAIRMENT_LOSS · CR ACCUMULATED_IMPAIRMENT at the loss; the journal + the COMPLETED fact row + the goodwill rows' accumulated adjustments all land in ONE ambient transaction (**ZERO PARTIAL WRITES** — a superseded CR mapping refuses the engine's own `PURPOSE_NOT_MAPPED` with the worksheet STAYING DRAFT, no fact row, no journal, the goodwill adjustment ROLLED BACK); a no-loss measurement (recoverable ≥ carrying) completes WITHOUT a journal — the honest no-impairment fact. **G-81's golden: the allocation ladder Σ = the loss EXACTLY, the per-asset accumulated fold reads the loss on the members, and the journal rides ONLY the 0256 pair** — the RC-10 register↔GL algebra stays intact by construction (NEVER the category FA/ACCUM accounts). Worked examples as pinned by `__db__/ifrs/impairment.db.spec.ts` (the W-290 dedicated tenant, the REAL services + engine): the plant CGU — members 10,000 + 7,000 + goodwill 3,000 → carrying 20,000.0000; FVCTS 12,500 vs VIU 9,504.1322 (5,000 + 6,000 at the evidenced 10%) → the higher (FVCTS) wins → the loss 7,500 → ONE journal DR 5930 7,500.0000 · CR 1225 7,500.0000; the ladder 3,000 + 2,647.0588 + 1,852.9412 = 7,500 EXACTLY; the VIU-leg-wins arm (recoverable 9,504.1322 → the loss 10,495.8678) the same shape | PHASE-066 |
| G-82 | The IAS 36 capped reversal — a recovery posts the mirror journal LIMITED TO the accumulated-impairment balance (the carrying-value-absent-impairment, IAS 36.114's own letter); an above-cap recovery REFUSES typed, never a silent clamp — `ifrs` | The reversal is a FRESH re-measurement against the prior posted test (the recoverable inputs re-entered with their D-05 evidence — the recovery is measured, never assumed): **the mirror journal** (source `impairment_test:{priorFactId}:reverse`, INV-013 single-use) — DR ACCUMULATED_IMPAIRMENT · CR IMPAIRMENT_LOSS at the recovery, **the cap = Σ the accumulated impairment** (the carrying value that would have existed absent the impairment): an above-cap recovery refuses typed `IMPAIRMENT_REVERSAL_CAP_EXCEEDED` with ZERO residue — never a silent clamp; the recovery allocation rides **the capped pro-rata ladder** (goodwill first, then the assets pro-rata by carrying — each member never above its own accumulated balance); the reversal fact row is a NEW row on the append-only ledger (a re-test is a fact, never an edit — D-03) and **a reversal fact never reverses** (the recovery-of-a-recovery refusal — the next period's own re-test is the fresh worksheet; the DRAFT-worksheet reversal refuses typed too). Worked examples as pinned by `__db__/ifrs/impairment.db.spec.ts`: the 15,000 recoverable vs the 12,500 post-loss carrying → the 2,500 recovery WITHIN the 7,500 accumulated cap → ONE journal DR 1225 2,500.0000 · CR 5930 2,500.0000; the capped ladder 1,000 + 882.3529 + 617.6471 = 2,500 EXACTLY; the accumulated fold after 7,500 − 2,500 = 5,000 standing; the 22,000 above-cap recovery refuses typed with ZERO residue | PHASE-066 |
| G-83 | The IAS 37 provision movements — every movement posts its balanced journal through the engine and the provision's balance IS the append-only ledger's fold, EXACT at every step — `ifrs` | Source `provisions` (the typed taxonomy warranty/litigation/onerous_contract/restructuring/other + the measurement basis + the D-05 source evidence + the recognition_checklist trio — the BR-110 gate) + the APPEND-ONLY `provision_movements` (D-03: ADDITION/USE/RELEASE/REVERSAL with the kind↔sign law at the SQL CHECK — ADDITION positive · USE + RELEASE negative · REVERSAL the computed negation of the reversed row, sign free; corrections are reversing movements, never edits) + the 0258 purpose pair PROVISION_EXPENSE 5940 / PROVISION_LIABILITY 2192 (existing tenants map once — fail-closed until then). **THE BR-110-GATED RECOGNITION** (source `provision:{id}:recognize`): the present-obligation trio (presentObligation + probableOutflow + reliableEstimate — IAS 37's own three criteria) complete or the typed `PROVISION_CHECKLIST_INCOMPLETE` naming the missing members, ZERO journals, the row stays DRAFT — DR PROVISION_EXPENSE · CR PROVISION_LIABILITY at the measured amount; **THE MOVEMENTS** (source `provision:{id}:move_{n}`): the USE and the RELEASE post DR PROVISION_LIABILITY · CR PROVISION_EXPENSE at the negative amount, a top-up ADDITION the recognition shape; the over-draw refuses typed `PROVISION_BALANCE_INVALID` with ZERO writes — **never a negative provision**; the kind↔sign floor refuses a wrong-signed kind outright; **THE REVERSAL** re-posts the reversed row's computed negation (the reversed row's facts stand forever); **THE D-06 MANUAL SCHEDULE STEP** (source `provision:{id}:release_{seq}`) posts the same journal shape — the 068 fallback with the same journals, never a blocker; **the RELEASED terminal posts NOTHING itself** (the completion requires the balance EXACTLY zero; a terminal row never re-enters the movement plane). **G-83's golden: the balance = Σ the ledger's amounts EXACTLY at every step** (the SUM, never a mutated column); the WARRANTY formalization (D-14) VIEWS the 039 liability through the derivation — reconciled, never re-posted; the CONTINGENCIES register is DISCLOSURE-ONLY BY CONSTRUCTION (no journal link column exists at all — the whole lifecycle posts zero journals). Worked examples as pinned by `__db__/ifrs/provisions.db.spec.ts` (the W-292 dedicated tenant): the litigation provision 12,000 ADDITION → the USE −4,000 → the RELEASE −3,500 → the REVERSAL +3,500 → the schedule release −4,000 → the top-up ADDITION +500 → the final USE −4,500 — the seven-fact ledger folds to 0.0000 EXACTLY, the RELEASED terminal green; the walk rendered at the W-295 disclosure contract with the engine's own entry nos (`ifrs.provision-movement-sign-law` block-on-fail) | PHASE-066 |
| G-84 | The IFRS 9 ECL charge/release — ONE journal per run through the engine, the charge OR the release against the standing allowance, NEVER both, NEVER zero — `ifrs` | Source `ecl_rates` (the BR-113 worksheet register — the ar.aging buckets × the tenant-configured loss rates, EVERY rate carrying its NOT-NULL source evidence at the schema floor) + the APPEND-ONLY `ecl_runs` (D-03: DRAFT worksheet snapshot · COMPLETED with its ONE engine journal · REFUSED the typed refusal; the direction CHECK — the charge OR the release, never both) + **the D-13 aging fold** (the EXISTING ar.aging machinery's own five buckets consumed inside the run's SQL — never a second aging derivation) + the 0259 purpose pair ECL_EXPENSE 5950 / ECL_ALLOWANCE 1196 (existing tenants map once — fail-closed until then). **THE BR-113 WORKSHEET LAW**: an exposed bucket without its evidenced rate refuses typed `ECL_RUN_EVIDENCE_MISSING` naming the bucket — ZERO journals, ZERO run rows (the D-05 law at its strongest); **THE RUN** (source `ecl_run:{runId}:execute`, INV-013 single-use): the matrix = the aging folds × the evidenced rates → the projected delta vs the standing allowance → **the CHARGE journal** (DR ECL_EXPENSE · CR ECL_ALLOWANCE at the delta) or **the RELEASE journal** (DR ECL_ALLOWANCE · CR ECL_EXPENSE) — ONE journal per run, never both; an unchanged matrix refuses typed `ECL_RUN_NO_OP` (a zero journal never posts); the COMPLETED row carries **the matrix_snapshot** — every rate's citation frozen as consumed (the BR-113 trail); a revised rate is a NEW effective date, never an overwrite. **G-84's golden: the standing allowance = the append-only fold Σ charges − Σ releases = the last run's own totalAllowance EXACTLY** (the walk's own consistency), and **the movement is disclosed in the provisions family's schedule** (the phase doc §2.10 linkage: EclService.movementSchedule BESIDE the IAS 37 walk — one ECL_CHARGE/ECL_RELEASE line per COMPLETED run with the engine's own journal entry no + the run's total allowance; NEVER a second provisions ledger, never a re-post). Worked examples as pinned by `__db__/ifrs/ecl.db.spec.ts` (the W-294 dedicated tenant): the five-bucket matrix (100,000×0.5% + 50,000×1% + 20,000×2.5% + 8,000×5% + 2,000×20%) → the allowance 2,300 → ONE journal DR 5950 2,300.0000 · CR 1196 2,300.0000; the revised 90_plus rate (20% → 10%, the new effective date) → the 2,100 allowance → the 200 release → ONE journal DR 1196 200.0000 · CR 5950 200.0000; the unrated-bucket refusal arm posts ZERO journals and ZERO run rows; the walk-tie rendered at the W-295 disclosure contracts (`ifrs.ecl-movement-walk-tie` block-on-fail) | PHASE-066 |
| G-85 | The IFRS 3 combination entry — the approved combination posts ONE balanced acquisition journal on the 0260 purpose family, the goodwill landing in the 066 register (D-07) and the acquisition-time consolidation entry in the 034 machinery (D-10, additive), never a fabricated balance — `ifrs` | Source `business_combinations` (the 0260 acquisition register: the acquirer/acquiree group-entity refs, the acquisition date, the consideration breakdown cash + equity + other + the contingent consideration at its acquisition-date FV with its IFRS 3.32 class + evidence, the NCI-at-acquisition percentage + the PARTIAL/FULL goodwill-method election, the SoD approval pair approved_by ⇔ approved_at — the author never posts their own combination) + `ppa_allocations` (the APPEND-ONLY PPA worksheet, D-03 — the identifiable assets/liabilities at fair value with NOT-NULL source evidence, the D-05 REQUIRES_VERIFICATION posture law: a line appended after the approval re-flags the worksheet, corrections are REVERSAL rows never edits) + the 066 `goodwill_records` (the D-07 landing zone — the engine POPULATES it, never a fabricated opening balance) + the 034 elimination register (the D-10 acquisition-time INVESTMENT_EQUITY document, additive) + the 0260 purpose family ACQUISITION_ASSETS 1140 · ACQUISITION_LIABILITIES 2130 · GOODWILL 1210 · BARGAIN_PURCHASE_GAIN 4900 · CONSIDERATION_CASH 1121 · CONSIDERATION_EQUITY 3100 · CONSIDERATION_OTHER 2140 · CONTINGENT_CONSIDERATION 2120 · NCI_EQUITY 3110 (existing tenants map once — fail-closed PURPOSE_NOT_MAPPED until then). **THE POSTING ACT** (source `business_combination`, INV-013 single-use — a combination posts exactly once): the net identifiable assets = Σ the live PPA fold (the ORIGINAL lines minus their REVERSALS — the BR-114 gate refuses the incomplete allocation typed `PPA_ALLOCATION_INCOMPLETE` with ZERO residue: no journal, no goodwill row, no elimination document, the combination stays APPROVED); the goodwill = the consideration − the acquirer's share of the net assets per the election (FULL: the whole net assets; PARTIAL: the NCI's share carried on its own `NCI_EQUITY` leg, the complement law) — a NEGATIVE difference posts the `BARGAIN_PURCHASE_GAIN` P&L line with NO goodwill record (IFRS 3.34 — a bargain purchase creates no goodwill, the register link stays NULL); the journal + the goodwill landing (gross at the goodwill, accumulated 0, the D-15 initial allocation window to the acquiring CGU) + the DRAFT elimination entry (the CONSOLIDATION_ADJUSTMENT lines + the member pair, balanced, the NCI leg on the acquiree side) + the COMPLETED flip with BOTH links land in ONE ambient transaction (**ZERO PARTIAL WRITES** — a superseded purpose mapping refuses the engine's own `PURPOSE_NOT_MAPPED` with the journal, the goodwill row AND the elimination document ALL rolled back). **G-85's golden: Σ DR == Σ CR EXACTLY on the one acquisition journal, the goodwill = consideration − the election's net-asset share EXACTLY, and the elimination entry nets the same figures on the consolidation plane** (INV-026 cited, never re-numbered — D-10). Worked examples as pinned by `__db__/ifrs/combination-posting.db.spec.ts` (the W-304 dedicated tenant, the REAL engine over the REAL 0260 registers): assets 4,700,000 (PPE 4,200,000 + receivables 500,000) · liabilities 1,000,000 · net identifiable assets 3,700,000 · consideration 10,500,000 (cash 8,000,000 + equity 2,000,000 + contingent 500,000) → goodwill 6,800,000 → ONE journal DR 1140 4,700,000 · CR 2130 1,000,000 · DR 1210 6,800,000 · CR 1121 8,000,000 · CR 3100 2,000,000 · CR 2120 500,000 (Σ 11,500,000 both sides) + the 066 register row gross 6,800,000 · accumulated 0 + the elimination DR 3,700,000 · DR 6,800,000 · CR 10,500,000; the PARTIAL arm (NCI 20%): goodwill 7,540,000 + the CR 3110 740,000 NCI leg (Σ 12,240,000 — the complement law); the bargain arm (consideration 2,500,000): CR 4900 1,200,000 the gain, ZERO goodwill rows; the failure pack: the incomplete allocation (a post-approval line still REQUIRES_VERIFICATION · the all-reversed fold) → `PPA_ALLOCATION_INCOMPLETE` zero residue; the re-post on COMPLETED → `COMBINATION_ALREADY_POSTED`; the superseded mapping → `PURPOSE_NOT_MAPPED` with the whole act rolled back; the DRAFT posting → `COMBINATION_STATUS_INVALID` (the SoD floor precedes the engine); the no-open-period arm → `COMBINATION_CONSOLIDATION_STATE_INVALID`; the foreign id under RLS → `COMBINATION_NOT_FOUND` | PHASE-067 |
| G-86 | The IFRS 2 SBP vesting slice — the grant's fair value from sourced model inputs recognizes over the vesting schedule, each slice ONE balanced journal through the engine, the recognized total = the grant's fair value EXACTLY — `ifrs` | Source `sbp_plans` (the 0261 plan register: the settlement class EQUITY_SETTLED/CASH_SETTLED, the vesting months, the conditions ladder service · non-market performance · market) + `sbp_grants` (the grant at the grant-date fair value per unit from SOURCED model inputs — D-05, never a fabricated price; the vesting window; the conditions_met tracking; the FORFEITED terminal) + the 0261 purpose pairs SBP_EXPENSE 5900 / SBP_EQUITY_RESERVE 3100 (equity-settled) and SBP_EXPENSE 5900 / SBP_LIABILITY 2130 + SBP_REMEASUREMENT_PNL 4900 (cash-settled) (existing tenants map once — fail-closed until then). **THE RECOGNITION LADDER** (source `sbp_grant`, the slice's own seq): the grant's fair value spreads evenly over the vesting months (one schedule row per vesting date, its amount frozen); each recognize act posts ONE journal — **the G-86 line shape** DR SBP_EXPENSE · CR SBP_EQUITY_RESERVE (equity-settled) or DR SBP_EXPENSE · CR SBP_LIABILITY (cash-settled), both legs the SAME slice amount, Σ DR == Σ CR EXACTLY — and the DRAFT → ACTIVE flip rides the same ambient transaction; the VESTED terminal requires the complete schedule + the recorded conditions (the typed `SBP_VESTING_INCOMPLETE` before); **the forfeiture law** — forfeiture reverses ONLY the posted UNVESTED slices (the reversal journal DR the equity reserve / CR the expense at the unvested slice's amount; a slice posted AT its vesting date is VESTED and its journal NEVER reverses), the remaining unposted rows close (later recognize calls refuse typed), a DRAFT never-recognized grant's forfeiture refuses typed `SBP_FORFEITURE_FLIPS_RECOGNITION` (nothing to reverse); **the cash-settled remeasurement discipline** — the liability class remeasures through P&L each period (the increase DR SBP_REMEASUREMENT_PNL · CR SBP_LIABILITY at the delta; the decrease the mirror; the unchanged measurement the typed `SBP_REMEASUREMENT_NO_OP`; every new measurement carries its cited source or the typed `SBP_REMEASUREMENT_EVIDENCE_REQUIRED`), **the equity class NEVER remeasures after the grant date** (IFRS 2.13 — the typed `SBP_EQUITY_SETTLED_REMEASURE` with ZERO residue: no journal, no run). **G-86's golden: the recognized total = the grant's fair value EXACTLY at the VESTED terminal (Σ the schedule's journals), and the cash-settled liability fold = slice + Σ remeasurement deltas EXACTLY.** Worked examples as pinned by `__db__/ifrs/sbp.db.spec.ts` (the W-306 dedicated tenant): the equity grant 10,000 units × 12.500000 = 125,000 over 4 monthly slices of 31,250 (2026-04-01…2026-07-01) → each slice ONE journal DR 5900 31,250.0000 · CR 3100 31,250.0000; the VESTED flip at recognizedTotal 125,000.0000 EXACTLY; the forfeiture arm (slice 1 posted at its vesting date, slice 2 posted early): ONE reversal DR 3100 31,250.0000 · CR 5900 31,250.0000 at the unvested slice ALONE, the vested slice's journal standing; the cash-settled arm 5,000 × 8.000000 = 40,000 over 4 slices: the slice DR 5900 10,000.0000 · CR 2130 10,000.0000, then the remeasurements 10,000 → 12,000 (DR 4900 2,000.0000 · CR 2130 2,000.0000) and 12,000 → 9,000 (DR 2130 3,000.0000 · CR 4900 3,000.0000) → the liability fold 9,000.0000 (Σ DR = Σ CR = 15,000 across the grant's journals) | PHASE-067 |
| G-87 | The IAS 19 DB service/interest + remeasurement — each valuation run posts its P&L journal (service + net interest) and its remeasurement journal into the equity reserve (never P&L), and the engine's own journal fold carries the liability to the measured closing DBO EXACTLY — `ifrs` | Source `db_plans` (the 0262 plan register: the benefit formula per plan, the presentation currency, the wind-down ladder) + `actuarial_assumptions` (the versioned register — every rate with its cited source, consumed READ-ONLY at the run's own seam, the frozen snapshot on the run row) + the APPEND-ONLY `actuarial_runs` (D-03 — the run-history ledger; COMPLETED ⇔ journal at the schema CHECK; re-runs are NEW rows never edits) + the 0262 purpose quartet DB_SERVICE_EXPENSE 5900 · DB_NET_INTEREST_EXPENSE 5240 · DB_LIABILITY 2130 · DB_REMEASUREMENT_RESERVE 3100 (existing tenants map once — fail-closed until then). **THE VALUATION RUN** (source `db_plan`, the run's own code, INV-013 single-use): the opening = the ENGINE'S OWN journal fold (never a stored balance); the net interest = the opening × the discount rate; the remeasurement residual = the measured closing DBO − the opening − the service cost − the net interest (a LOSS or a GAIN, the actuarial figures always the tenant's sourced data with the cited valuation report or the typed `DB_RUN_EVIDENCE_REQUIRED` with ZERO journals + ZERO run rows — the D-05 law); **the P&L journal** DR DB_SERVICE_EXPENSE at the service cost · DR DB_NET_INTEREST_EXPENSE at the interest / CR DB_LIABILITY at their sum (a zero-opening first run carries the service leg alone — the two-line shape); **the remeasurement journal — THE EQUITY RESERVE, NEVER P&L** (IAS 19's own letter): a LOSS DR DB_REMEASUREMENT_RESERVE · CR DB_LIABILITY, a GAIN the mirror; both journals ride the ONE posting engine in ONE ambient transaction with the run row (COMPLETED ⇔ the journal). **G-87's golden: the liability fold over the engine's OWN journals = the measured closing DBO EXACTLY at every run, the reserve fold = the accumulated remeasurements (the equity convention), and the D-16 read-only payroll EOS reconciliation presented alongside** (the 029/046 `eosb_calculations` register's LATEST row per employee + the honest two-sided delta — never a forced equality, the payroll rows UNCHANGED by the view: the feed, never a duplication). Worked examples as pinned by `__db__/ifrs/db-plans.db.spec.ts` (the W-307 dedicated tenant): run 1 (opening 0, service 100,000, closing DBO 100,000) → ONE journal DR 5900 100,000.0000 · CR 2130 100,000.0000; run 2 (service 120,000, closing 250,000: the interest 100,000 × 5% = 5,000, the residual 250,000 − 100,000 − 120,000 − 5,000 = 25,000 LOSS) → the P&L journal DR 5900 120,000.0000 · DR 5240 5,000.0000 · CR 2130 125,000.0000 + the remeasurement journal DR 3100 25,000.0000 · CR 2130 25,000.0000, the liability fold 250,000.0000 EXACTLY (serviceRecognized 220,000 · interest 5,000); run 3 (service 60,000, closing 300,000: the interest 250,000 × 5% = 12,500, the residual −22,500 GAIN) → DR 2130 22,500.0000 · CR 3100 22,500.0000, the reserve fold −2,500.0000 (the loss net of the gain), the position view rendering the payroll EOS feed 190,500 beside the 300,000 position with the 109,500 delta; the failure pack: the D-05 evidence refusal (ZERO journals + ZERO run rows) · the DRAFT-plan run refusal · the missing-assumption seam · the single-currency law · the no-op · the code conflict · the wind-down ladder (an ACTIVE plan refuses RETIRED) | PHASE-067 |
| G-88 | The IAS 29 hyperinflation restatement — the designated entity's monetary items restated by the index from each entry's own date, the net-monetary gain/loss posted through the engine as ONE balanced journal, and the G-88 journals NEVER enter the fold (a restatement never feeds itself) — `ifrs` | Source `inflation_indices` (the 0263 per-economy price-index series: the currency, the observations map, the NOT-NULL official designation evidence — the D-08 law at the schema floor, no series without its cited official designation + the cited official-statistics source, the typed evidence refusals at the authoring) + the APPEND-ONLY `hyperinflation_runs` (D-03/D-08 — one row per bounded run, the frozen series snapshot + the persisted restated figures as consumed at run time; COMPLETED ⇔ journal at the schema CHECK; the REFUSED row the D-08 typed refusal itself) + the 0263 purpose family HYPERINFLATION_MONETARY_ASSET 1121 · HYPERINFLATION_MONETARY_LIABILITY 2130 · HYPERINFLATION_MONETARY_POSITION 3100 · HYPERINFLATION_NET_MONETARY_LOSS 5900 · HYPERINFLATION_NET_MONETARY_GAIN 4900 (existing tenants map once — fail-closed until then). **THE VERIFIED-DESIGNATION GATE (D-08/BR-115)**: the restatement mode REFUSES typed `HYPERINFLATION_NOT_DESIGNATED` unless the entity's functional-currency economy carries an ACTIVE series — no tenant flagged by guesswork, ever (the one-active-per-currency designation ladder with its supersede trail; the gate tenant-scoped under RLS: a neighbor's ACTIVE series never designates another tenant's economy). **THE BOUNDED RUN** (source `hyperinflation`, the release_{seq} single-use ladder — one journal per run, INV-013): the engine's OWN historical-cost journals folded by monetary class (the bank/monetary-asset inflows · the monetary-liability credits — the hyperinflation source itself EXCLUDED, the historical-cost law), each line restated by the index from its own transaction date to the reporting date (the frozen observed band — a reporting date beyond the band or a pre-band monetary line refuses typed `HYPERINFLATION_RUN_NOT_BOUNDED`, never an extrapolated index), the net-monetary gain/loss = the historical net − the restated net posted as ONE journal — **the G-88 shape** DR HYPERINFLATION_NET_MONETARY_LOSS · CR HYPERINFLATION_MONETARY_POSITION at the loss (or the gain mirror on the 4900 pair), Σ DR == Σ CR EXACTLY — with the run row (COMPLETED + the snapshot + the figures) in the same ambient transaction. **G-88's golden: the historical-cost law holds by construction — the second run at the same reporting date folds the SAME historical figures (the G-88 journals excluded from the fold), each run riding its own rung of the release ladder.** Worked examples as pinned by `__db__/ifrs/hyperinflation.db.spec.ts` (the W-309 dedicated tenant): the series walking 100.00 (2026-01-31) → 150.00 (2026-06-30) → 200.00 (2026-09-30); the monetary items — the bank inflow 100,000 at the 100.00 observation → restated 200,000 · the inflow 50,000 at 150.00 → 66,666.6667 · the credit purchase 60,000 at 100.00 → 120,000: the historical net 90,000 → the restated 146,666.6667 → **the net-monetary LOSS 56,666.6667** → ONE journal DR 5900 56,666.6667 · CR 3100 56,666.6667; the second run folds the IDENTICAL figures and rides release_2 (two journals standing, the append-only ledger carrying both rows); the failure pack: the D-08 gate (the run on an un-designated economy → `HYPERINFLATION_NOT_DESIGNATED` zero residue) · the authoring evidence pair (`HYPERINFLATION_INDEX_DESIGNATION_EVIDENCE_REQUIRED` · `HYPERINFLATION_INDEX_SOURCE_EVIDENCE_REQUIRED`) · the bounded-run law (`HYPERINFLATION_RUN_NOT_BOUNDED`) · the D-05 run evidence (`HYPERINFLATION_RUN_EVIDENCE_REQUIRED`) · the code conflict · the no-op · the RLS not-founds (`HYPERINFLATION_INDEX_NOT_FOUND` · `HYPERINFLATION_ENTITY_NOT_FOUND`) | PHASE-067 |
| G-89 | The deferred-release slice — a deferred invoice line's net routes to the DEFERRED_REVENUE liability at posting (NEVER the revenue account) and releases per-period DR deferred-revenue / CR revenue over the standing schedule grid, ONE journal per slice — `accounting` | Source `sales_invoice_lines` (the 0267 §4 pair `is_deferred` + `deferral_schedule_id` — the composite tenant FK, the linkage stamped in the SAME write as the invoice) + the 0267 `allocation_schedules`/`allocation_schedule_lines` (kind DEFERRED_REVENUE: the register amount = THE LINE'S NET, the rule RATABLY_OVER_PERIODS / BY_MILESTONES / BY_DELIVERABLES, the period grid, the account pair = the deferred liability → the line's natural revenue account, the 4dp HALF_UP residue law — rows 1…N−1 the quotient, the LAST the remainder, Σ grid = the amount EXACTLY) + the DEFERRED_REVENUE purpose (fail-closed `PURPOSE_NOT_MAPPED` — the J-DEF convention: neither partner nor project rides the deferred leg). **THE POSTING ACT** (the invoice's own `sales_invoice:post` entry, ONE post through the standing engine, D-04): the deferred line's net posts CR the DEFERRED_REVENUE liability — the revenue leg carries ONLY the non-deferred lines' nets (both lines may target the SAME account; the deferred net NEVER aggregates there) — and the linked schedule ACTIVATES in the same UoW (the release plane opens; a terminal linked schedule refuses the post typed — an unreleaseable liability never lands; a deferred line without its stamped link is the linkage-invariant refusal). **THE PER-PERIOD RELEASE** (the standing period-run, INV-013 source key `allocation_schedule:{lineId}:release`, one journal per slice, the entry date the period end): **the G-89 line shape** DR the register's deferred-liability account / CR its revenue account at the slice amount, Σ DR == Σ CR EXACTLY; the (schedule, period) pair posts exactly once (BR-117); the liability fold: Σ released + Σ the pending tail = the amount EXACTLY at every step. **G-89's golden: the deferred net NEVER touches revenue at posting, and every release journal balances the liability against the revenue EXACTLY at the slice's own period.** Worked examples as pinned by `sales/__tests__/deferral-routing.spec` (the W-321 unit battery) + `__db__/accounting/accrual-goldens.db.spec` (the W-329 goldens DB suite over real PostgreSQL 16): the invoice 12,000.0000 gross (the 10,000 deferred annual-support line + the 2,000 setup fee) → ONE journal DR AR 12,000 · CR DEFERRED_REVENUE 10,000 · CR revenue 2,000; the linked 10,000 schedule (RATABLY 2026-02-01…2026-04-30) → the grid 3,333.3333 + 3,333.3333 + 3,333.3334, each slice ONE journal DR 2130 3,333.3333 · CR 4200 3,333.3333 at its period end (the W-329 DB pin: the exact journal-line shapes over the real engine); the failure pack: the replayed period run → `SCHEDULE_PERIOD_ALREADY_POSTED` (BR-117, ZERO engine calls) · the past-period amendment → `AMENDMENT_AFFECTS_POSTED_PERIOD` (BR-118, ZERO residue — the posted grid immutable) · the future-only amendment re-gridding the tail ALONE (the amended price 9,000 − Σ posted 6,666.6666 = 2,333.3334 on the tail period, the posted rows never moving) · the flag without terms → `INVOICE_LINE_INVALID` (no schedule authored, no invoice inserted) · the honest A7 not-found (`SCHEDULE_NOT_FOUND`) · the base-currency law · the family entitlement gate | PHASE-068 |
| G-90 | The prepaid amortization slice — a prepaid supplier-invoice line's net posts DR the prepaid asset (NEVER the expense) and amortizes per-slice DR expense / CR prepaid-asset over the coverage window, ONE journal per slice — `purchasing` | Source `supplier_invoice_lines` (the 0267 §4 pair `is_prepaid` + `prepaid_schedule_id` — the same composite tenant FK shape) + the 0267 registers at kind PREPAID_EXPENSE (the register amount = THE LINE'S NET, the coverage window from the line's terms, the account pair = the line's expense account → the terms' prepaid-asset account — the CALLER binds the position, never a guessed fallback near money: the terms without the prepaid-asset account refuse typed) + the J-PRE convention (neither partner nor project rides the prepaid leg; an ITEM line never flags prepaid — the stock revalue + GRNI journal is a different shape; a GRN-linked line never flags prepaid — a prepaid expense never clears a stock receipt). **THE POSTING ACT** (the invoice's own `supplier_invoice:post` entry, ONE post through the standing engine, D-04): the prepaid line's net posts DR the PREPAID-ASSET account — the expense leg carries ONLY the non-prepaid lines' nets — and the linked schedule ACTIVATES in the same UoW (the amortization plane opens). **THE PER-SLICE AMORTIZATION** (the standing period-run, INV-013 `allocation_schedule:{lineId}:release`, one journal per slice, the entry date the period end): **the G-90 line shape** DR the line's expense account / CR the prepaid-asset account at the slice amount, Σ DR == Σ CR EXACTLY; the coverage fold: Σ amortized + Σ the pending tail = the premium EXACTLY. **G-90's golden: the prepaid net NEVER expenses at posting, and every amortization journal moves the asset into the expense EXACTLY at its own coverage slice.** Worked examples as pinned by `purchasing/__tests__/prepaid-routing.spec` (the W-323 unit battery) + `__db__/accounting/accrual-goldens.db.spec` (the W-329 goldens DB suite): the invoice 12,000.0000 gross (the 10,000 annual-insurance prepaid line + the 2,000 broker fee) → ONE journal DR prepaid-asset 10,000 · DR expense 2,000 · CR AP 12,000 (Σ debits = Σ credits, the G-08 partition); the 12,000 coverage schedule (RATABLY 2026-01-01…2026-12-31) → twelve slices of 1,000.0000, each ONE journal DR 5210 (the expense face) 1,000.0000 · CR the prepaid-asset position (the tenant-authored 1159 leaf under the 1150 group in the W-329 fixture — the caller-bound position) 1,000.0000 at its period end; the coverage fold after two slices: amortized 2,000 + outstanding 10,000 = 12,000 EXACTLY; the failure pack: the replayed period run → `SCHEDULE_PERIOD_ALREADY_POSTED` (BR-117) · an out-of-grid period → `SCHEDULE_INPUT_INVALID` (never a fabricated slice) · the flag without terms → `INVOICE_LINE_TARGET_INVALID` (ZERO residue: no schedule authored, no invoice inserted) · the ITEM-line and GRN-linked refusals · the terms without the prepaid-asset account · the family entitlement gate · the base-currency law · the linkage invariant (a prepaid line without its stamped link) | PHASE-068 |
| G-91 | The accrue/reverse pair — the AT_CLOSE accrual posts through the standing recurring machinery at period close and the EXACT MIRROR posts at the first day of the next period, both legs exactly once each (BR-119), the pair netting ZERO — `accounting` | Source `recurring_journals` (the 0267 §3 AT_CLOSE extension: the accrual-kind taxonomy EXPENSE_ACCRUAL/REVENUE_ACCRUAL/OTHER, the `accrual_period_key` + `reversal_scheduled_for` pair bound at runtime (the generated pair's period key + the reversal's scheduled-for date — computed, never stored columns), the `accrual_journal_id` + `reversal_journal_id` pair stamps on the template row) + the standing `JournalService` create/approve/post machinery (the DRAFT rides the EXISTING approval path from DRAFT — submit → the `none` policy's auto-approve → post through the REAL engine; the SoD law creator ≠ poster holds on the approval plane). **THE ACCRUE-AT-CLOSE RUN** (the (template, period) pair generates exactly once — the replay the typed `ACCRUAL_PERIOD_ALREADY_GENERATED`, the concurrent claim the typed sibling-owns-period rejection, the locked period and the not-due template the typed input refusals): the DRAFT lands at the period's close date carrying `reversal_scheduled_for` = the first day of the next period (the calendar law, the year boundary included). **THE PERIOD-START REVERSAL RUN** (the owed scan — every posted accrual whose reversal is due; the NOT EXISTS selection plane never re-posts): **the G-91 shape** the EXACT MIRROR of the posted accrual — every leg swapped, NOTHING else touched, Σ DR == Σ CR, the entry date the first day of the next period, the INV-013 operation component `reverse_{YYYYMM}` (the 0011 band), the `reversal_of` linkage + the pair stamp in ONE ambient transaction; the reversal NEVER posts without its posted accrual (a still-DRAFT accrual is the typed `ACCRUAL_REVERSAL_ORPHANED` + the run lists it BLOCKED — zero engine calls); the replay is the typed `ACCRUAL_REVERSAL_ALREADY_POSTED`. **G-91's golden: the pair nets ZERO on every account it touches (the mirror is exact by construction), and each leg stands exactly once — the close-checklist section folds what released, what remains, and what reverses tomorrow over the same registers.** Worked examples as pinned by `__db__/accounting/accrual-auto-reversal.db.spec` (the W-324 DB suite) + `__db__/accounting/accrual-goldens.db.spec` (the W-329 goldens DB suite): the 6,000 utilities accrual → the DRAFT at 2026-01-31 (reversal scheduled 2026-02-01) → the standing approval path → ONE journal DR 5220 6,000.0000 · CR 2130 6,000.0000; the period-start reversal → THE EXACT MIRROR DR 2130 6,000.0000 · CR 5220 6,000.0000 at 2026-02-01 (operation `reverse_202601`, the `reversal_of` link, the pair stamp) — the pair nets ZERO on both accounts; the failure pack: both replay rejections (BR-119, ZERO engine calls) · the orphan (the still-DRAFT accrual listed BLOCKED + the typed `ACCRUAL_REVERSAL_ORPHANED`) · the concurrent-skip arms · the locked-period and not-due floors | PHASE-068 |
| G-92 | The recognition entry — the performance obligation recognizes per rule (over-time ratably · milestones at explicit weights · deliverables), each slice ONE journal DR the contract position / CR revenue at the period end — `accounting` | Source `service_contracts` (the crm register — the five-step authoring's step-1 hook: an unknown/foreign contract refuses typed `RECOGNITION_CONTRACT_NOT_FOUND`, A7 parity) + the 0267 registers at kind REVENUE_RECOGNITION (the transaction price, the rule + the explicit weighted obligations with their bilingual labels, the contract-position → revenue account pair — the debit is the CONTRACT-POSITION face, the 2130 accrued account in the standing fixtures, NEVER the AR control account the INV-009 law refuses without a partner; the revenue side resolves fail-closed `PURPOSE_NOT_MAPPED`, an explicit revenue account bypasses the purpose). **THE FIVE-STEP AUTHORING** (the operational IFRS-15 layer: the contract → the obligations → the price → the allocation tie [the explicit weights' Σ = the price EXACTLY, the completeness law `SCHEDULE_GRID_INCOMPLETE`] → the recognition grid) + **THE PER-PERIOD RECOGNITION** (the standing period-run, INV-013 `allocation_schedule:{lineId}:release`, one journal per slice, the entry date the period end): **the G-92 line shape** DR the contract-position account / CR the revenue account at the slice amount — the over-time slice the ratably quotient (the residue law), the milestone slice its EXPLICIT WEIGHT, the deliverable slice its named line, Σ DR == Σ CR EXACTLY; Σ the recognition journals = the transaction price EXACTLY; the amendment is future-only (BR-118 — the posted grid immutable); **THE D-15 048 INTERFACE** (parallel-safe, never a blocker): the `reconcileProgressCertificate` hook honors a measured progress certificate that TIES into the step-5 fold, a disagreement the typed `PROGRESS_CERTIFICATE_MISMATCH` naming BOTH figures (the output-method consistency law, L2-15 — the recognition NEVER auto-adjusts). **G-92's golden: every recognition journal moves the contract position into revenue at the obligation's own period/weight, and the recognized fold ties the transaction price EXACTLY.** Worked examples as pinned by `accounting/__tests__/revenue-recognition.spec` (the W-322 unit battery) + `__db__/crm/contract-balances.db.spec` (the W-328 DB fixture) + `__db__/accounting/accrual-goldens.db.spec` (the W-329 goldens DB suite): the 12,000 platform-delivery contract recognized ratably 2026-01-01…2026-06-30 → six slices of 2,000.0000, each ONE journal DR 2130 2,000.0000 · CR 4200 2,000.0000 at its period end; the milestone arm (12,000 by explicit weights 50/30/20 → 6,000 + 3,600 + 2,400, the labels riding the lines): the "platform live" obligation (30%) → ONE journal DR 2130 3,600.0000 · CR 4200 3,600.0000 in its due period; Σ the recognition journals per register = the transaction price EXACTLY (12,000 + 12,000); the failure pack: the replayed period run → `SCHEDULE_PERIOD_ALREADY_POSTED` (BR-117, ZERO engine calls) · the A7 not-found (`SCHEDULE_NOT_FOUND` · `RECOGNITION_CONTRACT_NOT_FOUND`) · the out-of-grid period → `SCHEDULE_INPUT_INVALID` · the three-pattern ladder (STRAIGHT_LINE_UNITS refused at the recognition kind — the prepaid pattern, not a recognition pattern) · the base-currency law · the D-15 mismatch refusal | PHASE-068 |
| G-93 | The contract-balance presentation entries — the derivation stamps CONTRACT_ASSET when recognized > billed (L2-14, satisfied-but-unbilled) and CONTRACT_LIABILITY when billed > recognized (L2-17, billed-but-unsatisfied — the deferred substrate), append-only computation stamps, never journals (the derivation posts NOTHING — the D-04 monopoly unviolated) — `crm` | Source `service_contracts` (the universe — bounded at 500 contracts per run with the FULL universe count disclosed) + the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids on the contract's POSTED invoice lines (the recognized side: a deferred invoice's released slices are its recognitions, its pending tail its outstanding liability) + the contract's POSTED invoices' net (the crm cluster's own billed fold, CONSUMED read-only, never re-derived) + the APPEND-ONLY `contract_balances` register (D-03: a NEW stamped row per run, `CB-{asOf compact}-{ordinal}` from the register's own stamp count; a re-computation for the same [contract, as-of] appends a FRESH stamp, never an edit — the register IS the history; the reads idempotent per [contract, as-of] with the LATEST stamp deterministically winning). **THE DERIVATION RUN** (the bounded per-tenant computation at an as-of date, the pure domain classification at the 4dp HALF_UP money law): recognized = Σ the obligation schedules' POSTED slices through the as-of period · billed = Σ the contract's POSTED invoices' net through the as-of date → **CONTRACT_ASSET** at recognized − billed when recognized > billed · **CONTRACT_LIABILITY** at billed − recognized when billed > recognized · the ZERO case stamps NOTHING (the nil position disclosed honestly by its absence); a currency-mix contract SKIPS disclosed, never a guessed rate. **THE RPO DISCLOSURE FOLD** (the transaction price allocated to UNSATISFIED obligations with the expected timing: the weighted rules' named obligations one per pending line, the ratably window's single over-time obligation whose pending slices ARE its remaining satisfaction ladder) + **THE 048 INTERFACE HONORED** (D-15: a tie renders the honored certificate into the stamp's computation jsonb, a disagreement the typed `PROGRESS_CERTIFICATE_MISMATCH` refusal naming BOTH figures, fail-closed — zero stamps). **G-93's golden: the liability stamp = the deferred schedule's outstanding balance EXACTLY (the L2-17 direct substrate tie) and the asset stamp = recognized − billed EXACTLY — both stamped append-only with their computation provenance.** Worked examples as pinned by `crm/__tests__/contract-balances.spec` (the W-328 unit battery) + `__db__/crm/contract-balances.db.spec` (the W-328 DB suite — the golden's own pin, re-proven with the W-329 gates): contract A (the recognition model): recognized 4,000.0000 (two posted recognition slices) vs billed 3,000.0000 → the CONTRACT_ASSET stamp balanceAmount 1,000.0000 (code `CB-20260228-…`); contract B (the deferred substrate): billed 12,000.0000 − released 2,000.0000 (two posted release slices) → the CONTRACT_LIABILITY stamp 10,000.0000 = the deferred schedule's outstanding balance EXACTLY; the re-computation appends FRESH stamps (the history walk as_of-ordered, the latest winning); the RPO disclosure: 18,000.0000 over the pending ladders (4 × 2,000 + 10 × 1,000); the failure pack: the A7 not-found (`CONTRACT_BALANCE_NOT_FOUND` — unknown and foreign ids indistinguishable) · the malformed as-of → the typed input refusal · the 048 mismatch → the typed fail-closed refusal with ZERO stamps · the unknown-certificate schedule refusal | PHASE-068 |
Notes:

1. Budgeting (PHASE-028) deliberately has **no** golden row — budgets are not ledger
   documents and never post a journal (BR-051; [DOCUMENT_LIFECYCLE.md](DOCUMENT_LIFECYCLE.md)
   §3).
2. MRP runs and suggestions (PHASE-043) ride the same precedent — **no** golden row: a
   planning run (`mrp_runs` + its demand/supply lines) and its suggestions
   (`mrp_suggestions`) are replayable SNAPSHOTS over the ledger, not ledger documents;
   they never post a journal and never touch stock (INV-030 records the snapshot law).
   The goldens the phase DID add (G-47…G-49) ride the converting documents' own posting
   shapes.
3. Note custody is event-driven: journals post only on the economically effective
   transitions (collect/dishonor/return/discount, plus the initial recognition of G-24 and
   G-27); endorsement and deposit move custody without a journal (BR-047).
3. Depreciation posts only via runs — no manual asset journals (BR-042); payroll accounts
   post only via runs (BR-053); late fees post only via the engine (G-28).
4. Module invariants INV-023…INV-026 govern these rows
   ([ACCOUNTING_INVARIANTS.md](ACCOUNTING_INVARIANTS.md)); eliminations are reversible only
   by counter-entry (BR-056) and never write member books (ADR-0018).
5. **G-24…G-28 delivered mechanics (PHASE-027, migration 0038).** The note create
   journals (G-24 received / G-27 issued) are **BASE-denominated with explicit base line
   amounts** (the fx-settlement precedent — receipts post the same way): the GL is always
   base; document currencies enter via their stored rates. The allocated portion settles
   each open item at the **item's original stored rate** (INV-008) — for an allocated
   foreign note the note's stored rate must equal the item's (typed `NOTE_RATE_MISMATCH`
   otherwise; FX movement accrues to collection); the on-account portion (BR-027) posts at
   the note's own stored rate. The G-24/G-27 credit (debit for G-27) control lines carry
   the partner (INV-009(a)).
6. **FX residual at collection (G-25):** cash settles at the collection-day rate r₁ while
   the note leg derecognizes at the ORIGINAL stored rate r₀ — the residual is an explicit
   `FX_GAIN`/`FX_LOSS` line (the receipt G-06 mirror — never absorbed). The treasury money
   movement runs through the treasury store API with INV-019 exact and
   `cash_movements.source_type = 'note'`.
7. **Dishonor fee legs (G-26):** the optional bank fee posts `DR BANK_CHARGES · CR cash`
   plus a treasury movement OUT — the fee is explicit, never dropped; the reason is
   required (`DISHONOR_REASON_REQUIRED`, BR-046).
8. **Discounting (G-24 family) is base-currency-only this phase:** a foreign-currency note
   submitted for discount is rejected with typed `NOTE_DISCOUNT_CURRENCY_UNSUPPORTED` —
   the honest deferral (the phase pins no FX semantics for discounting; collect or return
   instead); documented in [TABLES/notes-installments.md](../database/TABLES/notes-installments.md).
9. **The repoint-restore algebra (G-26/RETURN):** dishonor/return restores the AR/AP open
   item **exactly** by repointing — the note's `treasury_allocations` rows are deleted and
   one consolidated row is inserted, anchored at the restore journal's control debit
   entry (required on the line by INV-009(a), anchored to outstanding 0). The ORIGINAL
   open item returns byte-equal while the new entry stays anchored, so aging never
   double-counts and `partner_balances` ties (INV-024). On-account notes have no
   allocations to repoint — the restore lands a new explicit open item.
10. **INV-013 source keys (lowercase snake_case per §4.1):** `note/post` (G-24/G-27
    create), `note/collect` (G-25 + the issued paid mirror), `note/dishonor`,
    `note/discount`, `note/return`, and `installment_line/late_fee` (G-28 — once per
    line). Every journal goes through the engine with the standard failure packs
    (`PERIOD_LOCKED`, `PURPOSE_NOT_MAPPED`, `ALREADY_POSTED`, zero residue); INV-024 and
    RC-11 (the notes register↔GL reconciliation, kind `NOTES`) are enforced and tested
    ([ACCOUNTING_INVARIANTS.md](ACCOUNTING_INVARIANTS.md) INV-024;
    [RECONCILIATION.md](RECONCILIATION.md) §1 row 11).
11. **G-33/G-34 delivered mechanics (PHASE-038, migrations 0053).** The advance control
    account and the discount income account are tenant-mapped SETTINGS (not engine
    purposes): unmapped → typed `SUPPLIER_ADVANCE_ACCOUNT_UNMAPPED` /
    `EARLY_DISCOUNT_INCOME_ACCOUNT_UNMAPPED`, zero partial writes (the payroll G-29
    loan-account precedent). The G-33 disbursement journal is BASE-denominated at rate 1
    with the treasury movement recorded through the treasury store API (INV-019 exact —
    base == the cash line); the application leg posts under source operation `apply` and
    nets the supplier's subledger. G-34 captures once per invoice (INV-013 source key
    (invoiceId, capture)); the capture verifies the treasury payment is POSTED, allocated
    onto the invoice's open item, inside the window, and ≥ the net-after-discount amount —
    the honesty floor: pay net early, then capture. SoD: an advance approves only by
    someone other than its creator; discount terms must be APPROVED (creator ≠ approver)
    before any capture posts.
12. **G-35…G-39 delivered mechanics (PHASE-039, migrations 0055–0059).** Numbering: G-35
    …G-38 were planned in the PHASE-039 document (numbering continues from G-34 shipped
    with PHASE-038); G-39 is implementation-bound — the next free golden per the decision
    register's "continue per phase doc" rule. The scrap-loss, supplier-return and
    commission accounts are tenant-mapped SETTINGS (`sales.scrap_loss_account`,
    `purchasing.supplier_return_account`, `sales.collection_commission_account`)
    following the G-33/G-34 fail-closed settings precedent (the payroll G-29
    loan-account discipline): typed unmapped rejections BEFORE any ledger work, zero
    partial writes — the RMA/SRMA stays at its pre-completion status.
    Every completion runs in ONE ambient tenant UoW: the credit note (create → approve →
    post, the CN's creator = the RMA's requester so the CN's own SoD gate forces
    completer ≠ requester — a deliberate two-person shape on the money leg), the
    disposition journal, and the terminal stamps (disposition journal's `entry_no`,
    `credit_note_id`, `posted_journal_id`) commit together or not at all; INV-013 source
    keys (`return_authorization`/`supplier_return_authorization` × operation,
    `collection_referral:commission`) make every journal exactly-once. The late-fee
    charge (L1-12) deliberately posts **no** new golden: the fee is a one-line sales
    invoice (kind CREDIT) through the invoice service's own G-04 lineage with VAT on the
    tenant-mapped fee item (`sales.late_fee_item`, fail-closed); the waiver path never
    posts — it stamps the letter's waiver trio. Worked examples as pinned by the DB
    suites (`__db__/sales/returns.db.spec.ts`, `__db__/purchasing/supplier-returns.db.spec.ts`,
    `__db__/sales/dunning.db.spec.ts`): **G-35** 2 × 60.0000 — the re-entry leg re-shelves
    2 units at the invoice line's original issue-cost snapshot (WAC 60.0000) = 120.0000;
    **G-36** 2 × 60.0000 = 120.0000 (DR scrap-loss · CR COGS — the goods never re-shelve,
    the CN's `reentryValue` stays 0.0000); **G-37** 230.0000 — the CN's gross (2 × 100.0000
    net 200.0000 + 30.0000 VAT at STD 15%): DR `AR_CONTROL` · CR cash 230.0000 with the
    OUT treasury movement 230.0000 at rate 1; **G-38** 12.5000 — 5 × 2.5000 net (NS tax,
    no VAT legs): DR `AP_CONTROL` · CR the mapped returns account 12.5000, the DN created
    POSTED against that journal, and the ship journal carrying the same 12.5000 at
    cost == price so the returns account nets to zero; **G-39** 1000.0000 × 10% =
    100.0000 (PCT_OF_COLLECTED at full settlement): DR the mapped commission expense · CR
    `AP_CONTROL` on the agency's partner. The stock-move CHECK-domain note (G-38): the
    ship leg's inventory issues ride the generic `manual_issue` source with reason
    `SUPPLIER_RETURN` — documented in [../database/DATA_DICTIONARY.md](../database/DATA_DICTIONARY.md)
    §18 (the deviation 0059 chose over widening the source CHECK).
13. **G-40…G-42 delivered mechanics (PHASE-042, migrations 0065–0066).** Numbering: the
    PHASE-042 document planned G-38/G-39/G-40 and migrations ≈0060…0066 — those numbers
    predate the 039/040/041 waves (G-35…G-39 shipped with PHASE-039; migrations
    0060…0064 with 040/041), so the honest slots are G-40…G-42 over migrations 0065/0066
    (the 0064 D-1 precedent — recorded per golden here and in
    [ACCOUNTING_INVARIANTS.md](ACCOUNTING_INVARIANTS.md) INV-028 and
    [../product/BUSINESS_RULES.md](../product/BUSINESS_RULES.md) BR-068…071). Purpose
    mapping stays fail-closed: the four new purposes land as CoA template markers
    (0065: `5125 REWORK_EXPENSE`, `5430 DOWNTIME_EXPENSE`; 0066: `5990
    PURCHASE_PRICE_VARIANCE`, `5995 STANDARD_REVALUATION` — the 0026 additive pattern);
    existing tenants map once and stay `PURPOSE_NOT_MAPPED`-closed until then (the
    CARD_RECEIVABLE precedent, DR-016-02) — an unmapped rework/downtime close rejects
    typed BEFORE any ledger work, zero partial writes. Worked examples as pinned by the
    DB suites (`__db__/manufacturing/routing-execution.spec.ts`,
    `rework-costing.spec.ts`, `downtime-oee.spec.ts`): **G-40** 3h conversion ×
    (var 25 / fixed 15) → DR `WIP` 120.0000 · CR labor 75.0000 · CR overhead 45.0000,
    with setup_variance (1 − 0.5) × 40 = 20.0000 and usage_variance (2 − 0.1 × 100) × 25
    = −200.0000 (the qty basis is the running actual qty mid-order, planned when none
    produced yet; rate_variance 0.0000 in v1 — BR-071); **G-41** 3h × (var 30 / fixed
    10) → DR `REWORK_EXPENSE` 120.0000 · CR labor 90.0000 · CR overhead 30.0000;
    **G-42** 90 min = 1.5h × (fixed 30 + var 30) = 90.0000 → DR `DOWNTIME_EXPENSE` · CR
    `PRODUCTION_OVERHEAD`. The v3.1/CR-45 standard-costing legs (L2-12) ride TWO
    existing surfaces rather than new golden rows: (a) **PPV at receipt** — when the
    received item carries an ACTIVE standard (`item_standard_costs`), the G-07 GRN
    journal's inventory debit + stock plan ride the STANDARD total (WAC layers absorb
    at standard) and the SAME journal carries the `PURCHASE_PRICE_VARIANCE` leg for
    (actual − std) × qty (DR when actual > std, CR when below — one net purpose leg per
    receipt, the GRNI precedent), while the GRNI credit always rides the ACTUAL total so
    the journal balances by construction (std debits + PPV = actual); standard-less
    items keep the legacy two-line shape byte-identical (the dual mode — pinned by
    `__db__/manufacturing/standard-costing.spec.ts`: receive 100 @ 12 over std 10 →
    inventory 1,000.0000 · PPV 200.0000 · GRNI 1,200.0000, the layers at 10.000000).
    (b) **Stock revaluation on standard activate** — `activate(id, {revaluateStock})`
    posts source `item_standard_cost`, operation `revaluate`: ONE batch journal over
    every warehouse holding the item with qty > 0 — new > old: DR inventory ×
    (new − old) × qty · CR `STANDARD_REVALUATION`; new < old: the mirror (DR
    `STANDARD_REVALUATION` · CR inventory); a zero delta (new == the previous ACTIVE
    standard) is the typed `STANDARD_REVALUATION_ZERO` rejection and a no-stock
    activation is the documented no-op (no journal). Worked: (12 − 10) × 100 = 200.0000
    up → DR inventory · CR `STANDARD_REVALUATION` (the same spec).
14. **G-43…G-46 delivered mechanics (PHASE-044, migrations 0067–0073).** Numbering: the
    PHASE-044 document planned G-47…G-50 — those numbers predate the v3.1/v3.2 scope
    extension decision that the WMS goldens take the next free slots after G-42 (the
    042 precedent), so the honest slots are G-43…G-46 over migrations 0067…0073. The
    cycle-count variance deliberately reuses the EXISTING G-13/G-14 shapes with
    `CYCLE_COUNT_LOSS`/`CYCLE_COUNT_GAIN` reasons (source `cycle_count`, one move per
    item + ONE balanced journal per document — no new golden row; the threshold
    approval is BR-075). Purpose mapping stays fail-closed: 0070 seeds the CoA template
    markers `1290 QUARANTINE_INVENTORY` + `4990 TRANSFER_PRICING_ADJUSTMENT`
    (+ `2135 CONSIGNATION_PAYABLE` where absent), and existing tenants stay
    `PURPOSE_NOT_MAPPED`-closed until they map (zero partial writes — the CARD_RECEIVABLE
    precedent). Worked examples as pinned by the DB suites
    (`__db__/inventory/wms-quarantine.spec.ts`, `wms-consignment.spec.ts`,
    `wms-kitting.spec.ts`, `wms-alerts-policies.spec.ts`): **G-43** 8 × 5.00 =
    40.0000 → DR 1290 · CR INVENTORY (release mirrors); **G-44** 20 × 7.500000 =
    150.0000 → DR `COGS` · CR 2135 (owner-stamped); **G-45** 20×3 + 30×5 = 210.0000 for
    10 kits → NO journal (kit at 21.000000/unit, same-account); **G-46** MARKUP 25% on
    a 4.00 carry → the receipt's margin leg at the explicit difference.
15. **G-47…G-49 delivered mechanics (PHASE-043, migrations 0074–0078).** Numbering: the
    PHASE-043 document planned G-44…G-46 — those numbers predate the 039–044 waves that
    consumed them (the ID_LEDGER coordination; the honest slots are G-47…G-49). The
    planning family itself posts NOTHING: MRP runs (`mrp_runs`/`mrp_demand_lines`/
    `mrp_supply_lines`) and suggestions (`mrp_suggestions`) are planning snapshots — the
    budgeting precedent (no golden row for the run itself; the JOURNAL_RULES §3 note
    records it). The three goldens ride the DOCUMENT surfaces the planning brain drives:
    G-47 through the production-order completion extension (the allocation percentages
    validated at BOM activation — `BOM_ALLOCATION_INVALID` fails closed), G-48 through the
    tolling service's five operations (1420/2136/5126 markers seeded in 0077; existing
    tenants stay `PURPOSE_NOT_MAPPED`-closed until they map), and G-49 through the MTO
    chain (the AVAILABILITY reservation holder widened in 0076 — an ATP-level hold, not a physical pick lock; the soft model is proven and declared in reservation-basis.spec test (c) + the batch-pinned delivery
    routing). Worked examples as pinned by the DB suites
    (`__db__/manufacturing/planning-goldens.spec.ts`): **G-47** a 60/40 split over 1,000
    WIP → main 600.0000 · co-product 400.0000, Σ = 1,000.0000 exactly, the co-product
    batch at its allocated cost; **G-48** issue 1,000.0000 → return 1,080.0000 = 900
    materials + 180 fee accrual + the explicit 100 yield loss → settle at EXACTLY zero;
    **G-49** the MTO chain — the DRAFT-only link, the ACTIVE PRODUCTION_ORDER hard
    reservation before the QC hold, the completion at actual cost, the delivery pinning
    the produced batch.

16. **G-50…G-51 delivered mechanics (PHASE-045, migrations 0080–0088).** Numbering: the
    PHASE-045 document planned G-50/G-51 — those slots held (the ID_LEDGER
    coordination; the 043-completion round took only BR-081, never a G slot). The hr
    cluster's ONLY ledger surfaces are the two leave-family goldens; **attendance
    records, rosters/rotations, and overtime entries are NOT ledger documents** —
    operational rows that feed PHASE-046's payroll variable lines through the
    read-side feed service (the T-10 handoff), never posting anything (the planning
    snapshot precedent — no golden rows for the registers themselves; POSTING_ENGINE
    §4.1 carries the source-key rows and the non-ledger note). Worked examples as
    pinned by `__db__/hr/leave-posting.spec.ts`: **G-50** the policy-gated period-end
    leave-accrual posting — OFF by default (the typed
    `LEAVE_ACCRUAL_POSTING_DISABLED` while the `hr.leave_accrual_posting` policy is
    unset — the BR-055 no-fabricated-defaults discipline); with 'post': DR
    `SALARIES_EXPENSE` · CR `SALARIES_PAYABLE` (the payroll family's canonical pair —
    no new purposes) at Σ (accrual_days/12 × basic/30 — the 029 EOS daily-rate
    convention, exact 4dp); the monthly law (a multi-month period is the typed
    refusal); the roster law (hired ≤ period end, not terminated before period
    start); a 0-accrual type and a zero-value run never post; exactly-once per
    (type, period month) under INV-013 (source `leave_accrual_run` ·
    `post_{YYYYMM}`) with the CC-01 replay returning the stored journal; worked:
    monthly slice 2.0000 × 2 employees (9,000 + 6,000 basic) = 1,000.0000. **G-51**
    the leave encashment settlement through the payroll payout machinery — INV-031
    at the encash boundary (days ≤ remaining, the typed refusal BEFORE the
    same-transaction decrement; the balance untouched on refusal); DR
    `SALARIES_PAYABLE` · CR CASH + the treasury movement (source `payroll_payout`,
    the EXISTING kind — INV-019 exact: movement.base == the journal's cash line);
    TERMINATED employees never encash (the 029 EOS machinery owns them); worked:
    2.50 days × 9,000/30 = 750.0000 settled, used 0 → 2.50, remaining 21.50.

17. **G-52…G-54 delivered mechanics (PHASE-046, migrations 0089–0094).** Numbering:
    the PHASE-046 document planned G-52/G-53/G-54 — those slots held (the ID_LEDGER
    coordination; the 045 wave ended at G-51). **The statutory PROFILE tables are NOT
    ledger documents** — `statutory_contribution_profiles`, `payroll_tax_brackets`,
    and `eosb_rules` are rate/rule registers (the effective-dated row-sets whose
    verification records live in the STATUTORY_VERIFICATION_REGISTER); they never
    post anything. The cluster's ledger surfaces are the runs themselves (the G-29
    fold extended by G-52/G-53's additive lines), the remittances (G-52's settlement
    leg), and the EOSB calculations (G-54). ZERO new account purposes and ZERO new
    treasury movement kinds shipped (the phase doc's risk-section law; BR-053's
    six-key pre-flight untouched). Worked examples as pinned by the DB suites
    (`__db__/payroll/run-statutory.spec.ts`, `statutory-goldens.spec.ts`,
    `eosb.spec.ts`, `payroll-compliance-reports.spec.ts`): **G-52** the KSA worked
    example — Saudi basic 10,000 + housing 2,000 → wage base 12,000 → pension
    1,080.0000/1,080.0000 + SANED 90.0000/90.0000 + OH 0/240.0000 = employee
    1,170.0000 / employer 1,410.0000, net 10,830.0000; the run's journal DR
    `SALARIES_EXPENSE` 12,000 · DR `EMPLOYER_CONTRIBUTIONS` 1,410 · CR
    `DEDUCTIONS_PAYABLE` 2,580 · CR `SALARIES_PAYABLE` 10,830; the remittance
    settlement 2,580 through the payout machinery with INV-013's double-settle
    refusal; the consolidated golden carries BOTH arms in one posted run (the
    non-Saudi OH 240.0000 employer-only) — the balanced 25,650 journal, the full
    2,820 settlement; the PIT world (tenant BH, the synthetic VERIFIED set): gross
    40,000 → taxable 35,000 → **3,000.0000** withheld through the same fold; KSA
    computes zero PIT (the honest no-bracket state). **G-53** the employer pair
    beside the employee legs in the same fold — the Saudi 1,410.0000 (1,080 + 90 +
    240), the non-Saudi 240.0000. **G-54** the OPENING true-up posts the full
    entitlement (7 years × eosBase 9,000 → 5×15 + 2×30 = 135 days → 40,500.0000);
    the PERIOD true-up posts only the delta; the zero-delta re-run posts NOTHING
    (the evidence row still records); the release mirror 27,000 − 40,500 =
    −13,500.0000 (DR `EOS_PROVISION` · CR `EOS_PROVISION_EXPENSE`); the
    CONTRACTOR override folds its own tier set (140 days → 42,000.0000); the
    termination sequence — a posted run builds the 029 provision 900 → the true-up
    aligns +48,600 → G-31 settles 900 → the 029 machinery green after. The
    INV-032 property wing pins the laws over the whole input space (fast-check,
    deterministic); the permanent race suite holds every new concurrent writer on
    the T-20 floor (the F2 payout × payout duel — one serialized window; the F3
    two-employees-one-run true-up — the SQL-side increment).

27. **G-75 delivered mechanics (PHASE-060 W-179, migration 0207 + the
    0203 registers).** Numbering: the PHASE-060 plan reserved G-75…G-76
    (the ID_LEDGER re-coordination of 2026-11-13 — the original plan's
    G-76/G-77 predate the 044 wave's consumption of those slots); G-75
    lands with its writer (the rebates plane — T-06, W-179). **The
    journal shape** (the 0025 commission-pair precedent, the standing
    PostingService seam — the posting engine NEVER touched): the period
    close posts per agreement `rebate_accrual:{rowId}:accrual` — DR
    REBATE_EXPENSE · CR REBATE_ACCRUAL at round₄(the period's qualifying
    invoiced net × the tier rate in force), the tier resolved from the
    CUMULATIVE YEARLY volume (from max(starts_on, Jan-1) through the
    period end) against the append-only scale; **the G-75 golden suite**
    pins: the liability balance = Σ the open rows exactly at each close,
    the settlement's credit note + companion release clear the settled
    rows (the post-settlement balance = Σ the remaining open rows), the
    amendment's version-in-force law (a superseded version's posted
    periods stand; the next close reads the new ACTIVE version), the
    INV-013 idempotence (the re-close skips), and the fail-closed
    PURPOSE_NOT_MAPPED floor (the unmapped tenant closes nothing). The
    qualifying volume reads the POSTED invoice lines (document-currency
    sums — the commission-base precedent's own disclosure); the
    settlement's VAT rides the plane's own resolution (the credit line
    inherits the reference line's tax code — the compliant
    price-adjustment treatment). Worked examples as pinned by
    `__db__/sales/rebates.db.spec.ts`: the 2-tier ladder [{100, 2%},
    {500, 3%}] over Jan 150×10 → cum 150 → 2% → 30.0000; Feb +400×10 →
    cum 550 → 3% → 120.0000; the settlement of the Jan row (the credit
    note 30.0000 + the release) leaves the GL balance 120.0000 = the
    open rows exactly.

28. **G-76 delivered mechanics (PHASE-060 W-184, migration 0210 + the
    0204 register).** Numbering: the PHASE-060 plan reserved G-75…G-76
    (the ID_LEDGER re-coordination of 2026-11-13); G-76 lands with its
    writer (the drop-ship chain — T-11, W-184). **The chain ladder**
    (the 0204 status floors): the link is born PO_CREATED (its PO pair
    — the creation act IS the PO generation through the EXISTING
    purchasing plane); the ship-confirm requires PO_CREATED + an ISSUED
    PO (the tenant runs their own purchasing workflow — submit →
    approve → issue; the chain never shortcuts the ladder); the billing
    bind requires SHIPPED + a POSTED invoice line carrying the link's
    own item; the cancel refuses on the immutable shipped history.
    **The journal shape** (both legs purpose-mapped — fail-closed
    PURPOSE_NOT_MAPPED through the engine's own resolution; the posting
    engine NEVER touched): `drop_ship:{linkId}:ship_confirm` — DR COGS
    · CR DROP_SHIP_TRANSIT (2196, the 0210 template marker under 2100)
    at round₄(link qty × the PO line's unit cost); **the entryDate =
    the confirm event** — THE G-76 GOLDEN: COGS recognized at the
    supplier's ship-confirm, never at order, never at billing (the
    three timestamps stay distinct on the audit chain). Worked example
    as pinned by `__db__/sales/drop-ship.db.spec.ts`: the order dated
    2026-06-10 (line 1 DROP_SHIP ×10 @ the supplier cost 55.000000 →
    the PO net 550.0000), the confirm at 2026-06-20 → the journal DR
    COGS 550.0000 · CR DROP_SHIP_TRANSIT 550.0000 with entry_date
    2026-06-20 EXACTLY, the billing at 2026-06-25 → BILLED; the second
    ship-confirm refuses (DROP_SHIP_STATE — the idempotence law); the
    unmapped-2196 tenant refuses the confirm (PURPOSE_NOT_MAPPED, zero
    residue — no marks, no journal) and the tenant-maps-once recovery
    posts; a link on the STANDARD-flagged line refuses
    (DROP_SHIP_INVALID — the chain binds only a DROP_SHIP line).

26. **G-74 delivered mechanics (PHASE-056 W-103, migrations
    0165–0173).** Numbering: the PHASE-056 plan reserved G-73…G-74 (the
    ID_LEDGER re-coordination of 2026-11-13); G-74 lands with its writer
    (the BNPL capture — T-08). **The BNPL rail is LEDGER-FREE by capture
    design**: the provider's Tamara/Tabby-style plan rides the webhook
    envelope's `data.bnpl` block (the provider's payment response — the
    honesty floor: the fee ONLY as the provider's response or a documented
    fixture, never a claimed tariff); the receipt posts the FULL amount
    through the EXISTING treasury receipt service (the provider pays
    upfront — W-101's rail unchanged); the entitled tenant's fee entry
    posts through the ONE posting engine on its own source key
    (`payment_bnpl_fee:{event}:post` — DR the purpose-mapped BANK_CHARGES ·
    CR the settlement GL at the receipt's own rate) + the compensating
    cash movement OUT on its own provenance (the cash_movements source
    vocabulary's 'payment_bnpl_fee' — the 0162 re-expression class, the
    third application this phase); the settlement statement ties
    (gross − fee = net — INV-019's own floor); the flag-off tenant
    processes the plain payment with the skip disclosed. Worked examples
    as pinned by `__db__/payments/bnpl.db.spec.ts` (the end-to-end capture
    + the settlement fixture tie 242.5000 EXACT + the INV-041 replay + the
    flag-off floor + the plan recorded verbatim).

25. **G-73 delivered mechanics (PHASE-056 W-101, migrations 0165–0171).**
    Numbering: the PHASE-056 plan reserved G-73…G-74
    (the ID_LEDGER re-coordination of 2026-11-13 — the original plan's
    G-74/G-75 predate the 044 wave's consumption of those slots); G-73
    lands with its writer (the payment reconciliation — T-06). **The
    provider rail is LEDGER-FREE by ingestion design**: the
    `payment_provider_events` ledger RECORDS before processing (the
    (provider_id, provider_event_id) UNIQUE the idempotence axis) and a
    CONFIRMED provider payment posts EXACTLY ONE receipt through the
    EXISTING treasury receipt service (D-08's one-posting-engine law —
    create → the AR open-item allocations oldest first → post; the
    settlement destination the tenant's OWN designation
    `payments.links.settlement_cash_account`, fail-closed typed when
    unmapped — the sales.late_fee_item precedent); the link's PAID
    transition is the provider event's reflection at exactly the
    processing seam (never the lifecycle service, never a client); the
    payment_links registers themselves NEVER post on their own. Worked
    examples as pinned by `__db__/payments/provider-events.db.spec.ts`
    (the INV-041 replay arms + G-73's zero-variance tie: Σ PROCESSED
    events − Σ receipts = 0, the invoice's AR open item settled to ZERO
    outstanding by the receipt's allocation) and the
    `__db__/payments/` family (the ladder + the already-paid floor +
    the forged-signature REJECT + the unconfirmed-claim IGNORE arms).

24. **G-71…G-72 delivered mechanics (PHASE-054, migrations
    0147–0152).** Numbering: the PHASE-054 plan reserved
    G-71…G-72 (the ID_LEDGER coordination; the 053 wave ended at
    G-70) — the slots held. **The tax registers are LEDGER-FREE by
    design (red line §6.3)**: the CIT provision run posts its G-71
    balanced accrual pair through the ONE posting engine's
    purpose-mapping machinery (the 0153 marker rows — 5970/2155, the
    0043 payroll law's resolve-from-day-one), and the WHT deduction
    rides the supplier-invoice posting's OWN seam (the posting
    adapter's WHT extension — the AP credit reduced, the payable
    credited, never a parallel posting path); the declaration
    documents (CIT/ZAKAT/WHT/EXCISE/STAMP), the tax calendar +
    obligations, the zatca/eta submission registers, and the
    equity-share movements NEVER post on their own (the registers
    compute and record — INV-039's immutability once FILED is the
    declaration family's own floor); **the rate-honesty law (D-05)**:
    zero numeric tax rates anywhere in the codebase — the profiles,
    rules, and registers are TENANT DATA with their cited sources
    (the REQUIRES_VERIFICATION ladder; the no-fabricated-rates grep
    check the standing proof); the adapters stay gated until the
    verification protocol completes (RISK-005/007 — the ZATCA/ETA
    production clients refuse every live call with the explicit
    UNVERIFIED error naming the unmet gate items). Worked examples as
    pinned by `__db__/tax/tax-goldens.db.spec.ts` (the proof pack's
    golden transcripts + the MANDATORY failure packs + the INV-039
    RED/GREEN pair + the cross-phase gate pack) and the
    `__db__/tax/` family (the provision spec's W-68 worksheet + G-71
    arms · the declaration spec's W-69 worksheet + INV-039 arms ·
    the withholding spec's W-70 G-72 + failure packs · the proof
    pack's RLS matrix `tax-rls.db.spec.ts` — the A1–A10 attack
    vocabulary over the fourteen family tables).

23. **G-68…G-70 delivered mechanics (PHASE-053, migrations
    0132–0146).** Numbering: the PHASE-053 plan reserved
    G-68…G-70 (the ID_LEDGER coordination; the 052 wave ended at
    G-67) — the slots held. **The ledger surfaces are the three
    depth engines' own journals** (the 050/051 pattern): the FX
    REVALUATION RUN's balancing journal + its next-period
    AUTO-REVERSAL pair (G-68 — the golden journal rules, the
    reversal_of linkage), the NETTING OFFSET journal (G-69 — the
    two-sided settlement's balanced face), and the IC PAIR's two
    tenant-local journals (G-70 — mirrored and sign-inverted, never a
    cross-tenant write); the treasury registers (the guarantees · the
    vaults + transactions · the multi-currency boxes · the banking
    columns), the forecast documents, the employee spend family (the
    custody · the travel · the per-diem · the mileage · the corporate
    cards riding the bank_statements machinery), the split allocments,
    the dual-book layer's ZAKAT reconciling entries (tenant-authored
    ONLY — the ruling (د)), the closing checklists, and the
    trade-plane registers never post on their own (the
    planning-snapshot precedent carried); the dimension engine STAMPS
    lines (the four hot slots + the jsonb bag — the completeness law
    INV-038's own substrate) and the cost-center closure is a READ
    (the recursive rollup over the existing parentId). Worked examples
    as pinned by `__db__/accounting/depth-goldens.db.spec.ts` (the
    three golden transcripts + the MANDATORY failure packs + the
    INV-038 RED/GREEN pair) and the `__db__/accounting/` family (the
    fx-revaluation spec's G-68 + auto-reversal arms · the netting
    spec's G-69 zero-sum + partial-carry arms · the intercompany
    spec's G-70 pair arms · the dimension-engine spec's INV-038
    RED/GREEN · the depth-rls matrix's cross-tenant IC attack).

22. **G-67 delivered mechanics (PHASE-052, migrations 0127–0131).**
    Numbering: the PHASE-052 plan reserved G-67 (the ID_LEDGER
    coordination; the 051 wave ended at G-66) — the slot held. **The
    workflow engine GATES documents, it never posts** (the red line
    §6.3): the golden's ledger surface is the approval CHAIN's own law
    — the self-approval block at the act, the completion law landing
    the module's APPROVED transition with `approval_step` carrying the
    chain's APPROVED step count (the bridge's parity figure), and the
    mid-chain shape leaving the awaiting document's own counter
    untouched (the chain's step stamp is the act's proof); the
    workflow tables are NOT ledger documents (zero account purposes,
    zero CoA markers, zero seeds — the engine gates the EXISTING
    submit/approve verdicts, the movements/postings stay their
    modules' own). Worked examples as pinned by
    `__db__/workflow/workflow-goldens.db.spec.ts` (the G-67 transcript
    + the mandatory failure pack — the JOURNAL_RULES §7 law) and the
    `__db__/workflow/` family (the delegation/escalation spec's G-67
    enforcement arms · the engine spec's completion law · the bridge
    spec's parity arms · the deeplink-tasks spec's act surfaces).

21. **G-64…G-66 delivered mechanics (PHASE-051, migrations 0119–0126).**
    Numbering: the PHASE-051 plan reserved G-64…G-66 (the ID_LEDGER
    coordination; the 050 wave ended at G-63) — the slots held. **The trade
    documents are NOT all ledger documents** (the 050 note-20 pattern): the
    ledger surfaces are the LC MARGIN DEPOSIT and its RETIREMENT (G-64 — the
    custody pair, with the LC fees riding the EXISTING financial-charges
    discipline on their own single-use keys), the declaration COMPLETION
    (G-65 — the duty + import VAT flowing into the existing landed-cost
    allocation through the REAL engine), and the bonded RELEASE (G-66 — the
    duty recognition; the in-bond move itself never posts duty); the
    documentary collections, the Incoterms registry, the bills of lading,
    the packing lists, the certificates of origin/conformity, the shipment
    tracking events, the duty drawback claims, and the HS/Incoterm registers
    never post (the planning-snapshot precedent): the drawback claim is a
    REGISTRY record (D-12 — the honest no-GL shape; the refund money lands
    when treasury records it, 053's surface), the collection's money lands
    through the existing receipts discipline, and the certificates' frozen
    snapshots are immutable history (a later declaration PATCH never moves a
    stored certificate). Worked examples as pinned by
    `__db__/trade/trade-goldens.db.spec.ts` (the transcripts with their
    MANDATORY failure packs — the JOURNAL_RULES §7 law) and the
    `__db__/trade/` family (`trade-lc.db.spec.ts` + `trade-lc-sweep.db.spec.ts`
    + `trade-customs.db.spec.ts` + `trade-bonded.db.spec.ts` +
    `trade-drawback.db.spec.ts`).

20. **G-62…G-63 delivered mechanics (PHASE-050, migrations 0113–0118).**
    Numbering: the PHASE-050 plan reserved G-62…G-63 (the ID_LEDGER
    coordination; the 049 wave ended at G-61) — the slots held. **The quality
    registers are NOT all ledger documents**: the ledger surfaces are the NCR
    SCRAP disposition (G-62 — the write-off; the sole bypass of the INV-035
    hold gate) and the EXTERNAL QUALITY COSTS (G-63 — the CAPA external-cost
    act + the calibration create act); REWORK/ACCEPT/RETURN_TO_SUPPLIER carry
    NO entry, the batch-less SCRAP stamps with NO journal, and the zero-cost
    in-house calibration shape carries NO entry (the honest shapes, pinned by
    the goldens); the specifications, SPC measurements, supplier scores, COA
    certificates, complaints, holds, recalls, review packs, and hazard
    registers never post (the planning-snapshot precedent). Worked examples
    as pinned by `__db__/quality/quality-goldens.db.spec.ts` (the transcripts
    with their failure packs — the JOURNAL_RULES §7 law) and
    `__db__/quality/quality-ncr.db.spec.ts` + `quality-capa.db.spec.ts` +
    `quality-calibration.db.spec.ts`.

19. **G-59…G-61 delivered mechanics (PHASE-049, migrations 0105–0112).**
    Numbering: the PHASE-049 plan reserved G-59…G-61 (the ID_LEDGER coordination;
    the 048 wave ended at G-58) — the slots held. **The work orders, plans, tasks,
    meters, readings, spares, tags, and transfers are NOT all ledger documents**:
    the ledger surfaces are the COMPLETION act (G-59 + G-60's fused issues — one
    entry, one source key) and the TRANSFER APPROVAL (G-61); a REJECTED transfer
    posts nothing; the readings' METER-trigger generations are planning acts, not
    postings. Worked examples as pinned by `__db__/cmms/cmms-goldens.db.spec.ts`
    (the transcripts with their failure packs) and `__db__/cmms/cmms-transfers.db.spec.ts`.

18. **G-55…G-58 delivered mechanics (PHASE-048, migrations 0100–0104).**
    Numbering: the PHASE-048 plan reserved G-55…G-58 — those slots held (the
    ID_LEDGER coordination; the 046 wave ended at G-54). **The WBS tree, budgets,
    allocations, EVM snapshots, and service visits are NOT ledger documents**
    (the planning-snapshot precedent — BR-095's rollup and the EVM figures are
    RECOMPUTED reads over the substrate; no golden row exists for a rollup or a
    forecast). The cluster's ledger surfaces are the sub certificates (G-55 +
    the AP linkage), the retention releases (G-56), the progress certificates
    (G-57 + the in-transaction invoice + the amortization), and the change-order
    approvals (G-58). Worked examples as pinned by the DB suites
    (`__db__/projects/projects-contracting.db.spec.ts`,
    `projects-goldens.db.spec.ts`): **G-55** gross 10,000 · 10% → the AP
    linkage DR 5140 9,000 (project-stamped) · CR 2110 9,000 (partner-stamped)
    + the hold DR 5140 1,000 (unprojected) · CR 2160 1,000 — the collector's
    9,000 = the GL project dimension EXACTLY (INV-033 green, the clause-2 pin);
    **G-56** the customer release at the accrued 4,000 (DR 1130 · CR 1155)
    beside the sub mirror (DR 2160 · CR 2110), the schedule's gates refusing
    TAKING_OVER_MISSING/DEFECT_LIABILITY_NOT_ELAPSED with payloads and zero
    residue before the release; **G-57** the fused billing gross 50,000 · 10%
    held → DR 1130 45,000 · DR 1155 5,000 · CR 4210 50,000 with the POSTED
    invoice in-transaction, INV-033 green; **G-58** +500 → DR 1160 · CR 2150
    exactly once, the ceiling re-baseline 150,000 → 170,000. **THE INV-033
    GOLDEN** rides the same world: the four-leg AC 820.3125 + 500 + 9,000 +
    625 = 10,945.3125 = the GL dimension (residual 0.0000) beside the poisoned
    world's typed refusal with the FULL per-leg payload (all-zero legs vs the
    0.0100 dimension, residual −0.0100). **THE IAS-23 CAPITALIZATION POSTING**
    (the D-11 engine — deliberately UNNUMBERED, no G slot reserved or
    consumed): source `ias_capitalization`, key `post_YYYYMMDD` per project
    window, INV-013 idempotent — DR the purpose-mapped `IAS23_QUALIFYING_ASSET`
    · CR the purpose-mapped `IAS23_BORROWING_COST` at Σ capitalized, fail-closed
    until the tenant maps the pair, the rate register REQUIRES_VERIFICATION
    (the typed `IAS23_RATE_UNVERIFIED` — never a fabricated rate, red line 5);
    the documented stop rules (the start law, the completion law, the elapsed
    law) — worked: 1,810 × 5% = 90.5000 splitting 61.0000 + 29.5000; the
    golden DR 1310 · CR 5260 at Σ 50.0000 under `post_20260301` with the rate
    snapshot 0.050000, INV-033 green (no project stamp — the capitalization is
    a balance-sheet reclassification of the borrowing cost, never a project
    cost).

29. **G-77 delivered mechanics (PHASE-061 W-194, migration 0212 + the
    0212 purpose pair).** Numbering: the PHASE-061 plan reserved G-77…G-78
    (the ID_LEDGER §2 row — G-77 the loyalty ledger balance, G-78 the
    gift-card liability); G-77 lands with its writer (the loyalty core —
    T-02, W-194). **The earn rule law** (D-02): PER_AMOUNT programs derive
    floor(totalNet / earnUnitAmount) × earnPointsPerUnit per document;
    PER_ITEM programs derive Σ floor(line qty) × earnPointsPerUnit — the
    points are ALWAYS integers (whole points, never fractions — the
    0205 score-class integer precedent). **The journal shape** (the 0025
    commission-pair + 0207 rebate-pair precedent, the standing
    PostingService seam — the posting engine NEVER touched): the earn
    posts `loyalty:{ledgerRowId}:earn` — DR LOYALTY_EXPENSE 5256 · CR
    LOYALTY_POINTS_LIABILITY 2197 at round₄(points × the program's
    valuation rate), entryDate = the sale date, INV-013 idempotent; the
    redeem posts `loyalty:{ledgerRowId}:redeem` — DR LOYALTY_POINTS_LIABILITY
    at the ledger row's own valuation stamp; the expiry sweep (W-195)
    posts `loyalty:{ledgerRowId}:expire` — DR LOYALTY_POINTS_LIABILITY ·
    CR LOYALTY_EXPENSE (the expense un-booked). **THE G-77 GOLDEN SUITE**
    pins: the per-account equation earned = redeemed + expired + adjusted
    + outstanding at every step (the fold's own derivation), the
    balance_after stamps agree with the fold at every row (the ledger's
    own ORDER proves them), the GL shadow tie (the LOYALTY_POINTS_LIABILITY
    balance = Σ the outstanding points' valuations EXACTLY — tied by
    construction: every journal posts at the SAME valuation as its ledger
    row), the redemption bound (the over-redeem refuses typed
    LoyaltyRedeemInsufficientError, never a negative balance — the
    SELECT-FOR-UPDATE tail lock inside the sale UoW the primary floor),
    and the fail-closed PURPOSE_NOT_MAPPED floor (the unmapped tenant
    earns nothing — the journal refuses, zero residue). Worked examples
    as pinned by `__db__/pos/loyalty-core.db.spec.ts`: the PER_AMOUNT
    program (10 points per 100.00, rate 0.01) over a 250.00 net sale →
    floor(250/100) × 10 = 20 points → balance 20, the journal DR 5256
    0.2000 · CR 2197 0.2000; the redeem of 5 points → balance 15, the
    journal DR 2197 0.0500; the equation 20 = 5 + 0 + 0 + 15 EXACTLY;
    the over-redeem of 16 points at balance 15 refuses typed (the A7
    shape), the balance never negative on ANY path.

30. **G-78 delivered mechanics (PHASE-061 W-197, migration 0213 + the 0213
    purpose pair).** Numbering: the PHASE-061 plan reserved G-77…G-78 (the
    ID_LEDGER §2 row — G-77 the loyalty ledger balance at W-194, G-78 the
    gift-card liability); G-78 lands with its own kind writer (the
    gift-card expiry sweep — T-05, W-197). **The expiry act** (the sweep,
    the pg-boss queue `pos.gift-card-expiry-sweep` at 03:20 UTC, the
    notes-calendar registration shape): a LOADED card whose own
    `expires_on` has passed posts its APPEND-ONLY EXPIRE row (amount = the
    remaining balance, balance_after 0, source_type SWEEP + the batch
    stamp — the 0213 CHECK's own shape), flips the register ACTIVE →
    EXPIRED, zeroes the balance, and posts **the breakage journal** —
    DR GIFT_CARD_LIABILITY · CR GIFT_CARD_BREAKAGE 4930 at the card's
    remaining balance (the unredeemed liability leaves the books as the
    documented breakage income — the 0213 purpose pair's second member,
    the slot the W-193 4910-collision re-bind reserved); a ZERO-BALANCE
    card flips its register status ALONE (no ledger row — the 0213
    amount > 0 floor; nothing to release). **The idempotence stamp is the
    register flip itself** — an EXPIRED card never re-enters the workset
    (the structural convergence, one register simpler than the W-195 lot
    walk); the INV-044 row lock serializes a racing checkout redemption
    against the sweep (the checkout that wins first spends; the sweep
    then releases what truly remains). **G-78's golden** pins: the
    GL-vs-register tie EXACT at EVERY writer (issue · top-up · checkout
    redeem · the offline over-spend reversal · the expiry) and at the
    close — the close checklist's own review item (the W-197 template
    addition) verifies against the `pos.gift-card-liability` report,
    whose `pos-gift-card-g78` block-on-fail assertion reads the SAME
    equation (the registry 155 → 156 — ALL PIN SITES TOGETHER at the
    wave). Worked examples as pinned by
    `__db__/pos/gift-card-liability.db.spec.ts`: the loaded card 30.0000
    expired at the sweep → the EXPIRE row (amount 30.0000,
    balance_after 0.0000) + the register flip + the journal
    DR 2198 30.0000 · CR 4930 30.0000; the zero-balance card flips with
    NO row and NO journal; the GIFT_CARD_LIABILITY GL balance = Σ the
    ACTIVE cards' balances at every step EXACTLY.

31. **G-79 delivered mechanics (PHASE-063 W-238 — the Islamic finance
    pack, migration 0230's registers + NO new slot: the golden lands
    ATOMIC with the T-08 writer at the same wave, the 061 D-20
    binding-at-the-delivery precedent).** Numbering: the ID_LEDGER §2
    row reserved G-79 for PHASE-063 (the murabaha non-interest
    consistency — this phase's OWN allocation; INV-045 stays
    PHASE-064's, never written here). **The pack's shape**: an
    islamic_finance_products template binds THREE pairwise-distinct
    postable account refs (cost · markup-receivable ·
    Islamic-finance-profit — the 0230 CHECK floor, re-validated
    fail-closed at authoring: colliding refs, a non-postable or
    non-ACTIVE account are the typed refusals); the contracts carry
    cost + FIXED markup + the derived schedule (the cost/markup split
    Decimal-exact at 4dp with the REMAINDER ON THE LAST installment —
    Σ = cost + markup to the cent; the murabaha identity per
    installment total = cost + markup at the SQL CHECK) + the SoD
    stamps (created_by ≠ posted_by — the 0230 posted-pair CHECK).
    **THE ONE RECOGNITION JOURNAL** posts through the STANDING
    PostingService (ADR-0007 — the posting-engine monopoly, never a
    second posting path) on the source key
    `islamic_finance_contract:{id}:post`, entryDate = the
    commencement date: DR the designated markup-receivable at cost +
    fixed markup · CR the designated cost at cost · CR the designated
    Islamic-finance-profit at markup (the customer stamp on the
    receivable line — the partner subledger rides the engine's own
    line assembly). **THE SoD LAW rides two floors**: the routes (the
    authoring plane on `localization.islamic-finance.manage`, the two
    financial acts — post + settle — on the poster key
    `localization.islamic-finance.post`, both 0231-seeded) + the
    register floor (the service refuses the contract's OWN AUTHOR
    typed `ISLAMIC_FINANCE_SOD_REFUSED` with ZERO residue — no
    journal at the source key, the register stays draft; an
    accountant posting an owner-authored contract is exactly the SoD
    shape). **G-79's golden suite pins**: every generated journal set
    is interest-free by construction (every line touches ONLY the
    product's three designated accounts — no interest-bearing purpose
    exists anywhere in the set), the receivable leg = cost + markup
    EXACTLY, the profit leg = the fixed markup recognized ONCE, Σ the
    schedule = cost + markup EXACTLY, the GL FROZEN from the post to
    the full settlement (the settle act posts NOTHING — the deferred
    markup never re-values with time; the LAST settle flips the
    contract active → completed), the INV-013 converged replay (the
    same entry id, zero new lines), and the RLS isolation of the
    instruments. Worked examples as pinned by
    `__db__/localization/islamic-finance-g79.db.spec.ts`: the murabaha
    100,000.0000 + 15,000.0000 / 6 → DR receivable 115,000.0000 · CR
    cost 100,000.0000 · CR profit 15,000.0000; the schedule 5 ×
    19,166.6667 + 19,166.6665 = 115,000.0000 EXACTLY; the full
    settlement adds ZERO entries; the tawarruq 50,000.0000 +
    7,777.7700 / 13 the same shape. **The platform ships accounting
    structures, NOT religious rulings** — the Sharia-board disclaimer
    on every surface and document is the phase doc's own boundary
    (W-239's letter).

32. **G-81…G-84 delivered mechanics (PHASE-066 W-296 — the goldens
    canon wave: the 0256 + 0258 + 0259 purpose pairs + the
    0249/0250/0252 registers; ZERO new migration slots — the goldens
    land ATOMIC with the canon writer over the W-288…W-295 machinery,
    the 061 D-20 / 063 W-238 binding-at-the-delivery precedent).**
    Numbering: the ID_LEDGER §2 066 row reserved G-81…G-84 +
    BR-109…BR-113 at the W-286 foundation (D-09 — each ATOMIC with
    its writer wave, لا كتابة خارجها); the four goldens bind here with
    the canon rows + this note; the five BRs bind in BUSINESS_RULES
    (BR-109 the impairment reversal cap · BR-110 the provision
    recognition gate · BR-111 the grant forfeiture flip · BR-112 the
    HFS reversal cap · BR-113 the ECL worksheet law) the SAME
    increment. **The G-80 slot stays EXCLUDED BY DESIGN** (the 063
    shift's own record — the next free G was G-81, never a
    renumbering). **The D-04 posting-engine monopoly holds across the
    whole family** (INV-001, cited not re-numbered — D-09's NO INV
    letter, INV-046 stays free): every measurement journal — the
    impairment loss/reversal (G-81/G-82), every provision movement
    (G-83), the ECL charge/release (G-84) — rides the STANDING
    PostingService at its registered source keys under INV-013
    idempotency, NEVER a direct journal INSERT; the append-only
    ledgers ride D-03 (corrections are reversing movements, never
    edits — the no-last-write-wins law). **The worked examples are the
    writer waves' own live DB suites** (the shapes proven live at
    W-290/W-292/W-294 and rendered at W-295 — the canon rows cite the
    fixtures verbatim): the W-290 CGU walkthrough (carrying 20,000 →
    the 7,500 loss → the capped 2,500 reversal) pins G-81 + G-82 with
    their failure packs (the no-checklist, D-05-evidence, SoD,
    double-post and unmapped-purpose refusals, each ZERO residue);
    the W-292 provisions walkthrough (the seven-fact ledger folding
    to zero) pins G-83 + the BR-110 gate; the W-294 ECL walkthrough
    (the 2,300 charge → the 200 release) pins G-84 + the BR-113
    refusal; the W-295 disclosure contracts render the walks with the
    engine's own entry nos + the block-on-fail laws (the sign law,
    the walk-tie). The family's own worked example for the
    asset-plane arm (a posted IAS 36 ASSET test with its 4,000 loss
    journal) rides the W-295 disclosure suite's dedicated tenant.

33. **G-85…G-88 delivered mechanics (PHASE-067 W-314 — the goldens
    canon wave: the 0260…0263 purpose families over the ELEVEN
    0260…0264 registers; ZERO new migration slots — the goldens land
    ATOMIC with the canon writer over the W-303…W-311 machinery, the
    066 W-296 binding-at-the-delivery precedent).** Numbering: the
    ID_LEDGER §2 067 row reserved G-85…G-88 + BR-114…BR-116 at the
    W-302 foundation (D-11 — each ATOMIC with its writer wave, لا
    كتابة خارجها); the four goldens bind here with the canon rows +
    this note; the three BRs bind in BUSINESS_RULES (BR-114 the PPA
    completeness gate · BR-115 the designation-gated hyperinflation ·
    BR-116 the XBRL export block) the SAME increment. **The D-04
    posting-engine monopoly holds across the whole family** (INV-001,
    cited not re-numbered — D-11's NO INV letter, INV-046 stays free;
    INV-026 cited for the NCI reconciliation reuse, never re-numbered
    [D-10]): every ownership journal — the acquisition entry (G-85),
    every SBP vesting slice + the cash-settled remeasurements (G-86),
    every DB service/interest pair + the reserve remeasurement (G-87),
    the net-monetary posting (G-88) — rides the STANDING
    PostingService at its registered source keys under INV-013
    idempotency, NEVER a direct journal INSERT; the append-only
    ledgers ride D-03 (corrections are reversing movements, never
    edits). **The worked examples are the writer waves' own live DB
    suites** (the shapes proven live at W-304/W-306/W-307/W-309 —
    the canon rows cite the fixtures verbatim): the W-304 combination
    walkthrough (net identifiable assets 3,700,000 vs consideration
    10,500,000 → the 6,800,000 goodwill journal + the 066 register
    landing + the elimination entry; the PARTIAL arm 7,540,000 +
    740,000; the bargain arm 1,200,000 with no goodwill) pins G-85 +
    the BR-114 refusal (the incomplete allocation zero-residue) + the
    zero-partial-writes pack; the W-306 SBP walkthrough (the
    125,000 grant in 31,250 slices → the VESTED 125,000 tie; the
    forfeiture reversal at the unvested slice alone; the
    cash-settled remeasurement ladder 10,000 → 12,000 → 9,000) pins
    G-86 + the IFRS 2.13 equity-refusal; the W-307 DB walkthrough
    (the three runs 100,000 → 250,000 → 300,000 with the P&L pair +
    the reserve arms + the read-only payroll EOS reconciliation
    190,500 beside the 300,000 position) pins G-87 + the D-05
    evidence refusal; the W-309 hyperinflation walkthrough (the
    index walk 100.00 → 150.00 → 200.00, the historical net 90,000 →
    the restated 146,666.6667 → the 56,666.6667 net-monetary loss
    journal, the second run folding the SAME figures) pins G-88 +
    the BR-115 designation gate (the un-designated economy refused
    zero-residue); the W-311 XBRL layer's export block (BR-116) rides
    the same increment's BUSINESS_RULES row. The RLS teeth of the
    family (A2/A7 on every surface) are pinned at each writer's own
    suite + the W-314 extension (the designation gate under a
    different tenant + the XBRL export block under RLS).
34. **G-89…G-93 delivered mechanics (PHASE-068 W-329 — the goldens
    canon wave: the 0267…0270 registers + the two invoice-line
    extensions over the W-320…W-328 machinery; ZERO new migration
    slots — the goldens land ATOMIC with the canon writer, the 066
    W-296 / 067 W-314 binding-at-the-delivery precedent).** Numbering:
    the ID_LEDGER §2 068 row reserved G-89…G-93 + BR-117…BR-120 at the
    W-319 foundation (D-08 — each ATOMIC with its writer wave, لا
    كتابة خارجها); the five goldens bind here with the canon rows +
    this note; the four BRs bind in BUSINESS_RULES (BR-117 the
    exactly-once period-slice guard · BR-118 the future-only amendment
    · BR-119 the reversal exactly-once paired · BR-120 the metered
    rating floor) the SAME increment. **The D-04 posting-engine
    monopoly holds across the whole family** (INV-001, cited not
    re-numbered — D-08's NO INV letter, INV-046 stays free): every
    schedule journal — the deferred release (G-89), the prepaid
    amortization (G-90), the recognition entry (G-92) — rides the
    STANDING PostingService at the INV-013 source key
    `allocation_schedule:{lineId}:release`, NEVER a direct journal
    INSERT; the accrual pair (G-91) rides the STANDING recurring
    machinery through the same engine (`reverse_{YYYYMM}` on the 0011
    operation band); the contract-balance derivation (G-93) posts
    NOTHING — its stamps are presentation-register entries, the
    append-only D-03 discipline. The invoice-posting legs (the J-DEF
    deferred credit · the J-PRE prepaid debit) ride the invoices' own
    standing `sales_invoice:post`/`supplier_invoice:post` entries —
    never a forked path. **The worked examples are the writer waves'
    own live suites** (the shapes proven live at W-320…W-328 — the
    canon rows cite the fixtures verbatim) **+ the W-329 goldens DB
    family** `__db__/accounting/accrual-goldens.db.spec` (8/8 over real
    PostgreSQL 16 on a narrow module — the W-324 precedent: each
    golden's exact journal-line shape asserted at the real engine, the
    writer fixtures' own numbers consumed verbatim): the deferred
    walkthrough (the 10,000 subscription releasing 3,333.3333 +
    3,333.3333 + 3,333.3334 over Feb–Apr, DR 2130 / CR 4200, the
    replay + the past-period amendment + the future-only re-grid)
    pins G-89 with the BR-117/BR-118 rejections; the prepaid walkthrough
    (the 12,000 premium amortizing at 1,000/slice, DR the expense
    face / CR the caller-bound prepaid-asset position) pins G-90; the
    accrual walkthrough (the 6,000 utilities pair, the exact mirror
    at 2026-02-01, the pair netting zero, the orphan) pins G-91 + the
    BR-119 rejections; the recognition walkthrough (the 12,000 ratably
    Jan–Jun at 2,000/slice + the milestone arm 6,000/3,600/2,400,
    DR 2130 the contract-position face / CR 4200) pins G-92; the
    contract-balance walkthrough (the asset 1,000 + the liability
    10,000 = the deferred outstanding EXACTLY, the append-only stamps,
    the RPO 18,000) pins G-93 at the W-328 DB suite re-proven with the
    W-329 gates. The RLS teeth of the family (A2/A7 on every surface +
    the A4 linkage arm + the composite-key law) are pinned at the
    W-329 cross-tenant suite `__db__/isolation/accrual-family-rls.db.spec`
    (7/7: the seven new tables + the two extensions, the neighbor's own
    plane green and the owning tenant's rows invisible under RLS).
