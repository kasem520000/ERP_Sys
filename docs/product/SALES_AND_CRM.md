# Sales & CRM Depth (عمق المبيعات وإدارة العملاء)

> **Status:** LIVING DOCUMENT — extended at every PHASE-060 writer wave · **Created:** 2026-12-12 (PHASE-060 W-179 — the rebate accounting lands ATOMIC with golden G-75's canon row; the phase doc's D-20 law: each section binds at its writer wave — W-180 pricing precedence · W-183 scheduling · W-184 drop-ship + G-76 · W-185 forecasting + INV-043 · W-186 the portal · W-187 credit scoring)
> **Owner:** Sales Domain Architecture · **Register:** [CR-30](../planning/COMPLETENESS_REGISTER.md) · **Phase plan:** [PHASE-060](../implementation/phases/PHASE-060.md)

The Sales & CRM depth plane: the opportunity pipeline, the campaigns
with ROI, the targets and territories, the volume rebates, the contract
pricing layers, the channels registry, delivery scheduling, drop-ship,
forecasting, the customer portal, and partner credit scoring. This
document carries the methodology + the accounting shapes each surface
documents at its delivery wave (the binding-at-the-delivery law — a
section lands with its writer, never before).

## 1. The delivered surfaces (the wave ledger so far)

| Wave | Surface | The documented shape |
|---|---|---|
| W-175/W-176 | The opportunity pipeline — `/{locale}/crm/opportunities` | The per-tenant stage ladder (D-02: ordered, probability defaults, exactly ONE won stage, soft-disable), the opportunity register (D-03: the source-lead link, the value/currency, the probability override — null = the stage default), the audited transitions through the append-only audit_events substrate; the board + the list surfaces (the FIFTEENTH NAV group). |
| W-177 | The campaigns — `/{locale}/crm/campaigns` | The register + the member attribution (D-04: lead OR partner, the two nullable FKs) + the memo cost register; **ROI = attributed revenue ÷ Σ costs** with the attribution window (the member's invoiced lines dated inside the campaign window + 30 days) — campaign costs are a documented MEMO register, never auto-posted (the honest boundary). |
| W-178 | The targets + territories — `/{locale}/sales/targets` + `/{locale}/sales/territories` | The axis register (D-05: REP\|TEAM\|TERRITORY × period, the vs-actual through the 057 dataset law — the email bridge the disclosed rep lane) + the geographic tree with the assignment windows (D-06: THE OVERLAP LAW, the at-a-date resolution). |
| **W-179** | **The volume rebates — §2 below** | **The append-only agreements + the G-75 period close + the credit-note settlement.** |
| **W-180** | **The contract price agreements — §3 below** | **The resolution precedence engine (agreement > channel price > the BR-003 chain) + the trace breadcrumb.** |
| **W-181** | **The formula rules — §4 below** | **The `price_list_rules` register + the FORMULA level in the ladder (D-09) + the preview-parity law.** |
| **W-182** | **The sales-channel registry — §5 below** | **The governed registry (D-10) + the invoice axis binding + the channel feed through the resolution engine + the /pricing/channels console.** |
| **W-183** | **The delivery scheduling — §6 below** | **The scheduled_date/window fields surfaced end-to-end + the fulfillment-planning lane at /sales/deliveries?view=schedule + the honest 056 fallback note.** |
| **W-184** | **The drop-ship chain — §7 below** | **The order-line flag + the supplier PO through the existing plane + THE G-76 SHIP-CONFIRM TIMING + the customer billing + the full-chain golden.** |
| **W-185** | **The sales forecasting — §8 below** | **The weighted pipeline (INV-043's ONE shared derivation) + the trailing-closed-months baseline + the per-period snapshot register + the KPI-feed dataset + the `sales.pipeline-forecast` report.** |
| **W-186** | **The customer portal — §9 below** | **The contact-scoped login plane (the P-05 sealed credential + the 12h stateless HMAC session — never a staff session) + the statement/invoice/payment-link views + the dispute submission (the honeypot + the per-account budget) + the admin console. [Dated 2026-12-12 (the W-187 repair, disclosed): the W-186 wave SHIPPED without this section — the binding-at-the-delivery law's own gap; the section below is reconstructed from the delivered W-186 record (the commit's own message + the shipped code) and backfilled at the W-187 wave in the same increment — never a silent rewrite of history.]** |
| **W-187** | **The credit scoring — §10 below** | **The three-factor engine (payment behavior · exposure · aging) + the append-only score register + the trigger laws (the review tasks through the crm_tasks substrate) + the class flip through the 039 review path + the `/{locale}/partners/credit` console.** |
| **W-188** | **The remaining screens + the ⌘K audit — the pricing shell's third row** | **The `/{locale}/pricing/rules` console (the W-181 API's own web plane — the register CRUD + THE PREVIEW's parity surface) + the OA-04 ⌘K registration audit (the nine-console family proven through resolveNavigation — the palette's source payload, the honest crm.depth gate).** |
| **W-189** | **THE DOCS + THE FULL LOCAL GATES (T-16)** | **The canon set verified whole: NAVIGATION_MODEL §1.18 (the CRM group at position 3 + the SIXTEENTH pricing group + the NINE rows — NAV_ITEMS 179 → 188, NAV_GROUPS 14 → 16) + this ledger's own row; the G-75/G-76/INV-043 canon rows verified at the id-ledger (implemented G 76 · INV 43 · BR 108) + the BR-003/BR-001 extensions verified + ENTITY_CATALOG 448 → 465 + AUTHORIZATION_MATRIX §3.36 + FEATURE_CATALOG; the RLS attack tests A1–A10 re-proven at the 465-catalog head (the SEVENTEEN 060 tables in the registry) + the NINETEEN isolates standalone + the chain-from-zero ×2 (the chain 0211) + the full DB sweep with the 060 chunks + the battery + every CLI + typecheck + lint — `audit-evidence/phase060-w189/`.** |

