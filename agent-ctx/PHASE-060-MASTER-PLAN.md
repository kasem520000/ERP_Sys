# PHASE-060 Master Plan — Sales & CRM Depth (عمق المبيعات وإدارة العملاء)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-060.md`
(T-01…T-16 are the canon task spine; this plan keeps those numbers and adds T-00).

Register: CR-30 · Wave 4 / Stage 15 — the WAVE-4 OPENER (COMPLETENESS_ROADMAP §2:
S-01…S-07 · S-10/S-11/S-17/S-18/S-20/S-21 — the sales & CRM depth gaps); the preceding
Wave 3 closed at its four pillars (055 API platform · 057 BI · 058 SSO/governance ·
059 operations — the Stage-14 "enterprise" gate delivered, CR-38's assessment recorded
in the 059 completion report §8); the closure head `dd76495d` (W-171), the archive
`ERP_PLATFORM_PHASE059.zip` + the tag `phase/059` at `3d4447d3` (W-172).

Authority chain: PHASE-060.md → [CR-30](../docs/planning/COMPLETENESS_REGISTER.md)
(evidence base FULL_GAP §4 S-01…S-07, S-10, S-11, S-12, S-17, S-18, S-20, S-21) → the
delivered baseline (the shipped sales module — leads/quotes/orders/invoices/delivery
notes/price lists, stages 1–11, audit §21 "do not touch" · the PHASE-036 extensibility
core (custom fields surfaced on CRM/pricing entities) · the PHASE-039 returns &
collections plane — the dunning ladder + the partners' credit block (0057: the
creditScoreClass columns + the review-due sweep) that credit scoring complements ·
the PHASE-038 supplier-portal skeleton (P-05: the scoped-token quote-submission
precedent + `tender_intakes` + the `purchasing.supplier_portal` flag) · the
PHASE-057 report registry 152 (window 59) + the analytics dataset law · the
PHASE-052 workflow engine · the PHASE-043 ATP engine (present — the S-10 link reads
it) · the PHASE-056 payment links (when present) · the crm_tasks reminder substrate ·
audit_events) → the 059 handoff §6 (reservations carried: NONE; **G-75…G-76 + INV-043
are PHASE-060's own allocations, لا كتابة خارجها**) → this plan.

**Status: OPENED BY THE OWNER'S DISPATCH 2026-12-12 (سابقة 046–059: the dispatch —
«طيب قم الان بالتحقق من المستودع … ومن ان المرحلة PHASE-059 تم انجازها بدون اي
اخطا او فجوات ثم ابدا تنفيذ المرحلة PHASE-060 وعند الانتهاء من اي خطوة ادفعها
الى المستودع» — orders the PHASE-059 verification first, then the PHASE-060
execution, with every completed step pushed at its own commit; the implementation
waves W-173… open on the delivered base `3d4447d3`; the approval is a launch
authorization, NEVER production approval; تسليم لا قبول).** This plan's evidence
envelope: `audit-evidence/phase060-plan/` (every log same-session). **The dispatch's
standing orders carried verbatim: «عند الانتهاء من أي خطوة ادفعها إلى المستودع»
(every completed step pushed at its own commit) · «تسليم لا قبول» — delivery, never
acceptance, never production approval — binds this plan and every wave it
governs.** The dispatch's FIRST clause was executed before this plan's first line:
**THE PHASE-059 VERIFICATION** (§0a below — the closure verified at the tag
`phase/059` = `3d4447d3` on the closure head `dd76495d`, the tree clean, local =
remote by fresh clone; the standing battery re-run green THIS session at the
delivered head: docs:validate 35/35 · id-ledger 0 errors (implemented **G 74 ·
INV 42 · BR 108** — the 060 reservations G-75…G-76 + INV-043 untouched, verified
against the tool) · the drift 442 = 442 · i18n 9,865 = 9,865 + mobile 371 = 371 ·
typecheck 8/8 · lint 8/8 · the unit battery 2,916 GREEN; the archive verified:
COMMIT_HASH FIRST = `dd76495d2c1d9a3780d4f2710d96d4f76448b024` · 7,893 members ·
FLAT — spot byte-checks IDENTICAL — VERDICT: delivered without errors, no gaps).

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

The owner's standing law from the 049 program: «البعيد مصدر الحقيقة الوحيد، وكل
موجة تبدأ بالتحقق أن المحلي = البعيد قبل أول سطر» — the remote is the single
source of truth, and every wave begins by verifying local = remote before the first
line. **This session executed exactly that, first — with a disclosed recovery:**

