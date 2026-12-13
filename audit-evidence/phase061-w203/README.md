# PHASE-061 W-203 (T-13) — THE SCREENS + THE NAV GROUP + THE RETAIL MANIFEST
# ENABLEMENT — the evidence envelope

The wave's own gates, every log same-session at this wave's head
(`2bb19667` — the W-202 head). The screens wave of the plan's §2 ledger
row: the two admin consoles + THE SEVENTEENTH NAV GROUP + the OA-04 ⌘K
audit (the four arms) + i18n parity by BOTH counts + the retail template
manifest enablement.

## The delivery (the wave ledger's own letter)

- **THE NAV GROUP (NAV_ITEMS 188 → 191 · NAV_GROUPS 16 → 17)**: the
  SEVENTEENTH group `pos` (نقاط البيع / POS & Retail) inserted after
  `crm` at the BINDING position 4 (the producer→consumer adjacency: the
  POS consoles read what partners/items define and feed what the
  checkout consumes) with THREE rows — `pos.loyalty` (/pos/loyalty, the
  stamp icon) · `pos.gift_cards` (/pos/gift-cards, the wallet-cards
  icon) · `pos.hardware` (/pos/hardware, the printer icon — the ONE new
  registry icon, its one-line review entry at icons.tsx: non-directional,
  tested AR+EN like every nav icon) — every row gated on the
  0215-seeded `pos.retail_suite` feature key + its 0215-seeded
  permission key. THE CASHIER FAMILY STAYS OUTSIDE (D-14's own letter,
  audit §21 untouched): the counter/floor/reconciliation/terminals
  screens ride the retail template's L9 groups + the shell's documented
  fallback — never a NAV_ITEMS row (P4 proves it at the registry source).
- **THE SHELL'S MERGE REPAIR (the honest catch of the wave, disclosed)**:
  the web shell's `withPosNavigation` fallback (PHASE-016's own
  in-between-state shim — "the registry entry replaces this when the
  contracts package unfreezes") would have rendered a SECOND `pos` group
  beside the registry's own now that the group ships. THE REPAIR: the
  fallback now MERGES — when the server payload already resolved a `pos`
  group (the entitled session), the four cashier rows append INTO it
  (sorted by order — the cashier rows 1–4 render before the back-office
  rows 10–30); when it did not (STARTER tenants, or nav-fetch failure —
  the in-between state), the fallback group appends exactly as before.
  Never a duplicate group id, never a vanished counter.
- **THE ⌘K OA-04 AUDIT (the four arms, the W-188 precedent's shape)**:
  `navigation-registry.test` + the P1–P4 describe — P1 THE REGISTRY
  SHAPE (191/17, `pos` at the binding position 4, no orphan rows) · P2
  THE THREE CONSOLES (the ⌘K source set: exact route + pos.retail_suite
  + the seeded key + the registry icon each) · P3 THE RESOLVED PAYLOAD
  (the entitled session renders all three; without pos.retail_suite the
  group vanishes ENTIRELY — the honest STARTER floor; without one key
  its own row vanishes while its sisters stand — the per-key
  least-privilege floor) · P4 THE CASHIER FAMILY OUTSIDE. The three
  nav-count pin copies re-pinned (188 → 191) + the three group-count
  copies (16 → 17) + the ui behavior test's TWO pins (the group list +
  the synthetic per-group count) — every reader extended in the SAME
  increment (the W-189 pin-site lesson).
- **THE LOYALTY CONSOLE** (`/pos/loyalty` — the page + the
  `pos-loyalty-console` component): the programs register (the earn
  rules PER_AMOUNT/PER_ITEM with the per-unit fields, the tier ladder
  editor, the expiry policy, the valuation rate — rendered verbatim,
  the DATA-SLOT law) + the create-program dialog + the accounts
  register (the exactly-one-ACTIVE enrollment, the partner picker
  pool, the suspend/reactivate act) + the account LEDGER DRILL (the
  append-only EARN/REDEEM/EXPIRE/ADJUST rows with the balance_after
  stamps + the source-document links — G-77's own evidence, mono
  dir=ltr) + the manual ADJUST act (± points with the reason). THE
  SWEEP ACT IS NOT HERE (the honest boundary): the expiry sweep is the
  pg-boss job's own act (W-195), never a console button; the ledger's
  SWEEP rows render verbatim with their batch ids.
