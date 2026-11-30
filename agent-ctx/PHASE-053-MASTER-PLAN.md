# PHASE-053 Master Plan — Accounting Depth & Treasury (العمق المحاسبي والخزينة)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-053.md`
(T-01…T-17 are the canon task spine; this plan keeps those numbers and adds T-00).
Register: CR-23 · Wave 3 / Stage 14 — the SECOND phase of Stage 14 (Platform
Depth); the opening phase 052 (CR-22) closed as delivery at the tag
`phase/052` before this phase opens.

Authority chain: PHASE-053.md → [CR-23](../docs/planning/COMPLETENESS_REGISTER.md)
→ the delivered baseline (the posting engine + its 8-step verification + the
decimal discipline — audit §21, do not touch · the multi-currency core with the
G-19 minimal revaluation behavior · the consolidation platform-plane reader
(multi-entity, never altered) · the PHASE-008 treasury cluster (cash accounts ·
the append-only movements INV-019 · receipts/payments/allocations INV-016 ·
expense claims BR-023 · transfers G-12 · shifts BR-021 · statement import
BR-022 · the FX settlement surface) · the PHASE-052 workflow engine (the
WorkflowGateway contract + the chains + the inbox + the timeline) · the
cost_centers parentId substrate · the accounts purpose-mapping CoA machinery ·
the pg-boss scheduler + the standing sweeps · the notifications inbox with its
category union · the RLS isolation substrate · the AR/EN i18n discipline · the
⌘K palette · the 045/048/050/051/052 board and data-slot conventions) → the
ID_LEDGER's 053 reservations (**G-68…G-70 · INV-038 — NO BR reservation for
this phase**, re-coordinated 2026-11-13 per the ledger's own note) → this plan.

**Status: APPROVED BY THE OWNER'S DISPATCH 2026-11-30 (recorded at §1a —
سابقة 046/047/048/049/050/051/052: the plan approved as it stood, the five
§7 open inputs ruled (أ)…(هـ); the implementation waves W-52…W-66 OPEN on the
approved base `f9c6fae`; the approval is a launch authorization, NEVER
production approval; تسليم لا قبول).** This plan's evidence envelope:
`audit-evidence/phase053-plan/`
(every log same-session, the SIXTY-FOURTH consecutive wave — the owner's
standing record counts sixty-three consecutive same-session waves through the
052 closure: the 052-plan wave the fifty-fourth, W-43…W-51 the fifty-fifth
through the sixty-third; this wave is the next of them). **The dispatch's
standing orders carried verbatim: «عند الانتهاء من أي خطوة ادفعها إلى
المستودع» (every completed step pushed at its own commit) · «تسليم لا قبول»
— delivery, never acceptance, never production approval — binds this plan and
every wave it governs.** The dispatch's FIRST clause was executed before this
plan's first line: **the PHASE-052 verification** (§0b below — the closure
verified at the tag, the tree reconciled, the completion report's ten
criteria read against the delivered artifacts). The 052 completion report §7
handoff is THIS PLAN'S DECLARED BASE (§0b): the treasury operations (the FX
revaluation runs, the netting documents, the intercompany vouchers) gate
their posting through the approval chains delivered in 052. The continuity
rules are carried as §0c; the reservations law — «لا كتابة خارجها» — is
carried as red line §6.16.

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

The owner's standing law from the 049 program: «البعيد مصدر الحقيقة الوحيد،
وكل موجة تبدأ بالتحقق أن المحلي = البعيد قبل أول سطر» — the remote is the
single source of truth, and every wave begins by verifying local = remote
before the first line. **This session executed exactly that, first:**

