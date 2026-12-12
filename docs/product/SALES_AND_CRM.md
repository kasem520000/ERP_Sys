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

The remaining sections land with their waves: the drop-ship chain with G-76
(W-184), the forecasting with INV-043 (W-185), the customer portal (W-186),
and the credit scoring (W-187).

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