- **THE GIFT-CARD CONSOLE** (`/pos/gift-cards` — the page + the
  `pos-gift-cards-console` component): the card register (the code, the
  balance, the ACTIVE/EXPIRED/VOID ladder, the expiry date) + the ISSUE
  act (the cash-account picker — DR the till · CR GIFT_CARD_LIABILITY,
  the hint disclosed) + the TOP-UP act + the VOID act + the per-card
  LEDGER DRILL (the append-only ISSUE/TOP_UP/REDEEM/EXPIRE/VOID/REVERSAL
  rows with the reversal reasons — INV-044's own evidence register) +
  **THE LIABILITY READ** (D-14: the G-78 GL-vs-register tie rendered
  verbatim — both sides + the tie badge; zero client-side
  recomputation). THE CHECKOUT REDEEM IS NOT HERE (the least-privilege
  floor: it rides the sale path's pos.sales.sell inside the sale UoW).
- **THE LIABILITY ROUTE (ROUTE_PERMISSIONS 1,718 → 1,719)**:
  `GET /api/v1/pos/gift-cards/liability` — gated on the family's OWN
  existing `pos.gift_cards` key (NO new permission key, the drift stays
  **459 = 459**) + `pos.retail_suite`; the controller delegates to the
  REPORTING REGISTRY's own `PosQueriesService.giftCardG78Tie` (the W-197
  derivation — the SAME engine the pos.gift-card-liability report
  asserts block-on-fail; never a second SQL copy) — the engine joins the
  pos module's providers this wave, its explicit @Inject disclosed.
  The T7 arm extends the gift-cards DB spec: the tie derivates BOTH
  sides independently over the suite's own flows and they EQUAL (the
  register side proven against the card rows verbatim).
- **THE RETAIL TEMPLATE MANIFEST ENABLEMENT (the plan's §0b letter —
  "the retail template's manifest enablement lands with the screens
  wave per the 0206 §2 precedent"; the coherent-change law, the 0122
  §5c procedure)**: migration **0219** (THE EIGHTH SLOT — the guarded
  jsonb_set append on the STORED registry row, idempotent by the
  `? 'pos.retail_suite'` guard; zero tables, the catalog **472
  UNCHANGED**, zero RLS rows, zero grants; the chain **218 → 219**) +
  the CANONICAL contracts manifest (`RETAIL_MANIFEST.required_feature_keys`
  gains the flag, the dated enablement note) + the DOCS machine mirror
  (`manifest.retail.json`) + the layer-fixtures BUSINESS_KEYS
  transcription (the 0215 §2 plan grant — the retail template's
  REQUIRED chain resolves through exactly this grant) + **THE PIN
  RE-PINS**: the golden effective-configs' **TWENTY-SIX pins** re-pinned
  (the dual move, the 051 W-33 procedure's exact shape: every
  business/enterprise row + the no-template business row ride the L4
  plan-layer move; the retail × starter row rides the L1 manifest move;
  the ELEVEN untouched starter pins stand) + the template-apply
  retail KNOWN_HASH re-pinned + the migrations.ts/journal/spec pins to
  0219. STARTER KEEPS THE DECLARED NEUTRAL ZERO (the F1 law — the plan
  grants, never the manifest, decide the entitlement; a starter retail
  tenant records the missing key in its degraded chain, the standing
  degraded-entitlement shape — the configuration family re-proven
  green over the stored append).

## The gates this session (every log in this envelope)

