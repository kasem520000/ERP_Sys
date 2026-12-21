# PHASE-068 Master Plan — Accrual Engine, Revenue Recognition & Recurring Commerce (محرك الاستحقاق والاعتراف بالإيراد والتجارة المتكررة)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-068.md`
(T-01…T-13 are the canon task spine; this plan keeps those numbers and adds T-00 the
master plan — the W-285/W-301 precedent. NO plan-own task family this phase: the
phase doc §2 carries NINE scope items and the canon task table has a row for every
one of them — the allocation engine T-02 · deferred revenue T-03 · recognition T-04 ·
prepaid T-05 · accrual auto-reversal T-06 · recurring templates T-07 · standing orders
T-08 · subscription depth T-09 · contract balances T-10 · the goldens T-11 · the web
workspace T-12 · the rules/gates T-13. Nothing rides only in this conversation — the
CR-47 gap-intake law honored at the plan itself).

Register: CR-44 · Wave 3 / Stage 14 (COMPLETENESS_ROADMAP §3/§6.5 + the v3.1
consolidation) · the evidence base: L1-01 (deferred revenue), L1-02 (revenue
recognition), L1-03 (prepaid expenses), L1-04 (recurring invoices), L1-05
(monthly accrual templates), L1-15 (customer standing orders), L1-16
(subscription billing depth) + L2-14/L2-17 (the IFRS-15 contract asset/liability
presentation + the RPO disclosure). THE LAST v3.1 PHASE — the third of three
(066 measurements · 067 ownership · 068 the accrual/deferred family): with it the
v3.1 program completes.