## 2. The volume-rebate accounting (W-179 — golden G-75)

### 2.1 The register model (D-07's own letter)

- **`rebate_agreements` — the APPEND-ONLY version register**: the
  agreement identity is the `agreement_no`; every amendment mints a NEW
  row at `row_version + 1` and the previous ACTIVE version flips
  `SUPERSEDED` — an in-force scale is NEVER rewritten in place (the
  retroactive-dispute mitigation: the posted accruals stand on the
  version that was in force at their close; the recomputation evidence
  lives in each accrual row's fingerprints). The scope axis is EXACTLY
  ONE of the item or its category; the window (`starts_on`/`ends_on`)
  is the agreement's validity; the scale is the ordered
  `[{min_qty, rate_percent}]` yearly ladder (strictly ascending
  thresholds, the rate within 0..100, at most 20 tiers).
- **`rebate_accruals` — one row per (agreement, period)**: the
  qualifying amount (from the POSTED invoice lines in the period), the
  tier rate in force at the close, the accrual amount, the posted
  journal id, and the settlement link (the credit note that cleared
  it). The one-row law spans EVERY version of the agreement (the
  cross-version probe) — an amendment landing between two closes of
  the same period can never mint a second row.
- **The qualifying volume** = Σ the partner's POSTED invoice lines'
  net + qty dated inside the window, the line's item inside the
  agreement's scope. Amounts are **document-currency sums** (the
  commission-base precedent's own single-currency disclosure;
  ADR-0009 strings throughout). Credit notes do NOT reduce the
  qualifying volume (D-07's letter reads the invoice lines — the
  deliberate avoidance of the settlement-credit circularity: a rebate
  credit note is NOT a volume reversal).

### 2.2 The tier ladder ("as qualification progresses")

Each period close computes:

1. **The period's qualifying volume** — the invoice lines inside the
   period;
2. **The cumulative yearly volume** — from `max(starts_on, Jan-1 of
   the closed year)` through the period end (a mid-year agreement
   accumulates from its own start);
3. **The tier in force** — the HIGHEST scale threshold whose `min_qty`
   ≤ the cumulative volume; below the first threshold NOTHING accrues
   (no row, no journal — the honest zero);
4. **The accrual** = round₄(the period's qualifying amount × the tier
   rate ÷ 100) — ONE half-up rounding at the end (the commission law).

### 2.3 The accrual journal (G-75's shape — the 0025 commission-pair precedent)

The close posts ONE journal per (agreement, period) through the
standing PostingService seam (the posting engine is never touched):

```
source  rebate_accrual:{accrualRowId}:accrual   (INV-013 idempotent)
date    the period end (the matching principle; a locked period refuses)
        DR  REBATE_EXPENSE   (the purpose-mapped 0207 template marker 5255)
        CR  REBATE_ACCRUAL   (the purpose-mapped 0207 template marker 2195)
        at   round₄(qualifying amount × tier rate ÷ 100)
```

**The tenant maps the pair once** (the 0025 law): existing tenants map
the two purposes or the close fails closed
(`PURPOSE_NOT_MAPPED` — no fallback account ever); NEW tenants map at
provisioning (`provisionCoaTemplate` reads the template markers).

**G-75 (the golden):** *the accrued rebate liability balance equals Σ
the OPEN (ACCRUED-status) accrual rows' amounts EXACTLY, at each
period close* — proven by the golden suite and carried as the
`sales.rebate-accruals` report's block-on-fail assertion (a drifted
register blocks its own export).

### 2.4 The settlement (the EXISTING credit-note plane — never a second posting path)

