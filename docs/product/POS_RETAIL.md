# POS & Retail Depth (عمق نقاط البيع والتجزئة)

> **Status:** LIVING DOCUMENT — extended at every writer wave · **Created:** 2026-12-14 (PHASE-061 W-204 — T-14 the offline assessment; the full canon — the loyalty program design, the gift-card liability accounting, the hardware setup, the scale prefix rules, the external API contract — lands with the gates wave W-205 per the binding-at-the-delivery law) · **Owner:** Retail Domain Architecture · **Register:** [CR-31](../planning/COMPLETENESS_REGISTER.md) · **Phase plan:** [PHASE-061](../implementation/phases/PHASE-061.md)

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

The full sections (the loyalty program design, the gift-card liability
accounting, the hardware setup, the scale rules, the external API contract)
land with the gates wave W-205 — never before their canon verification.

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

---

`Delivery, never acceptance — تسليم لا قبول.`

**NEXT:** the full canon lands at W-205 (the gates wave — POS_RETAIL.md's
complete sections, the verified canon rows, the RLS attack tests at the
472-catalog head, the full local gates).
