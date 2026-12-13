# POS & Retail Depth (عمق نقاط البيع والتجزئة)

> **Status:** LIVING DOCUMENT — extended at every writer wave · **Created:** 2026-12-14 (PHASE-061 W-204 — T-14 the offline assessment, this document's first section; the full canon — §3 the loyalty program design · §4 the gift-card liability accounting · §5 the hardware setup · §6 the scale prefix rules · §7 the external API contract — landed with the gates wave W-205, bound at its writers per the binding-at-the-delivery law) · **Owner:** Retail Domain Architecture · **Register:** [CR-31](../planning/COMPLETENESS_REGISTER.md) · **Phase plan:** [PHASE-061](../implementation/phases/PHASE-061.md)

The retail depth plane: the loyalty programs with tiers and sweeps, the gift
cards with their liability accounting, the e-receipts, the external POS API,
the cashier hardware (printers, drawers, displays, scales), and the offline
policy that governs what a device may do when the connection is gone. This
document carries the methodology each surface documents at its delivery wave —
**the binding-at-the-delivery law**: a section lands with its writer, never
before. This session's section is the offline policy (OA-02, W-204); the full
canon lands at W-205.

## 1. The delivered surfaces (the wave ledger so far)

| Wave | Surface | The documented shape |
|---|---|---|
| W-193 | The foundation | Migrations 0212–0215 + the Drizzle mirror + the isolation triple (TENANT_TABLES_REGISTRY + A1–A10) + the purpose markers (2197/5256) + the provisioning readers + the `pos.retail_suite` flag — no user-facing surface yet, the substrate only. |
| W-194 | The loyalty core | The programs/accounts registers + the append-only EARN/REDEEM ledger + the earn/redeem journals — **G-77 ATOMIC** (earned = redeemed + expired + outstanding per account, the GL shadow at the valuation rate). |
| W-195 | The loyalty sweep + tiers | The pg-boss expiry sweep (the FIFO walk + the expiry journal) + the tier ladder re-read at every earn + the customer tier display. |
| W-196 | The gift cards | The card register + the issue/top-up/redeem/expire ledger + the POS tender integration (the G-02 split extension) — **INV-044 ATOMIC** (the three floors incl. the offline over-spend AUTO-REVERSAL, re-proven at W-204). |
| W-197 | The gift-card liability | The period-close reconciliation + the breakage journal — **G-78 ATOMIC** (the GIFT_CARD_LIABILITY GL balance = Σ outstanding card balances EXACTLY) + the `pos.gift-card-liability` report. |
| W-198 | The e-receipts | The checkout toggle (the additive sale field) + the POS_E_RECEIPT source type + the builtin EMAIL/WHATSAPP templates + the best-effort dispatch (never a failed sale). |
| W-199 | The external POS API | `pos_api_tokens` (issue/revoke/rotate + the rate limiter) + the order-push endpoint on the token plane + the submit-seam integration (never a second sale path). |
| W-200 | The ESC/POS + drawer + display | The web hardware service (WebUSB/WebSerial + capability detection + the web-local ESC/POS builders) + the bridge fallback + the drawer kick + the customer display line. |
| W-201 | The scale | The prefix rules settings + the pure parse service (weight-embedded · price-embedded · the check-digit rejection · the unknown-prefix refusal) + the checkout integration + the parse endpoint. |
| W-202 | The profiles + panel + label path | `pos_hardware_profiles` CRUD + the hardware settings panel (the profiles + test actions + e-receipt defaults + api-token admin + scale rules tabs) + the label printer path (the raw-bytes kind, the 062 handoff). |
| W-203 | The screens | `/pos/loyalty` + `/pos/gift-cards` + the seventeenth NAV group (NAV_ITEMS 188 → 191) + the ⌘K OA-04 audit + the retail template manifest enablement. |
| **W-204** | **The offline assessment (OA-02) — §2 below** | **The additive tender extension assessed · the re-validation + reversal policy tested end-to-end through the device path · the offline redemption ceiling · the no-balance-sync law · the residual risk disclosed.** |
| **W-205** | **THE DOCS + THE FULL LOCAL GATES (T-15)** | **The canon verification (G-77/G-78 at the id-ledger — implemented G 78 · INV 44 · BR 108, the 061 reservations discharged; INV-044's three floors + the offline re-proofs) + the five canon sections (§3…§7 below) + NAVIGATION_MODEL §1.19 + the FEATURE pack + the BR-039 extension + the matrix route-bind ledger + the RLS A1–A10 at the 472 head + the full local gates.** |

The full sections landed with this gates wave, every one bound at its
writer per the binding-at-the-delivery law above: **§3** the loyalty program
design (W-194/W-195) · **§4** the gift-card liability accounting
(W-196/W-197) · **§5** the hardware setup (W-200/W-202) · **§6** the scale
prefix rules (W-201) · **§7** the external POS API contract (W-199).

## 2. The offline policy (OA-02 — D-13/D-17; the assessment recorded)

### 2.1 The additive tender extension (assessed, not silent)

The offline contract's ONE additive touch: `posSaleCommandSchema`'s tender
union widened `+GIFT_CARD` `+LOYALTY` (W-196) and the `eReceipt` field
(W-198) — both **additive by the zod law** (old clients without the fields
still validate; the server treats absence as null). The sync pull/push
machinery itself is untouched (audit §21): the registers are online-first,
the command plane carries only the tender vocabulary, never a balance copy.

**THE HONEST CATCH, disclosed:** the W-204 end-to-end fixture caught the sync
handler's tender mapping silently dropping the extended fields — a pushed
offline GIFT_CARD/LOYALTY tender reached the checkout without its
`giftCardId`/`loyaltyAccountId`/`points` and refused at the checkout shape
floor. The wire schema always declared them; the transport mapping predated
the vocabulary. Repaired in the same increment (the handler carries them
verbatim — D-05's additive law through the ONE transport seam), and the RED
proof is archived at `audit-evidence/phase061-w204/handler-drop-RED.log`:
with the repair stashed, the pushed in-bounds gift-card sale fails at the
shape floor; with it restored, the same command is ACCEPTED.

### 2.2 The re-validation policy (tested)

The server re-validates INSIDE the sale's UoW at `submitOffline`: the
gift-card leg locks the card row `FOR UPDATE` and bounds the redemption; the
loyalty leg locks the ledger tail `FOR UPDATE` and bounds the burn. The
ONLINE bound refuses the whole sale typed at the ROLLBACK boundary — zero
ledger residue (no invoice, no journal, no ledger row, the register
untouched). Cite [INV-044](../accounting/ACCOUNTING_INVARIANTS.md).

### 2.3 The reversal policy (tested — the three floors, both registers)

**The gift-card offline over-spend AUTO-REVERSAL** (W-196, re-proven at
W-204 through the device path): the receipt stands; the bounded REDEEM burns
only what the card held; the REVERSAL ledger row + the companion journal (DR
AR_CONTROL · CR GIFT_CARD_LIABILITY) flip the excess back out; the
`POS_SALE_GIFT_OVERSPEND` audit event records the loss; the tender leg is
stamped `reversed` with the flipped amount. **The loyalty over-redeem of the
SAME class**: the bounded REDEEM (the account never goes negative); the
companion DR AR_CONTROL · CR LOYALTY_POINTS_LIABILITY flips the GL excess
back out so the liability stays tied to Σ outstanding points × the program
rate — [G-77](../accounting/JOURNAL_RULES.md)'s shadow; the
`POS_SALE_LOYALTY_OVERREDEEM` audit event; the tender stamp.

**THE ZERO-BURN EDGE (delivered):** an offline LOYALTY tender on a drained
(0-point) account posts NO REDEEM row (nothing held, nothing earned — the
net's own floor derivation is the `allowZeroDerivation` no-op), and the
companion journal keys its posting source on the sale's **invoice** with the
**leg-suffixed operation** (no ledger row exists to name at zero burn, and
`journal_entries.source_id` is a UUID column — the invoice is the
uuid-storable site): **the receipt stands** — the FULL tender value flips
back out of the liability onto the tenant's receivable (DR AR_CONTROL · CR
LOYALTY_POINTS_LIABILITY), the `POS_SALE_LOYALTY_OVERREDEEM` audit event
records the loss, and the tender leg is stamped `reversed`; the account's
ledger stays empty and never goes negative.

### 2.4 The offline redemption ceiling (`pos.offline_redemption_ceiling`)

The tenant-configured documented cap on the total gift-card + loyalty tender
value a single offline POS session may accept (a nullable canonical 4-dp
money string; default `null` = no tenant-configured ceiling — pin-neutral to
the golden effective-config hashes). **The OFFLINE CLIENT enforces it as a UI
floor** (the tender builder refuses beyond the cap while offline); **the
SERVER NEVER TRUSTS it** — a client ceiling is UX, never a control. The
server-side floors are the re-validation (§2.2) and the reversal (§2.3).

### 2.5 The no-balance-sync law

The registers are ONLINE-FIRST (server-authoritative): the device NEVER holds
a gift-card or points balance copy (D-17). The delivered web counter's offline
outbox builds `CASH|CARD` tenders — the extended vocabulary rides the
server-validated command contract (the external POS API W-199 and the
offline command schema carry the full union); client-side gift-card tender
building rides future client waves (the honest boundary, disclosed).

### 2.6 The residual risk (the honest disclosure)

The concurrent offline over-spend REVERSES: the goods left with the
customer; the tenant's loss record stands (the AR_CONTROL receivable + the
audit event). No client ceiling can prevent it — the server re-validation is
the only real floor, and once the receipt stands it reverses, never refuses.
Two devices redeeming the same card/points offline in the same window both
post; both excesses land on the partner as receivables. This is the
documented cost of the offline POS contract, accepted at the phase plan and
recorded here.

**The evidence line:** the policy suite
`apps/api/src/__db__/pos/offline-policy.db.spec.ts` (O1…O7 — the wire, the
gift-card over-spend, the loyalty over-redeem, the zero-burn edge, the
online bound, the replay, the ceiling row) + the W-196 three-floor suite
re-proven at W-204 through the device path.

## 3. The loyalty program design (W-194/W-195 — G-77)

### 3.1 The register model (the 0212 registers)

- **`loyalty_programs`** — the per-tenant program register: EXACTLY ONE
  earn axis per program (**PER_AMOUNT** — points per currency unit ·
  **PER_ITEM** — points per unit sold), the tier ladder (the `tiers`
  jsonb: the name + the threshold points; strictly ascending thresholds,
  evaluated at every earn), the expiry policy (`expiry_days` from earn,
  nullable = the points never die), the **valuation rate** (numeric 19,4 —
  the points → currency policy the liability journals post at, the
  documented rate policy the phase acceptance #3 reads), the soft active
  flag.
- **`loyalty_accounts`** — the per (tenant, partner, program) register:
  exactly-one-ACTIVE enforced by the **NULLS NOT DISTINCT** natural key
  (the 0201 campaign_members precedent); the tier + the outstanding points
  are **DERIVED reads** (the ledger's fold), never stored copies — the
  INV-043 no-cached-copies law.
- **`loyalty_transactions`** — the **APPEND-ONLY** ledger: kind
  EARN | REDEEM | EXPIRE | ADJUST, points (integer > 0), the
  **`balance_after` stamp** (the per-account running balance — G-77's own
  probe evidence), the source-document links (`source_type` POS_SALE |
  INVOICE | SWEEP | ADMIN + `source_id` → the document), the redemption's
  **valuation** (the currency value the liability journal debits), the
  expiry sweep's batch stamp.

### 3.2 The earn rules (whole points; the earn rides the sale's UoW)

The earn is called **INSIDE the sale's UoW** — the POS checkout + the
sales-invoice post hook (never a second transaction), and it requires an
ACTIVE enrollment of the customer (the walk-in without one simply never
earns — the A7-class honesty: the any-status probe reads first and refuses
on the status itself, a suspended enrollment is the typed refusal, never a
silent skip):

1. **PER_AMOUNT** — `floor(totalNet ÷ earnUnitAmount) × pointsPerUnit` —
   whole points only;
2. **PER_ITEM** — `Σ floor(line qty) × pointsPerUnit` — whole points only
   (Decimal 0dp half-up; never a fractional point on either axis).
3. **THE ZERO-DERIVATION NO-OP**: a document deriving 0 points is the
   honest NO-OP at the checkout (nothing earned, no ledger row, no journal,
   the sale stands — `allowZeroDerivation`) while the invoice post hook
   keeps the typed refusal (an authored document that earns nothing by an
   operator error must be caught — the W-194 letter, disclosed).

### 3.3 The tier ladder (re-read at every earn)

The thresholds are re-read from the program at **EVERY earn-shaped ledger
row** (the earn + the UP adjust — the ladder is living configuration,
never a stored copy): the lifetime derived from the fold, the tier = the
highest threshold whose points ≤ the lifetime. **The flip** (the derived
tier crossing a rung between the pre-earn and the post-earn lifetime)
lands as the APPEND-ONLY evidence pair: the `pos.loyalty_tier_flipped`
audit event (from/to/lifetime) + the deduped `crm` inbox row (once per
account per tier — `uq_notifications_dedupe` is the structural
convergence; only REACHED rungs notify; a ladder edit that flips the
account down lands the audit row alone — the honest boundary). The
account row itself is NEVER stamped with a tier copy (the INV-043 law);
the DOWN adjust never de-tiers (the lifetime is monotonic; the ADJUST
axis is not the earned axis).

### 3.4 The expiry policy + the sweeps

The loyalty policy is **days-from-earn** (`expiry_days` on the program;
the `expires_on` stamp lands on the EARN row at earn time — null-expiry
lots never die); the fixed-date class is the gift-card register's own
expiry (§4.5). The sweep is the pg-boss job `pos.loyalty-expiry-sweep`
(cron `5 3 * * *` — 03:05 UTC, the standing sweep ladder's own slot) over
every ACTIVE tenant, inside each tenant's own UoW (ADR-0005):

- **THE FIFO ALGEBRA** — a PURE function over the account's chronological
  ledger: every EARN row is a LOT; every REDEEM/ADJUST consumes from the
  lots soonest-to-expire first (the ISO-date lexicographic order,
  null-expiry lots last — the customer's redemption always burns the
  points that would die first); every prior EXPIRE row (its `source_id`
  names the lot) marks that lot already swept. **Idempotent by
  construction**: a re-run re-derives remaining 0 for settled lots and
  posts nothing; the concurrent-race floor rides the SAME
  SELECT … FOR UPDATE tail lock the redeem path holds.
- **THE GL SHADOW at the lot's own rate**: the expire journal posts at
  the lot's PRO-RATA valuation — remaining × (the earn row's valuation ÷
  its points) — so the liability release EXACTLY reverses what the earn
  credited, whatever later rate edits did to the program.
- **THE CLOCK LAW**: asOf defaults to the DATABASE'S OWN CURRENT_DATE (no
  Date.now()+delta anywhere in the sweep's path). One deduped `crm`
  inbox notice per swept account per sweep date.
- **G-77's equation holds at EVERY sweep** — per account,
  **earned = redeemed + expired + adjusted + outstanding** (the golden
  suite proves it on the mixed fixture earn → redeem → earn → expire,
  re-run at each sweep; the `pos.loyalty-activity` report carries the
  `pos-loyalty-g77` per-account ledger tie as its block-on-fail
  assertion).

### 3.5 The journals + the GL shadow

All through the standing PostingService seam (never a second posting
path), all purpose-mapped through the 0212 marker pair — the tenant maps
the pair once (fail-closed `PURPOSE_NOT_MAPPED`; NEW tenants map at
provisioning):

```
EARN (source loyalty:{ledgerRowId}:earn — INV-013 idempotent, entryDate = the sale date):
        DR  LOYALTY_EXPENSE             (the 0212 template marker 5256)
        CR  LOYALTY_POINTS_LIABILITY    (the 0212 template marker 2197)
        at  round₄(points × the program's valuation rate)

REDEEM at checkout: NO standalone journal — the sale's own settlement journal
        debits LOYALTY_POINTS_LIABILITY at the redeemed valuation (the G-02
        split, §4.3; zero double-count by construction). The engine's own
        standalone redeem posts the balanced pair
        DR LOYALTY_POINTS_LIABILITY · CR SALES_DISCOUNTS at the valuation
        (the revenue-side discount — the standard retail treatment).

EXPIRE (source loyalty:{ledgerRowId}:expire — the sweep):
        DR  LOYALTY_POINTS_LIABILITY
        CR  LOYALTY_EXPENSE              (the expense un-booked)
        at  the lot's own pro-rata valuation.

ADJUST: the UP adjust posts the earn pair; the DOWN adjust posts the
        un-booking pair (the same shape the expiry rides).
```

**The valuation-rate policy (the documented rate policy):** the points
liability is valued at the program's rate at EARN time — **the rate stamps
the ledger row, never re-valued**. **The GL shadow:** the
LOYALTY_POINTS_LIABILITY balance = Σ the outstanding points' valuations
EXACTLY (tied by construction — every journal posts at the SAME valuation
as its ledger row; the redemption's liability release can never exceed
the outstanding balance — the SELECT … FOR UPDATE tail lock inside the sale
UoW is the primary floor, the typed `LoyaltyRedeemInsufficientError` the
refusal, never a negative balance) — [G-77](../accounting/JOURNAL_RULES.md)
+ note 29.

**The operations:** the console routes (`POST/GET /api/v1/pos/loyalty/programs`,
`GET …/programs/:id`, `POST/GET …/loyalty/accounts`, `GET …/accounts/:id`,
`GET …/accounts/:id/ledger`, `POST …/accounts/:id/adjust`,
`POST …/accounts/:id/status` — ROUTE_PERMISSIONS 1,693 → 1,702 at W-194)
ride the 0215-seeded `pos.loyalty` key, feature-gated `pos.retail_suite`;
the customer tier display rides `GET …/loyalty/partners/:partnerId/summary`
(W-195 → 1,703 — the partners console's own surface: the derived tier + the
next rung + the outstanding points). The checkout's earn/redeem acts ride
the sale path's own `pos.sales.sell` INSIDE the sale UoW — the
least-privilege floor, never the admin key. The console at
`/{locale}/pos/loyalty` (NAV_ITEMS 188 → 189, the `stamp` icon —
[NAVIGATION_MODEL §1.19](../ui/NAVIGATION_MODEL.md)); the sweep is the
pg-boss job's own act, never a console button; the report
`pos.loyalty-activity` (the registry 154 → 155, the window 60 → 61
declared) with the G-77 tie as its block-on-fail assertion.

## 4. The gift-card liability accounting (W-196/W-197 — INV-044 + G-78)

### 4.1 The register (the 0213 registers)

- **`gift_cards`** — the per-tenant card register: the human card code
  (unique per tenant), the balance (numeric 19,4) with the **DB CHECK
  `balance >= 0` AS THE FLOOR OF LAST RESORT** (the INV-044 suite probes
  it directly; the primary floor is the service's SELECT … FOR UPDATE
  bound inside the sale UoW), the initial amount, the expiry (date,
  nullable = no expiry), the status ladder ACTIVE | EXPIRED | VOID, the
  holder partner (nullable — a walk-in card's holder is the counter).
- **`gift_card_transactions`** — the **APPEND-ONLY** ledger: kind
  ISSUE | TOP_UP | REDEEM | EXPIRE | VOID | REVERSAL, amount, the
  `balance_after` stamp, the source-document links (ADMIN at
  issue/top-up/void; **POS_SALE + the sales_invoice id on every REDEEM** —
  the 0213 shape law: every REDEEM names its sale; SWEEP + the batch stamp
  on EXPIRE), the reversal links (`reversed_transaction_id` + the reason —
  the offline over-spend auto-reversal's own evidence).

### 4.2 The deferred-revenue shape (the issue/top-up journals)

```
source gift_card:{ledgerRowId}:issue|top_up   (INV-013 idempotent per row)
date   the act's date
        DR  the tender cash/till   (the console's cash-account picker —
                                    an explicit account id, never a guess)
        CR  GIFT_CARD_LIABILITY    (the 0213 template marker 2198)
        at  the loaded amount
```

**D-05's deferred-revenue shape verbatim** — cash received, liability
booked. The single-currency floor: the card's currency must equal the
tenant base (the typed refusal, disclosed). The VOID act: zero-balance
only — a loaded card is redeemed or stays a liability, never silently
destroyed (the 0213 CHECK's own floor).

### 4.3 The checkout redemption + the G-02 split

The checkout calls `redeemAtCheckout` **INSIDE the sale's UoW** — the ONLY
REDEEM writer. In-bounds: the bounded REDEEM row (the `balance_after`
stamp) + the GL liability debit riding the sale's OWN settlement journal —
**the G-02 split widened (W-196)**: cash → till · card → CARD_RECEIVABLE ·
**GIFT_CARD → the purpose-mapped GIFT_CARD_LIABILITY debit** · LOYALTY →
the purpose-mapped LOYALTY_POINTS_LIABILITY debit (fail-closed, the
CARD_RECEIVABLE precedent); the tender-sum equality check covers ALL FOUR
methods. **Zero standalone journal — zero double-count by construction**
(the ledger row posts without its own journal; the settlement journal
carries the GL leg).

### 4.4 The over-spend AUTO-REVERSAL (cross-reference)

[§2.3](#23-the-reversal-policy-tested--the-three-floors-both-registers)
carries the three floors verbatim (the online bound · the offline
in-bounds · the offline over-spend AUTO-REVERSAL with the companion
journal DR AR_CONTROL · CR GIFT_CARD_LIABILITY, the
`POS_SALE_GIFT_OVERSPEND` audit event, and the tender leg stamped
`reversed`) — re-proven at W-204 end-to-end through the device path. The
zero-balance edge: a card holding nothing posts NO REDEEM row at all (the
0213 `amount > 0` floor) — the REVERSAL row alone is the evidence.

### 4.5 The expiry + the breakage

The sweep is the pg-boss job `pos.gift-card-expiry-sweep` (cron
`20 3 * * *` — 03:20 UTC) over every ACTIVE tenant's cards past their own
fixed-date expiry. **A LOADED card**: the APPEND-ONLY EXPIRE row (amount =
the remaining balance, `balance_after` 0, source SWEEP + the batch stamp) +
the register flip ACTIVE → EXPIRED + **the breakage journal**:

```
source gift_card:{ledgerRowId}:expire
        DR  GIFT_CARD_LIABILITY    (2198)
        CR  GIFT_CARD_BREAKAGE     (the 0213 marker 4930 — the W-193
                                    4910-collision re-bind's own slot)
        at  the card's remaining balance — the unredeemed liability
        leaves the books as the documented breakage income
```

**A ZERO-BALANCE card flips its status ALONE** — no ledger row (the 0213
`amount > 0` floor), no journal (nothing left to release) — the
zero-balance status-flip-alone law. **No arming, no double launch**: the
workset reads ACTIVE cards only — a swept card is EXPIRED and never
re-enters the workset (the register flip IS the idempotence stamp); the
INV-044 row lock serializes a racing checkout redemption (the checkout
that wins first spends; the sweep then releases what truly remains — the
sale never dies at expiry second, disclosed). One deduped `crm` inbox
notice per swept card per sweep date.

### 4.6 The G-78 close tie

**G-78: the GIFT_CARD_LIABILITY GL balance = Σ the ACTIVE cards'
outstanding balances EXACTLY, at each period close** — tied by
construction: every ISSUE/TOP_UP credits at the loaded amount; every
REDEEM debits at the redeemed amount; every over-spend REVERSAL re-credits
the excess the card never held; every EXPIRE debits at the released
balance. The period-close checklist's own review item (the fourth blocking
review since W-197 — [PERIOD_CLOSING.md](../accounting/PERIOD_CLOSING.md))
verifies against the `pos.gift-card-liability` report (the registry
155 → 156, the window 61 standing) whose `pos-gift-card-g78` block-on-fail
tie reads the same equation; the console's liability read delegates to the
reporting registry's ONE query engine (never a second SQL copy) —
[G-78](../accounting/JOURNAL_RULES.md) + note 30. The operations:
`POST/GET /api/v1/pos/gift-cards/cards`, `GET …/cards/:id`,
`GET …/cards/:id/ledger`, `POST …/cards/:id/top-up`,
`POST …/cards/:id/void` (W-196, ROUTE_PERMISSIONS 1,703 → 1,709) +
`GET /api/v1/pos/gift-cards/liability` (W-203 → 1,719) on the 0215-seeded
`pos.gift_cards` key, feature-gated `pos.retail_suite`; the console at
`/{locale}/pos/gift-cards` (NAV_ITEMS 189 → 190, the `wallet-cards` icon).

## 5. The hardware setup (W-200/W-202 — D-08/D-09/D-10/D-11)

### 5.1 The profiles (`pos_hardware_profiles`, the 0214 register)

Per station (the terminal FK) × device kind (PRINTER | DRAWER | DISPLAY |
SCALE | LABEL) × connection (WEBUSB | WEBSERIAL | BRIDGE — the enum
CHECK), the vendor/product ids (the capability detection's own filter),
the jsonb overrides with the **supported-key whitelist** — `dialect` ·
`drawerPin` (2|5 — the kick connector) · `pulseOn`/`pulseOff` · `baudRate`
· `receiptSize` (80mm|58mm) · `displayColumns` — an UNKNOWN key refuses
typed (a typo'd override that silently does nothing is the dishonest
class) — and the soft active flag. **THE SOFT-ACTIVE LAW (the 0218
repair, honestly disclosed):** the 0214 full unique contradicted its own
documented law (it refused the REPLACEMENT row after a soft-deactivation
and froze the slot forever at one row); the 0218 PARTIAL unique index
(`WHERE is_active = true`, NULLS NOT DISTINCT) restores the contract —
one ACTIVE binding per terminal × kind × serial path; inactive rows
co-exist as frozen history; deactivation is an UPDATE, the freed slot
accepts the replacement.

### 5.2 The capability detection + the ESC/POS builders (the web-local copy)

`detectHardwareCapabilities` is the browser + shell probe (secureContext ·
webusb · webserial · bridge · bridgePrint — the fail-closed `detectBridge`
of the 021 contract; absent APIs read as false, never a throw). **THE
DUPLICATION LAW**: `apps/desktop` already carries the pure ESC/POS builders
for the shell's `print.printRaw` seam (PHASE-021), but apps/web NEVER
imports apps/desktop (the clients-never-import-other-clients law) — the
web plane re-declares its OWN builder set
(`apps/web/lib/hardware/escpos-builders.ts`): init · justify · text lines ·
feed · cut · the drawer kick · the display clear + frame
(`renderReceiptBytes` / `renderTestReceiptBytes` / `renderTestLabelBytes`
over the SAME `ReceiptPayload` contract the server templates render — the
import TYPE-ONLY, zero ui runtime code in the client bundle). The wrapping
law carried verbatim (the Arabic token never split mid-word; the driver
owns shaping + RTL — the 021 documented assumptions); every amount passes
through as the DECIMAL STRING the server emitted (ADR-0009 — never parsed
to a float).

### 5.3 The desktop-bridge fallback (print.printRaw — the capability-gated degrade)

The receipt print path **PREFERS the browser device** (WebUSB printer /
WebSerial), **FALLS BACK** to the bridge's existing `print.printRaw`
contract member (the PHASE-021 seam, never extended this wave), and
**DEGRADES** to the standing `window.print` floor. **The honest
boundaries, disclosed:** the bridge has NO display member (pushing display
bytes through `printRaw` would print text on receipt paper — the display
is a WebSerial-plane device; extending the bridge contract belongs to its
own decision record, never smuggled into a wave). The connection lifecycle:
`requestDevice`/`requestPort` demand a user gesture, so the panel's
connect act RETAINS the opened transport in a module singleton and the
counter's hot path (receipt print · drawer kick · display line) rides the
retained handle and never re-prompts; the panel's test actions
deliberately connect FRESH from the profile (an explicit gesture per test)
and close after the write.

### 5.4 The drawer kick + the customer display

The drawer kick rides the SAME ESC/POS plane on sale completion — the
ONLINE path only (the offline sale kicks locally through the bridge at the
device's own act — the honest boundary recorded). **THE HONEST
CORRECTIONS over the plan's own spellings** (recorded in the W-200
evidence, repaired in-increment — the honest-catch culture): the kick is
**`ESC p m t1 t2`** (0x1B 0x70 — m: 0/48 → connector pin 2 · 1/49 → pin 5;
t1/t2 the on/off times in 2ms units), NOT `GS p` — the command does not
exist in the ESC/POS reference; the pole-display plane is the **CLEAR
(0x0C) + text frame**, NOT `ESC !` (the print-mode selector, not a display
command). The customer display line (the running total + the last line)
renders on the serial display profile with the over-long lines TRIMMED,
never wrapped (a pole display is two physical lines; wrapping would
scroll).

### 5.5 The test actions + the console (the /pos/hardware panel)

The FOUR tabs: **the profiles register** (terminal × device kind ×
connection + the overrides, identifiers mono dir=ltr) · **the test
actions** (the W-200 service's client-side acts over WebUSB/WebSerial/the
bridge — the standing bilingual test receipt at 80/58mm per the terminal's
receiptSize, the display frame, the label bytes; the typed ack (transport
+ detail) stamps back through `POST …/profiles/:id/test-result` — the
register's last-tested columns are the evidence trail) · **the e-receipt
defaults + the api-token admin + the scale prefix rules** (the settings
tabs, D-14). The panel NEVER writes outside the profile/settings/token
stores; the W-187 console conventions hold (the pools degrade to empty,
a 403 tab renders its forbidden state, the DATA-SLOT law, every write
surfaces its typed error localized). **The physical acks, the honest
class:** the headless gates prove the builders, the routing and the bridge
path (mock transports); the physical drawer pulse / printed test receipt /
pole-display frame ride the owner's on-site checklist — disclosed. The
operations: `GET/POST /api/v1/pos/hardware/profiles` + `PUT
…/profiles/:id` + `POST …/profiles/:id/test-result` (W-202,
ROUTE_PERMISSIONS 1,714 → 1,718) on the 0215-seeded `pos.hardware` key,
feature-gated `pos.retail_suite`; the console at `/{locale}/pos/hardware`
(NAV_ITEMS 190 → 191, the `printer` icon — the ONE new registry glyph).

### 5.6 The label path + the 062 handoff

The LABEL device kind rides the SAME raw-bytes path (the profile's device
kind LABEL — `renderTestLabelBytes`); the raw-bytes interface is what the
PHASE-062 template designer will consume. **THE RECORDED SPLIT**: the
HARDWARE path lands here (W-200/W-202); the TEMPLATE design stays 062 (the
phase doc §2.7's own letter — never smuggled into this wave).

## 6. The scale prefix rules (W-201 — D-12)

**The EAN-13 anatomy**: prefix(2) + item code(5|6) + embedded value(5|4) +
the GTIN-13 check digit = 13 digits (a 5-digit item-code window carries a
5-digit embedded value; a 6-digit window a 4-digit one).

**The two embeddings + the divisor law** (the rule carries its own
divisor; the division rides the domain-core Decimal — exact, never a
float):

1. **WEIGHT** — the embedded grams ÷ 1000 → the **QTY** at the item's OWN
   base price (the system's truth — the weighed amount priced by the
   item);
2. **PRICE** — the embedded cents ÷ 100 → the **line's own price with QTY
   1**.

**THE HONEST PRICE-EMBEDDED CONVENTION (disclosed):** the 13 digits carry
NO weight — the weighed portion sells AS A UNIT at the scale's embedded
price; qty 1 × the embedded price = the scale's label total EXACTLY, zero
money drift (no division is invented); the store that wants inventory
fidelity configures WEIGHT rules and keeps its scale prices in sync with
the item prices — the documented convention.

**The item resolution + the typed refusals**: the barcodes table probe
FIRST, the item code (sku) fallback — an unresolvable code is the typed
`POS_SCALE_ITEM_UNKNOWN` (A7 parity); the **check-digit floor** — the
GTIN-13 checksum (digits 1–12 weighted 1/3 alternating from the left; the
check digit = (10 − sum mod 10) mod 10) validated AFTER a rule matched:
a failing checksum is `POS_SCALE_CHECK_DIGIT` (the corrupt-read refusal —
the label is corrupt or the scanner misread); the **unknown-prefix
fallback** — a code matching NO configured prefix is `NOT_SCALE`, never
an error (the caller falls back to its own lookup; a normal product
EAN-13 is never a silent parse).

**The settings row**: `pos.scale_prefix_rules` — a `tenant_settings` row
(the D-15 honest re-bind — never a table), the zod schema (max 10 items;
each prefix 2 digits, embedded WEIGHT|PRICE, divisor 1000|100,
itemCodeDigits 5|6); the documented default `[]` parses NOTHING — the
plane is opt-in by configuration; rules apply in the configured order,
the FIRST matching prefix wins.

**The parse endpoint + the checkout integration**:
`POST /api/v1/pos/scale/parse` (ROUTE_PERMISSIONS 1,713 → 1,714) gated on
the SALE FAMILY'S OWN standing `pos.sales.sell` key (the cashier act —
the least-privilege floor, never the back-office console's key; NO new
permission key, the drift stays 459 = 459). The checkout's
**scale-precedence scan**: every scanned 13-digit numeric code consults
the parse BEFORE the counter's own lookup — a `PRICED_LINE` lands as a
priced line, NEVER a raw item (the precedence law); `NOT_SCALE` falls
back to the standing SKU path. The line math rides the SAME exact preview
law (6dp qty × 6dp price → half-up 4dp; the sale's own math stays the
posting engine's). **A query, never a mutation** — no audit row, no
ledger effect, no writer surface.

## 7. The external POS API contract (W-199 — D-07)

### 7.1 The tokens (`pos_api_tokens` — the 055 api_keys precedent)

- **SHA-256 at rest, the show-once reveal**: the raw token
  (`pos_live_` + 256 bits of entropy, base64url — 52 chars) is returned
  EXACTLY ONCE in the creation/rotation response; the ONLY stored form is
  its SHA-256 hash (the globally unique `key_hash` — one presented token
  resolves to exactly one row); the `key_prefix` is the non-secret display
  fragment; the raw material never passes through a write path, never
  lands in a column, never reaches a log line.
- **The scope ladder**: `orders:push` | `catalog:read` — the 0214
  register's own seeded vocabulary, validated at the service (an unknown
  scope refuses typed, never a silent drop); the POS vocabulary is its OWN
  token-plane vocabulary (never matrix keys) — the privilege floor maps to
  the ADMIN KEY itself (only an issuer holding `pos.api_tokens` reaches
  the acts at all).
- **The per-token rate limit**: the per-token requests/minute numeric
  window the limiter reads (the in-memory fixed window — the
  single-instance substrate disclosed; the refused calls COUNT).
- **The rotation pair**: the successor + the old's revoke in ONE
  transaction, linked by `rotated_to`; the raw successor shown exactly
  once. **The revoke-as-UPDATE**: `revoked_at` + `revoked_by` — never a
  DELETE (the token's history is the evidence; the card/passkey
  precedent). **The expiry**: a lapsed `expires_at` refuses typed at
  every later resolution. **The last-used audit**: the throttled write
  only (the per-request path never writes).
- **The resolution plane**: the presented token resolves through the 0217
  exact-hash SECURITY DEFINER projection — unenumerable (only the
  exact-hash match reads a row; RLS cannot serve the lookup: the tenant is
  the resolution's OUTPUT, never its input).

### 7.2 The order push (POST /api/v1/pos/external/orders)

**PUBLIC_ROUTES 31 → 32 — the token IS the credential, never a staff
session** (the 055 public-auth floor: the SessionMiddleware finds no
session and leaves it standing; the tenant burst limiter + the IP
allowlist skip the pre-auth class). **The Idempotency-Key is REQUIRED**
(the global POST guard's carve-out: PUBLIC_ROUTES' blanket §1.5 exemption
covers the session-creating and provider-delivery classes, NEVER an order
write; the guard enforces the key's presence typed 422) and the
**(terminal, external receipt number) pair is the INV-013 structural
replay floor** — a replay returns the original invoice with
`replay: true` and ZERO additional ledger effects.

**The payload contract**: the terminal ref (the terminal CODE the external
register is configured against) · the lines (itemId OR barcode — exactly
one; a barcode resolves through the tenant's (code) register probe; the
qty ≤ 6dp · the unitPrice ≤ 6dp — the external register's settled price,
the BR-003 staleness gate riding the sale path unchanged · the optional
discount ≤ 4dp; at most 200 lines) · the payments (CASH | CARD |
GIFT_CARD | LOYALTY — the D-05 extended union; the gift-card/loyalty legs
re-validate server-side under the OFFLINE floors: in-bounds posts
atomically, an over-spend AUTO-REVERSES — [INV-044](../accounting/ACCOUNTING_INVARIANTS.md),
the D-13 policy verbatim: the external register settled the sale at its
own counter, the server re-validates; at most 10 tenders) · the customer
ref (the partner CODE, optional — absent = the walk-in) · **the external
receipt number for replay (REQUIRED)** · the optional per-sale e-receipt
toggle (the same checkout contract, W-198's additive field).

**The same-seam law**: the push resolves onto `PosSaleService.submitOffline`
— NEVER a second sale path (the same terminal/line/tender/posting/
idempotence floors the counter + the offline drain ride); the
`pos_external_order.pushed` audit row (tokenId · terminalRef ·
externalReceiptNo · idempotencyKey) lands only on a non-replay.

### 7.3 The typed error family + the feature floor

The refusals ride the standing ERROR_MODEL filter (registered in the SAME
increment — the W-186 drift-class lesson): `POS_TOKEN_REQUIRED` 401 ·
`POS_TOKEN_INVALID` 401 (generic — the A7 no-existence oracle) ·
`POS_TOKEN_REVOKED` 403 · `POS_TOKEN_EXPIRED` 403 ·
`POS_TOKEN_SCOPE_REQUIRED` 403 (orders:push named) ·
`POS_TOKEN_RATE_LIMITED` 429 + Retry-After, plus the terminal/customer/
barcode unknown and the shape 422s. **THE PER-ACTION FEATURE FLOOR
([BR-039](BUSINESS_RULES.md)'s own letter — enforced at request time AND
per action)**: the push re-reads the tenant's materialized entitlements —
`pos.retail_suite` off refuses typed `FeatureNotEntitledError` (the
anonymous guard cannot run on the token-credentialed plane — the honest
service-side floor, disclosed). The token-admin routes
(`GET/POST /api/v1/pos/tokens`, `POST …/tokens/:id/rotate`,
`POST …/tokens/:id/revoke` — ROUTE_PERMISSIONS 1,709 → 1,713) ride the
0215-seeded `pos.api_tokens` key (the RISKY surface's own key, owner-only
— a token pushes orders, hence its own key never folded into a broader
one); the admin console rides the hardware panel's tokens tab (§5.5).

### 7.4 The boundary (the honest disclosures)

The offline over-spend reversal policy the external legs ride is §2's own
record (§2.2 the re-validation · §2.3 the auto-reversal — tested
end-to-end through the device path at W-204, the same floors the token
plane re-proves); the e-receipt policy (the toggle + the transactional
consent + the best-effort dispatch through the 041 ports — the
POS_E_RECEIPT outbox rows ARE the dispatch records) lives at §2.1's
additive-field law and the 041 port discipline — never a second send path.

---

`Delivery, never acceptance — تسليم لا قبول.`

**NEXT:** the full canon lands at W-205 (the gates wave — POS_RETAIL.md's
complete sections, the verified canon rows, the RLS attack tests at the
472-catalog head, the full local gates).