The settlement issues a **credit note through the existing sales
credit-note plane verbatim** — create → the `POLICY_ACTOR_ID`
approval (the job-card warranty-note precedent) → post — with ONE
line on the reference invoice (qty 1 × the settled total as the unit
price, `returnToStock: false`), then posts the companion liability
release:

```
the plane's own journal (source credit_note:{id}:post):
        DR  SALES_RETURNS    (the settled net)
        DR  VAT_PAYABLE      (the plane's own tax resolution — the credit
                              line inherits the reference line's tax code,
                              the compliant price-adjustment treatment)
        CR  AR_CONTROL       (the partner's AR falls by the gross)

the companion release (source rebate_settlement:{creditNoteId}:release):
        DR  REBATE_ACCRUAL   (the liability derecognized — G-75 stays green)
        CR  SALES_RETURNS    (nets the plane's debit leg to zero)
```

The pair leaves the standard `DR REBATE_ACCRUAL · CR AR_CONTROL`
derecognition; the accrual rows flip `SETTLED` with the note's id (the
`ck_rebate_accruals_settled_shape` floor). The whole settlement rides
ONE UoW — a failure anywhere leaves no note, no release, no SETTLED
rows.

**The plane's own laws surface verbatim** (never re-implemented): the
mandatory POSTED-invoice reference (BR-004), the return window
(`sales.return_window_days` — **a yearly-rebate tenant sets 0 (unlimited
dates); the default 14-day window would refuse a settled-months-later
reference — this is the documented configuration**, not a bypass), the
INV-016 outstanding bound (the settlement fits the reference invoice's
outstanding or the plane refuses), and the per-line credited-qty cap.