- **The remote verified first:** `main @ 9f6681c5df42…` = the tag `phase/052`
  (annotated `568814d` peeling to `9f6681c` — the W-51 archive head, the
  owner's launch dispatch base exactly as reconciled — the closure completed
  with the archive `ERP_PLATFORM_PHASE052.zip` (5,102 entries, every member
  byte-verified) and the full sweep 325 · 4,642); `phase/051` @ `c5175ff`
  (annotated `38b444e`) · `phase/050` @ `01f61a7` (`76dda77`) · `phase/049` @
  `41c3701` (`1fd74e9`) · `phase/048` @ `ba459ff` (`d46fa87`) · `phase/047` @
  `5b73bd1` (`90fd428`) · `phase/046` @ `4ddb39f` (`88568da`) in place,
  untouched — **the six annotated predecessors' identifiers + the 052 tag
  intact — the SEVEN anchors** (the owner's standing rule, to be re-proven by
  this session's history-secrets run: all SEVEN anchors walked, 0 violations).
- **THE WORKING TREE RECONCILED TO THE REMOTE** (this sandbox's recovery, the
  ELEVENTH environment reset, disclosed): the sandbox restore carried the
  052-era tree with NO git metadata (every `.git` directory wiped — the
  sandbox's checkpoint system is a separate outer repo with UUID-message
  commits, never the project's history). The recovery: `git init` in the
  working tree + `git remote add origin <the GitHub remote, kasem520000/
  ERP_Sys>` + `git fetch origin main --tags` + `git reset --hard origin/main`
  — **HEAD = the remote HEAD = `9f6681c`, the tree clean at HEAD: ZERO
  content differences, ZERO missing files, ZERO untracked leftovers** (the
  only ignored entries this session's own fresh `node_modules`).
- **The PHASE-052 verification (the dispatch's first clause, executed before
  the plan's first line):** the closure head is the archive head (the W-51
  step-3 commit `9f6681c` = the tag `phase/052`'s peel); the completion
  report `reports/PHASE-052-COMPLETION.md` records the ten acceptance
  criteria ALL CLOSED with the wave ledger W-43…W-51 (every step pushed at
  its own commit — the standing order honored across the phase); the final
  constants re-read against the tree this session: the chain **131** (131 SQL
  files · 131 journal entries — verified) · the drift **366 = 366** ·
  ROUTE_PERMISSIONS **1,222** + SESSION_ROUTES **31** (the tsx recount this
  session — the W-51 figure standing) · the report registry **128** · the RLS
  catalog **360** · the DB suite **325 files · 4,642 tests** (the roster
  verified against the tree this session: 325 spec files EXACT) · i18n
  **7,748 = 7,748** + mobile **371** · implemented **G 67 · INV 37 · BR
  108**. **VERDICT: PHASE-052 delivered without errors — the closure
  verified.**
- **Env-prep (this session's environment recovery, disclosed):** node
  v24.22.3 + pnpm 9.15.9 (installed via `npm i -g pnpm@9.15.9`, the exact
  pinned version — the corepack EACCES precedent) + the workspace install
  re-run (store-cached, 27.6s); the embedded-PG16 binaries present with the
  install (initdb · pg_ctl · postgres verified); **the chromium 1248 pair
  provisioned BEFORE the runs** (the same dated disclosure as the 051/052
  plan waves: this sandbox's playwright cache carried only the 1200 pair —
  playwright-core@1.64.1's own browsers manifest requires 1248; both pairs
  now provisioned) — 0 skipped on every run below.
- **THE LAW STANDING FOR EVERY 053 WAVE:** each wave's first act — before any
  edit — is the local-vs-remote verification (the fetch, the HEAD comparison,
  the clean-tree check), recorded in that wave's gate record (عرف 049 option
  (a) carried: the evidence README is the wave's gate record;
  `docs/planning/PHASE_ACCEPTANCE_CRITERIA.md` §PHASE-053 is the accumulation
  place). A wave never opens on an unreconciled tree.

## 0b. The owner's 052 closure + THE PHASE-053 LAUNCH DISPATCH (the declared base — carried into every wave)

The 052 program closed **PHASE-052 as DELIVERY** at the tag `phase/052` @
`9f6681c` — W-43…W-51 delivered under the owner's standing push-each-step
order, the closure report recording the phase's final constants (the chain
131 · the drift 366 · ROUTE_PERMISSIONS 1,222 · the report registry 128 · the
RLS catalog 360 · the DB suite 325 · 4,642 · i18n 7,748 + mobile 371 ·
depcruise 2,339 · 17,487 · implemented G 67 · INV 37 · BR 108) and the
honest catches disclosed across the phase (the W-44 double-gate · the W-44
module DI bug — the explicit @Inject law · the journal's 2X amount law · the
W-47 stranded-act gap · the W-49 environment reset (the tenth) · the W-51
phantom SESSION_ROUTES correction).

The dispatch then launched PHASE-053 with the master-plan-first law (سابقة
049-W0/050-W0/051-W0/052-W0) and **the 052 completion report's §7 handoff
stands as the declared base — binding on this plan:**

1. **The approval gating (the FIRST consumption of 052):** the treasury
   operations — the FX revaluation runs, the netting documents, the
   intercompany vouchers — are approval-gated documents that gate their
   posting through the WorkflowGateway contract + the chains delivered in
   052 (this plan's D-10; the trigger registry widening is §7 (ج)).
2. **The event bus:** the outbound WorkflowEvent bus family emitted in 052
   is the ingestion surface PHASE-055 turns into public webhooks — 053
   emits no new bus topics of its own (the treasury documents ride the
   existing `workflow.instance.*` lifecycle through the chains).
3. **The G-68 slot:** the 052 closure's ID_LEDGER flip moved the checker's
   self-test probe (7) to **G-68/PHASE-053, claimant PHASE-054** — this
   phase's first golden is the reserved G-68 (the FX revaluation balancing),
   and the probe's fixture moves again only at this phase's closure flip.

## 0c. The continuity rules (the owner's standing list — carried verbatim, binding on all 053 waves)

1. **Same-session evidence:** sixty-three consecutive waves through the 052
   closure; this plan wave is the **SIXTY-FOURTH**; every evidence log in
   `audit-evidence/phase053-*/` is this session's own run — never inherited,
   never replayed from cache (the typecheck cache-hit class is replaced with
   the force/plain re-run and disclosed).
2. **Prior isolation + the two-headed protocol:** the pre-isolation mandate
   (the time-sensitive isolates run standalone BEFORE any heavy envelope in
   every DB wave) + the two-head protocol at every flake appearance (both
   heads re-proven, ALL logs kept, the disclosure at the claim site) — the
   standing isolate set: **the SEVEN** (soak · fcm · email · the cmms sweep
   · the quality calibration sweep · the trade expiry sweep · the workflow
   escalation sweep — the 052 W-45 seventh) + any new time-sensitive sweep
   this phase ships (the guarantees expiry sweep — declared at §3 W-60, the
   EIGHTH standing isolate from its wave).
3. **The identifiers + the tags protected:** the six annotated predecessors'
   identifiers (`phase/046` = `88568da`→`4ddb39f` · `phase/047` =
   `90fd428`→`5b73bd1` · `phase/048` = `d46fa87`→`ba459ff` · `phase/049` =
   `1fd74e9`→`41c3701` · `phase/050` = `76dda77`→`01f61a7` · `phase/051` =
   `38b444e`→`c5175ff`) + the 052 tag (`phase/052` = `568814d`→`9f6681c`) —
   دائمة لا تُمسّ; every history-secrets run samples all SEVEN anchors;
   every wave's §0a verifies them.
4. **The cumulative archive law:** أرشفة الأرشيف ممنوعة — the standing zips
   are never re-zipped; the evidence archive is ADDITIVE-ONLY (new files
   only; no moving, no deleting, no renaming of any existing evidence
   directory); the NINETEEN standing zips 034_FINAL…052 verified untouched
   at this phase's own closure.
5. **RISK-033 at EIGHT incidents:** ZERO new across 052 (W-43…W-51); the
   register row stays OPEN and **closes only by the owner's order** — never
   a closure criterion for 053; any new appearance is named, root-caused,
   two-head re-proven, and counted at the claim site.
6. **The standing recalls, as transferred in the 052 completion report §6
   (never restated narrower, never folded):** **the platform-wide @Inject
   latent class** (the other sweep-registering modules with plain
   constructors degrade silently under vitest's esbuild transform — a
   candidate follow-up, NOT this phase's scope) · **the pnpm-shim law**
   (the DB harness's `spawnSync("pnpm")` needs the shim on corepack-only
   PATHs — every fresh environment, before the DB family runs) · **the
   deep-link expiry default (72h)** is a declared interpretation, not a
   tenant setting · RISK-033 at EIGHT, ZERO new.
7. **The probe-7 fixture standing:** `check:id-ledger --self-test` probe (7)
   stands at **G-68/PHASE-053, claimant PHASE-054** (the 052 closure's
   EIGHTH move); this phase's closure flip moves it again — the NINTH move
   → G-71/PHASE-054, claimant PHASE-056 (the W-15 precedent; verified
   against the tool at the closure, never assumed).

## 0. Inputs consumed (the plan-first reads — one focused pass over the `9f6681c` head, 2026-11-29, this session)

1. `docs/implementation/phases/PHASE-053.md` — the canon scope: the seventeen
   in-scope items (the v3.0 core eleven + the v3.1/CR-46 employee-spend
   three (L1-07 travel residual · L1-08 mileage · L1-09 corporate cards) +
   the v3.2/CR-50 two (R-02 dual-book · R-07 intercompany trade)); the
   effort note ~8–11 weeks; the seven acceptance-criteria families §6.
2. `docs/planning/ID_LEDGER.md` — the 053 row: **G-68…G-70 · INV-038 — NO BR
   reservation** (the original G-69…G-71/INV-037 re-coordinated 2026-11-13;
   the reserved wordings are the canon — لا كتابة خارجها).
3. `reports/PHASE-052-COMPLETION.md` §5/§6/§7 — the event-bus topic list
   (055's surface), the open-items log, the handoff (this plan's §0b).
4. `apps/api/src/db/schema.ts` — the journal_lines shape (the existing
   dimensions: partnerId · itemId · costCenterId · taxCodeId · projectId —
   the extension's additive floor), the journal_entries shape (the book-tag
   slot), the cost_centers parentId substrate, the cash_accounts shape (the
   banking-columns extension floor), the cash_movements INV-019 discipline.
5. `apps/api/src/modules/treasury/` — the delivered 008-cluster services
   (receipt/payment/transfer/bank-rec/statement-import/petty-cash/shift/
   expense/allocation/fx-settlement): the new registers extend this module,
   never parallel it.
6. `apps/api/src/modules/workflow/` — the WorkflowGateway contract + the
   engine (the trigger registry's CLOSED four-member set at the 0127 floor —
   the widening is §7 (ج)).
7. `apps/api/src/modules/consolidation/` — the platform-plane reader (the
   intercompany pairing's substrate — reused unchanged, G-70's own law).
8. The gap-analysis entries §3 A-01…A-15 · §12 T-01…T-13 · §4 S-19 · §28.1
   PP-05/PP-09 · §29 DF-55 · L1-07/08/09 · R-02/R-07 — the evidence base
   the phase doc cites (the business-value anchors, never re-derived here).
9. The standing constants re-verified this session (§0a) — the fingerprint
   baseline for §2.

## 1. Settled design decisions (from the plan-first reads — binding for all waves, amendable only by the owner's dated dispatch)

- **D-01 THE HONEST SLOTS:** the phase doc §4's `0094–0100` numbering is
  stale by its own note ("exact numbers are assigned at implementation time
  as the next free sequence"); the journal ends at `0131` (idx 130 —
  verified). The 053 slots are **0132…0142** — ELEVEN, not the doc's seven:
  the v3.1 employee-spend family and the v3.2 dual-book/IC-trade additions
  grew the scope ~60% and the slot count grows with it honestly (the
  048/049/050/051/052 D-02 precedent). The composition at §2.
- **D-02 THE MIRRORS:** +22 tables (the doc's own sixteen + the v3.1 four
  (travel_requests · per_diem_policies · mileage_rates · corporate_cards) +
  the v3.2 two (accounting_books · ic_trade_links)) — SQL + Drizzle +
  `ENTITY_CATALOG.md` rows **360 → 382** + `tables.registry` + the RLS
  registry + the A-suite extension over every new table (the generated
  isolation arms, the 1,999 → 2,035 precedent's own growth).
- **D-03 THE KEY NAMESPACE:** the phase doc §4's letter is ALREADY the 0060
  law's shape — **+14 keys across `accounting.*` and `treasury.*`**
  (dimensions · revaluation · netting · intercompany · segments · period
  close/compare · forecasts · position · guarantees · vaults · transfers ·
  reconciliation · custody · travel/cards) — **the drift 366 → 380,
  zero-drift from the first increment** (the matrix §3 row + the 0142 §5
  seed, both sides together). No `platform.*` deviation to rule this time —
  the 052 (ب) precedent's law already satisfied by the doc's letter.
- **D-04 THE FLAGS:** **TWELVE feature flags** — the doc §4's eight
  (`accounting.dimensions` · `accounting.revaluation` · `accounting.netting`
  · `accounting.intercompany` · `treasury.forecasts` · `treasury.position`
  · `treasury.guarantees` · `treasury.vaults`) + the four the v3.1/v3.2
  scope additions carry (`treasury.travel` · `treasury.cards` ·
  `accounting.dualbook` · `accounting.ic_trade` *(the F1 dated correction, 2026-11-30: the plan's original letter spelled `ic-trade`; the entitlements key-shape floor (0122's CHECK) admits underscore segments only — the hyphen 23514-ed the provisioning path at W-52's first full-envelope run; renamed at every site)* — on **business+enterprise
  at the declared neutral zero, STARTER NONE** (the plan-entitlement
  convention; the 0130 pattern).
- **D-05 THE DIMENSION SHAPE (A-01):** `analytic_dimension_definitions`
  (tenant-defined, bilingual, kind HOT|BAG, the values registry as a jsonb
  list on the definition — ONE table, the doc's own count) + the
  `journal_lines` additive extension: **the FOUR platform hot slots as
  dedicated indexed uuid columns** (`department_id` · `region_id` ·
  `channel_id` — the definition-bound value registries — plus `employee_id`
  on the employees registry) **+ the `dimensions` jsonb bag** for every
  tenant-defined BAG dimension ({definitionCode: valueId}); the
  completeness law (INV-038) reads the **`accounts.required_dimensions`
  jsonb** (the additive column family on accounts — the doc's "2 column
  extensions" undercounts its own scope: THREE extension families declared
  honestly (journal_lines · cash_accounts · accounts)); the
  budget-availability enforcement option (A-11) rides the existing
  budgeting engine's availability reads at posting when configured —
  BR-051's advisory surface becomes enforceable per-account, never
  global.
- **D-06 THE HIERARCHY SHAPE (A-02):** `cost_center_hierarchies` — the
  transitive-closure table (ancestor_id · descendant_id · depth) maintained
  on write over the existing `cost_centers.parentId` (the recursive
  aggregation reads the closure, never a runtime walk) + the materialized
  rollup snapshot (the same table's SNAPSHOT rows refreshed at close — no
  second table; the doc's "materialized rollup snapshots" served by the
  closure's own refresh); the three-level acceptance scenario (§6 #3) over
  the recursive test.
- **D-07 THE FX REVALUATION ENGINE (A-03, G-68):** `fx_revaluation_runs` +
  `fx_revaluation_lines` (per-account unrealized gain/loss by currency,
  computed at the period-end rates from the delivered FX core) +
  `fx_hedge_contracts` (S-19/DF-55 — the hedge positions netting into the
  runs); **G-68: every run's lines balance EXACTLY (the Σ DR = Σ CR law)
  and the run's journal posts through the golden journal rules**; **the
  auto-reversal lands in the NEXT period as the run's own paired entry**
  (the reversal_of linkage — the platform's existing reversal machinery,
  never a parallel one); **the default stays OFF** — the settings key
  `accounting.fx_revaluation_enabled` (fail-closed false, the G-19 policy
  preserved; a tenant's enablement is tenant DATA, never a seed); the FX
  exposure report reads AR/AP/cash positions by currency (the reports
  contract `accounting.fx-revaluation`).
- **D-08 THE NETTING LAW (A-09, G-69):** `partner_netting_documents` +
  `partner_netting_applications` — the AR/AP offset for dual-role partners:
  **every application is a PAIRED subledger application on both sides**
  (the AR document's application row + the AP document's application row,
  one transaction) and **G-69: a netting document's applications sum to
  ZERO on both subledgers** (the AR applications' Σ = the AP applications'
  Σ = the document's net figure); partial application supported (the
  remaining balances age on); currency handling: the netting document
  carries ONE currency (the partner's settlement currency) — mixed-currency
  pairs convert at the document rate with the FX difference riding the
  platform's realized-FX account mapping (never a fabricated rate); period
  guards: both sides' open items must be in OPEN periods (the typed
  PERIOD_CLOSED refusal).
- **D-09 THE INTERCOMPANY PLANE (A-10, G-70):** `intercompany_vouchers` +
  the pairing columns — **the paired per-tenant journals through the
  consolidation platform-plane reader UNCHANGED**: the IC AP journal in one
  tenant, the IC AR journal in the counterparty tenant, **mirrored and
  sign-inverted (G-70), posted as TWO independent tenant-local postings
  coordinated by the voucher's pair record — ZERO cross-tenant writes**
  (the RLS invariant preserved; the dedicated cross-tenant attack test is
  acceptance #1's own arm); the counterparty resolution rides the
  consolidation group registry (the existing multi-entity substrate); the
  voucher is approval-gated (D-10) before either leg posts; both legs post
  ATOMICALLY at the pair level (the pair record's CAS — one leg never
  orphans).
- **D-10 THE APPROVAL GATING (the 052 handoff's FIRST consumption):** the
  three approval-gated treasury documents — **the FX revaluation runs · the
  netting documents · the intercompany vouchers** — bind the WorkflowGateway
  contract and gate through the 052 chains: **the trigger registry widens
  from the CLOSED four-member set (manual_journal · purchase_order ·
  change_order · duty_drawback_claim) with the THREE new members**
  (`fx_revaluation_run` · `partner_netting_document` ·
  `intercompany_voucher`) — the 0127 floor's own CHECK constraint ALTER at
  the 0136 slot (additive, the 0117/0123 source-shape precedent's class);
  **the widening AMENDS the 052 ruling (ج)'s closed set and is therefore
  §7 (ج)'s own open input** — the owner rules the exact member list at
  approval; the legacy approval-policy path stays for every document type
  outside the ruled set (the bridge's compatibility law).
- **D-11 THE FORECAST ASSEMBLY (A-08, T-01/T-02):** `cash_flow_forecasts` +
  `cash_flow_forecast_lines` — the forecast document assembled from the
  **AR/AP aging** (the open items' due-date buckets), the **recurring
  entries** (the existing recurring-journal machinery's schedule), and the
  **budget schedules** (the budgeting module's period figures — A-15's feed,
  never the what-if scenarios (057's)); the daily cash-position computation
  (T-02) is the per-account · per-currency drill-down over the cash
  movements + the open items (the dashboard's own reads — the reports
  contract `treasury.cash-position`); the forecast vs actual variance read
  (the surface's aging).
- **D-12 THE TREASURY REGISTERS (T-03…T-08):** `bank_guarantees`
  (issue/expiry/margin tracking + **the expiry alerts into the notifications
  system** — the guarantees expiry sweep joins the standing isolate set as
  the EIGHTH from its wave, the 05:30 cron class + the 30/14/7/1 ladder
  precedent) · `vault_registers` + `vault_transactions` (the safes with
  custody assignment + the multi-currency cash boxes — the balances per
  currency per box with the decimal discipline preserved (ADR-0009); the
  movements ride the cash_movements source widening, never a parallel
  ledger) · **the `cash_accounts` banking columns** (IBAN · SWIFT · bank ·
  branch · account number — the additive column family) · **the
  inter-account transfer netting with the in-transit clearing account**
  (T-06 — the transfer's two legs + the clearing leg through the existing
  G-12 transfer machinery extended, the in-transit account a
  purpose-mapped CoA slot) · the split payment allocments (T-13 — see
  D-13).
- **D-13 THE EMPLOYEE SPEND FAMILY (L1-07/08/09, the v3.1/CR-46
  consolidation):** `travel_requests` (the trip, the dates, **the
  pre-approval routing through the BR-023 approval-policy machinery** —
  the doc's own letter, the bridged path: the policy gates when NO chain
  exists, the 052 bridge's compatibility law) linked to **the travel
  advances issued from treasury** (the 038 supplier-advance accounting
  pattern applied to employees: the advance document + the settlement
  against the expense claims) + `per_diem_policies` (destination × grade ×
  day rates — **tenant-defined with documented sources; NO fabricated
  rates (the BR-055 family law)**) + **the settlement reconciliation**
  (advance ↔ claims ↔ per-diem entitlement with variance handling: refund
  / additional payout — the 038 pattern's own variance law) ·
  **`mileage_rates`** (the rate register with effective dates) + the
  mileage expense kind on the claims engine (distance × the tenant rate at
  the claim date — the effective-dated lookup; trip purpose + route
  evidence; odometer start/end with the `vehicles` registry as the
  evidence source where platform-tracked) · **`corporate_cards`** (the
  card register — holder, limit, currency, the linked `cash_accounts`
  CARD-type account) + **the card statement import riding the
  `bank_statements`/`bank_statement_lines` machinery** + the
  statement-line → expense-claim splitting (business/personal split rules
  + the VAT handling per line) + **the card-charge reconciliation
  surface** extending T-09/T-10 from acquiring to the spend program.
- **D-14 THE DUAL-BOOK LAYER (R-02, the v3.2/CR-50 ruling):**
  **book-tagged reconciliation entries — قيود تسوية موسومة بالكتاب, NEVER
  a parallel ledger copy**: `accounting_books` (the register: IFRS the
  default base + ZAKAT the alternate; tenant-scoped, the two rows
  platform-seeded) + **the `journal_entries.book` additive column** (NULL =
  the base/IFRS substrate; ZAKAT-tagged rows are the Zakat book's
  reconciling adjustments ONLY — adjusting journals, never operational
  postings) + **the dual reporting**: each book's statement set renders
  from the SAME journal substrate (the base entries + the book's
  reconciling entries — the filter is the book tag, the engine is the
  ONE existing statement machinery) with **the book picker on the
  statement surfaces** + **the book-reconciliation report** (every
  difference line between the two bases — the reports contract at the
  054 declaration worksheet's own substrate); the Zakat-base rules
  consume the 054 declaration worksheet definitions (the handoff — 054's
  own surface, never re-derived here).
- **D-15 THE IC TRADE (R-07):** `ic_trade_links` — **the PO↔SO matching
  between entities**: an intercompany-flagged sales order in the selling
  entity proposes/mirrors the purchase order in the buying entity (the
  matched pair with **a shared correlation key**, the quantity/price
  tolerance rules as tenant DATA, the in-transit handling riding the
  trade module's shipped machinery) + **the intercompany clearance
  statement (كشف مقاصة)** netting AR↔AP positions between entities over a
  period — BOTH riding D-09's `intercompany_vouchers` + the platform-plane
  reader (zero cross-tenant writes preserved) and **feeding the shipped
  charged-elimination machinery its document-level evidence trail** (the
  consolidation module's own existing surface — consumed, never altered).
- **D-16 THE STATEMENT SURFACES (A-05/A-06/A-07/A-14, PP-05/PP-09):** the
  per-branch segment P&L (the income statement with the branch/segment
  dimension filtering — the dimension engine's own reads (D-05), never a
  parallel computation) + **the segment report picker on the financial
  statements** + the management-vs-statutory views through dimensions and
  segments (A-05 served — the dual-book layer (D-14) is the R-02
  resolution of the v3.0 deferred decision) + **the one-click
  period-vs-period comparison** (PP-05) + **the indirect-method cash-flow
  statement** (A-07) + **the closing checklist per period** (PP-09 — the
  tasks + verification steps, the checklist items the period-close
  orchestration's own state machine) + **the group period-close
  orchestration across tenants through the platform-plane reader** (A-04 —
  the consolidation reader's own reads, never cross-tenant writes).
- **D-17 THE REPORT CONTRACTS (+8):** `accounting.segment-pnl` ·
  `accounting.cash-flow-indirect` · `accounting.fx-revaluation` ·
  `accounting.dimension-analysis` · `treasury.cash-flow-forecast` ·
  `treasury.cash-position` · `treasury.guarantees-register` ·
  `treasury.netting-statement` — **the registry 128 → 136, ALL PIN SITES
  TOGETHER** (the 051 D-15 pattern: the registry + the index + the
  services locator + the wiring + the fixtures + REPORT_CATALOG's rows in
  ONE increment).
- **D-18 THE WEB PLANE:** `/[locale]/accounting/dimensions` (the dimension
  admin) · the netting document UI · the intercompany voucher UI · the
  segment report picker · `/[locale]/treasury/forecasts` ·
  `/[locale]/treasury/position` · `/[locale]/treasury/guarantees` · the
  vault register screens · the closing checklist console · the book picker
  on the statements — every board the DATA-SLOT SHAPE (the 045/048/050/
  051/052 convention); NAV_ITEMS + the ⌘K registration (OA-04); **i18n
  ~260+ keys BY BOTH COUNTS (7,748 + n = 7,748 + n, mobile 371 standing)**
  + the RTL verification + the flag/permission gating.
- **D-19 THE PROOF PACK:** the **G-68 golden** (the multi-currency
  revaluation run balancing + the auto-reversal pair) with the MANDATORY
  failure pack (the unbalanced-run refusal · the disabled-tenant refusal
  — the default-OFF policy's own RED arm) · the **G-69 golden** (the
  dual-role partner's netting zero-sum on both subledgers) with its
  failure pack (the one-sided application refusal · the over-application
  refusal) · the **G-70 golden** (the paired IC voucher mirrored and
  sign-inverted) with its failure pack (**the cross-tenant attack — the
  dedicated A-suite arm proving ZERO cross-tenant writes**) · **the
  INV-038 RED/GREEN pair** (the missing-required-dimension posting
  refusal with zero residue; the same posting GREEN with the dimension
  stamped) · **the RLS matrix A1–A10 over the new tables** (the generated
  suite over the registry's rows — the 051/052 shape) · **the OA-06
  EXPLAIN budgets on `journal_lines`** (the hottest table — the
  dimension-column indexes' plans verified against the budgets on seeded
  volumes; the W-9 assertion law: the stable index-driven law, never a
  forced plan).
- **D-20 THE NOTIFICATIONS CATEGORY:** the `treasury` category joins BOTH
  notifications CHECK domains (the 20-member union → **21**, every member
  ever defined re-declared, ordered WITH the writer — the 0118/0123/0131
  law verbatim) at the additive slot landing with the guarantees-expiry
  writer (§3 W-60).

## 1a. THE OWNER'S APPROVAL DISPATCH (2026-11-30 — the plan APPROVED as it stood; the launch authorization recorded)

The owner reviewed the master plan and approved it as placed («راجعت الخطة
الرئيسية PHASE-053 وأعتمدها كما وُضعت، وسجّل اعتمادي في §1a»), ruling the
five open inputs of §7 (the ruling verbatim in Arabic, the binding form below):

- **(أ) THE WAVE NUMBERING RULED: W-52…W-66 CONFIRMED** («أثبّت ترقيم الأمواج
  W-52…W-66») — the global no-collision sequence stands; the fifteen
  implementation waves open exactly as §3 divides them, the laws binding from
  the first wave whatever its number.
- **(ب) THE KEY/FIELD NAMESPACE + THE FLAG SET RULED: the FOURTEEN keys +
  the TWELVE flags as proposed** («أعتمد المفاتيح الأربعة عشر عبر
  accounting.* و treasury.* (الانحراف 366 → 380 من أول تزايد) والأعلام
  الاثني عشر كما اقترحت — أعلام الوثيقة الثمانية + الأربعة الحاملة
  لإضافات v3.1/v3.2 — على business+enterprise في الصفر المحايد المعلن»):
  D-03's fourteen keys and D-04's twelve flags stand verbatim — the doc
  §4's eight flags plus `treasury.travel` · `treasury.cards` ·
  `accounting.dualbook` · `accounting.ic_trade` *(the F1 dated correction, 2026-11-30: the plan's original letter spelled `ic-trade`; the entitlements key-shape floor (0122's CHECK) admits underscore segments only — the hyphen 23514-ed the provisioning path at W-52's first full-envelope run; renamed at every site)* — on business+enterprise at
  the declared neutral zero, STARTER NONE; **the drift 366 → 380,
  zero-drift from the first increment (W-52)**.
- **(ج) THE TRIGGER REGISTRY WIDENING RULED: 4 → 7 — THE THREE NEW MEMBERS**
  («أصرّح بتوسيع سجل المحفزات في 0127 من الأعضاء الأربعة المغلقة إلى
  السبعة، بإضافة الأعضاء الثلاثة: fx_revaluation_run و
  partner_netting_document و intercompany_voucher — وهذا تعديل صريح ومؤرخ
  مني لحكم (ج) في إذن إطلاق 052؛ سجّله كذلك في §1a وفي سجل القرار
  DR-053-01. كل نوع وثيقة خارج المجموعة المحكومة يبقى بسلوكه الحرفي
  القائم»): **an explicit, dated amendment BY THE OWNER to the 052 ruling
  (ج)'s closed four-member set** — D-10's widening stands: the 0127 floor's
  `ck_workflow_definitions_trigger_entity` CHECK widens at the 0136 slot
  (additive, dated) with `fx_revaluation_run` · `partner_netting_document` ·
  `intercompany_voucher`; **the amendment is recorded here at §1a AND in the
  decision record [DR-053-01](../../docs/decisions/product/DR-053-01-the-trigger-registry-widening.md)**
  (created at this wave per the owner's order); every document type outside
  the governed set keeps its existing behavior byte-identical — the legacy
  approval-policy path stands for them (the bridge's compatibility law).
- **(د) THE DUAL-BOOK DEFAULT SHAPE RULED: IFRS THE DEFAULT — AS PROPOSED**
  («أعتمد الشكل المقترح: IFRS هي القاعدة الافتراضية (وسم NULL = ركيزة IFRS
  — لا فعل من المستأجر لرؤية قوائم IFRS)، وقيود ZAKAT قيود تسوية يكتبها
  المستأجر فقط (لا إنشاء تلقائي أبداً)، وتقرير مطابقة الكتب سطح الفروق»):
  D-14 stands verbatim — the NULL book tag is the IFRS substrate (no tenant
  act needed to see IFRS statements); ZAKAT-book rows are tenant-authored
  reconciling adjusting journals ONLY, **never auto-created**; the
  book-reconciliation report is the difference-line surface.
- **(هـ) THE CARRIED ITEMS + THE RESERVATIONS STAND** («البنود المنقولة
  قائمة كما نُقلت — دون إعادة صياغة أو طي — والتحفظات G-68…G-70 · INV-038
  فقط (لا BR هذه المرحلة): لا كتابة خارجها»): §0c(6)'s standing recalls
  transferred explicitly, never restated, never folded; red line §6.16
  verbatim — no identifier outside G-68…G-70 · INV-038, no BR at all this
  phase.

**The boundary — the owner's own words: «هذا إذن إطلاق فقط وليس موافقة إنتاج
— تسليم لا قبول»** (a launch authorization ONLY, NEVER production approval —
delivery, never acceptance). **The order: «ابدأ بالموجة W-52 (الأساس:
الهجرات 0132–0142 + كل المرايا + المفاتيح + الطيات النقية) وسلّم كل خطوة
عند اكتمالها وفق أمرك القائم» + «عند الانتهاء من اي خطوة ادفعها الى
المستودع»** — start at W-52 (the foundation: migrations 0132–0142 + all the
mirrors + the keys + the pure folds); every completed step delivered + pushed
at its own commit under the standing push-each-step order.

The approval head baselined: the dispatch arrived in-channel with no new
head; **the approved base is this plan's own delivery head `f9c6fae`** (the
W-0 commit, remote-verified this session — the TWELFTH environment reset
recovered before this recording: every `.git` wiped again + the sandbox
restore dropped 1,858 tracked files, all restored from the remote with ZERO
local-only content lost, the tree ZERO-DIFF at `f9c6fae` re-proven before
this §1a edit). W-52 opens on it.

## 2. Migration inventory (the honest slots — journal ends at `0131`, idx 130; the fingerprint declared by design)

| Slot | File | Contents |
|---|---|---|
| 0132 | `0132_analytic_dimensions.sql` | `analytic_dimension_definitions` (the bilingual register · the HOT/BAG kind · the values jsonb) + **the `journal_lines` additive extension** (the four hot uuid columns `department_id` · `region_id` · `channel_id` · `employee_id`, each with its tenant+column index; the `dimensions` jsonb bag) + **the `accounts.required_dimensions` jsonb** (the INV-038 configuration surface) |
| 0133 | `0133_cost_center_hierarchies.sql` | the transitive-closure table (ancestor · descendant · depth — maintained on write over the existing parentId; the SNAPSHOT refresh rows) + the recursive-rollup read anchors |
| 0134 | `0134_fx_revaluation.sql` | `fx_revaluation_runs` (the per-period run register — approval-gated) + `fx_revaluation_lines` (the per-account · per-currency unrealized figures) + `fx_hedge_contracts` (S-19/DF-55 — the hedge positions) |
| 0135 | `0135_partner_netting.sql` | `partner_netting_documents` (the AR/AP offset register — approval-gated) + `partner_netting_applications` (the PAIRED subledger applications, both sides) |
| 0136 | `0136_intercompany_vouchers.sql` | `intercompany_vouchers` (the pair register with the two tenant legs + the mirrored/sign-inverted figures — approval-gated) + **the 0127 trigger-registry widening** (the CHECK constraint ALTER — the THREE new members, §7 (ج)) |
| 0137 | `0137_treasury_registers.sql` | `bank_guarantees` (issue/expiry/margin + the expiry-alert anchors) + `vault_registers` + `vault_transactions` (the multi-currency boxes) + `custody_documents` (the employee custody/advances) |
| 0138 | `0138_cash_flow_forecasts.sql` | `cash_flow_forecasts` + `cash_flow_forecast_lines` (the AR/AP-aging + recurring + budget-schedule assembly substrate) |
| 0139 | `0139_cash_accounts_banking.sql` | **the `cash_accounts` banking columns** (IBAN · SWIFT · bank · branch · account number) + `split_payment_allocments` (T-13 — the split-tender allocations) |
| 0140 | `0140_employee_spend.sql` | `travel_requests` + `per_diem_policies` + `mileage_rates` (the effective-dated register) + `corporate_cards` (the L1-07/08/09 family) |
| 0141 | `0141_dualbook_ic_trade.sql` | `accounting_books` (the IFRS/ZAKAT register) + **the `journal_entries.book` additive column** + `ic_trade_links` (the PO↔SO matched pairs with the shared correlation key) |
| 0142 | `0142_treasury_grants.sql` — **THE DATA-ONLY BLOCK (the 0098/0103/0108/0116/0122/0130 §5 pattern)** | the FOURTEEN `accounting.*`/`treasury.*` keys **366 → 380** + the TWELVE feature flags on business+enterprise at the declared neutral zero + the owner-template role grants |

**THE MIGRATION FINGERPRINT (declared by design): the chain 131 → 142 at
W-52; ENTITY_CATALOG 360 → 382 (+22 tables); the permissions drift 366 → 380
(+14 keys, D-03 — zero-drift from the first increment); the notifications
category union 20 → 21 (the `treasury` category, WITH the writer at W-60 —
the additive slot law); ROUTE_PERMISSIONS 1,222 → 1,222+n dated
(keys-seed-first, every change dated at the block); the report registry 128
→ 136 (W-64, all pin sites together); i18n 7,748 + ~260+ declared per the
surface wave (W-63 — the first surface wave declares its delta BY BOTH
COUNTS; mobile 371 standing); the 0127 trigger registry 4 → 7 members (0136,
§7 (ج)).**

## 3. Task waves (the canon T-01…T-17; the wave numbering — §7 (a))

### W-0 — The master plan wave (T-00, orchestrator) — THIS WAVE
The plan delivered for review with the same-session baseline envelope at
`9f6681c` (§5; the evidence `audit-evidence/phase053-plan/`); the
acceptance-criteria ledger OPENED with this plan
(`PHASE_ACCEPTANCE_CRITERIA.md` §PHASE-053 — the owner's framework law: the
ledger opens with the plan and closes with the closure); NEXT_ACTION updated
+ the IMPLEMENTATION_STATUS dated header line prepended. **The implementation
waves are BLOCKED until the owner's approval dispatch** (the dispatch's own
boundary: الخطة للمراجعة قبل الإطلاق — إذن إطلاق فقط، وليست موافقة إنتاج).
**Exit:** the plan APPROVED with amendments (recorded as §1a on the 046–052
pattern); the approval head baselined if it moves.

### W-52 — The foundation (T-01 + T-02, orchestrator)
Migrations 0132–0142 + every mirror/registry/catalog/matrix/pin in ONE
increment (D-01/D-02's shapes; **+14 keys 366 → 380 — zero-drift from the
first increment (D-03; the matrix §3 row + the 0142 §5 seed, both sides
together)**; the twelve flags + the plan grants — D-04; ROUTE_PERMISSIONS
stays 1,222 keys-seed-first with the dated note; **the 0127 trigger-registry
widening at 0136 — §7 (ج)'s ruled set only**). **The pure folds FIRST (the
unit-first law):** the dimension-completeness fold (the INV-038 evaluator —
the required-dimensions resolution per account, the typed refusals naming
the missing dimension BY PATH) · the closure/rollup fold (the transitive
closure maintenance + the recursive aggregation) · the revaluation fold (the
per-account currency math + the G-68 balance check + the auto-reversal pair
computation) · the netting fold (the paired-application arithmetic + the
G-69 zero-sum check + the partial-application carry) · the IC-pairing fold
(the mirrored/sign-inverted figure derivation + the G-70 pairing check) ·
the forecast-assembly fold (the aging + recurring + budget merge). The
`__db__/accounting/` + `__db__/treasury/` families' schema specs (every law
refused BY NAME, the rejection arms each in its own world — the families
already stand; the new tables' specs join them). **The pre-isolation mandate
carries: the SEVEN standing isolates run standalone before the wave's DB
envelope.**
**Exit:** acceptance #1's migration arms green (migrations + catalog 360 →
382 + zero-drift 380 = 380 + the RLS registry's new rows + the cross-tenant
IC attack arm); the chain 131 → 142 re-proven from zero TWICE; the full DB
suite at the new count.

### W-53 — The dimension engine + the hierarchy (T-03 + T-04, orchestrator)
The definitions CRUD + the document-context population of journal-line
dimensions (the hot-slot stamping through the posting engine's own line
assembly — never a post-hoc rewrite) + **the INV-038 posting check wired
INSIDE the posting engine's verification loop** (the typed
DIMENSION_REQUIRED refusal with zero residue; the flag OFF = the check
silent) + the budget-availability option (A-11 — the per-account
enforcement, the budgeting engine's own reads); the closure maintenance on
the cost-center writes + the recursive rollup aggregation + the SNAPSHOT
refresh + **the three-level hierarchy acceptance scenario** (§6 #3 — the
child balances aggregate to the parents EXACTLY; the snapshot matches the
live computation after refresh).
**Exit:** acceptance #2 green (the INV-038 RED/GREEN arms + the EXPLAIN
budgets on the hot-dim indexes — the OA-06 arms) + #3 green (the rollup
exactness).

### W-54 — FX revaluation + hedges (T-05, orchestrator)
The run lifecycle (DRAFT → the approval gate → POSTED — the WorkflowGateway
binding, D-10) + the per-account unrealized computation by currency (the
period-end rates from the delivered FX core) + **G-68's balancing + the
journal through the golden rules** + **the auto-reversal pair in the next
period** + the hedge contracts' netting into the run + the exposure
read; **the default-OFF policy preserved** (the settings key fail-closed;
the enablement a tenant act with the audit seal).
**Exit:** acceptance #4 green (the seeded multi-currency period: the
per-account entries balance per run, auto-reverse next period, the hedges
net in, the default OFF until enabled).

### W-55 — Segments + statements + compare (T-06, orchestrator)
The segment P&L statements (the branch/segment dimension filtering over the
dimension engine's reads) + the segment picker on the financial statements +
**the tie-out test (§6 #5: two branches' independent P&L sets; the
consolidated totals equal the single-book totals)** + the indirect-method
cash-flow statement + **the one-click period-vs-period comparison** (PP-05).
**Exit:** acceptance #5 green + the statement arms.

### W-56 — Netting (T-07, orchestrator)
The netting document lifecycle (the approval gate) + the paired subledger
application on both sides + **G-69's zero-sum** + the partial application +
the currency handling (D-08's law) + the period guards; the netting
statement's report queries.
**Exit:** acceptance #6 green (the dual-role partner's AR/AP offset through
the netting document whose applications sum to zero on both subledgers; the
partial + currency cases covered).

### W-57 — Intercompany vouchers + IC trade (T-08 + item 18, orchestrator)
The voucher lifecycle (the approval gate) + **the paired per-tenant journals
through the platform-plane reader** (G-70 — mirrored, sign-inverted, ZERO
cross-tenant writes; both legs atomic at the pair CAS) + **the dedicated
cross-tenant attack test** (§6 #7's own arm) + the IC trade matching (the
intercompany-flagged SO proposing/mirroring the PO — the shared correlation
key, the tolerance rules as tenant DATA, the in-transit handling) + **the
intercompany clearance statement** (the AR↔AP netting between entities over
a period) + the charged-elimination evidence feed.
**Exit:** acceptance #7 green (the voucher between two group tenants creates
exactly two journals — IC AP in one, IC AR in the other — mirrored and
sign-inverted, both posted through the audited reader, no cross-tenant
session writes) + the IC-trade arms.

### W-58 — The dual-book layer (item 17, orchestrator)
The `accounting_books` register + **the `journal_entries.book` tag** (the
ZAKAT reconciling entries ONLY — the CHECK floor: a book-tagged row is an
adjusting journal by construction, never an operational posting) + **the
dual reporting** (each book's statement set from the SAME substrate — the
book-tag filter over the ONE statement machinery) + **the book picker on
the statement surfaces** + **the book-reconciliation report** (every
difference line between the two bases); IFRS the default base; the Zakat
rules' 054 handoff recorded.
**Exit:** the dual-book arms green (the two books' statement sets render
from the same substrate; the reconciliation report's difference lines exact;
the operational-posting CHECK floor refused BY NAME).

### W-59 — Forecasts + position (T-09, orchestrator)
The forecast document assembly (the AR/AP aging + the recurring entries +
the budget schedules — D-11's three feeds) + the forecast lines + **the
daily cash-position computation** (the per-account · per-currency
drill-down) + the forecast-vs-actual variance reads.
**Exit:** acceptance #8's forecast arms green (the assembly over the seeded
aging/recurring/budget fixtures; the position drill-down).

### W-60 — The treasury registers (T-10, orchestrator)
The guarantees (issue/expiry/margin + **the expiry alerts — the
`treasury` notifications category at the additive slot WITH the writer
(D-20, the union 20 → 21)** + **the guarantees expiry sweep — THE EIGHTH
standing isolate from this wave**) · the vaults + the vault transactions
(the multi-currency boxes; the decimal discipline; the cash_movements
source widening) · **the banking columns** (the IBAN/SWIFT family on
cash_accounts) · **the inter-account transfer netting with the in-transit
clearing account** (T-06 — the G-12 machinery extended).
**Exit:** acceptance #8's register arms green (the guarantees with the
expiry alerts; the vault transactions; the multi-currency boxes; the
transfers with the clearing leg).

### W-61 — The employee spend + the reconciliation surfaces (T-11 + items 13–15, orchestrator)
The travel requests (the BR-023 pre-approval routing — the bridged path) +
the travel advances from treasury (the 038 pattern applied to employees) +
**the per-diem settlement** (advance ↔ claims ↔ entitlement with the
variance handling — refund / additional payout; NO fabricated rates) · the
mileage kind on the claims engine (the effective-dated rate lookup; the
odometer law; the vehicles registry evidence) · **the corporate cards**
(the register + the statement import riding the bank_statements machinery +
the statement-line → claim splitting with the business/personal + VAT rules)
· **the card/gateway reconciliation surfaces** (T-09/T-10 — the settlement
statement surfaces reconciling the batches to receipts; the live gateway
event ingestion stays 056's) + **the split payment allocments** (T-13) +
**the employee custody documents** (T-11 — the custody issued from treasury
+ the settlement against the expense documents).
**Exit:** acceptance #8's spend arms green + the reconciliation surfaces.

### W-62 — The closing checklist + the group close (T-12, orchestrator)
**The closing checklist per period** (PP-09 — the tasks + the verification
steps; the checklist drives the period close with its own state machine) +
**the group period-close orchestration across tenants through the
platform-plane reader** (A-04 — the reader's own reads, zero cross-tenant
writes).
**Exit:** the closing arms green (the checklist drives the close; the group
orchestration over the seeded multi-tenant fixtures).

### W-63 — The web plane (T-13 + T-14, orchestrator)
The screens of D-18 — `/[locale]/accounting/dimensions` + the netting
document UI + the intercompany voucher UI + the segment report picker +
`/[locale]/treasury/forecasts` + `/[locale]/treasury/position` +
`/[locale]/treasury/guarantees` + the vault register screens + the closing
checklist console + **the book picker on the statement surfaces** — every
board the DATA-SLOT SHAPE; NAV_ITEMS + the ⌘K registration + **i18n ~260+
keys BY BOTH COUNTS (7,748 + n = 7,748 + n, mobile 371 standing)** + the
RTL verification + the flag/permission gating.
**Exit:** acceptance #8's surface arms green (AR/EN parity, RTL; the
forecast vs actual; the position drill-down; the guarantees with the expiry
alerts; the vault transactions; the multi-currency boxes; the checklist
console).

### W-64 — The reports (T-15, orchestrator)
**The EIGHT report contracts (registry 128 → 136, all pin sites together —
D-17)** with the queries services over the engines' own reads (zero
parallel computation) + the DB specs in the same increments.
**Exit:** the report arms green (the catalog↔registry reconciliation + the
specs).

### W-65 — The proof pack (T-16's golden share, orchestrator)
**The G-68/G-69/G-70 goldens with the MANDATORY failure packs** (the
048-W14/049-W22/050-W31/051-W41/052-W50 pattern) + **the INV-038
immutability-of-posting RED/GREEN pair** + **the RLS matrix A1–A10 over the
new tables (including the cross-tenant IC attack)** + **the OA-06 EXPLAIN
budgets on `journal_lines`** (the hottest table — the dimension indexes'
plans on seeded volumes).
**Exit:** acceptance #9's proof arms green — **#1…#9 ALL GREEN.**

### W-66 — Docs + gates + closure (T-16 + T-17, orchestrator)
The canon docs in the ID_LEDGER's reserved wordings (JOURNAL_RULES
**G-68…G-70 + the note** (the revaluation balancing + the auto-reversal ·
the netting zero-sum · the IC pairing) · ACCOUNTING_INVARIANTS **INV-038**
(the dimension completeness at posting) — **لا كتابة خارجها**: no
identifier outside the reservations enters the canon; NO BR section — the
053 row carries none) + the canon doc updates (ACCOUNTING_ENGINE_SPEC
· CHART_OF_ACCOUNTS (the IC AP/IC AR guidance + the in-transit clearing
purpose) · PERIOD_CLOSING (the checklist) · RECONCILIATION (the netting +
the card surfaces) · ENTITY_CATALOG · REPORT_CATALOG · FEATURE_CATALOG ·
NAVIGATION_MODEL) + the decision records (DR-053-01 the trigger-registry
widening · DR-053-02 the dual-book book-tag shape) + **THE ID_LEDGER FLIP**
(atomic with the canon rows — implemented G 70 · INV 38; the checker's
self-test probe (7)'s NINTH move → G-71/PHASE-054, claimant PHASE-056 —
verified against the tool at the flip, the W-15 precedent) + the full sweep
at the final head (the isolates first — the EIGHTH standing from W-60; the
amended ceiling law) + the completion report (the cumulative ledger walked
and closed + the battery scope map + the FULL unit-package table + the
EXPLAIN budget table + the dimension configuration guide + the open-items
log transferred explicitly) + the triple flip + **THE ARCHIVE
`ERP_PLATFORM_PHASE053.zip` EXACTLY AS DECLARED (§5 — the archive-form
acknowledgment executed)** + **the tag `phase/053`** (DELIVERY, never
acceptance — the §1a (a) ruling).
**Exit:** acceptance #10 green; the phase closed at the delivery head.

## 4. Test matrix (the permanent suites; the pre-isolation mandate carried)

- **Unit (pure, first — W-52):** the dimension-completeness fold (the
  required-dimensions resolution · the typed refusals naming the missing
  dimension BY PATH · the bag/hot XOR law) · the closure/rollup fold (the
  transitive maintenance · the recursive aggregation · the snapshot
  equivalence) · the revaluation fold (the per-account currency math · the
  G-68 balance · the auto-reversal pair · the hedge netting) · the netting
  fold (the paired applications · the G-69 zero-sum · the partial carry ·
  the currency conversion) · the IC-pairing fold (the mirrored/sign-inverted
  derivation · the G-70 check) · the forecast-assembly fold (the three
  feeds' merge · the bucket arithmetic). Property tests where the domain is
  a lattice (the closure walks, the netting arithmetic).
- **DB specs (the families stand; the new tables' specs join them):** the
  schema specs (W-52 — every CHECK/unique/floor refused BY NAME, the
  rejection arms each in its own world, the RLS boundary rows) · the
  dimension-engine spec (W-53 — the INV-038 RED/GREEN pair, the
  document-context population, the budget option, the rollup exactness) ·
  the revaluation spec (W-54 — the seeded multi-currency period, G-68, the
  auto-reversal, the hedges, the default-OFF) · the segment/statements spec
  (W-55 — the tie-out, the picker, the compare) · the netting spec (W-56 —
  G-69, the partial, the currency cases) · the IC spec (W-57 — G-70, the
  cross-tenant attack, the trade matching, the clearance) · the dual-book
  spec (W-58 — the two books' sets, the reconciliation report, the CHECK
  floor) · the forecast/position spec (W-59) · the registers spec (W-60 —
  the guarantees alerts + **the sweep isolate standalone** · the vaults ·
  the transfers) · the spend spec (W-61 — the travel settlement, the
  mileage, the cards, the split allocments, the custody) · the closing spec
  (W-62) · the reports specs (W-64) · **the goldens + the RLS matrix + the
  EXPLAIN budgets (W-65 — the proof pack, the failure packs mandatory)**.
- **Web (W-63):** the screens' own tests (the boards' figures VERBATIM from
  the engines' reads, the DATA-SLOT shape), the i18n parity BY BOTH COUNTS,
  the RTL verification, the flag/permission gating.
- **The standing battery:** every wave's gate record (§5) — the isolates
  standalone FIRST in every DB wave (the SEVEN, the EIGHTH from W-60), the
  affected folders at the delta head (the scope-label law), the full DB
  suite at W-52 and W-66 (the migration waves), the chain from zero TWICE
  at every migration wave.

## 5. Gate list (the exit bar — same as 043–052, no relaxations) + THE ARCHIVE FORM

typecheck 8/8 · lint 8/8 · depcruise clean (the fresh count re-baselined at
any environmental delta; the disclosure law) · unit 8/8 packages (the FULL
unit-package table in every closure report) · **the full DB suite green at
the new count — the isolates standalone FIRST (the SEVEN, the EIGHTH from
W-60), the coverage verified before the first run, every part INSIDE THE
AMENDED CEILING 570s, the declaration at the claim site before the run** ·
docs:validate green (**34/34 standing; any new canon doc's intake declared
— the 052 BUSINESS_WORKFLOWS precedent**) · **i18n parity BY BOTH COUNTS
from the first surface wave (W-63): every web wave declares its delta
(7,748+n = 7,748+n) AND the mobile count (371 = 371)** · permissions drift
**366 → 380 = 380 at every wave from W-52** · manifests 13/13 · id-ledger
0 errors + self-test OK (the flip at W-66: implemented G 70 · INV 38) ·
history-secrets 0 (the SEVEN tag anchors verified untouched) · `check:rls`
clean at **382** · OA-06 budgets green (W-65 — the journal_lines EXPLAIN
table) · the standing checks (boundary-negative, shells, capabilities) per
the 049–052 gate table · **every evidence log through the guarded wrapper
(the vitest summary guard — judge by the SUMMARY LINES, never the raw exit
code, the NF-12 verdict rule)** · the exact commit count declared at every
delivery · same-session evidence only · **the local-vs-remote verification
as every wave's first act (§0a)**.

**THE 053 ARCHIVE FORM — DECLARED EXPLICITLY (the F-4/§0b pattern, the
049/050/051/052 physical shape):** the closure wave (W-66) delivers
**`ERP_PLATFORM_PHASE053.zip`** = **the git-tracked tree at the closure
head** — **FLAT (the PHYSICAL shape of 049/050/051/052: zero directory
entries), the commit-hash as the zip's FIRST ENTRY** · **THE ADDITIVE-ONLY
LAW** (every member byte-verified against the git blob at the closure
head) · **EXCLUDING every standing platform zip: أرشفة الأرشيف ممنوعة —
the zip never contains another zip; the NINETEEN standing zips
034_FINAL…052 verified untouched** · delivered with the tag
**`phase/053`** — DELIVERY, never acceptance (the §1a (a) ruling). **The
archive-form acknowledgment (إقرار شكل الأرشيف):** this is the whole of
the form — one zip, flat, the hash first, additive only, no nested
archives, the tag after the byte-verification; W-66 executes exactly this
and nothing else.

**This plan wave's own envelope (`audit-evidence/phase053-plan/`, every log
this session — the SIXTY-FOURTH consecutive wave):** the §0a record (the
remote @ 9f6681c = phase/052; the SEVEN anchors' identifiers intact; the
zero-diff reconciliation; the PHASE-052 verification) + the full battery at
the closure head's own constants re-proven (the figures in the wave's gate
record — a docs-only wave: the CODE tree stands at `9f6681c`
byte-identical, so the battery's constants are the 052 closure's own
figures re-proven) + **the 131-chain scratch from zero TWICE** (the
scratch-rls-proof re-run — both logs kept).

## 6. Governance red lines (carried, unchanged — the 049–052 set + the reservations law)

1. One phase per run; the phase doc is the contract; out-of-scope is
   prohibition (live bank-feed aggregation import 056's · budget what-if
   scenarios 057's (this phase feeds budget schedules into forecasting) ·
   accounting document archival 062's · open-banking APIs · BPMN-style
   workflow canvases · the general form builder 036's delivered designer).
2. Doc precedence (ARCHITECTURE_BASELINE + ADRs + CD-01…12); discrepancies
   recorded, never silently rewritten.
3. Never weaken: tenant isolation (RLS — **the intercompany plane's ZERO
   cross-tenant writes is this phase's own hottest red line**), the
   posting-engine monopoly (**every new posting surface — the revaluation
   journals, the netting settlements, the IC pairs, the vault movements —
   posts through the ONE engine, never a parallel writer**), INV-001…037
   (…038 at delivery), auditability — the treasury registers GATE and
   RECORD, the engine posts; the audit-first law at every transition.
4. No binary floating point for money (ADR-0009) — the revaluation math,
   the netting arithmetic, the multi-currency boxes, and the per-diem
   computations all ride the canonical decimal disciplines; the reports'
   figures the engines' own reads.
5. No fabricated compliance content (BR-055 family): **the per-diem rates
   are tenant DATA with documented sources — the engine never invents a
   rate; the mileage rates effective-dated tenant DATA; the FX rates the
   delivered core's own** — an unresolvable rate is a typed refusal,
   fail-closed.
6. **The F1 literal-truth law:** every record claim — counts, paths,
   attributions — verified against the artifact before it is written;
   dated corrections at the original claim site when found.
7. **The same-session evidence rule** (sixty-three consecutive waves and
   counting — this wave the sixty-fourth) + the scope-label law (claim only
   the affected surface; the full DB suite re-runs on migration/schema
   changes — W-52 and W-66 run it; the mid waves run their folders).
8. **The OA-06 assertion law (the W-9 ruling):** probes assert the stable
   index-driven law, accept the planner's legitimate paths, log the observed
   plan verbatim — never force a plan, never isolate the context.
9. The evidence-log capture convention (NF-3/NF-4, structurally through
   `scripts/capture-evidence.sh` with the vitest summary guard; the NF-12
   verdict rule — the summary lines, never the raw exit code).
10. **THE CONSTANTS LAW:** migrations integrate from 0132 — no renumbering,
    no touching any published migration; the routes ledger's every change
    carries a dated note (the 1,222 baseline anchor); ENTITY_CATALOG
    appends (360 now, +22 at W-52); **no evidence archiving or deletion —
    the full envelope at every delivery**; **ALL TAGS immutable**
    (`phase/046` · `phase/047` · `phase/048` · `phase/049` · `phase/050` ·
    `phase/051` · `phase/052` — دائمة لا تُمسّ); the evidence archive
    ADDITIVE-ONLY.
11. **THE DELIVERY LAW:** every delivery declares its commit count precisely;
    evidence from the same session only; the owner's independent verification
    runs on fresh clones.
12. **THE REGRESSION PROTOCOL LAW:** a regression test that does not go RED
    on the pre-fix code is not accepted no matter how green after — with
    the four-quarter logs and the F1 dated comments at every modified site.
13. **THE AMENDED CEILING LAW: السقف الفعلي = min(التوقع، حد الأمر −
    هامش)** — never a declared ceiling above the harness cap; runs whose
    expectation exceeds the cap are split BEFORE they are attempted; the
    declaration at the claim site before every timed run.
14. **THE TIME-SENSITIVITY CLASS LAW:** RISK-033 NUMBERED OPEN at EIGHT
    incidents — a named open risk, never a closure criterion; the isolate
    set declared in the plan, isolated standalone BEFORE any heavy envelope;
    the two-head protocol with both logs kept at every appearance; **the
    row closes only by the owner's order** (§0c (5)).
15. **THE AMENDED ARCHIVE LAW: أرشفة الأرشيف ممنوعة — the zip ALWAYS
    excludes the standing archives** — the 053 form declared at §5; the
    members byte-verified; the standing zips verified untouched.
16. **THE RESERVATIONS LAW (the ID_LEDGER's 053 row): G-68…G-70 · INV-038
    — لا كتابة خارجها** — no golden or invariant identifier outside these
    four enters any 053 surface, spec, contract, or doc; **NO business-rule
    identifier at all** (the 053 row carries no BR reservation — the
    phase's business laws are the phase doc's own conditions, never new
    canon identifiers); the ID_LEDGER's reserved wordings are the canon.

## 7. Open inputs for the owner (ruled at the approval dispatch — the plan is BLOCKED until then)

- **(a) THE WAVE NUMBERING.** The standing no-collision law (the §1a (b)
  precedent: the global sequence, no renumbering) puts 053's implementation
  waves at **W-52…W-66** (W-43…W-51 exist in 052's delivered records; the
  fifteen-wave split mirrors the scope's honest size — the foundation ·
  the dimension engine · the revaluation · the segments · the netting ·
  the intercompany · the dual-book · the forecasts · the registers · the
  employee spend · the closing · the web plane · the reports · the proof
  pack · the closure). This plan proposes W-52…W-66 as §3 divides them;
  the owner confirms or overrides to a phase-relative restart at approval
  — either way the LAWS bind from the first implementation wave whatever
  its number.
- **(ب) THE KEY/FIELD NAMESPACE + THE FLAG SET (D-03/D-04).** The phase
  doc §4's letter (+14 keys across `accounting.*`/`treasury.*`) is already
  the 0060 law's shape — the plan proposes the fourteen keys and **the
  TWELVE flags** (the doc's eight + the four the v3.1/v3.2 scope
  additions carry: `treasury.travel` · `treasury.cards` ·
  `accounting.dualbook` · `accounting.ic_trade` *(the F1 dated correction, 2026-11-30: the plan's original letter spelled `ic-trade`; the entitlements key-shape floor (0122's CHECK) admits underscore segments only — the hyphen 23514-ed the provisioning path at W-52's first full-envelope run; renamed at every site)* — the doc's flag list
  predates the CR-46/CR-50 extensions). The owner may rule the exact names
  at approval — the drift target moves with the ruling either way (366 +
  14 = 380 at the proposed shape).
- **(ج) THE TRIGGER REGISTRY WIDENING (D-10 — amends the 052 ruling (ج)'s
  closed set).** The 052 handoff REQUIRES the treasury documents to gate
  through the chains; the 0127 floor's CLOSED four-member set must widen.
  The plan proposes the THREE new members (`fx_revaluation_run` ·
  `partner_netting_document` · `intercompany_voucher` — the three
  approval-gated treasury documents; the travel requests stay on the
  BR-023 policy machinery per the doc's own letter, the bridged path).
  The owner rules the exact member list at approval; every document type
  outside the ruled set keeps its existing behavior byte-identical.
- **(د) THE DUAL-BOOK DEFAULT SHAPE (D-14).** The plan proposes IFRS as
  THE default base (NULL book tag = the IFRS substrate — no tenant act
  needed to see IFRS statements), the ZAKAT book's reconciling entries
  as tenant-authored adjusting journals ONLY (never auto-created), and
  the book-reconciliation report as the difference-line surface. The
  owner may rule the Zakat statement set's shape or the default at
  approval.
- **(هـ) THE STANDING CARRIED ITEMS (never restated, never folded —
  transferred explicitly per the dispatch's list §0c (6))** and the
  reservations law §6.16 — **NOT production approval: the approval
  dispatch is a launch authorization only.**

*(The plan stood PROPOSED; **the owner's approval dispatch is RECORDED at
§1a (2026-11-30) — the implementation waves W-52…W-66 are OPEN**: W-52 first,
the standing push-each-step order in force from the first step.)*