Authority chain: PHASE-068.md → [CR-44](../docs/planning/COMPLETENESS_REGISTER.md)
+ [ID_LEDGER §2](../docs/planning/ID_LEDGER.md) (the 068 row says "none
claimed" — **068 now claims its own at the writer waves** [D-08]: the goldens
G-89…G-93 + the BRs BR-117…BR-120, each ATOMIC with its writer — لا كتابة
خارجها) → the delivered baseline (PHASE-053 the accounting depth substrate
[hard ordering 053 → 068 — the posting discipline's control-account mappings]
· the shipped sales/service-contract machinery PHASE-012/019 [the invoice
chain + contract billing — extended, never re-implemented] · the shipped
`recurring_journals` DRAFT-only machinery [the auto-reversal extension's
backbone — extended, never re-implemented] · the shipped `contract_invoices`
idempotency pattern [the generalization source, never duplicated] · the
shipped `blanket_orders` release discipline [the standing-order mirror] ·
PHASE-066 the grants/provisions time-release manual fallbacks + PHASE-067 the
SBP vesting schedule seam [both the documented 068 interfaces — this phase is
the WRITER side, D-14] · PHASE-048 the progress certificates [the
contract-asset interface contract, parallel-safe, D-15]) → the standing house
laws (the posting-engine monopoly · the exactly-once idempotency discipline ·
the append-only growth-ledger law · the immutable posted grid · the F1
underscore law for feature keys [the W-315 fourth-instance lesson — name the
law AND ship the underscore shape] · the keys-seed-first zero-drift law · the
W-170 parsed-verdict law · the heap-2560/`--concurrency=1`/preview-stopped
memory law).

**The dispatch (this session, the owner's own act, 2026-12-21):** the PHASE-067
closure verified first (the dispatch's clause 1 — §0a below, the W-301
precedent's own shape), then the PHASE-068 execution, every step pushed at its
own commit under the standing order «عند الانتهاء من أي خطوة ادفعها إلى
المستودع» — تسليم لا قبول.

## 0a. THE PHASE-067 CLOSURE VERIFICATION (the dispatch's first clause — this session's FIRST act, before the first line)

- **The remote = the single source of truth** (`git ls-remote origin`):
  `refs/heads/main` = the peeled `refs/tags/phase/067` = `f9002eef…` — the
  archive + tag head pushed, the tag on the remote, the fresh local clone at
  the same `f9002eef`, `git fsck --no-dangling` clean, the tree clean (this
  wave's own evidence envelope the only porcelain — the W-301 precedent).
  **VERDICT: PHASE-067 delivered without errors or gaps — the phase opens on
  `f9002eef` = the tag `phase/067`.** (This session's container is FRESH — the
  `/home/z/ERP_Sys` clone re-provisioned from the remote; the standing
  fresh-container protocol honored: node v24.23.0, pnpm 9.15.9 via the corepack
  `packageManager` shim at `~/.local/bin` [PATH-exported in `~/.bashrc`].)
- **The wave ledger verified:** W-301…W-317 = the master plan `98dd12e1` →
  the foundation `84bf8c43` → the combination workflow `6ad144be` → the
  combination posting engine `7e5bfc7a` → the contingent consideration
  `7ed0af20` → the SBP plans/grants `b2de65b6` → the DB plans `3ae30033` →
  the actuarial assumptions `fd36464f` → the hyperinflation mode `8f31dfaf`
  → the NCI register `e07f4898` → the XBRL layer `01974ebd` → the disclosure
  contracts `9c1f1e30` → the web workspace `0862fe7a` → the goldens + the BRs
  `b98f26ad` → the full gates `70b71729` → the closure `1c970de7` → the
  archive + tag `f9002eef`; the NINE acceptance criteria ALL CLOSED in
  `reports/PHASE-067-COMPLETION.md` (the id-ledger verified: implemented
  **G 87 · INV 45 · BR 116** — the goldens G-85…G-88 + the BRs BR-114…BR-116
  landed ATOMIC with the W-314 writer, NO INV claimed, لا كتابة خارجها); the
  triple flip verified (the phase-doc header → COMPLETE ·
  IMPLEMENTATION_STATUS row 781 → COMPLETE · NEXT_ACTION → PHASE-068
  next-eligible, both planes); the evidence envelopes `phase067-plan/` +
  `phase067-w302/` … `phase067-w317/` present (17 dirs).
- **The archive verified on disk (python3 zipfile, the W-317 builder's own
  tool):** `ERP_PLATFORM_PHASE067.zip` present, 46,741,338 bytes — 10,155
  members, the FIRST member COMMIT_HASH = `1c970de7…` (the W-316 closure head,
  verified first, the OA-07 law), ZERO directory entries (FLAT), every member
  ZIP_DEFLATED (compress_type=8), no zip comment — the THIRTY-FOURTH standing
  zip (034_FINAL…067) — أرشفة الأرشيف ممنوعة.
- **The fast gates at the delivered head — GREEN (the W-301 honest deviation
  NOT repeated: `pnpm install --frozen-lockfile` completed at this plan wave,
  24.4s, so the CLIs ran live):** `docs:validate` **35/35** · `check:id-ledger`
  **0 errors** (implemented G 87 · INV 45 · BR 116; reservations 11 phases /
  0 ids) · `check:permissions-drift` **503 = 503** · `check:i18n-parity`
  **12,267 = 12,267** · `check:mobile-i18n` **371 = 371** — the raw outputs in
  `audit-evidence/phase068-plan/verification-067-closure.log`. The W-315
  full-gates envelope remains the standing evidence for the DB sweep **7,474
  GREEN** + the battery **4,580** (448 files) + typecheck/lint 8/8 + every CLI
  (not re-run at plan time — the standing law: the full battery rides the
  phase's own gates waves).

## 0b. The honest inventory (bound at implementation start)

The standing constants at the delivered head `f9002eef` (= the tag
`phase/067`): the migration chain **266** (0260–0266 the 067 seven-slot tail,
0266 the key-shape correction; the next free slot **0267**) · the entity
catalog **528** · TENANT_TABLES_REGISTRY **490** (the claim chain) · the
permissions drift **503 = 503** · ROUTE_PERMISSIONS **1,973** + SESSION_ROUTES
**74** + PUBLIC_ROUTES **39** · NAV_ITEMS **226 (20 groups)** · the report
registry **174** (the window **75**) · i18n **12,267 = 12,267** + mobile
**371** · the unit battery **4,580 standing** (448 files, 8 packages) · the
DB sweep **7,474 GREEN** standing at the 067 close · the id-ledger
implemented **G 87 · INV 45 · BR 116** (the next free **G-89** [G-80 excluded
by design]; the next free BR is **BR-117**; the next free INV is **INV-046 [no
INV claimed this phase — the fences §8]**) · the standing zips **THIRTY-FOUR**
(034_FINAL…067). The plan's binds below are PLAN-TIME; the live
journal/CLIs are the authority at every window (the 065 D-01 precedent).

## 1. The settled readings (D-00…D-15)

- **D-00 — THE TASK SPINE:** the canon tasks T-01…T-13 ride verbatim, in
  order, one wave each (T-13 split across its own two waves per the 066/067
  convention: the goldens/BRs wave + the full-gates wave), plus T-00 the
  master plan (the W-285/W-301 precedent). Every §2 scope item has its canon
  row — **no plan-own task family, no silent scope drop** (the phase doc §2's
  NINE scope items map T-02…T-12 + the close-integration item 9 rides the
  close-checklist section of T-06 + the W-330/W-331 surfaces; the spec's task
  table was authored whole at v3.1).
- **D-01 — THE MIGRATION ENVELOPE:** 0267…0270 plan-time (four slots,
  strictly increasing, `_journal.json` + the Drizzle mirrors + the
  `infra/db/migrations.ts` manifest pin in the same increment — the 066/067
  convention): **0267** the allocation family (allocation_schedules +
  allocation_schedule_lines + the `recurring_journals` auto-reversal
  additive columns + the invoice-line deferral flags) · **0268** the
  recurring-commerce family (recurring_invoice_templates +
  recurring_invoice_runs + standing_orders) · **0269** the usage/balance
  family (usage_events + contract_balances) · **0270** the data-only grants
  block (the NINE keys + the THREE underscore-clean flags + the
  role-template grants + the plan array_cat — the 0265 pattern verbatim). [A
  key-shape correction slot follows the 0266 class ONLY if a catch demands it
  — the W-315 fourth-instance lesson is standing: the foundation wave checks
  every key shape at the entitlements floor BEFORE the grants block ships.]
  Exact table-to-slot binding settles at T-01's authoring; the live journal
  is the authority.
- **D-02 — THE TABLES:** the phase doc §4's **seven** new registers
  (allocation_schedules, allocation_schedule_lines,
  recurring_invoice_templates, recurring_invoice_runs, standing_orders,
  usage_events, contract_balances) + the additive columns on
  `recurring_journals` (auto-reversal pairing) + the invoice-line deferral
  flags (additive) — the spec's own "~8" planning envelope resolves to SEVEN
  new tables (the standing_orders release ledger REUSES the blanket_orders
  pattern, no eighth register — the reuse fences §8). Catalog 528 → **535**
  plan-time; TENANT_TABLES_REGISTRY 490 → **497**; the drift 503 → **512**
  (the NINE keys the fixed delta). ALL ride `apply_tenant_policy` + the
  A1–A10 family with **composite tenant FKs on every new table** (the
  tenant-plane law; there is NO platform-plane register this phase,
  disclosed).
- **D-03 — THE APPEND-ONLY FLOORS:** allocation_schedule_lines POSTED slices
  + recurring_invoice_runs + usage_events (rated rows) + contract_balances
  computation stamps are FACT ledgers — INSERT + SELECT only, NO app-role
  DELETE (the 065/066/067 growth-ledger law); corrections are reversing
  movements, never edits. The registers themselves (schedules, templates,
  standing orders) carry RETIRED/CLOSED terminals as UPDATEs, never deletes.
- **D-04 — THE POSTING-ENGINE MONOPOLY (held):** every posting — the deferred
  release (DR deferred-revenue / CR revenue), the recognition entry, the
  prepaid amortization slice (DR prepaid-asset at invoice, CR → expense per
  slice), the accrue/reverse pair, the contract-balance presentation entries
  — rides the EXISTING posting engine (journal lines + the ADR-0006 seam,
  `apps/api/src/modules/accounting/application/posting-service.ts`), NEVER a
  direct journal INSERT (the 066/067 law carried;
  ACCOUNTING_ENGINE_SPECIFICATION §12). The goldens G-89…G-93 document the
  exact line shapes (worked examples + failure packs per the JOURNAL_RULES
  discipline).
- **D-05 — THE AMENDMENT LAW:** schedule rule changes affect FUTURE periods
  only — never rewrite posted history (the immutable posted grid; the
  amendment test pack; the BR-118 anchor). An amendment re-grids the unposted
  tail from its effective date; the posted slices are untouchable facts.
- **D-06 — THE EXACTLY-ONCE LAW:** the period-slice run posts idempotent per
  period key (the `contract_invoices` partial-unique precedent); replay is a
  typed rejection (BR-117); the auto-reversal posts exactly once paired with
  its accrual (BR-119); a concurrent double-fire is a graceful skip (the
  idempotent run ledger — the shipped pattern, never duplicated).
- **D-07 — THE METERED RATING FLOOR:** metered lines NEVER rate without a
  priced plan line — unrated usage queues, never guesses; audit events on
  rating (the BR-120 anchor; the spec §2.7's own "rated rows" discipline).
- **D-08 — THE ID-LEDGER CLAIMS (each ATOMIC with its writer wave — لا كتابة
  خارجها):** the goldens **G-89** (the deferred-release slice) + **G-90**
  (the prepaid amortization slice) + **G-91** (the accrue/reverse pair) +
  **G-92** (the recognition entry) + **G-93** (the contract-balance
  presentation entries) — five goldens; the BRs **BR-117** (the exactly-once
  period-slice guard) + **BR-118** (amendments future-only) + **BR-119** (the
  reversal exactly-once paired) + **BR-120** (the metered rating floor). NO
  INV claimed (INV-046 stays free — the posting-engine monopoly INV-001 + the
  no-last-write-wins D-03 laws already cover the family, cited not
  re-numbered).
- **D-09 — THE PERMISSION KEYS: NINE** — `accounting.schedules.manage` ·
  `accounting.schedules.post` · `accounting.accruals.manage` ·
  `sales.recurring.manage` · `sales.standing-orders.manage` ·
  `sales.subscriptions.manage` · `sales.usage.manage` ·
  `sales.contract-balances.read` · `accounting.allocation.read` (the phase
  doc §4's own list; hyphens the standing permission convention — the F1
  underscore law binds FEATURE keys only). ROLE GRANTS per the
  AUTHORIZATION_MATRIX §3 law: OWNER + ACCOUNTANT the manage family (the
  067 pattern; the SoD split settles at T-01 against the matrix precedent —
  OWNER ALL · ACCOUNTANT the manage keys except any OWNER-only approval key ·
  VIEWER the read keys where the phase lists explicit read keys) — settle the
  exact template grants at T-01 with the seed = matrix = catalog zero-drift
  law, both sides together (the 0152/W-134 lesson; the drift 503 → **512**).
- **D-10 — THE FEATURE FLAGS: THREE** — `accounting.accrual-engine` +
  `sales.recurring-billing` + `sales.subscriptions-depth` (the phase doc §4's
  own list; business + enterprise tiering per the tier-4 precedent) — all
  three underscore-clean (the F1 law; the W-315 [a] fourth-instance lesson:
  NAME the law AND ship the underscore shape); the closed-catalog
  registration + the plan grants in the same increment (the 0253/066/0265
  pattern).
- **D-11 — THE REPORT CONTRACTS: THREE** —
  `accounting.deferred-prepaid-balances` · `sales.recurring-billing-register`
  · `sales.rpo-disclosure` (the phase doc §4's own list). The registry 174 →
  **177** · the window 75 → **78** (CR-36; every contract bilingual + ⌘K + the
  plane marker law — all three tenant-plane `plane: "tenant"`).
- **D-12 — THE WEB WORKSPACE:** ONE accrual & recurring-commerce console
  section — **the TWENTY-FIRST nav group** (the group key + the AR/EN labels
  bound at the workspace wave's authoring) — NAV_ITEMS 226 → the exact count
  bound at T-12's authoring (**~233** plan-time for the seven-row console:
  the schedule workspace · the template designers · the recurring register ·
  the close checklist; NAVIGATION_MODEL §1.26 + the count block + the
  nav-icons registry-coverage guard — the W-279 class never re-hits).
  SESSION_ROUTES 74 + PUBLIC_ROUTES 39 UNCHANGED (no public accrual surface —
  every 068 screen rides the authenticated tenant console).
- **D-13 — THE i18n:** ~230 new AR/EN keys (12,267 → **~12,497** plan-time,
  the parity gate as ever; mobile 371 UNCHANGED — the CR-36 g N/A-recorded row
  **#49**).
- **D-14 — THE 066/067 SCHEDULE INTERFACE (the writer side now):** the
  allocation engine IS the documented seam the 066 provisions/grants
  time-release + the 067 SBP vesting waited for. The contract: the schedule
  register + the period-run + the exactly-once discipline; the swap stays
  ADDITIVE (their manual fallbacks remain, the same journal shapes — the 067
  plan's own D-06 letter honored from the writer side).
- **D-15 — THE 048 INTERFACE:** the contract-asset derivation defines the
  input contract for the progress certificates when 048's fixtures exist
  (parallel-safe, documented interface contract, never a blocker — the spec
  §3's own letter; L2-15's output-method consistency rule binds from the 048
  side).

## 2. The wave ledger

Every wave lands at its own commit, pushed at its own completion (the
standing order «عند الانتهاء من أي خطوة ادفعها إلى المستودع»). The canon
task spine keeps the phase doc's numbers T-01…T-13 (T-13 split across two
waves per the 066/067 convention) + the two closure waves.

| Wave | Task | Delivery |
|---|---|---|
| W-318 | T-00 | THIS MASTER PLAN + the PHASE-067 closure verification (§0a, the dispatch's first clause, executed before this plan's first line; the evidence envelope `audit-evidence/phase068-plan/`) + the IMPLEMENTATION_STATUS 068 row flip → IN_PROGRESS + the phase-doc header flip (the owner's dispatch — never auto-started; the spec's own NOT_STARTED — PLANNED posture lifted by the owner's own act) |
| W-319 | T-01 | THE FOUNDATION: migrations 0267…0270 (the seven tables + the `recurring_journals` additive columns + the invoice-line deferral flags + the RLS blocks + the grants + the append-only floors D-03) with the data-only grants block 0270 (the NINE keys + the THREE flags + the role-template grants + the plan array_cat, zero-drift 503 → 512) + `_journal.json` + the `infra/db/migrations.ts` manifest pin + the Drizzle mirrors + ENTITY_CATALOG 528 → 535 + TENANT_TABLES_REGISTRY 490 → 497 + the A1–A10 extension at the new head + the feature-catalog closed registration (the three flags, F1-clean at the entitlements floor BEFORE the grants) + SUBSCRIPTION_AND_ENTITLEMENTS + the AUTHORIZATION_MATRIX row (the D-09 template grants) + the drift CLI list extension + the id-ledger 068-row reservation (the claims D-08 binding at their writer waves) + ROUTE_PERMISSIONS UNCHANGED (keys-seed-first) |
| W-320 | T-02 | THE ALLOCATION-SCHEDULE ENGINE: the register (amount + rule RATABLY_OVER_PERIODS / BY_MILESTONES / BY_DELIVERABLES / STRAIGHT_LINE_UNITS + the period grid + the source-document link) + the amendment handling (future-only, D-05) + the period-run job with exactly-once idempotency (D-06) + the API + the specs |
| W-321 | T-03 | DEFERRED REVENUE: the invoice-line deferral flag (or the contract/subscription link) routing billed amounts to the schedule + the release journals (DR deferred-revenue / CR revenue per period) + the liability balance report data + the API + the specs |
| W-322 | T-04 | REVENUE RECOGNITION: the performance-obligation model + the recognition schedules (over time / milestones / deliverables) + the IFRS-15 five-step alignment hooks (the operational layer) + the API + the specs |
| W-323 | T-05 | PREPAID EXPENSES: the supplier-invoice prepaid flagging + the amortization slices (DR prepaid-asset at invoice, CR → expense per slice) + the coverage balance report data + the API + the specs |
| W-324 | T-06 | ACCRUAL AUTO-REVERSAL: the `recurring_journals` extension (the auto-reversal pair — accrue at close, reverse first day of the next period, D-06/BR-119) + the period-close checklist integration + the approval path from DRAFT (the existing approval machinery) + the API + the specs |
| W-325 | T-07 | RECURRING INVOICE TEMPLATES: the generic recurring sales-invoice templates (customer, lines, cycle, validity — not tied to a service contract) + the generation runs idempotent per period key (the `contract_invoices` precedent generalized; concurrent double-fire a graceful skip) + the API + the specs |
| W-326 | T-08 | CUSTOMER STANDING ORDERS: the standing-order register generating sales orders per period with the release discipline mirroring `blanket_orders` (max-commitment caps, over-release typed rejection) + idempotent per period key + the API + the specs |
| W-327 | T-09 | SUBSCRIPTION DEPTH: the usage_events register + the rating into invoice lines only against priced plan lines (D-07/BR-120) + the escalation clauses (indexed or fixed-step, effective-dated) + the renewal repricing (extending the RENEWED contract-copy flow) + the API + the specs |
| W-328 | T-10 | CONTRACT BALANCES: the recognized-vs-billed derivation (the contract asset recognized > billed · the contract liability billed > recognized over the schedules, with the computation stamps) + the RPO disclosure (transaction price allocated to unsatisfied obligations with expected timing) + the 048 interface contract documented (D-15) + the API + the specs |
| W-329 | T-11 | THE GOLDENS + THE BRs: G-89 (the deferred-release slice) + G-90 (the prepaid amortization slice) + G-91 (the accrue/reverse pair) + G-92 (the recognition entry) + G-93 (the contract-balance presentation entries) — each the worked example + the failure pack per the JOURNAL_RULES discipline + the ID_LEDGER claims landing ATOMIC with this writer (D-08 — لا كتابة خارجها; implemented **G 92** · INV 45 · BR **120**) + the BR entries BR-117…BR-120 landing in BUSINESS_RULES the same increment + the RLS A1–A10 family teeth |
| W-330 | T-12 | THE WEB WORKSPACE: the accrual & recurring-commerce console (the TWENTY-FIRST nav group; NAV_ITEMS 226 → the count bound at authoring, D-12) + the nav-icons registry coverage + the ⌘K entries (OA-04) + the AR/EN (~230 keys) + the ROUTE_PERMISSIONS band with its dated note |
| W-331 | T-13 | THE FULL LOCAL GATES: the 068 standing set standalone-first + the chain-from-zero ×2 at the final head + the full DB sweep (the 068 chunks appended + the A1–A10 re-proof incl. every new table + the exactly-once teeth + the amendment teeth + the rating-floor teeth) + the battery + typecheck + lint (the heap-2560/`--concurrency=1`/preview-stopped shape) + every CLI incl. depcruise + the three boundary negatives + the evidence envelope `audit-evidence/phase068-w331/` + the docs canon (FEATURE_CATALOG the accrual module · NAVIGATION_MODEL §1.26 · DATA_DICTIONARY the schedule/recurrence vocabularies · JOURNAL_RULES the G-89…G-93 rows · BUSINESS_RULES the BR-117…120 section · ACCOUNTING_ENGINE_SPECIFICATION · PERIOD_CLOSING the checklist section · ENTITY_CATALOG the count block · OFFLINE_CAPABILITIES_MATRIX row #49 · RELEASE_STRATEGY · SUBSCRIPTION_AND_ENTITLEMENTS) |
| W-332 | closure | THE CLOSURE: the completion report (the deferred end-to-end + the recognition walkthrough + the prepaid walk + the accrue/reverse pair + the recurring generation idempotency + the standing-order caps + the metered rating + the contract-balance derivation, each grounded in the W-331 e-part logs) + the triple flip (the phase-doc header → COMPLETE · the IMPLEMENTATION_STATUS row → COMPLETE · NEXT_ACTION → the v3.1 disposition: **THE PROGRAM COMPLETE**, both planes) + the docs canon (CHANGELOG + CURRENT_STATE) + the closure gates re-run after the flips |
| W-333 | closure | THE ARCHIVE + THE TAG: `ERP_PLATFORM_PHASE068.zip` (OA-07 — FLAT, COMMIT_HASH FIRST, ZIP_DEFLATED per entry, additive-only, byte-verified, EXCLUDING every standing zip — أرشفة الأرشيف ممنوعة) + the tag `phase/068` |

## 3. The acceptance criteria → the waves (the phase doc §6)

1. **Migrations + RLS + parity** (§6.1 — the `recurring_journals` and
   invoice-line extensions additive with zero reshape) → W-319 (+ the
   writer-wave slots, the live journal the authority; re-proven W-331).
2. **Deferred revenue end-to-end** (§6.2 — the seeded deferred invoice
   releases over its period grid, the liability balance report ties, the
   replayed period run a typed rejection) → W-320 + W-321 + re-proven W-331.
3. **Recognition + amendments** (§6.3 — milestone and over-time schedules
   recognize per rule; amendments shift future slices only) → W-322 +
   re-proven W-331.
4. **Prepaid** (§6.4 — the amortization slices post, the coverage balance
   report ties to the grid) → W-323 + re-proven W-331.
5. **Accrual pair + close checklist** (§6.5 — both legs exactly once each;
   the checklist section renders over seeded fixtures) → W-324 + re-proven
   W-331.
6. **Recurring generation + standing orders** (§6.6 — idempotent per period
   key, concurrent double-fire a graceful skip; commitment caps with
   over-release typed rejections) → W-325 + W-326 + re-proven W-331.
7. **Subscription depth** (§6.7 — metered usage rates only against priced
   plan lines, unrated queues; escalation + renewal repricing round-trip) →
   W-327 + re-proven W-331.
8. **Contract balances + RPO** (§6.8 — the asset/liability register + the
   RPO disclosure; the 048 interface contract documented) → W-328 +
   re-proven W-331.
9. **House gates** (§6.9 — CR-36 a…g) → W-331 (the full battery).
10. **Completion report + status flip + archive** (§6.10) → W-332 + W-333.

## 4. The CR-36 gate mapping

a (migrations + parity) W-319 · b (permissions zero-drift, both sides
together) W-319 → 512 · c (RLS A1–A10 + the attack suite for every new
tenant-owned table) W-319 (the extension) + W-320/W-324/W-327/W-328 (the
family teeth) + W-331 (the full re-proof) · d (typecheck/lint/unit) every
wave (its touched family) + W-331 (the full battery) · e (docs:validate)
every wave · f (feature flags + plan grants + entitlement materialization)
W-319 (the three underscore-clean flags — the F1 law named at the plan
itself) · g (the OFFLINE_CAPABILITIES_MATRIX row **#49** — the OA-02
sync-surface assessment: the schedule registers and templates read-feed the
offline clients additively; generation runs server-side; offline writes
N/A-recorded; mobile 371 UNCHANGED) W-331.

## 5. The gates law (every wave)

Every wave re-runs its own touched-family gates + the standing fast CLIs
(docs:validate · id-ledger · drift · i18n both counts) and pushes at its
own completion, its evidence envelope under `audit-evidence/phase068-w*/`;
the FULL battery (the standing isolates + the 068 candidates · the
chain-from-zero ×2 · the full DB sweep with the 068 chunks · the unit
battery · typecheck · lint · every CLI incl. depcruise + the three
boundary negatives + the exactly-once/amendment/rating-floor isolation
teeth) rides the gates wave W-331. **The W-170 verdict law stands: parsed
summaries never exit codes** (the `EXIT=0 VERDICT=RED` pathology is
standing); **the skip floor stands** (nothing skipped without a disclosed
reason — the chromium-1248 recall carried); the heap ceiling 2560 +
`--concurrency=1` + the preview-stopped gates window (the §0a memory law);
the depcruise no-circular closure gate; every catch disclosed at its wave
and repaired + re-proven in the same increment (the W-226/W-315
discipline).

## 6. The risks (the phase doc §7, the plan's own mitigations)

1. **Amendment correctness** (§7 row 1 — schedule changes must never rewrite
   posted slices): the D-05 future-only amendment law + the immutable
   posted grid + the amendment test pack (the BR-118 anchor).
2. **Double-generation** (§7 row 2 — concurrent recurring runs): the D-06
   period-key partial-uniques (the shipped pattern, never duplicated) +
   the idempotent run ledger + the graceful-skip teeth.
3. **Metered-data trust** (§7 row 3 — usage events arrive from
   tenants/integrations): the D-07 rated-against-priced-line-only rule +
   the unrated queues + the audit events on rating (the BR-120 anchor).
4. **Interface timing with 048/066** (§7 row 4 — both ride documented
   contracts): the D-14 writer-side additive swap (the 066/067 manual
   fallbacks remain, the same journal shapes) + the D-15 parallel-safe 048
   interface contract — 068 never blocks a sibling and is never blocked by
   one.

## 7. The handoff

The v3.1 program CLOSES with 068: the W-332 closure flips NEXT_ACTION to
the program-complete disposition (both planes — THE PROGRAM COMPLETE, the
three v3.1 phases 066/067/068 delivered, the owner's acceptance the
standing تسليم لا قبول law). The schedule engine is the substrate future
phases consume: the 066 grants/provisions time-release + the 067 SBP
vesting swap their manual fallbacks for the schedule contract without
journal-shape changes (D-14); the recurring-generation failures emit the
standard overdue/notification events the dunning ladder (039) and the
comms hub (041) already consume (the spec §8's own letter); the
contract-asset derivation defines the 048 input contract (D-15); the
post-program backlog (the carried open items at NEXT_ACTION) is the
owner's own disposition surface.

## 8. The fences (what 068 must NOT touch)

- **NO new INV claims** (INV-046 stays free — D-08's citation law).
- **NO second registers where reuse is the law:** the `recurring_journals`
  backbone is extended, never re-implemented (the auto-reversal pair rides
  additive columns); the service-contract cluster (012/019) is extended,
  never re-implemented; the `contract_invoices` idempotency pattern is
  generalized, never duplicated; the `blanket_orders` release discipline is
  mirrored, never re-invented; the 055 connector surface owns the usage
  ingestion adapters (out of scope, the spec §2's own letter).
- **NO posting outside the engine** (the D-04 monopoly — every 068 posting
  rides the ADR-0006 seam).
- **NO destructive migration** (additive ALTERs only — the
  `recurring_journals` extension + the invoice-line flags; the append-only
  floors D-03; composite tenant FKs D-02).
- **NO mutation of `plans.price_amount` or any price table** (the standing
  OQ-002 discipline — escalation clauses and renewal repricing write
  effective-dated NEW rows, never edits).
- **NO public surface** (every 068 screen rides the authenticated tenant
  console — SESSION_ROUTES 74 + PUBLIC_ROUTES 39 UNCHANGED).
- **NO mobile surface this phase** (the registers are server-side console
  planes; mobile i18n 371 UNCHANGED — the CR-36 g N/A-recorded row #49, the
  067 row #48 precedent).
- **The standing zips NEVER re-archived** (أرشفة الأرشيف ممنوعة — the W-333
  archive excludes every standing zip; the THIRTY-FOUR stay untouched).
