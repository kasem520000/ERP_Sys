# PHASE-061 W-196 (T-04) — THE GIFT CARDS + INV-044 ATOMIC — the evidence envelope

The wave's own gates, every log same-session at this wave's head. The wave
delivers the gift-card core + the POS tender integration + **INV-044
ATOMIC** (the master plan's W-196 row; the acceptance #2's own letter): the
store (`pos/infrastructure/gift-cards.store.ts` — the card register CRUD +
the APPEND-ONLY ISSUE/TOP_UP/REDEEM/EXPIRE/VOID/REVERSAL ledger + the
SELECT-FOR-UPDATE `lockCard` — INV-044's primary floor) · the engine
(`pos/application/gift-card-service.ts` — the issue/top-up acts with the
D-05 deferred-revenue journals (DR the tender cash · CR GIFT_CARD_LIABILITY)
+ the zero-balance VOID + **`redeemAtCheckout` — the ONLY REDEEM writer**
(the 0213 shape law: every REDEEM row carries source POS_SALE + the invoice
id) with THE THREE FLOORS · the typed family
(`pos/domain/gift-card-errors.ts` — registered in the error filter the SAME
wave, the W-186 law) · the controller
(`pos/presentation/gift-cards.controller.ts` — the SIX admin routes on the
0215-seeded pos.gift_cards key, feature-gated pos.retail_suite) ·
ROUTE_PERMISSIONS 1,703 → 1,709 · **THE POS TENDER INTEGRATION (D-05's
additive law, the THREE pin sites together)**: the tender union widens
CASH|CARD → +GIFT_CARD +LOYALTY at the POS controller's sale schema + the
sales store's `PosTender` + the contracts' `posSaleCommandSchema` (the
GIFT_CARD leg names its card; the LOYALTY leg names its account + a whole
point count); the G-02 split widens to the FOUR-way settlement
(cash → the till · card → CARD_RECEIVABLE · gift-card → GIFT_CARD_LIABILITY
· loyalty → LOYALTY_POINTS_LIABILITY — the fail-closed purpose-mapped
debits, the tender-sum equality over all four) · **THE CHECKOUT HOOKS**
(`PosSaleService.runCheckoutHooks` — the pos-channel bridge constructs the
pos engines inline, the shift-capture precedent: the gift-card legs ride
`redeemAtCheckout`, the loyalty legs ride the NEW `redeemLedgerRowOnly`
variant (the GL release rides the sale's settlement journal — zero
double-count by construction), and THE EARN HOOK earns on every ACTIVE
enrollment of the named customer (the W-194 letter: the earn rides the
sale, each with its OWN journal pair — the earn is not a tender) with
`allowZeroDerivation` (a small sale earns NOTHING — the honest no-op,
never a refusal) · the offline over-spend stamp
(`sales.store.stampPosTenderReversal` — the receipt's own evidence) ·
**THE INV-044 CANON ROW + THE ID_LEDGER D-20 FLIP** (ACCOUNTING_INVARIANTS
INV-044 — the three floors + the DB CHECK floor of last resort; implemented
**G 77 · INV 44 · BR 108** — INV-044 discharged ATOMIC with its writer,
W-195's G-77 precedent; G-78 stays 061's, لا كتابة خارجها) · **THE
INV-044 THREE-FLOOR SUITE** (`__db__/pos/gift-cards.db.spec.ts` — T1–T6).

## The logs (this session)

- `inv043-touched-family.log` — **107/107 GREEN** (12 files, the touched
  family run TOGETHER — the shared-corpus isolation law proven in one
  corpus): the INV-044 suite 6/6 · the W-194 G-77 golden 8/8 · the W-195
  sweep+tiers 6/6 · the pos channel golden 5/5 (the delivered checkout
  unchanged — the widened tenders post the same CASH|CARD goldens) · the
  sales/treasury/purchasing/accounting/reporting goldens · the
  identity-flows 21/21 (the route × role loops over the SIX new routes).
- `api-battery-w196.log` — the api unit battery 117 files · 1,471 GREEN
  (the standing count intact; the contracts' additive tender widening
  validates the old shapes — the additive law).
- `typecheck-w196.log` — exit 0 · `lint-w196.log` — exit 0.
- `docs-validate-w196.log` — 35/35 (the INV-044 canon row + the ID_LEDGER
  flip validated).
- `id-ledger-w196.log` — **0 errors — implemented G 77 · INV 44 · BR 108**
  (THE INV-044 D-20 FLIP RECORDED — INV 43 → 44, discharged ATOMIC with
  the W-196 writer; G-78 stays PHASE-061's at W-197, لا كتابة خارجها).
- `drift-w196.log` — 459 = 459 (unchanged — the SIX routes bind the
  0215-seeded pos.gift_cards key).
- `i18n-w196.log` — ar/en 10,208 = 10,208 at 100% parity (no web keys this
  wave — the screens land at W-203).

## The INV-044 three-floor suite (gift-cards.db.spec — 6/6)

- **T1 THE REGISTER + THE JOURNALS**: the issue (the ledger row + the
  deferred-revenue pair DR cash 100.0000 · CR 2198 100.0000) + the top-up
  (the same shape at 50.0000) + the duplicate-code 409 + the A7 unknown
  404 + the shape floors + THE VOID LAW (a loaded card refuses 409; a
  drained card voids — the 0213 CHECK's own floor).
- **T2 FLOOR 1 — THE ONLINE BOUND**: the over-spend tender refuses the
  WHOLE sale typed (GiftCardInsufficientBalanceError at THE ROLLBACK
  BOUNDARY — the error ESCAPES the withTenant UoW, drizzle rolls back:
  zero residue — no invoice, no journal, no ledger row, the card
  untouched at 150.0000).
- **T3 FLOOR 2 — THE OFFLINE IN-BOUNDS**: the pushed sale posts
  atomically — the card 150 → 90.0000, the REDEEM row (POS_SALE + the
  invoice id), the settlement journal DR till 40 · DR 2198 60 · CR revenue
  100 (the four-way split live), and THE GL-vs-REGISTER TIE: the
  liability = Σ outstanding cards EXACTLY.
- **T4 FLOOR 3 — THE OFFLINE OVER-SPEND AUTO-REVERSAL**: the receipt
  STANDS (the customer left with goods); the card burns ONLY what it held
  (the REDEEM 90.0000 → balance 0.0000 — NEVER negative); the REVERSAL
  row (30.0000, POS_SALE_GIFT_OVERSPEND, the reversed-transaction link);
  THE COMPANION JOURNAL (DR AR_CONTROL 30 · CR 2198 30 — the tenant's
  honest receivable; the liability stays tied to the cards that exist);
  the audit event + the tender leg stamp (`reversed: true`,
  `reversedAmount: 30.0000`); the GL-vs-REGISTER TIE holds EXACTLY after
  the flip.
- **T5 THE LOYALTY TENDER + THE EARN HOOK**: the LOYALTY leg redeems 100
  points through `redeemLedgerRowOnly` (the REDEEM row rides the sale; NO
  standalone journal — the settlement journal carries the 2197 debit leg,
  zero double-count proven) + the earn hook posts the sale's own earn (10
  points, its OWN journal pair — the earn is not a tender) + the four-way
  split's loyalty leg on the resolved 2197 account.
- **T6 THE DB CHECK FLOOR OF LAST RESORT**: the direct negative-balance
  UPDATE refused by `ck_gift_cards_balance_floor` + the ledger's own
  `ck_gift_card_transactions_balance_floor` — the schema's own INV-044
  evidence.

## THE HONEST CATCHES (each self-caught, repaired + re-proven in the same increment)

1. **THE 0-POINT EARN REFUSAL AT THE CHECKOUT** — the first run's 5.00
   drain sale REFUSED at the earn engine's own 0-point floor
   (floor(5/100) × 10 = 0 → the typed LoyaltyEarnInvalidError): a counter
   sale must NEVER fail because the earn rule derives nothing. Repaired:
   `earnForSale` gains `allowZeroDerivation` — the checkout passes true
   (the honest no-op: nothing earned, no ledger row, the sale stands);
   the seed path keeps the typed refusal (an authoring error must be
   caught, the W-194 letter).
2. **THE SWALLOWED ROLLBACK** — the T2 draft asserted the refusal with
   `expect().rejects` INSIDE the withTenant callback, which CAUGHT the
   error and let drizzle COMMIT the refused sale (the invoice + the
   settlement journal with the 200.0000 phantom liability debit) — the
   cascade broke every later GL tie. Repaired per the W-194 law's own
   letter ("the rejection asserts at the withTenant BOUNDARY, never
   swallowed inside the callback"): the error now ESCAPES the callback,
   the transaction rolls back, the residue probes assert zero.
3. **THE SHARED-CORPUS GL PINS** — the W-194/W-195 suites pinned the
   TENANT-WIDE liability balance; the W-196 checkout's concurrent writers
   on the same purpose account moved them (T5 read 1.4500, S1 the same
   class). Repaired: the GL shadow probes re-bound PER ACCOUNT (the
   journal lines joined through each account's own source_id chain —
   S1's per-program decomposition now asserts program A 0.3300 + program
   I 0.5000 separately, the stronger proof) + the W-195 T10's fixture
   uuids renamed (a collision with the W-194 S1 residue probe — the
   fixed-uuid discipline).
4. **THE AR PURPOSE RESOLUTION** — the companion journal's AR leg posts
   through the AR_CONTROL PURPOSE mapping, not the raw 1120 code lookup
   (the mapped account id differs); the probe re-bound through the same
   purpose resolution the engine rides.
5. **THE NON-HEX FIXTURE UUIDs** — the first draft's offline client ids
   carried non-hex characters ("…v1/…i1/…o1") — PostgreSQL's uuid parser
   refused them; re-cut to valid hex.

## The standing order honored

This step pushed at its own completion (the standing order
«عند الانتهاء من أي خطوة ادفعها إلى المستودع»). NOT production approval —
تسليم لا قبول.

NEXT (W-197 — T-05): THE GIFT CARD LIABILITY — the gift-card EXPIRY SWEEP
(the EXPIRE rows + the ACTIVE → EXPIRED transition, the kind's own writer)
+ the breakage journal (DR GIFT_CARD_LIABILITY · CR GIFT_CARD_BREAKAGE) +
**G-78 ATOMIC** (the period-close golden: the liability GL balance = Σ
outstanding card balances EXACTLY + the JOURNAL_RULES canon row + note 30 +
the close checklist entry) + the `pos.gift-card-liability` report contract
(the registry 155 → 156).