- **The fresh-environment recovery (the 056/057/058/059 §0a class, THE FIFTH
  occurrence, disclosed in full):** the sandbox environment was purged between
  sessions — the previous clone gone, node_modules gone, the pnpm shim gone. The
  two stale local copies on the fresh container (`ERP_Sys_stale_partial` ·
  `ERP_Sys_junk_20261208` — the same damaged junk class the 058/059 plans
  recorded) are left untouched where they stand. The recovery, executed before
  this plan's first line: the fresh clone on the owner's credentials to
  **`/home/z/my-project/ERP_Sys`** → the local pnpm shim
  (`/usr/lib/node_modules/corepack/dist/pnpm.js` → `~/.local/bin/pnpm`; corepack
  enable itself needs root the container does not grant) → `pnpm install
  --frozen-lockfile` (clean, 24.5s, no lockfile drift) → the Playwright
  chromium-headless-shell provisioning (Chrome Headless Shell 156.0.8078.4 — the
  standing container-purge law, re-hit + repaired the same session).
- **The remote verified first:** `main @ 3d4447d3` = the tag `phase/059` (the
  W-172 archive+tag head; `git status` clean; local = remote confirmed by the
  fresh clone).
- **The closure trio re-proven at the fresh head:** the completion report
  (`reports/PHASE-059-COMPLETION.md` — the wave ledger W-152…W-172, the ten
  criteria CLOSED, the W-170 octet honesty record, the open-items log transferred
  explicitly) · the archive `ERP_PLATFORM_PHASE059.zip` (7,893 entries · COMMIT_HASH
  FIRST = `dd76495d2c1d9a3780d4f2710d96d4f76448b024` = the closure head, spot
  byte-checked this session · FLAT) · the tag `phase/059` → `3d4447d3`.
- **The gates re-run THIS session at the delivered head** (every log in
  `audit-evidence/phase060-plan/`): docs:validate 35/35 · id-ledger 0 errors
  (implemented G 74 · INV 42 · BR 108 — **the 060 reservations verified
  untouched**) · the drift CLI 442 = 442 · i18n 9,865 = 9,865 + mobile 371 = 371 ·
  typecheck 8/8 forced sequential · lint 8/8 forced sequential · the unit battery
  re-proven **2,916 GREEN** (api 1,455 · web 621 · mobile 393 · desktop 274 · ui
  43 · contracts 56 · domain-core 38 · sync-core 36 — the standing count intact).