**The preview before the posting** (the phase doc §7's mitigation):
the settlement preview discloses the rows, the total, the reference
invoice's outstanding, the return-window fit, and the chosen credit
line's remaining qty — read-only.

### 2.5 The operations

- **The monthly job** (`sales.rebate-accrual-close`, pg-boss, day-1
  03:05 UTC): closes the month that just ended for every ACTIVE
  tenant holding the `crm.depth` entitlement — idempotent (the
  one-row law + the engine's source key are the double backstop), the
  whole tenant's close all-or-nothing in ONE UoW (a locked period or
  an unmapped purpose rolls back every agreement's posting; the typed
  error is logged, the operator re-closes after fixing the cause).
- **The explicit close route** (`POST /api/v1/sales/rebate-accruals/
  close`): the same service, operator-triggered (the catch-up path
  after a lock lift or a purpose mapping); the preview route carries
  the projection BEFORE any posting (the recomputation evidence).
- **The report**: `sales.rebate-accruals` (the 060 quartet's first
  contract) — the accrual register per agreement × period with the
  G-75 tie as its block-on-fail assertion.

## 3. The contract price agreements + THE RESOLUTION PRECEDENCE (W-180 — D-08)

### 3.1 The register model

- **`price_agreements`** — the contract price layer: the customer axis
  is EXACTLY ONE of the named partner or the customer-tier family
  (per BR-003's existing resolution order); the item axis; the optional
  channel axis (`sales_channel_id` NULL = every channel); the validity
  window; the qty bounds `[min_qty, max_qty]`; the **priority** (the
  higher wins inside the layer); the unit price. The lifecycle:
  DRAFT → ACTIVE (the only in-force class) → EXPIRED/CANCELLED
  (terminal; the priced fields FROZEN — corrections supersede with a
  new row, never a rewrite).
- **The one-row-per-no law**: one register row per `agreement_no`.

### 3.2 The precedence engine (D-08's ladder)

For a (customer, item, date, channel, qty) probe:

1. **AGREEMENT** — the ACTIVE agreements matching the customer axis
   (the partner OR its tier), the item, the window, the qty bounds,
   and the channel axis (a NULL-channel agreement covers every
   channel): the **highest priority** wins; ties break by the
   **partner-over-tier specificity**, then the **newest valid_from**.
2. **CHANNEL_PRICE** — the probe channel's linked price list
   (the `sales_channels` registry's per-channel price axis — D-10),
   its tier rows resolving by qty.
3. **FORMULA** (W-181 — D-09, §4 below) — the `price_list_rules`
   evaluated on the **customer's current list**: the first ACTIVE rule
   matching the item's scope (position ASC, the item-over-category-
   over-list specificity tie, the oldest row) — the qty-weighted
   moving-average cost × the rule's formula, at read time.
4. **The BR-003 chain verbatim** — CUSTOMER_LIST → TIER_LIST →
   BASE_PRICE → MANUAL (the existing `resolveSalesPrice` — the shared
   derivation, never a second implementation).

### 3.3 The resolution trace (the breadcrumb)

Every layer's candidate + rejection lands in the trace
(`[{layer, outcome, unitPrice, reason}]`) — and the quote/order line
**freezes it at creation** (the 0208 `price_trace` columns):
explicitly-priced lines carry no trace (the caller's price IS the
provenance); the precedence NEVER silently changes a posted invoice —
the resolution runs at QUOTE/ORDER time and is frozen into the
document (posted documents are immutable). The probe route
(`GET /api/v1/pricing/agreements/resolve`) renders the same trace
before quoting — the recomputation evidence the close-cycle audits
read.

### 3.4 The register's own floors

The 422 mirrors of the 0203 CHECK floors: the axis XOR, the window
order, the qty-bounds order, the price floor, the priority floor —
each with the clear typed error (`PRICE_AGREEMENT_INVALID`); the A7
not-founds render identically for unknown-vs-foreign ids.

## 4. The formula rules (W-181 — D-09)

### 4.1 The register model

- **`price_list_rules`** — the FORMULA register ON the EXISTING price
  lists (never new lists): per list, the ordered rules carry the
  formula class — **COST_PLUS_MARGIN** (the margin percent over the
  cost) or **FIXED_MARKUP** (a flat markup amount) — + the rounding
  rule (**NONE** = the 6dp internal cost precision, no tenant
  rounding | **UP** | **DOWN** | **NEAREST** at 0..6 decimals) + the
  item/category scope (the conjunctive wildcards: a NULL item axis =
  every item, a NULL category axis = every category, both set = both
  must match) + the `position` (the evaluation order) + the
  `is_active` flag. The rules are LIVING configuration: the update
  rewrites with the version + 1 stamp — the priced HISTORY lives in
  the frozen document traces, never here (the register-shape
  difference from the append-only agreement ladder: the rules derive
  prices, they are not themselves prices).
- **THE NEVER-WRITES LAW (D-09's own letter)**: the rule NEVER writes
  the price-list rows — evaluation is at read time; the
  `price_lists`/`price_list_items` tables stay the frozen register.

### 4.2 The evaluation (the FORMULA level of §3.2's ladder)

For a (customer, item) probe at the FORMULA level:

1. **The customer's current list** (`partners.price_list_id`) — no
   list → the honest SKIP;
2. **The first matching rule** — ACTIVE, the scope matching the
   item's (item, category) pair, ordered by position ASC with the
   **item-over-category-over-list specificity tie** at equal
   positions, then the oldest row — no match → the honest SKIP;
3. **The cost basis** — the qty-weighted moving average over the
   item's on-hand positions, Σ(qty × avg_cost) ÷ Σqty at the ADR-0009
   6dp precision, read AT EVALUATION TIME through the inventory
   module's public api (`standardItemCost` — the W-178 barrel
   precedent); no positive on-hand basis → the honest SKIP (never a
   fabricated cost — the same honest-N/A discipline as the D-05 rep
   lane);
4. **The formula** — COST_PLUS_MARGIN: cost × (1 + margin/100);
   FIXED_MARKUP: cost + markup; then the tenant's rounding at 0..6dp
   (NONE keeps the 6dp internal precision; UP rounds away from zero;
   DOWN toward zero; NEAREST half-up) — the pure `evaluatePriceRule`
   in the pricing seam.

### 4.3 The preview-parity law (D-09)

`GET /api/v1/pricing/rules/preview?priceListId=&itemId=` renders the
SAME derivation the resolution engine runs — `findFirstMatchingRule`
→ `standardItemCost` → `evaluatePriceRule`, byte-identical to the
trace step the quote/order line freezes (the shared-derivation law:
evaluate === preview === the frozen document trace — tested verbatim
in the golden suite). The rules console rides the W-188
remaining-screens wave (the master plan's own ledger); the probe
console at `/pricing/agreements` already renders the FORMULA trace
step through the shared vocabulary.

## 5. The sales-channel registry (W-182 — D-10)

### 5.1 The register model

- **`sales_channels`** — the governed registry (replaces the free-text
  axis): `code` UNIQUE per tenant (immutable — the registry key),
  name/nameAr, the optional per-channel price-list link (the
  channel-price axis D-08's level 2 reads), the active flag. The
  0203 CHECK floors (code 1..64, name 1..200) mirror as the 422s.
- **THE SEED MAPPING (D-10)**: migration 0209 maps the standing
  `sales_invoices.channel` free-text values to registry rows where an
  obvious mapping exists — **STANDARD → "Standard sales"** and
  **POS → "POS terminal"** per tenant (idempotent; the mapping note
  recorded in the rows themselves).

### 5.2 THE MIGRATION-OFF-FREE-TEXT LAW (D-10's own letter)

- **Historical documents keep their text verbatim**: the legacy
  `sales_invoices.channel` text column (STANDARD/POS) rides untouched
  — the posted documents are immutable.
- **NEW documents bind the registry by id**: `sales_invoices
  .sales_channel_id` (the 0209 additive column) — the invoice create
  API accepts the registry id; an unknown id or an inactive row
  refuses with the typed error pointing at the registry
  (`SALES_CHANNEL_INVALID`); there is NO free-text input path.
- **The channel feed through the resolution engine**: the quotation
  and sales-order create inputs accept the transient `salesChannelId`
  — the channel-price layer (§3.2's level 2) resolves at QUOTE/ORDER
  time and the trace freezes the evidence into the priced line (the
  channel rides the document trace, never a new column on quotes/
  orders — the additive-only law).

### 5.3 The operations

`GET/POST /api/v1/sales/channels` + `GET/PATCH /api/v1/sales/channels/:id`
+ `POST .../activate|deactivate` on the 0206-seeded `sales.channels`
key, feature-gated `crm.depth`; the console at `/{locale}/pricing/channels`
(the pricing shell's third item). The code is immutable after creation;
the no-op lifecycle flips refuse explicitly.

## 6. The delivery scheduling (W-183 — D-11)

### 6.1 The fields (the 0204 substrate surfaced)

- **`scheduled_date`** (date) + **`window_from`/`window_to`** (time) on
  `delivery_notes` — the ADDITIVE logistics metadata (the 0204 columns
  landed with the foundation; this wave surfaces them end-to-end: the
  create API, the reads, the console). The window's shape law mirrors
  the 0204 CHECK (window_to ≥ window_from — the zod's superRefine
  first line, the DB's CHECK the last line).
- **NO journal axes**: the fields never touch the posting behavior —
  a scheduled note posts exactly as an unscheduled one (the golden
  suite proves the journal + the surviving metadata).

### 6.2 The fulfillment-planning lane

`/{locale}/sales/deliveries?view=schedule` — the existing deliveries
surface's own additive extension (the register view untouched): the
scheduled board groups the notes by `scheduled_date` (ascending), the
window rendered per note; the unscheduled notes stand apart as the
backlog group. The create form gains the scheduling fields.

### 6.3 THE HONEST FALLBACK (the 056 boundary)

Carrier tracking is NOT this plane: the PHASE-056 carrier plane
(`carrier_shipments`) is INVOICE-anchored (`invoice_id NOT NULL`) and
rides the `integrations.carriers` feature gate — a delivery note (the
pre-invoice document) has NO carrier linkage, and none is fabricated.
The scheduled board carries the honest note verbatim (the plan's own
letter: «the honest fallback note where the 056 shipping plane is
absent»); the scheduling fields are logistics metadata only.

## 7. The drop-ship chain (W-184 — golden G-76)

### 7.1 The chain ladder (D-12 — the 0204 register's own service wave)

The chain register is `drop_ship_links` (migration 0204 §1): the sales
order line, the generated supplier PO + PO line, the ship-confirm
timestamp, the COGS journal id, and the customer invoice line — the
status ladder **PENDING → PO_CREATED → SHIPPED → BILLED | CANCELLED**
with the shape floors in SQL (SHIPPED ⇔ ship_confirmed_at +
cogs_journal_id; BILLED ⇔ invoice_line_id; one link per order line per
tenant). This wave adds the ONE column the chain reads —
`sales_order_lines.fulfillment_mode` (STANDARD | DROP_SHIP, migration
0210 §1; every historical line rides the STANDARD default verbatim,
never rewritten) — and binds only a DROP_SHIP-flagged line (a link on a
STANDARD line is the clear 422).

- **The link's creation act IS the supplier PO**: the PO mints DRAFT
  through the EXISTING purchasing plane (`PurchaseOrderService.create`
  via the purchasing module's published api barrel — never a second PO
  path) — the order's branch + the order's currency (a foreign-currency
  order refuses: the chain never fabricates a rate), ONE line at the
  REQUIRED supplier cost, the supplier's own typed floors verbatim; the
  link lands PO_CREATED with both ids. The qty is bounded by the order
  line's qty.
- **The ladder never shortcuts**: the ship-confirm requires PO_CREATED
  + an **ISSUED** PO — the tenant runs their own purchasing workflow
  (submit → approve → issue, the BR-010 threshold ladder included).
- **The shipped history is immutable**: a cancel flips only a pre-ship
  link; a SHIPPED/BILLED chain refuses (the CANCELLED law).

### 7.2 THE G-76 SHIP-CONFIRM JOURNAL (the COGS timing)

**G-76: COGS is recognized at the supplier's ship-confirm — never at
the order, never at the billing** — the journal's entry date IS the
confirm event, and the audit chain's three timestamps stay distinct
(the order date < the confirm date < the billing date; the golden
suite pins 2026-06-10 < 2026-06-20 < 2026-06-25 with the journal's
entry_date asserted EXACTLY at the confirm).

The journal (source `drop_ship:{linkId}:ship_confirm`, INV-013
idempotent, through the standing PostingService seam — the posting
engine untouched):

- **DR COGS** (the purpose-mapped 5100 family) and **CR
  DROP_SHIP_TRANSIT** (the 2196 template marker, migration 0210 §2 —
  the 0207 precedent: existing tenants map once, fail-closed
  PURPOSE_NOT_MAPPED until then, the tenant-maps-once recovery proven
  by the golden) at **round₄(link qty × the PO line's unit cost)** —
  both legs purpose-mapped, fail-closed through the engine's own
  resolution.
- The transit leg is the honest drop-ship shape: **no inventory row
  ever lands in the tenant's own warehouse for a drop-ship line** (the
  credit rides the goods-in-transit liability until the supplier
  invoice settles it through the standing AP plane).
- The marks land together with the journal id in ONE UoW — a failure
  anywhere (the unmapped purpose included) rolls the whole act back
  with ZERO residue (no marks, no journal — the W-179 S2 lesson).
- A second ship-confirm on a SHIPPED link refuses (the explicit state,
  never an idempotent silence).

### 7.3 The customer billing (S-21)

The chain's last slot binds the **POSTED** invoice line carrying the
link's OWN item (a wrong-item or unposted-invoice bind is the clear
422); the billing flips BILLED and never rewrites the G-76 journal —
the billing is the chain's completion, never its COGS moment.

### 7.4 The operations

`GET/POST /api/v1/sales/drop-ships` + `GET /api/v1/sales/drop-ships/:id`
+ `POST /api/v1/sales/drop-ships/:id/ship-confirm` + `POST
/api/v1/sales/drop-ships/:id/bind-billing` on the 0210-seeded
`sales.drop_ship` key (owner + sales templates), feature-gated
`crm.depth`; the cancel law is the service-level floor (no HTTP surface
flips the shipped history).

## 8. The sales forecasting (W-185 — invariant INV-043)

### 8.1 The weighted pipeline (INV-043's ONE shared derivation)

The forecast's headline number is the **weighted pipeline**:
Σ (opportunity.value × probability) over the **OPEN stages only**, where
probability = the opportunity's **override else its stage's default**
(D-03's resolution rule — `COALESCE(o.probability_override,
s.probability_default)`). The derivation lives in ONE place — the
pipeline store's two shapes (`weightedPipelineByStage` — the board's
per-stage rows; `weightedPipelineTotal` — the flat fold, the same SQL
without the GROUP BY) — and **every surface reads them** (the invariant's
own letter: never five implementations):

- **The board** (`/crm/opportunities`): the per-stage weighted headers +
  the summary bar render the `/opportunities/weighted` rows verbatim.
- **The list**: the flat total — the same store's flat fold.
- **The forecast surface** (`/sales/forecasts`): the current read + the
  snapshot act freeze the SAME derivation's output.
- **The KPI feed**: the governed `sales_pipeline` dataset — the 057 KPI
  engine's only path — carries the derivation expression **verbatim** as
  its `weighted_value` measure, with the OPEN-stage exclusion as the
  MANDATORY scope condition (`s.kind = 'OPEN'`).
- **The report** (`sales.pipeline-forecast`): the live reads through the
  CRM services + the by-stage-fold consistency tie as its block-on-fail
  assertion (the live flat total = the by-stage fold at the register's
  own 4-dp scale, folded with Decimal arithmetic — JS floats never touch
  a money fold).

**The exclusion law is identical everywhere**: the WON/LOST stages are
excluded on every surface by the SAME predicate — a closed opportunity
never moves a weighted number; the closed set's value is history (the
WON register), never forecast. The INV-043 suite
(`__db__/crm/forecasting.db.spec.ts`) proves the five surfaces derive the
IDENTICAL value at the register's 4-dp scale on a mixed fixture (stage
defaults + an override + a WON + a LOST row).

### 8.2 The history baseline (D-13's settlement)

The baseline is the **trailing 3 fully-closed calendar months' POSTED
invoiced net total** (the "trailing closed-won value"): shown **BESIDE**
the weighted number, never merged with it. The laws:

- **POSTED invoices only** — drafts never count (the vs-actual law).
- **Closed months only** — the current (still-open) month NEVER counts: a
  period that has not closed cannot be a baseline witness.
- The window bounds: the first day of the third-closed month back … the
  last day of the last-closed month (the UTC clock discipline; the same
  exported helper the service reads).
- The per-month cells render beside the total (the trailing shape), with
  the **monthly run-rate** (sum ÷ 3) shown for scale comparison — a
  3-month trailing total beside a point-in-time pipeline value are
  different animals, and the surface shows both honestly rather than
  merging them.
- The read goes through the **governed `sales` dataset** (the 057 dataset
  law — `executeDatasetQuery`, never raw SQL at the surface).

### 8.3 The snapshot register (the 0202 append-only law)

`sales_forecasts` snapshots one row per **(tenant, period)** — the
weighted value, the baseline, and the open opportunity count frozen at
the moment of the act:

- **Append-only, never mutated** (the 0202 table's own letter): a period
  already carrying a snapshot refuses a second one with the typed
  `FORECAST_PERIOD_ALREADY_SNAPSHOTTED` — the operator reviews the
  recorded row, never a silent overwrite.
- A **yearly snapshot** (month = null) is its OWN period (a NULL month
  never collides with a monthly one).
- The act is audited (`sales.forecast.snapshotted` on the append-only
  audit_events substrate) and the rows are point-in-time records — the
  forecast-versus-actual scoring record the phase doc §7 names (the
  honest comparison: a period's frozen forecast against that period's
  invoiced actuals when it closes).
- The register is LEDGER-FREE by design: a forecast never posts; INV-043
  protects the DERIVATION's consistency, not a posting.

### 8.4 The operations

`GET /api/v1/sales/forecasts/current` + `GET /api/v1/sales/forecasts` +
`POST /api/v1/sales/forecasts/snapshot` + `GET
/api/v1/sales/forecasts/:id` on the 0206-seeded `sales.forecasts` key,
feature-gated `crm.depth`; the console at `/{locale}/sales/forecasts`
(NAV_ITEMS 185 → 186, the `sales` group's fifth 060 row — the
`trending-up` registry-reviewed icon); the KPI feed through the governed
`sales_pipeline` dataset (registry 12 → 13); the
`sales.pipeline-forecast` report (the registry 153 → 154, the window 60
standing).

## 9. The customer portal (W-186 — the backfilled section)

> **The binding-at-the-delivery repair (dated 2026-12-12):** the W-186
> wave delivered the portal WITHOUT this doc section (the honest gap,
> self-caught at the W-187 gates pass). This section is reconstructed
> from the delivered W-186 record — the commit's own message, the shipped
> code (0211_portal_plane.sql + the portal service/store/session/BFF +
> the 15/15 isolation golden suite), and the standing platform laws it
> rides. The reconstruction is disclosed; the delivered CODE was never
> rewritten.

### 9.1 The contact-scoped login plane

`portal_accounts` — the partner's contact-scoped logins (the
P-05/038 sealed-credential precedent): the `{salt}.{secret}` credential
(SHA-256 + salt at rest, the ONE-time reveal at invite), the
INVITED → ACTIVE → SUSPENDED ladder, the per-account locale. The login
is the ONE public pre-session route (PUBLIC_ROUTES 30 → 31); the
per-request session re-read enforces the suspended-account revocation
floor immediately.

### 9.2 The 12h stateless HMAC session — never a staff session

The portal session is its OWN domain (the 0211 plane): a 12-hour
stateless HMAC token carrying (accountId, partnerId, issued-at) — NEVER
the staff session registry, NEVER a device JWT, never identity
inheritance. The dedicated BFF pair carries the httpOnly
`erp_portal_session` cookie — never the staff `erp_session`.

### 9.3 The views (all partner-scoped by construction)

- **The statement** — the partner's open items + aging through the
  standing BR-028 AR read;
- **The invoices list/detail** — read-only, A7 parity (a foreign
  invoice renders the SAME not-found as an unknown id — no oracle);
- **The payment links** — the 056 rows RENDERED, never generated from
  the portal;
- **The dispute submission** — the honeypot + the 5/hour per-account
  budget, routed to the 059 support pipeline as the typed
  INVOICE_DISPUTE category with the show-once thread token.

The isolation golden suite (15/15) proves the account sees ONLY its
partner's documents (the RLS attack arms: the foreign invoice renders
the same not-found; the revocation floor; the rotation).

## 10. The partner credit scoring (W-187 — T-14, D-15)

### 10.1 The complements-never-duplicates law

The credit engine COMPLEMENTS the 039 dunning ladder — in one line: **the
dunning engine COLLECTS; the credit engine SCORES + schedules reviews.**
The dunning ladder advances collection steps on overdue open items
(BR-065); the credit engine derives a 0–100 score from the partner's
payment behavior, posts NOTHING (the register is LEDGER-FREE), creates
review tasks on the documented trigger thresholds, and flips the partner's
credit class ONLY through the 039 service's own review path
(`DunningService.recordReview` — its validation, its
`sales.credit_review_recorded` audit event, its blocked-class
notification) — never a second write path, never a second task table (the
review tasks ride the crm_tasks substrate through the CRM module's own
TaskService).

### 10.2 The three factors (the documented weights)

The score derives from three factors over the partner's own posted-credit
invoice history — the arithmetic rides Decimal end-to-end (ADR-0009;
never a JS float fold):

| Factor | Weight | The derivation |
|---|---|---|
| **Payment behavior** | 40 | The on-time share of the invoiced value: Σ settled-on-or-before-due ÷ Σ invoiced over the POSTED CREDIT invoices in the trailing 365-day lookback. A partner with NO invoice history carries NO witness — the factor renders null and the score renormalizes (never a silent zero punishing a new customer). An undated settlement (a note-owned allocation) counts in the settled denominator but NEVER witnesses on-time. |
| **Exposure** | 30 | 30 × clamp01(1 − openAr ÷ creditLimit): the open-AR fold (the standing allocation idiom, base currency — the limit's own scale). A partner with NO limit set renders the factor null — renormalized away (never a silent full mark). |
| **Aging** | 30 | 30 × clamp01(1 − agedShare): the open items aged past 30 days as a share of the open AR. NOTHING OWED → NOTHING AGED → the full 30 (the honest best case — never renormalized away). |

**The renormalization law**: the fold renormalizes over the PRESENT
factors (`raw ÷ weightSum × 100`) — an absent factor never punishes and
never rewards.

**The integer score**: the 0205 register's own column — the fold rounds
half-up at 0dp through Decimal.

### 10.3 The class bands (the 0057 columns' own vocabulary)

**A ≥ 85 · B ≥ 70 · C ≥ 50 · D < 50** — mapped to the `creditScoreClass`
columns the BR-001 credit check already enforces (the 0057 block: the
tenant-mapped blocked class behaves exactly like an over-limit block).
The class change rides the 039 review path; the blocked-class
notification fires when the flip lands the tenant's blocked class.

### 10.4 The trigger laws (the BUSINESS_RULES BR-001 extension)

Any ONE of the thresholds creates ONE review task (the crm_tasks
substrate, relatedType PARTNER, the standing `Credit review — {code}
{name}` prefix — deduped while an OPEN credit-review task stands on the
partner):

- **EXPOSURE_AT_LIMIT** — the exposure ratio ≥ 90% of the credit limit;
- **AGED_PAST_60_DAYS** — any open item aged past 60 days (the 61–90 or
  90+ buckets carry balance);
- **ON_TIME_BELOW_FLOOR** — the on-time share < 60% (only when history
  exists — the null factor never fires);
- **CLASS_D** — the derived class lands at D.

The score row links its trigger's task (`review_task_id` — the
register's own column); a compute with NO trigger mints NO task; a
compute whose triggers fire while a task stands OPEN links the STANDING
task (the dedupe law); completing the task re-arms the next triggered
compute.

### 10.5 The register + the sweep

`partner_credit_scores` is APPEND-ONLY (the 0205 table's own letter —
one row per compute, never mutated): the score, the class, the full
factors bundle (the derivation's own record — the shares at 2dp, the
weights, the renormalization, the fired triggers), the computed_at/by,
the review-task link. The nightly sweep (pg-boss, 2:55 UTC — after the
dunning 2:45 + warranty 2:50 passes, before the task reminders at 5:30)
recomputes every CUSTOMER with posted-credit invoice activity (the
honest workset bound — a partner with no invoices has no scoreable
behavior) per entitled tenant; the sweep converges by construction (the
task dedupe + the flip-only-on-a-change are the nets).

### 10.6 The operations

`GET /api/v1/sales/credit-scores` + `POST
/api/v1/sales/credit-scores/sweep` + `GET
/api/v1/sales/credit-scores/:partnerId/history` + `POST
/api/v1/sales/credit-scores/:partnerId/compute` on the 0206-seeded
`partners.credit_scoring` key, feature-gated `crm.depth`
(ROUTE_PERMISSIONS 1,689 → 1,693); the console at
`/{locale}/partners/credit` (NAV_ITEMS 186 → 187, the partners group's
fourth row — the `shield` registry icon); the engine lives in the CRM
module (the W-185 forecast path settlement — the review tasks ride the
SAME module's TaskService substrate; the class flip injects the 039
DunningService), the routes ride the SALES family prefix beside the
dunning console.

### 4.4 The console (W-188 — the remaining screen)

The register + the preview render at `/{locale}/pricing/rules` (NAV_ITEMS
187 → 188, the pricing group's third row, the `calculator` icon): the
ordered rule table per price list (the kind badge, the margin/markup
value, the rounding rule + precision, the soft active flag with the
activate/deactivate acts) + the create dialog (the list picker, the kind
discriminator with its per-kind value field, the rounding family) + THE
PREVIEW (the parity law's own surface: the list + item pickers → the
matched rule + the standard cost + the derived unit price, or the honest
unmatched reason — the same derivation the engine freezes into the
document, proven byte-identical at the W-181 DB spec).