- **THE CHAIN FROM ZERO ×2 GREEN** (`chain-from-zero-1.log` +
  `chain-from-zero-2.log`, the harness `phase061-w203-chain-from-zero.mjs`
  — the W-174/W-199/W-202 precedent verbatim): CHAIN_219_APPLIED both
  runs — applied 219 = journal 219 = schema_version 219; the 0219
  enablement verified LIVE both runs (the stored retail manifest's
  required_feature_keys carry `pos.retail_suite` EXACTLY ONCE —
  retail_keys=12, pos_retail_suite_count=1 — and the OTHER twelve
  templates' stored manifests carry NONE of it, other_templates=0);
  check-rls OK 472 both runs.
- **THE POS FAMILY TOGETHER — the DB plane** 8 files · **65/65 GREEN**
  (`pos-family-w203.log`, against the REAL embedded PostgreSQL + the
  REAL services): the gift-cards suite now **7/7** (T1–T6 + the NEW
  **T7 the liability read** — the G-78 tie over the suite's own
  issue/top-up/redeem/expiry/reversal flows) + golden 5 ·
  gift-card-liability 4 · pos-ext-api 9 · e-receipts 6 ·
  hardware-profiles 7 · scale-parse 6 + the BOOT PROOF
  (`public-auth-w203.log`, 7/7 — the FULL AppModule boots with the
  liability route + the PosQueriesService provider) + the identity
  check runs in the family (its 21 arms green at the wave's own
  registry — the loops iterate ROUTE_PERMISSIONS live).
- **THE EXPLAIN BUDGETS STANDALONE 8/8**
  (`explain-budgets-w203.log`): the OA-06 probes re-proven at the 219
  head in their own run shape (the standing suite's isolation law).
  THE HONEST DISCLOSURE (the 060 P1 planner-economics class, re-hit):
  a combined run of the pos folder's TEN specs (a run shape no wave
  ever shipped) flipped P1's plan — the shared corpus the other specs
  seed moves the planner's economics for the fold probe; the spec's
  own law (the tenant prefix is the law, the specific index is the
  planner's economics) holds — standalone green, as W-193/W-195/W-199
  ran it.
- **THE CONFIGURATION FAMILY 11 files · 73/73 GREEN**
  (`config-family-w203.log`): template-apply (the retail KNOWN_HASH
  re-pin over the STORED append) + templates-017/018/019/030/031 +
  the degraded-entitlement + template-switch + engine + custom-fields
  + dependency-closure — the stored-manifest move re-proven across the
  whole family.
- **THE PROVISIONING FAMILY 4 files · 46/46 GREEN**
  (`provision-family-w203.log`): tenancy-provisioning (the 91/68 CoA
  + purpose pins stand) + demo-data + entitlements + tenancy-http —
  the provisioning paths green over the 0219 registry + the plan flag.
- **the api battery 119 files · 1,493 GREEN EXACT** (the standing
  count — the golden effective-configs' 26 re-pins + the migration
  spec's 0219 pin absorbed in the same count) · **api typecheck GREEN
  exit 0** (the heap ceiling 2560) · **api lint GREEN exit 0**.
- **the web battery 120 files · 694 GREEN** (the standing count: the
  three nav-count copies re-pinned 191 + the three group-count copies
  re-pinned 17) · **web typecheck + lint GREEN exit 0** · **the ui
  battery 3 files · 43 GREEN** (the behavior test's TWO group pins
  re-pinned) · **ui typecheck GREEN exit 0** · **the contracts battery
  3 files · 64 GREEN (60 → 64, the +4 audit arms)** · **depcruise
  3,116 modules, 23,469 dependencies, ZERO violations** (the consoles'
  client graph rides the standing boundaries).
- **the standing fast CLIs**: docs:validate **35/35** · the id-ledger
  **0 errors** — implemented G 78 · INV 44 · BR 108 unchanged · the
  drift **459 = 459** (NO new key — the liability route rides
  pos.gift_cards) · i18n **10,272 → 10,378 = 10,378** (+106 ×2: the
  loyalty console 61 + the gift-card console 45 — parity by BOTH
  counts) · the mobile parity **371 = 371** · the manifests **13/13**
  (the retail schema re-validated over the appended key) · the
  capabilities matrix **agrees**.

## The honest boundaries (disclosed)

- **THE MERGE REPAIR class** (disclosed above): the PHASE-016 shim's
  replacement clause is now HONORED — the registry group ships and the
  cashier fallback merges INTO it; the shim's own comment said "the
  registry entry replaces this when the contracts package unfreezes" —
  the honest shape kept the counter family (a template-L9 surface) while
  closing the duplicate-group hole.
- **THE PLANNER-ECONOMICS class** (the standing W-193 disclosure,
  re-hit at the combined-run shape — the explain budgets proven
  standalone, their own law's letter).
- **THE PANELS NEVER WRITE outside their planes**: the loyalty console
  writes only through the W-194 routes (programs/accounts/adjust/
  status); the gift-card console only through the W-196 routes + the
  W-203 liability READ (a pure GET); both picker pools degrade to
  empty on their own permission planes (the campaigns-page precedent).
- **THE MANIFEST ENABLEMENT IS THE PLAN'S OWN LETTER** (§0b), not a
  widening: the flag's entitlement still flows from the PLANS table
  (0215 §2 — business + enterprise; STARTER none); the manifest makes
  the retail TEMPLATE compose the family by default, the F1 law's own
  shape (the 0122 §5c precedent).

NOT production approval — تسليم لا قبول.

NEXT (W-204 — T-14): THE OFFLINE ASSESSMENT (OA-02) — the re-validation
+ reversal policy tests (the forced over-spend fixture end-to-end) +
POS_RETAIL.md §the-offline-policy + the assessment recorded.