- **The one fresh-container environmental catch (disclosed — the W-170 heap class,
  re-hit):** the api workspace's full `tsc --noEmit` OOM-aborted at the standing
  2048 heap ceiling on this session's container (exit 134, "Ineffective
  mark-compacts near heap limit" at 2,041 MB) even with the sandbox preview
  Next.js server stopped for the gates window (~740 MB freed). Repaired the same
  session: the heap ceiling raised **2048 → 2560** (`NODE_OPTIONS
  --max-old-space-size=2560` — the W-170 precedent's own knob, one notch up; the
  container's 3.4 Gi available headroom carries it), the api standalone GREEN,
  then the full 8/8 sequential GREEN. No product change; the class itself
  (stop the preview server for the gates window + carry a heap ceiling) is the
  W-170 law carried, only its number moved. Every later gates window this phase
  rides the same shape and discloses it per wave.

## 0b. The honest inventory (bound at implementation start)

The phase doc's ≈0124…0128 was the authoring-time estimate (v3.0); **the true
slots and counts, bound here** (each wave's D-disclosure carries its own deltas
against THESE numbers): the migration chain stands at **200** (next slot **0201**;
verified from zero twice at W-170), the table catalog at **448**, the permission
drift at **442 = 442**, ROUTE_PERMISSIONS at **1,607** + SESSION_ROUTES **42** +
PUBLIC_ROUTES **30**, NAV_ITEMS at **179** (14 groups), the report registry at
**152** (window 59), i18n at **9,865 = 9,865** + mobile **371**, the standing
unit battery at **2,916** (115+117+27+16+3+2+6+5 files), the standing DB suite at
**418 files** with the standing isolate mandate at **NINETEEN** (the W-150
promotion, carried through 059), the ADR sequence at **ADR-0021** (next
**ADR-0022** — NOT needed this phase; the phase doc §4's own letter: "no new ADR
required"), the notifications category union at the 0196 state (**25 values**),
the feature catalog at the 058/059 state.

**The six migration slots** (the 059 five-plus-grants shape; each dated at its
wave; every slot ships the RLS family + grants + COMMENT per the 0200 house
convention):

- **0201_crm_core.sql** — `sales_pipeline_stages`, `opportunities`, `campaigns`,
  `campaign_members`, `campaign_costs` (T-02/T-03/T-04's registers; tenant-
  scoped, RLS-bearing, registry-registered; the stage registry seeded per
  tenant by the provisioning/writer path in the same increment).
- **0202_sales_targets.sql** — `sales_targets`, `territories`,
  `territory_assignments`, `sales_forecasts` (T-05/T-12's registers;
  tenant-scoped).
- **0203_pricing_depth.sql** — `price_agreements`, `price_list_rules`,
  `sales_channels`, `rebate_agreements`, `rebate_accruals` (T-06/T-07/T-08/T-09's
  registers; tenant-scoped; the rebate accrual rows carry the period + scale
  fingerprints G-75 tests).
- **0204_sales_fulfillment.sql** — `drop_ship_links` + the delivery-note
  scheduling columns (`scheduled_date`, `window_from`, `window_to` — additive
  ALTER on `delivery_notes`, the existing table untouched otherwise) (T-10/T-11).
- **0205_portal_credit.sql** — `portal_accounts`, `partner_credit_scores`
  (T-13/T-14's registers; portal_accounts carries the scoped-token plane —
  the P-05/038 precedent; partner_credit_scores the review-trigger register).
- **0206_crm_grants.sql** — the DATA-ONLY grants entry (the 0195/0200
  precedent): the ELEVEN keys **442 → 453 zero-drift in the same increment**
  (matrix rows in the same change) + the TWO feature flags (`crm.depth`,
  `sales.customer_portal` — template-composable grants at the declared neutral
  zero, the F1 law) + the isolation triple updated IN THE SAME INCREMENT (the
  056 W-97/057 W-117/058 W-133/059 W-153 lesson — the registry widening and the
  attack suite travel together).

**The seventeen tables** (448 → 465): `sales_pipeline_stages` `opportunities`
`campaigns` `campaign_members` `campaign_costs` `sales_targets` `territories`
`territory_assignments` `sales_forecasts` `price_agreements` `price_list_rules`
`sales_channels` `rebate_agreements` `rebate_accruals` `drop_ship_links`
`portal_accounts` `partner_credit_scores` (+ the `delivery_notes` scheduling
column extension, additive).

**The eleven keys** (442 → 453): `crm.opportunities` `crm.campaigns`
`sales.targets` `sales.territories` `sales.forecasts` `sales.rebates`
`sales.channels` `pricing.agreements` `pricing.rules` `partners.credit_scoring`
`portal.customer_accounts` — the owner template gets the management family per
the matrix's own reader/writer split (the 0200 §4 owner-only class applies ONLY
where the surface is risky: the portal_accounts key rides the owner + the
tenant-security plane; the rest follow the 057 analytics reader/writer class).

**The four report contracts** (152 → 156, window 59 → 60): `sales.pipeline-
forecast` (the weighted pipeline + the baseline, INV-043's report surface),
`sales.campaign-roi` (attributed revenue vs cost per campaign),
`sales.target-achievement` (targets vs actuals per rep/team/territory × period,
drill-through), `sales.rebate-accruals` (the accrual register per agreement ×
period) — catalog rows + queries service + locator entry + the data-source
module in the same increment (the W-148/W-157 ALL-PIN-SITES-TOGETHER law).

**The two feature flags**: `crm.depth` (the pipeline/campaign/targets/territories
family — the CRM register's own depth switch, template-composable, the declared
neutral zero) + `sales.customer_portal` (the customer portal plane — the
038 `purchasing.supplier_portal` precedent's own shape). Closed-catalog
registration + FEATURE_CATALOG rows + the feature-catalog.ts deps map in the
same increment (crm.depth: [] standalone; sales.customer_portal: [platform.
tenant_lifecycle] — the portal rides the tenant/partner registers).

**The i18n plan**: ~260–300 new keys — the pipeline board + campaigns + targets
+ territories + pricing agreements/rules + channels + rebate surfaces + the
customer portal + the credit-scoring console ×2 AR/EN; parity equality extended
by both counts.

**The docs set**: `docs/product/SALES_AND_CRM.md` NEW (pipeline methodology,
the pricing-resolution precedence, the rebate accounting, the drop-ship chain,
the portal model) · `docs/ui/NAVIGATION_MODEL.md` (the crm/sales group
extensions) · `docs/accounting/JOURNAL_RULES.md` **G-75 + G-76** canon rows ·
`docs/accounting/ACCOUNTING_INVARIANTS.md` **INV-043** canon row (ALL THREE
ATOMIC with their writer waves — the 056 W-101 binding-at-the-delivery law) ·
`docs/product/BUSINESS_RULES.md` rows for the price-resolution precedence and
the credit review triggers · `docs/database/ENTITY_CATALOG.md` (+17 rows) ·
`docs/security/AUTHORIZATION_MATRIX.md` (§3.36 the eleven keys) ·
`docs/product/FEATURE_CATALOG.md` (the two flags) · `CHANGELOG.md` ·
`CURRENT_STATE.md` · `NEXT_ACTION.md` · `IMPLEMENTATION_STATUS.md` (the
triple-flip law).

**The EXPLAIN budget rows** (OA-06): the pipeline aggregation (the board's
tenant-stage scan), the price-resolution lookup (the (customer, item, date,
channel) agreement probe), the campaign-ROI attribution scan, the target
vs-actual aggregation, the rebate-accrual period sweep — each under the standing
1,500 budget, spec'd in the foundation wave's budget suite.

## 0c. The reservations (لا كتابة خارجها)

- **NONE carried from 059** (its §6 handoff): the 059 row claimed no ids;
  G-75…G-76 + INV-043 stay PHASE-060's own (this phase's allocations).
- **THIS phase's own allocations** (the ID_LEDGER §2 row — G-75…G-76 · INV-043 ·
  NO BR): **G-75** the rebate-accrual golden (the accrued rebate liability
  matches the agreement's progress scale exactly at each period close) ·
  **G-76** the drop-ship COGS-timing golden (COGS recognized at supplier
  ship-confirm, not at order or billing, with the `drop_ship_links` audit
  chain) · **INV-043** the pipeline-value consistency invariant (the weighted
  pipeline value equals Σ value × probability across every surface — board,
  list, forecast, KPI, report — with identical stage sets and closed-won
  exclusions). Each lands ATOMIC with its writer wave (G-75 at the rebates
  wave; G-76 at the drop-ship wave; INV-043 at the forecasting wave) + the
  canon row in the same commit (the 056 W-101 law) + the id-ledger flip
  verified at the gates (implemented G 76 · INV 43 · BR 108 at the close).
- **NO BR slots**: the 060 row carries none; BUSINESS_RULES rows this phase
  documents are EXISTING-id extensions (BR-003 the price-resolution family,
  BR-001 the credit-check link) — the wording never claims new BR ids.
- The posting engine, the RLS model, the pg-boss engine, the sync fleet, the
  command palette, the shipped stages 1–11 sales surfaces (audit §21 "do not
  touch") — untouched. The delivery-note extension is ADDITIVE columns only.

## 1. The wave ledger (each wave pushed at its own commit — the owner's standing order)

| Wave | Task | The delivery (the settled scope) |
|---|---|---|
| W-173 | T-00 | THIS MASTER PLAN (the plan-first protocol; the dispatch's first clause — the 059 verification — executed at §0a before this plan's first line) |
| W-174 | T-01 | THE FOUNDATION: migrations 0201–0206 + the Drizzle mirror (schema.ts + migrations.ts manifest pin 0206) + `_journal.json` + the migration spec + ENTITY_CATALOG rows (448 → 465) + the grants block (442 → 453 zero-drift) + the two feature flags + the isolation triple (registry + specs) + the A1–A10 extension at the 465-catalog head + the EXPLAIN budget rows (OA-06) + the drift CLI + the id-ledger re-run in the same increment |
| W-175 | T-02 | THE PIPELINE API: `sales_pipeline_stages` config CRUD (per-tenant, ordered, open/won/lost classification, probability defaults) + `opportunities` CRUD + the stage-transition service with the audit trail + the seed/writer path (provisioning seeds the default stage ladder) |
| W-176 | T-03 | THE PIPELINE WEB: the board at `/crm/opportunities` (drag-between-stages → the transition endpoint) + the list + the per-card probability/value/owner + the KPI feed (the INV-043 board surface) + NAV + ⌘K registration |
| W-177 | T-04 | CAMPAIGNS: `campaigns`/`campaign_members`/`campaign_costs` CRUD + the attribution rules (lead source + partner/order link) + the ROI computation (attributed revenue vs Σ costs) + the `/crm/campaigns` surface |
| W-178 | T-05 | TARGETS + TERRITORIES: `sales_targets` (rep/team/territory × period) + `territories`/`territory_assignments` CRUD + the vs-actual aggregation (the 057 dataset law — never raw SQL at the surface) + drill-through + the `/sales/targets` + `/sales/territories` surfaces |
| W-179 | T-06 | REBATES: `rebate_agreements` (append-only versions, yearly volume scales) + the periodic accrual job (pg-boss, the period close posts the accrual) + settlement by credit note (the existing sales credit-note plane) + **G-75 ATOMIC** (the JOURNAL_RULES canon row + the golden suite: the accrued liability matches the progress scale exactly at each period close) + the `sales.rebate-accruals` report contract |
| W-180 | T-07 | PRICE AGREEMENTS: `price_agreements` CRUD (customer/item, validity, min/max qty, priority, channel) + **THE RESOLUTION PRECEDENCE ENGINE** (agreement > channel price > formula price list > base list) + the overlap/priority golden test matrix + the resolution-trace breadcrumb on every priced line + the `/pricing/agreements` surface |
| W-181 | T-08 | FORMULA PRICING: `price_list_rules` (cost + margin + rounding formulas, evaluation order) + the preview parity (evaluate vs preview identical) + the pricing.rules gating |
| W-182 | T-09 | SALES CHANNELS: the `sales_channels` registry (governed, replaces free-text) + per-channel pricing (the channel axis through the resolution engine) + the migration-off-free-text law (existing documents keep their historical text; new documents bind the registry) + the `sales.channels` console |
| W-183 | T-10 | DELIVERY SCHEDULING: the `scheduled_date`/window fields surfaced in the delivery-note entry + the fulfillment-planning view (the scheduled lane) + the honest fallback note where the 056 shipping plane is absent |
| W-184 | T-11 | DROP-SHIP: the `drop_ship_links` chain (order line → supplier PO → ship-confirm → customer billing) + **G-76 ATOMIC** (the JOURNAL_RULES canon row + the golden suite: COGS recognized at supplier ship-confirm with the audit chain) + the full-chain DB spec |
| W-185 | T-12 | FORECASTING: the weighted pipeline (Σ value × probability) + the history-based baseline + the `sales_forecasts` snapshot records per period + **INV-043 ATOMIC** (the ACCOUNTING_INVARIANTS canon row + the consistency suite across board/list/forecast/KPI/report) + the `sales.pipeline-forecast` report contract |
| W-186 | T-13 | THE CUSTOMER PORTAL: `portal_accounts` (contact-scoped logins — the P-05/038 scoped-token precedent, hashed tokens, never staff-capability inheritance) + the statement/invoice/payment-link views + the dispute submission (rate-limited, routed to the support/case pipeline) + portal-session isolation from staff sessions (RLS attack tests) + the `sales.customer_portal` flag gating |
| W-187 | T-14 | CREDIT SCORING: `partner_credit_scores` (score class + the automated review triggers: payment behavior, exposure, aging) + the review-task generation (the crm_tasks substrate) + the `partners.credit_scoring` console + the complements-never-duplicates law vs the 039 dunning ladder |
| W-188 | T-15 | THE REMAINING SCREENS + THE WEB PLANE: `/crm/campaigns` (if not landed at W-177) + `/sales/targets` + `/sales/territories` + `/pricing/agreements` + NAV_ITEMS 179 → the extended count + ⌘K registration (OA-04) + i18n parity by both counts |
| W-189 | T-16 | DOCS + THE FULL LOCAL GATES: the canon docs (SALES_AND_CRM + NAVIGATION_MODEL + the G-75/G-76/INV-043 rows — those landed ATOMIC at their waves, verified here + the BR-003/BR-001 extensions + ENTITY_CATALOG + AUTHORIZATION_MATRIX §3.36 + FEATURE_CATALOG) + the RLS attack tests A1–A10 on all 17 tables + the NINETEEN isolates standalone-first + the chain-from-zero ×2 at the 465 head + the full DB sweep with the new 060 chunks + the battery + every CLI + typecheck + lint (the heap-ceiling shape disclosed) |
| W-190 | closure | THE CLOSURE: the completion report + the triple flip (phase doc header + IMPLEMENTATION_STATUS row incl. its header line + the report — all three together) + the docs canon (CHANGELOG · CURRENT_STATE · NEXT_ACTION → PHASE-061) |
| W-191 | closure | THE ARCHIVE + THE TAG: `ERP_PLATFORM_PHASE060.zip` (OA-07 — FLAT, ZIP_DEFLATED per entry, COMMIT_HASH FIRST, additive-only, byte-verified, EXCLUDING every standing zip — أرشفة الأرشيف ممنوعة) + the tag `phase/060` |

The waves may merge ONLY when both halves share one UoW (the 058 W-133 lesson);
every merge is disclosed in the wave's own commit message. The pre-isolation
mandate (NINETEEN standalone runs) rides EVERY DB-bearing wave's local proof.
The parsed-summary verdict rule (run-part.sh v2 — the W-170 exit-code-pathology
law) binds every DB-suite invocation this phase.

## 2. The settled readings (D-01…D-21 — the ambiguity points bound before the first build-wave line)

- **D-01 (the route shape):** the opportunity pipeline renders at
  **`/{locale}/crm/opportunities`** — the EXISTING `/{locale}/crm/pipeline` is
  the LEAD board (PHASE-019 T50) and is NEVER touched (audit §21; the phase
  doc's own "do not touch" list — the two boards coexist: leads feed
  opportunities through the source-lead link). Campaigns at `/crm/campaigns`;
  targets at `/sales/targets`; territories at `/sales/territories`; agreements
  at **`/{locale}/pricing/agreements`** (a NEW pricing group shell — three
  items: agreements, rules, channels — the NAV group #15); the credit console
  under `/{locale}/partners/credit` (the partners group's own extension); the
  customer portal at **`/{locale}/portal`** (the contact-scoped plane — its
  OWN shell outside the staff AppShell, the 038 skeleton's shape). API routes
  ride the existing controllers family (`crm/` + `sales/` + `pricing/` + the
  `portal/` public-resolution plane per the 0188/0198 precedent where
  pre-session reads are needed — the LOGIN itself is the one public surface;
  everything after the scoped token is a portal-session route).
- **D-02 (the stage model):** `sales_pipeline_stages` — per-tenant, ordered
  (position), each with `probability_default` (0–100), a `kind`
  classification (OPEN | WON | LOST — exactly ONE won stage + at least one
  lost reason per tenant's ladder; the default seeded ladder: NEW 10 →
  QUALIFIED 25 → PROPOSAL 50 → NEGOTIATION 70 → COMMITTED 90 → CLOSED_WON
  100, + LOST 0), soft-disable (never hard-delete once referenced), and the
  transition guard: an opportunity may move only to an ACTIVE stage of its
  tenant's ladder; every move writes the audit trail (audit_events — the
  append-only substrate, no new history table — the 059 W-159 law).
- **D-03 (the opportunity model):** `opportunities` — the source-lead link
  (nullable FK to `leads`; the lead's convertedAt never touched by this link),
  the owner user, the partner link (nullable — the opportunity may precede a
  partner), the value + currency (numeric 19,4 + the tenant currency floor),
  the probability override (null = the stage default — INV-043's resolution
  rule), the expected close date, the stage FK, the lost-reason mirror (when
  the stage kind is LOST), and NO journal effects of its own (the posting
  engine is never invoked by opportunity writes — pure CRM register).
- **D-04 (campaign attribution):** `campaigns` (name/nameAr, status
  DRAFT/ACTIVE/COMPLETED/CANCELLED, start/end dates, the channel axis link) ·
  `campaign_members` (lead OR partner attribution — the two nullable FKs, the
  member-type discriminator, joined_at) · `campaign_costs` (dated, the
  amount + currency + the category text + the note). **ROI = attributed
  revenue ÷ Σ costs** where attributed revenue = the invoiced lines (through
  the existing sales_invoices plane) whose order traces to a member
  (lead-converted partner OR the direct partner member link) with the
  invoice date inside the campaign window + 30 days (the attribution window
  documented in SALES_AND_CRM.md and tested). No journal postings of their
  own — campaign costs are recorded on the register (a documented
  memo-register class like crm activities; the accrual of marketing cost is
  NOT auto-posted — the honest boundary recorded).
- **D-05 (targets):** `sales_targets` — the axis discriminator
  (REP | TEAM | TERRITORY) × the period (year + the optional month) × the
  amount + currency; UNIQUE per (tenant, axis, target_id, period); the
  vs-actual aggregation reads the invoiced totals per rep (the order
  ownerUserId axis) / team (the HR plane's team membership when present, else
  the honest N/A record) / territory (the territory_assignments partner
  window) — through the **057 analytics dataset law** (a governed dataset
  module; NO raw SQL at the surface); drill-through links to the
  contributing invoice rows.
- **D-06 (territories):** `territories` (name/nameAr, the parent-territory
  self-FK for the geographic tree, the rule description text) +
  `territory_assignments` (partner OR rep assignment, the validity window
  start/end, UNIQUE per (tenant, territory, partner/rep, window overlap) —
  the overlap CHECK enforced in the service layer with the clear error);
  the partner's territory resolves at order time by the newest active window.
- **D-07 (rebates — G-75's own letter):** `rebate_agreements` — partner ×
  item-or-category × the yearly scale (the JSON scale tiers: min_qty →
  rate_percent, APPEND-ONLY versions — a version row per amendment; the
  accrual job always reads the version in force at the period close) ·
  `rebate_accruals` — one row per (agreement, period) = the qualifying volume
  (from the posted invoice lines in the period) × the tier rate in force;
  the accrual posts through the POSTING ENGINE at the period close (the
  liability side: rebate accrual liability account vs the rebate expense —
  the SALES_AND_CRM documented journal shape) and **the accrued liability
  balance must equal Σ the period accruals exactly (G-75's golden)**;
  settlement issues a CREDIT NOTE through the existing sales credit-note
  plane (never a second posting path) which marks the accrual rows settled;
  the settlement preview before posting (the phase doc's §7 mitigation).
- **D-08 (the price-resolution precedence):** for a (customer, item, date,
  channel, qty) probe: (1) the `price_agreements` — the customer (or the
  customer's tier family per BR-003's existing resolution order) + item +
  channel + the validity window + the qty bounds [min, max] + the highest
  priority wins; (2) the channel price (the `sales_channels` per-channel
  price list link); (3) the formula price list (the `price_list_rules`
  evaluated on the customer's current list); (4) the base list price. The
  winner + the full trace (each layer's candidate + the rejection reason)
  lands as the resolution breadcrumb on the priced line (the quotes/orders
  surfaces gain the trace field — additive). The precedence never silently
  changes a posted invoice — the resolution runs at QUOTE/ORDER time and is
  frozen into the document (the posted documents are immutable; the rollout
  is feature-flagged per tenant).
- **D-09 (formula pricing):** `price_list_rules` — per price list, ordered:
  the formula class (COST_PLUS with the margin percent + the rounding rule
  (NONE | UP | DOWN | NEAREST) + the rounding precision | FIXED markup
  amount) + the item/category scope; evaluation = the item's cost (the
  standard moving-average cost at read time) → + margin → rounding; the
  PREVIEW endpoint evaluates identically (preview parity tested); the rule
  never writes the price-list rows (evaluation is at read time — the
  price_lists table stays the frozen register).
- **D-10 (the channels registry):** `sales_channels` — the governed registry
  (code UNIQUE per tenant, name/nameAr, the per-channel price-list link, the
  active flag); the migration-off-free-text law: the existing free-text
  channel tags on historical documents KEEP their text verbatim (immutability
  of posted documents); NEW documents bind the registry by id (the API
  accepts the registry id; the free-text path refuses with the typed error
  pointing to the registry); the seeder maps the standing free-text values to
  registry rows where an obvious mapping exists (the seed's own note records
  the mapping table).
- **D-11 (delivery scheduling):** the ADDITIVE `scheduled_date` (date) +
  `window_from`/`window_to` (time) columns on `delivery_notes`; the entry
  surfaces gain the scheduling fields; the fulfillment-planning lane at
  `/sales/deliveries?view=schedule` (the scheduled board — the existing
  deliveries surface's own extension, additive); NO changes to the delivery
  note's posting behavior (the fields are logistics metadata, never journal
  axes).
- **D-12 (drop-ship — G-76's own letter):** `drop_ship_links` — the chain
  register: (sales order line, the generated supplier PO id, the PO line,
  the ship-confirm timestamp, the COGS journal id, the customer invoice
  line) — the flow: an order line flagged DROP_SHIP generates the supplier
  PO through the EXISTING purchasing plane (never a second PO path);
  supplier ship-confirm (the PO receipt on the drop-ship lane) triggers
  COGS recognition AT THAT MOMENT (the posting engine's documented journal:
  COGS vs inventory-transit — no inventory row ever lands in the tenant's
  own warehouse for the drop-ship line); the customer billing completes the
  chain; **G-76's golden: the COGS journal's timestamp = the ship-confirm
  event, never the order, never the billing — proven on the full-chain
  fixture with the audit trail's three timestamps distinct.**
- **D-13 (forecasting — INV-043's own letter):** the weighted value =
  Σ (opportunity.value × probability) where probability = the override else
  the stage default, over the OPEN stages ONLY (the WON/LOST stages excluded
  identically on every surface); the history baseline = the trailing
  closed-won value (the last 3 closed periods, invoiced) shown BESIDE the
  weighted number (never merged); `sales_forecasts` snapshots one row per
  (tenant, period) — the weighted total, the baseline, the snapshot at;
  **INV-043's suite: the board total, the list total, the forecast surface,
  the KPI feed, and the `sales.pipeline-forecast` report all derive the
  IDENTICAL number to the decimal (the one shared derivation function —
  never five implementations).**
- **D-14 (the customer portal):** `portal_accounts` — the contact-scoped
  login: partner_id + contact link, the hashed token (the P-05 sealed
  pattern — SHA-256 + salt, never plaintext, the one-time reveal on invite),
  the status ladder (INVITED → ACTIVE → SUSPENDED), the locale preference;
  the login is the ONE public pre-session route (the 0188/0198
  public-resolution precedent); the portal session is a SCOPED token plane —
  NEVER a staff session, NEVER identity-inheritance (the middleware resolves
  the portal token to (partner, contact) only; the staff route table is
  unreachable); the views: the statement (the partner's open items + aging —
  the existing AR reads), the invoices list + detail (read-only), the
  payment links (the 056 payment-links rows when present — rendered, never
  generated from the portal), the dispute submission (rate-limited 5/hour
  per account + the honeypot — the 059 support-portal precedent — routed to
  the support ticket pipeline as a typed category); RLS attack tests prove
  the account sees ONLY its partner's documents.
- **D-15 (credit scoring):** `partner_credit_scores` — the score register:
  partner × the computed score (0–100) + the class (A|B|C|D — mapped to the
  0057 `creditScoreClass` columns the credit check already enforces) × the
  computed_at + the factors breakdown (payment behavior: the on-time ratio;
  exposure: the open AR balance vs the limit; aging: the buckets) — the
  automated review triggers (the aging/exposure thresholds documented in
  BUSINESS_RULES) create REVIEW TASKS through the crm_tasks substrate (never
  a second task table) and flip the class on the partner row through the
  039 service's own path (never a second write path — the
  complements-never-duplicates law vs the dunning ladder: the dunning engine
  COLLECTS; the credit engine SCORES + schedules reviews).
- **D-16 (the ATP link):** the order + opportunity surfaces display the
  available-to-promise read from the 043 ATP engine (present in the base);
  the honest fallback (on-hand − reserved through the existing inventory
  reads) shows where the engine's coverage is absent, recorded as such in
  SALES_AND_CRM.md (the phase doc §2 item 14's own letter).
- **D-17 (the reports quartet):** `sales.pipeline-forecast`,
  `sales.campaign-roi`, `sales.target-achievement`, `sales.rebate-accruals` —
  ALL PIN SITES TOGETHER at their waves (catalog rows + queries service +
  locator + the sales data-source module + the window 59 → 60 declared +
  the DB spec in the same increment — the W-157 law); each report derives
  through the shared derivation functions (INV-043's own floor).
- **D-18 (the i18n):** ~260–300 keys — the pipeline board + campaigns +
  targets + territories + the pricing trio + the rebate family + the portal
  (fully bilingual) + the credit console; parity by both counts (the static
  type floor + the runtime assert).
- **D-19 (the sync-surface assessment — OA-02):** the opportunity/board
  surfaces are ASSESSED for offline clients: the registers are online-first
  (no offline contract changes — the CRM writes are collaboration-plane,
  the sync fleet's standing projection set is not extended this phase; the
  honest N/A record lands in the completion report §7 with the reasons); the
  customer portal is ONLINE-ONLY by construction.
- **D-20 (the canon doc law):** `SALES_AND_CRM.md` NEW + NAVIGATION_MODEL +
  the G-75/G-76/INV-043 canon rows land **ATOMIC with their writer waves**
  (W-179/W-184/W-185 — the 056 W-101 binding-at-the-delivery precedent);
  the gates wave verifies the id-ledger flip (implemented G 76 · INV 43 ·
  BR 108 — the 060 row's own three ids).
- **D-21 (the transfers riding their records):** the hosted-tier load
  obligations (PERFORMANCE_TEST_PLAN §10.4) + the SOC 2/ISO 27001
  readiness-matrix generator ride their standing records — NEVER the 060
  register's own rows, never a silent drop (the 059 §5 transfers stand).

## 3. The CR-36 gate mapping (every gate's own proof wave)

| Gate | The proof |
|---|---|
| (a) SQL + Drizzle + ENTITY_CATALOG | W-174 (the six slots + the mirror + the seventeen rows) |
| (b) permissions zero-drift | W-174 (442 → 453, the CLI re-run green in the same increment) |
| (c) AR/EN parity | W-176/W-188 (the i18n waves with the web surfaces; both counts green) |
| (d) docs:validate | the gates wave W-189 + every docs wave's own run |
| (e) RLS attack tests A1–A10 | W-174 (registry + specs) → re-proven at the 465-catalog head W-189 |
| (f) feature-flag gating | `crm.depth` + `sales.customer_portal` (the closed-catalog registration + the FEATURE_CATALOG rows in the same increment) |
| (g) sync-surface assessment | D-19's explicit N/A record (§7 of the completion report) |
| OA-06 EXPLAIN budgets | W-174's spec rows for the seventeen tables' hot paths |
| OA-07 archive | W-191 (the byte-verified FLAT zip + the standing zips untouched) |
| CR-48 code-evidence checklist | the completion report §7 (the mandatory table) |

## 4. The verification spine (§6 acceptance → the proof sites)

1. The configurable-stage pipeline board + audited moves + the INV-043 decimal
   parity across board/list/forecast/report → W-175/W-176/W-185.
2. Campaign ROI from attributed revenue with documented attribution rules →
   W-177.
3. Targets aggregate actuals with drill-through → W-178.
4. Rebate accruals: the G-75 golden green at each period close + settlement
   credit note clears the accrual → W-179.
5. Price resolution: the golden matrix (overlaps, qty bounds, channels) + the
   formula preview parity → W-180/W-181.
6. Drop-ship: the linked PO + the G-76 COGS timing + the audit chain → W-184.
7. The portal: contact-scoped isolation + statement/invoice/payment-link +
   dispute submission + the RLS attack proofs → W-186.
8. Credit scoring: automated triggers create review tasks; the class changes
   audited; complements the dunning ladder → W-187.
9. The CR-36 gates at the extended base → W-174 → W-189.
10. The completion report + triple flip + archive + tag → W-190/W-191.

The gates wave (W-189) runs the FULL battery — the NINETEEN standing isolates
standalone-first, the chain-from-zero ×2 at the 465 head, the full DB sweep with
the new 060 chunks (the crm-core + pricing/fulfillment/portal-credit suites),
the unit battery, every CLI, typecheck + lint (the heap-ceiling shape disclosed
per §0a) — and its envelope is `audit-evidence/phase060-w189/`.

## 5. The out-of-scope fence (the doc §2's prohibitions)

No ATP computation engine (043 — consumed, never re-implemented) · no
shipping/carrier tracking (056) · no RMA/managed warranties (039) · no FX-hedged
pricing (053) · no BI builder surfaces (057 — the datasets register there) · no
supplier-side portal features beyond the shared skeleton (038) · no SOC 2/ISO
readiness-matrix generator (D-21 — rides its record) · no hosted-tier load
claims (PERFORMANCE_TEST_PLAN §10.4 rides) · NO changes to the pg-boss engine,
the posting engine's core, the RLS model, the sync fleet, the command palette,
or the shipped stages-1–11 sales surfaces (audit §21) · and the 061/063/064
reservations are never written here (G-77…G-78 + INV-044 · G-79 · INV-045 —
their phases' own).
