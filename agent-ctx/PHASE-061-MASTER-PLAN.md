# PHASE-061 Master Plan — POS & Retail Depth (عمق نقاط البيع والتجزئة)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-061.md`
(T-01…T-15 are the canon task spine; this plan keeps those numbers and adds T-00).

Register: CR-31 · Wave 4 — the second Wave-4 pillar (COMPLETENESS_ROADMAP §2:
S-08/S-09 · IN-11/IN-12 · N-16/N-18/N-19); the Wave-4 opener PHASE-060 closed at
its archive `ERP_PLATFORM_PHASE060.zip` + the tag `phase/060` on the closure
archive head `f130f5bb` (W-191, the standing zips carried 26/26, the final
constants: the chain 211 · the catalog 465 · the drift 454 = 454 · NAV_ITEMS 188
(16 groups) · the registry 154 (the window 60) · i18n 10,208 = 10,208 + mobile
371 · the battery 2,942 · the DB suite 431 files · 6,101 GREEN · implemented
G 76 · INV 43 · BR 108).

Authority chain: PHASE-061.md → [CR-31](../docs/planning/COMPLETENESS_REGISTER.md)
(evidence base FULL_GAP §4 S-08/S-09 · §17 N-16/N-18/N-19 · §26.2 IN-11/IN-12) → the
delivered baseline (the shipped POS module — sessions/checkout/payments/shift
handling, stages 1–11, audit §21 "do not touch" · the offline desktop bridge
(PHASE-021 — the DesktopBridge print.printRaw seam + the pure ESC-POS builders)
· the PHASE-041 Communications Hub (the OutboxService enqueue seam + BR-067 the
channel-port discipline + the builtin template catalog + the consent-suppression
hook from 058) · the PHASE-055 API platform (the api_keys scoped-token precedent
for the external POS API) · the PHASE-056 payment links (the 041-channel
delivery-evidence seam `source_type`/`source_id`) · the PHASE-060
`sales_channels` registry (the retail channel pricing anchor — the soft edge
disclosed: without it POS channel pricing falls back to the delivered price
lists, recorded in the phase doc §3) · the G-02 tender split (the settlement
journal's per-tender debit legs — cash → till, card → CARD_RECEIVABLE) · the
039/0057 partner credit block (the loyalty tiers compose with the credit class
columns — complements, never duplicates) · the 057 governed-dataset law ·
audit_events) → the 060 handoff §6 (reservations carried: **G-77…G-78 + INV-044
are PHASE-061's own allocations, لا كتابة خارجها** — the ID_LEDGER §2 row's
coordination arithmetic: goldens implemented ends at G-76, 061 takes 77–78,
contiguous; invariants implemented ends at INV-043, 061 takes 044, contiguous).

**The dispatch (this session, the owner — verbatim): «طيب قم الان بالتحقق من
المستودع https://github.com/kasem520000/ERP_Sys.git ومن ان المرحلة PHASE-060 تم
انجازها بدون اي اخطا او فجوات ثم ابدا تنفيذ المرحلة PHASE-061 وعند الانتهاء من
اي خطوة ادفعها الى المستودع» — orders the PHASE-060 verification first, then
the PHASE-061 execution, with every completed step pushed at its own commit; the
implementation waves W-192… open on the delivered base `f130f5bb`; the approval
is a launch authorization, NEVER production approval; تسليم لا قبول.** This
plan's evidence envelope: `audit-evidence/phase061-plan/` (every log
same-session). **The dispatch's standing orders carried verbatim: «عند
الانتهاء من أي خطوة ادفعها إلى المستودع» (every completed step pushed at its
own commit) · «تسليم لا قبول» — delivery, never acceptance, never production
approval — binds this plan and every wave it governs.** The dispatch's FIRST
clause was executed before this plan's first line: **THE PHASE-060 VERIFICATION**
(§0a below — the closure verified at the tag `phase/060` = `f130f5bb` (the
remote's refs/heads/main AND refs/tags/phase/060 both read at `f130f5bb` by
ls-remote), the tree clean, the standing battery re-run green THIS session at
the delivered head: docs:validate 35/35 · id-ledger 0 errors (implemented
**G 76 · INV 43 · BR 108** — the 061 reservations G-77…G-78 + INV-044 untouched,
verified against the tool) · the drift 454 = 454 · i18n 10,208 = 10,208 + mobile
371 = 371 · typecheck 8/8 forced sequential · lint 8/8 forced sequential · the
unit battery 2,942 GREEN (the standing count exact); the archive verified:
COMMIT_HASH FIRST = `e19383bf8c4b16e5cbae15d0186dff2d65be6f81` · 8,156 members ·
FLAT (0 directory entries) — 5/5 spot byte-checks IDENTICAL — VERDICT: delivered
without errors, no gaps).

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

- **The remote = the single source of truth** (`git ls-remote origin`):
  `refs/heads/main` = `f130f5bb…` AND `refs/tags/phase/060` = `f130f5bb…` — the
  closure head pushed, the tag on the remote. The local `main` sits at the same
  `f130f5bb`, the tree clean, zero diff.
- **THE HONEST CATCH (disclosed, environmental — no state gap):** the local
  `origin/main` tracking ref read STALE ("ahead by 3 commits") — the W-191 push
  rode the URL form (the standing credential form), which does not advance the
  named-remote tracking ref; `git fetch origin` reconciled it (`17b3282b..f130f5bb
  main -> origin/main`, "Your branch is up to date with 'origin/main'"). The
  remote was NEVER behind — the ls-remote probe proved `f130f5bb` live before any
  fetch. Every push this phase uses the SAME URL form + the same fetch
  reconciliation after.
- **The gates re-run THIS session at the delivered head** (every log in
  `audit-evidence/phase061-plan/`): docs:validate 35/35 · id-ledger 0 errors
  (implemented G 76 · INV 43 · BR 108 — **the 061 reservations verified
  untouched**) · the drift CLI 454 = 454 · i18n 10,208 = 10,208 + mobile 371 = 371
  · typecheck 8/8 forced sequential · lint 8/8 forced sequential · the unit
  battery 2,942 GREEN (api 1,471 · web 627 · mobile 393 · desktop 274 · ui 43 ·
  contracts 60 · domain-core 38 · sync-core 36 — the standing count intact).
- **The second environmental catch (disclosed — the W-170 heap class, re-hit):**
  the background gates window launched with turbo's DEFAULT parallel fan-out
  aborted at the container's memory ceiling (the api `tsc --noEmit` SIGKILL'd,
  exit 137) — the standing `--max-old-space-size=2560` was exported but PARALLEL
  tsc's aggregate overshot the container headroom. Repaired the same session:
  every turbo gate this phase rides **`--concurrency=1`** (the W-170 "forced
  sequential" law's own letter — now pinned as the explicit flag, not just the
  observation), the full typecheck/lint/battery re-run green in that shape. The
  class itself (stop the preview server for the gates window + carry the heap
  ceiling + ONE package at a time) is the W-170 law carried. Every later gates
  window this phase rides the same shape and discloses it per wave.
- **The archive verified** (`archive-verify.log`): 8,156 members · the first
  member `COMMIT_HASH` = `e19383bf8c4b16e5cbae15d0186dff2d65be6f81` (the closure
  head e19383bf — DELIVERY, never acceptance) · FLAT (zero directory entries) ·
  5/5 spot byte-checks IDENTICAL against the git blobs at e19383bf · the standing
  TWENTY-SEVEN zips (034_FINAL…060) untouched on disk.

**VERDICT: PHASE-060 delivered without errors and without gaps — the phase
opens on the delivered head `f130f5bb`.**

## 0b. The honest inventory (bound at implementation start)

The phase doc §4's numbers are the authoring-time claims; the honest bind (the
060 plan §0b precedent — every count below is what the waves deliver):

- **Migrations — FOUR slots, the chain 211 → 215:** `0212_loyalty.sql`
  (loyalty_programs + loyalty_accounts + loyalty_transactions + the LOYALTY
  purpose markers data-only section) · `0213_gift_cards.sql` (gift_cards +
  gift_card_transactions + the GIFT_CARD purpose markers data-only section) ·
  `0214_pos_ext.sql` (pos_api_tokens + pos_hardware_profiles) · `0215_pos_grants.sql`
  (the data-only grants block — the 0206 precedent: the FIVE keys + the ONE
  feature flag, both sides together, zero-drift from the first increment). The
  phase doc's "≈0129…0131" predates the 060 writer waves' in-flight 0207–0211
  additive slots — the honest next slots are 0212–0215 (the 064 numbering-note
  precedent). The e-receipt settings ride the STANDING `tenant_settings` data
  plane (rows — `pos.e_receipt_default_channels` etc. — the settings-store
  precedent; the phase doc's "e-receipt settings columns" is the authoring-time
  approximation, honestly re-bound to the store that already exists — disclosed
  as this plan's own delta, zero schema change), and the scale prefix rules ride
  the same store (`pos.scale_prefix_rules` — the per-tenant EAN-13 weight-barcode
  rule family, D-15).
- **Tables — SEVEN new (the catalog 465 → 472):** loyalty_programs,
  loyalty_accounts, loyalty_transactions, gift_cards, gift_card_transactions,
  pos_api_tokens, pos_hardware_profiles — every one SQL + Drizzle mirror +
  an `ENTITY_CATALOG.md` row (CR-36 a) + the TENANT_TABLES_REGISTRY entry +
  the RLS grants (the append-only ledgers: SELECT/INSERT/UPDATE, NO app-role
  DELETE — the ledger semantics; the api tokens: SELECT/INSERT/UPDATE + the
  revoke act as UPDATE, never DELETE — the passkeys precedent) + the A1–A10
  suite extension (CR-36 e).
- **The four purpose markers (the 0207 precedent — additive chart template
  rows; existing tenants map once, fail-closed PURPOSE_NOT_MAPPED until then;
  NEW tenants map at provisioning — the provisionCoaTemplate reader extends in
  the same increment):** `2197` LOYALTY_POINTS_LIABILITY (LIABILITY, parent
  2100 — the points liability the earn journals credit and the redemption
  legs debit; G-77's GL shadow) · `2198` GIFT_CARD_LIABILITY (LIABILITY,
  parent 2100 — the deferred-revenue liability at issue/top-up; the redemption
  legs debit; G-78's own register) · `5256` LOYALTY_EXPENSE (EXPENSE, parent
  5200 — the earn journals' debit; the expiry sweep credits back) · `4930`
  GIFT_CARD_BREAKAGE (REVENUE, parent 4000 — the expiry/forfeit recognition
  of the unredeemed balance; THE HONEST RE-BIND disclosed at the W-193
  delivery: the plan's first draft carried 4910, which the 0037
  fixed-assets marker ASSET_DISPOSAL_GAIN already holds — the collision
  self-caught at the first DB run and re-bound to the free 4930 in the
  same increment, the W-174 §0b class). The provisioning CoA reader count 87 → 91 · the
  purposes reader 64 → 68 (every pin site extended in the same increment — the
  W-189 pin-site lesson carried: the reader sweep happens at THIS plan's
  foundation wave, not deferred).
- **Permissions — FIVE keys (the drift 454 → 459, zero-drift from the first
  increment, seed = mirror, both sides together):** `pos.loyalty` (the
  programs/accounts admin + the ledger reads) · `pos.gift_cards` (the card
  register + issue/top-up/redeem/expire acts) · `pos.hardware` (the hardware
  profiles + the settings panel + the test actions) · `pos.api_tokens` (the
  external-POS token admin — the risky surface: a token pushes orders, hence
  its own key never folded into a broader one) · `pos.e_receipts` (the
  e-receipt settings + the dispatch register). ROLE GRANTS (the 0056 owner
  law): the OWNER template gets ALL FIVE; the ACCOUNTANT gets the financial
  two (`pos.loyalty` + `pos.gift_cards` — the liability family the close
  reads); the SALES/CASHIER/WAREHOUSE/VIEWER templates get NONE (the
  checkout-level acts ride the EXISTING `pos.sales.sell` — the honest
  least-privilege floor: the cashier earns/redeems points and tenders gift
  cards through the sale act, never through the admin keys; disclosed here as
  the plan's own reading).
- **The ONE feature flag:** `pos.retail_suite` — template-composable,
  BUSINESS+ENTERPRISE (STARTER none; the F1 law; the retail template's
  manifest enablement lands with the screens wave per the 0206 §2 precedent).
- **i18n:** +~190 keys ×2 AR/EN (loyalty admin ~60 · gift cards ~50 · hardware
  ~40 · e-receipt ~15 · scale ~15 — the phase doc's 150–190 band); parity
  equality re-run by BOTH counts at every web wave (CR-36 c).
- **NAV:** the SEVENTEENTH group `pos` (نقاط البيع / POS & Retail) — inserted
  after `crm` at position 4 (the producer→consumer adjacency: the POS consoles
  read what partners/items define and feed what the checkout consumes; the
  CASHIER screens stay on the retail template's L9 groups, audit §21
  untouched); THREE items — `pos.loyalty`, `pos.gift_cards`, `pos.hardware`
  (the e-receipt defaults + the api-token admin ride the hardware/settings
  panel's tabs, D-14). NAV_ITEMS 188 → 191 · NAV_GROUPS 16 → 17 · the ⌘K
  registration OA-04 audit (the four arms: the registry shape, the source-set
  resolution, the entitlement vanishing, the outside-the-registry check).
- **Reports — TWO contracts (the registry 154 → 156, the window 60):**
  `pos.loyalty-activity` (the enrollment + earn/redeem/expiry flows + the G-77
  per-account ledger tie as its block-on-fail assertion) ·
  `pos.gift-card-liability` (the outstanding balances roll + the G-78 GL tie as
  its block-on-fail assertion) — the 0206 registry-window precedent: every
  reader of the count extends in the same increment (the W-189 pin-site lesson).
- **The reservations (the ID_LEDGER §2 row — G-77…G-78 + INV-044, لا كتابة
  خارجها):** G-77 lands ATOMIC with its writer (W-194/W-195 — the JOURNAL_RULES
  canon row + the golden suite: the per-account ledger equation earned =
  redeemed + expired + outstanding, at every sweep + the GL shadow tie at the
  valuation rate) · G-78 lands ATOMIC with its writer (W-197 — the canon row +
  the period-close golden: the GIFT_CARD_LIABILITY GL balance = Σ outstanding
  gift-card balances EXACTLY) · INV-044 lands ATOMIC with its writer (W-196 —
  the ACCOUNTING_INVARIANTS canon row + the negative-balance suite + the
  offline over-spend auto-reversal). NO BR ids this phase (the ledger row
  carries none — «لا كتابة خارجها»); the BUSINESS_RULES rows for the earn
  rules + the expiry sweeps extend the EXISTING BR-039 family wording, never
  new ids (the 060 BR-003/BR-001 precedent).
- **ROUTE_PERMISSIONS:** 1,693 → the extended count at the API waves (the
  routes bind the 0215-seeded keys; the external POS API's token-auth push
  endpoint rides PUBLIC_ROUTES + the token plane — the 055 public-auth
  precedent, D-13); SESSION_ROUTES 42 unchanged; PUBLIC_ROUTES 31 → 32 (the
  ONE external order-push endpoint — the presented token IS the credential,
  the 055 api-keys floor).
- **The EXPLAIN budgets (OA-06):** the loyalty ledger hot paths —
  loyalty_transactions (tenant, account_id, created_at) · the gift-card ledger
  (tenant, card_id, created_at) · the token probe (token_hash unique) · the
  POS-session outstanding-balance scans — the budget rows in the migration
  spec at the foundation wave.

## 1. The settled readings (D-01…D-18)

- **D-01 THE FOUR SLOTS:** 0212 loyalty (§0b) · 0213 gift cards · 0214 pos_ext
  (tokens + profiles) · 0215 the data-only grants block. The 0212/0213 purpose
  sections are data-only within their feature slots (the honest additive law —
  no fifth slot needed; the 0207 standalone slot was the SEVENTH-slot delta of
  its plan, this plan binds four from the start).
- **D-02 THE LOYALTY LEDGER (G-77):** `loyalty_programs` (per-tenant program
  register — the earn rules: per-amount (points per currency unit) or per-item
  (points per unit) + the valuation rate (points → currency, the documented
  rate policy acceptance #3 reads) + the tier ladder with thresholds + the
  expiry policy (days-from-earn | fixed-date, the sweep's own clock)) ·
  `loyalty_accounts` (per (tenant, partner, program) — exactly-one ACTIVE
  account, the NULLS NOT DISTINCT natural key; the tier + the outstanding
  balance as DERIVED reads, never stored copies — the INV-043 no-cached-copies
  law) · `loyalty_transactions` (APPEND-ONLY: kind EARN|REDEEM|EXPIRE|ADJUST,
  points (integer > 0), the source-document links — source_type/source_id
  (POS_SALE → the sales_invoice id · INVOICE → the sales_invoice id · SWEEP →
  the sweep batch · ADMIN) + the balance_after stamp + the redemption's
  valuation). G-77: **per account, earned = redeemed + expired + outstanding at
  every sweep** — the ledger equation the golden suite proves on a mixed
  fixture (earn → redeem → earn → expire), re-run at each sweep; the GL shadow:
  the LOYALTY_POINTS_LIABILITY balance = Σ outstanding points × the program
  rate EXACTLY (the earn/redeem/expire journals keep them tied by
  construction).
- **D-03 THE LOYALTY JOURNALS:** at EARN (the POS checkout + the sales
  invoice post hook): DR LOYALTY_EXPENSE · CR LOYALTY_POINTS_LIABILITY at
  round₄(points × rate) — source `loyalty:{transactionId}:earn`, INV-013
  idempotent, entryDate = the sale date. At REDEEM (the tender-like settlement
  leg, D-05): the settlement journal's loyalty leg DRs
  LOYALTY_POINTS_LIABILITY at the redeemed valuation. At EXPIRE (the sweep):
  DR LOYALTY_POINTS_LIABILITY · CR LOYALTY_EXPENSE at the expired valuation —
  the expense un-booked. ALL through the standing PostingService seam (never a
  second posting path).
- **D-04 THE GIFT CARD REGISTER (INV-044):** `gift_cards` (per-tenant card
  register — code (the human card number, unique per tenant) · the balance
  (numeric 19,4) · the expiry (date, nullable = no expiry) · the status ladder
  ACTIVE|EXPIRED|VOID with the CHECK balance >= 0 AS THE FLOOR OF LAST RESORT —
  the DB invariant the INV-044 suite probes directly) · `gift_card_transactions`
  (APPEND-ONLY: kind ISSUE|TOP_UP|REDEEM|EXPIRE|VOID|REVERSAL, amount, the
  balance_after, the source-document links — the redeem rows carry the
  sales_invoice id, the reversal rows carry the reversed transaction id + the
  reason). INV-044: **the balance can NEVER be negative — the redemption is
  bounded by the remaining balance at the service floor (the SELECT … FOR
  UPDATE inside the UoW), the DB CHECK as the last resort, and the
  offline-sync over-spend AUTO-REVERSES server-side** (D-13): the pushed
  offline sale's gift-card leg that over-spends a card posts the sale (the
  receipt stands — the customer left with goods), then the REVERSAL row +
  the companion journal flip the gift-card leg back OUT (the over-spend
  becomes the tenant's honest receivable/loss record — a POS_SALE_GIFT_OVERSPEND
  audit event + the sale's tender jsonb stamped `reversed:true` on the leg);
  the card's balance never goes below zero on ANY path (the suite proves the
  three floors: online, offline-in-bounds, offline-over-spend).
- **D-05 THE TENDER EXTENSION (the G-02 split — additive, disclosed):** the
  tender union extends CASH|CARD → **+GIFT_CARD +LOYALTY** on THREE pin sites
  together (the sale schema at the POS controller · the `PosTender` interface
  at the sales store · the `posSaleCommandSchema` at the contracts sync plane —
  the ADDITIVE enum extension of the delivered offline contract, assessed per
  OA-02 at T-14: the offline machinery (the inbox/ack/idempotency/dedupe) is
  untouched, only the tender vocabulary widens; old clients still validate —
  the additive law). The tender lines gain `giftCardId?` (GIFT_CARD-only) and
  the loyalty line carries `loyaltyAccountId?` + `points?`. The G-02 split
  maps: GIFT_CARD → the purpose-mapped GIFT_CARD_LIABILITY debit · LOYALTY →
  the purpose-mapped LOYALTY_POINTS_LIABILITY debit (the CARD_RECEIVABLE
  fail-closed precedent); the tender-sum equality check extends to all four
  methods; the gift-card issue/top-up posts DR the tender cash/till · CR
  GIFT_CARD_LIABILITY (cash received, liability booked — the deferred-revenue
  shape).
- **D-06 THE E-RECEIPTS (T-06):** the checkout toggle (per-sale:
  NONE|EMAIL|WHATSAPP|BOTH — the sale schema's additive `eReceipt` field + the
  customer's email/phone resolution from the partner contact) + the dispatch
  through **OutboxService.enqueue** (BR-067 — every outbound send through the
  port, never a second path): the NEW `POS_E_RECEIPT` source type (the
  056 PAYMENT_LINK delivery-evidence precedent — the outbox row IS the
  dispatch record: status/retries/fallbacks in the channel message log) +
  the builtin templates `pos.e_receipt` (EMAIL + WHATSAPP variants, the
  resolved-body discipline — the safe vocabulary: the invoice number, the
  date, the totals as SAFE data keys per the port's whitelist law) + the
  consent policy documented: e-receipts are TRANSACTIONAL (the 058 seam's own
  letter — an ABSENT consent row never widens; no consentPurpose declared on
  the send; a WITHDRAWN marketing row never suppresses a receipt — recorded
  in the OA-02 assessment + POS_RETAIL.md).
- **D-07 THE EXTERNAL POS API (T-07):** `pos_api_tokens` (the 055 api_keys
  scoped-token precedent — SHA-256 hashed at rest, the show-once reveal, the
  scope ladder (orders:push · catalog:read), the per-token rate limit (window
  requests/minute), the rotation (the new token + the old's revoke in ONE
  act), the last-used audit). The order-push endpoint
  `POST /api/v1/pos/external/orders` rides PUBLIC_ROUTES + the token plane
  (the presented token IS the credential — never a staff session, the 055
  floor): Idempotency-Key REQUIRED (the global POST guard) + the payload
  contract (items/barcodes/qty/prices OR the resolved item refs, the payments
  (CASH|CARD|GIFT_CARD|LOYALTY), the discounts, the customer ref, the
  terminal ref, the offline receipt number for replay) — pushed into a POS
  session through the SAME PosSaleService.submit seam (never a second sale
  path); the replay with the same key returns the original result (INV-013);
  revoked/expired/over-limit tokens refuse with the TYPED errors (the 055
  error family, registered in the error filter in the same increment — the
  W-186 drift-class lesson).
- **D-08 THE ESC/POS LAYER (T-08):** the web-side hardware service in
  `apps/web/lib/hardware/` — the WebUSB/WebSerial device enumeration + the
  capability detection (browser support probe + the device filter by
  vendor/product id from the profile) + the ESC/POS builders (a NEW web-local
  copy — the bridge-contract duplication law: apps/web NEVER imports from
  apps/desktop; the builders the web needs: init · text · feed · cut · the
  drawer kick · the display line) + THE DESKTOP-BRIDGE FALLBACK
  (`print.printRaw` — the existing contract member, capability-gated): the
  receipt print path prefers the browser device, falls back to the bridge,
  degrades to window.print (the existing web floor). The test print: the
  panel's test action sends the standing bilingual test receipt (80/58mm per
  the terminal's receiptSize) and reports the device's ack.
- **D-09 THE DRAWER + DISPLAY (T-09):** the drawer kick rides the SAME
  ESC/POS service (the `GS p` pulse command per the profile's pin map) on
  sale completion (the checkout act hooks the kick — the online path only;
  the offline path kicks locally through the bridge, the honest boundary
  recorded); the customer display line (the running total + the last line —
  the `ESC !` display commands on the serial display profile OR the
  bridge's line API) — both proven by the panel's test actions.
- **D-10 THE LABEL PRINTER PATH (T-11):** the SAME bridge/ESC-POS service
  carries the label device kind (the profile's deviceType LABEL — the raw
  bytes path the 062 template designer will consume; the honest split
  recorded: the HARDWARE path lands here, the TEMPLATE design stays 062 —
  the phase doc §2.7's own letter).
- **D-11 THE HARDWARE PROFILES (T-12):** `pos_hardware_profiles` — per
  station (terminal FK) × device kind (PRINTER|DRAWER|DISPLAY|SCALE|LABEL)
  × the connection config (WEBUSB|WEBSERIAL|BRIDGE — the enum CHECK) · the
  vendor/product ids · the jsonb overrides (the command dialect, the pin
  map, the baud) · the soft active flag. The settings panel renders the
  profiles + the capability detection + the test actions + the e-receipt
  defaults + the api-token admin (the tabs, D-14) — the panel NEVER writes
  outside the profile/settings/token stores.
- **D-12 THE SCALE PARSING (T-10):** the per-tenant EAN-13 weight-barcode
  prefix rules (`pos.scale_prefix_rules` — the settings rows: the prefix
  (the leading 2-digit system code), the embedded field WEIGHT|PRICE, the
  divisor (grams → qty at 1000 · price-cents → currency at 100), the item
  code window (5|6 digits, the 5-digit embedded item code resolves through
  the items' code/barcode — the barcodes table probe first, the item code
  fallback)); the parse service (a pure function — the unit spec's own law)
  → (item, qty, unit price) → the priced POS line; the checkout integration
  at the counter (the scanned 13-digit barcode that matches a configured
  prefix parses to a line, never a raw item); the endpoint
  `POST /api/v1/pos/scale/parse` gated `pos.sales.sell` (the cashier act);
  the parse test matrix per configured rule (the weight-embedded · the
  price-embedded · the check-digit rejection · the unknown-prefix refusal
  — typed, never silent).
- **D-13 THE OFFLINE POLICY (T-14, INV-044 + OA-02):** the offline
  sessions CAN redeem gift cards + loyalty (the tender vocabulary extends,
  D-05) because the server re-validates at push: the gift-card leg
  re-validates the remaining balance INSIDE the sale UoW at submitOffline
  (SELECT … FOR UPDATE on the card row) — in-bounds: the sale + the ledger
  rows + the journal post atomically; OVER-SPEND: the sale posts, the
  gift-card leg AUTO-REVERSES (D-04 — the reversal row + the companion
  journal + the audit event + the tender stamp, ALL in the same UoW), and
  the loyalty over-redeem follows the SAME class (the points leg reverses,
  the account never goes negative). The OFFLINE BALANCE CEILING (the phase
  doc §7's mitigation): a per-session ceiling row rides the settings
  (`pos.offline_redemption_ceiling` — the documented cap the client enforces
  as a UI floor and the server never trusts). The OA-02 assessment records:
  the additive tender extension (assessed, not silent) · the re-validation
  + reversal policy (tested) · the NO balance sync to devices (the phase
  doc's out-of-scope holds — the registers are online-first; the device
  never holds a gift-card balance copy) · the residual risk (the concurrent
  offline over-spend reverses — the goods left, the tenant's loss record
  stands — the honest disclosure).
- **D-14 THE NAV + THE PANELS:** the SEVENTEENTH group (§0b) with THREE
  items; the `/pos/loyalty` admin console (the programs register + the
  accounts + the ledger drill + the sweep act) · the `/pos/gift-cards`
  console (the card register + the issue/top-up acts + the ledger + the
  liability read) · the `/pos/hardware` panel (the profiles + the test
  actions + the e-receipt defaults + the api tokens + the scale rules — the
  tabs); the ⌘K OA-04 audit (the four arms, the W-188 precedent); the
  console pages follow the W-187 console conventions (the 401/403 floors,
  the pools degrading to empty, the ErrorState, the mono dir=ltr
  identifiers, the DATA-SLOT law — the registers render verbatim, zero
  client-side recomputation).
- **D-15 THE SETTINGS PLANE:** the e-receipt defaults + the scale prefix
  rules + the offline redemption ceiling ride `tenant_settings` rows
  (the standing store — the `readSetting`/`updateSetting` seam, the
  permissions-gated admin writes, no new tables, no new columns — the
  §0b honest re-bind).
- **D-16 THE ISOLATION TRIPLE:** the SEVEN tables register in
  TENANT_TABLES_REGISTRY + the RLS grants per the ledger semantics (no
  app-role DELETE on the two ledgers; the api tokens' revoke is an UPDATE
  stamp) + the A1–A10 generated suite extension + the standalone isolation
  spec chunk (the 060 d1…d4 precedent — a 061 chunk joins the sweep).
- **D-17 THE SYNC-SURFACE ASSESSMENT (OA-02):** the sync-surface law — the
  loyalty/gift-card registers are ONLINE-FIRST (the server authoritative);
  the offline POS sale command carries the extended tender vocabulary
  (D-05/D-13 — the ONE additive touch, assessed + documented, never a
  balance copy); the sync pull/push machinery untouched (audit §21); the
  assessment recorded in POS_RETAIL.md §the-offline-policy + the completion
  report §7 (the 060 §7 N/A precedent does NOT apply — this phase HAS a
  sync-adjacent surface to assess).
- **D-18 THE PROVISIONING:** the new tenants map the FOUR purpose markers at
  provisioning (the provisionCoaTemplate reader extends — the count 87 → 91;
  the purposes reader 64 → 68) + the default loyalty program seed (the
  provisioning path seeds the default program — the 0201 stage-ladder
  precedent) + the drift/registry/i18n pin sites ALL extend at the foundation
  wave (the W-189 pin-site lesson: the reader sweep happens BEFORE the
  writer waves, never after).

## 2. The wave ledger

Every wave lands at its own commit, pushed at its own completion (the standing
order). The canon task spine keeps the phase doc's numbers; T-08+T-09 and
T-11+T-12 consolidate (the hardware family is ONE console — the W-188
remaining-screens precedent for honest consolidation, disclosed).

| Wave | Task | Delivery |
|---|---|---|
| W-192 | T-00 | THIS MASTER PLAN (the plan-first protocol; the dispatch's first clause — the 060 verification — executed at §0a before this plan's first line) |
| W-193 | T-01 | THE FOUNDATION: migrations 0212–0215 + the Drizzle mirror (schema.ts + migrations.ts manifest pin 0215) + `_journal.json` + the migration spec + ENTITY_CATALOG rows (465 → 472) + the grants block (454 → 459 zero-drift) + the `pos.retail_suite` flag + the isolation triple (registry + the spec chunk) + the A1–A10 extension at the 472-catalog head + the EXPLAIN budget rows (OA-06) + the purpose markers + the provisioning readers (87 → 91 CoA · 64 → 68 purposes) + the drift CLI + the id-ledger re-run + the pin-site sweep (the W-189 lesson — registry readers + the settings keys) in the same increment |
| W-194 | T-02 | THE LOYALTY CORE: the programs/accounts CRUD + the earn/redeem engine (the source-document ledger + the checkout + invoice hooks) + the earn/redeem journals (D-03) + **G-77 ATOMIC** (the JOURNAL_RULES canon row + note 29 + the golden suite: the per-account ledger equation on the mixed fixture + the GL shadow tie) + the DB spec |
| W-195 | T-03 | THE LOYALTY SWEEP + TIERS: the expiry sweep job (pg-boss `pos.loyalty-expiry-sweep`, the notes-calendar registration shape) + the expiry journal + the tier evaluation (the thresholds re-read at every earn; the tier flip stamps the account + the notification) + the customer tier display (the partners console read) + the DB spec |
| W-196 | T-04 | THE GIFT CARDS: the card register + the issue/top-up/redeem/expire ledger + the POS tender integration (the G-02 split extension, D-05) + the issue/top-up journal (DR till · CR GIFT_CARD_LIABILITY) + **INV-044 ATOMIC** (the ACCOUNTING_INVARIANTS canon row + the three-floor suite: the online bound · the offline in-bounds · the offline over-spend AUTO-REVERSAL) + the DB spec |
| W-197 | T-05 | THE GIFT CARD LIABILITY: the period-close reconciliation (the close checklist entry + the G-78 golden suite: the GIFT_CARD_LIABILITY GL balance = Σ outstanding card balances EXACTLY at each close) + **G-78 ATOMIC** (the JOURNAL_RULES canon row + note 30) + the breakage journal (the expiry posts DR GIFT_CARD_LIABILITY · CR GIFT_CARD_BREAKAGE) + the `pos.gift-card-liability` report contract (the registry 154 → 155) |
| W-198 | T-06 | THE E-RECEIPTS: the checkout toggle (the sale schema's additive field + the counter UI) + the POS_E_RECEIPT source type + the builtin templates (EMAIL + WHATSAPP) + the dispatch through OutboxService.enqueue + the consent policy documented + the DB/unit specs |
| W-199 | T-07 | THE EXTERNAL POS API: `pos_api_tokens` (the issue/revoke/rotate acts + the rate limiter) + the order-push endpoint (PUBLIC_ROUTES 31 → 32 + the token plane + Idempotency-Key + the payload contract) + the submit-seam integration (never a second sale path) + the typed error family in the filter + the DB spec |
| W-200 | T-08+T-09 | THE ESC/POS + DRAWER + DISPLAY: the web hardware service (WebUSB/WebSerial + the capability detection + the web-local ESC/POS builders) + the bridge fallback + the drawer kick on sale completion + the customer display line + the test actions + the unit specs (the pure builders) |
| W-201 | T-10 | THE SCALE: the prefix rules settings + the pure parse service (the unit matrix: weight-embedded · price-embedded · the check-digit rejection · the unknown-prefix refusal) + the checkout integration + the parse endpoint + the DB spec |
| W-202 | T-11+T-12 | THE PROFILES + PANEL + LABEL PATH: `pos_hardware_profiles` CRUD + the hardware settings panel (the profiles + the test actions + the e-receipt defaults + the api-token admin + the scale rules tabs) + the label printer path (the raw-bytes kind, the 062 handoff recorded) |
| W-203 | T-13 | THE SCREENS: `/pos/loyalty` + `/pos/gift-cards` + the NAV group (NAV_ITEMS 188 → 191 · NAV_GROUPS 16 → 17) + the ⌘K OA-04 audit (the four arms) + i18n parity by BOTH counts (10,208 → the extended count) + the retail template manifest enablement |
| W-204 | T-14 | THE OFFLINE ASSESSMENT (OA-02): the re-validation + reversal policy tests (the forced over-spend fixture end-to-end) + the POS_RETAIL.md §the-offline-policy + the assessment recorded |
| W-205 | T-15 | THE DOCS + THE FULL LOCAL GATES: the canon docs (POS_RETAIL.md NEW + JOURNAL_RULES G-77/G-78 verified + ACCOUNTING_INVARIANTS INV-044 verified + BUSINESS_RULES BR-039-family extensions + ENTITY_CATALOG + AUTHORIZATION_MATRIX §3.37 + FEATURE_CATALOG + NAVIGATION_MODEL §1.19 + REPORT_CATALOG rows) + the RLS attack tests A1–A10 on all 7 tables + the TWENTY isolates standalone-first + the chain-from-zero ×2 at the 472 head + the full DB sweep with the 061 chunks + the battery + every CLI + typecheck + lint (the heap-ceiling + `--concurrency=1` shape disclosed) |
| W-206 | closure | THE CLOSURE: the completion report + the triple flip (phase doc header + IMPLEMENTATION_STATUS row incl. its header line + NEXT_ACTION → PHASE-062 — all three together) + the docs canon (CHANGELOG · CURRENT_STATE) |
| W-207 | closure | THE ARCHIVE + THE TAG: `ERP_PLATFORM_PHASE061.zip` (OA-07 — FLAT, ZIP_DEFLATED per entry, COMMIT_HASH FIRST, additive-only, byte-verified, EXCLUDING every standing zip — أرشفة الأرشيف ممنوعة) + the tag `phase/061` |

## 3. The acceptance criteria → the waves (the phase doc §6)

1. The loyalty earn/redeem on checkout + invoice + the G-77 equation after the
   sweep → W-194/W-195.
2. The gift card issue → top-up → partial redeem → expire + INV-044's three
   floors incl. the offline over-spend auto-reversal → W-196 (the reversal
   re-proven at W-204).
3. The G-78 period-close golden + the loyalty liability valuation per the
   documented rate policy → W-197 (the valuation journals land W-194, the
   close tie W-197).
4. The e-receipt dispatch by EMAIL + WHATSAPP through the 041 ports with the
   toggle honored + the dispatch records in the channel log → W-198.
5. The external push with the scoped token + the idempotent replay + the
   revoked/over-limit refusals → W-199.
6. The hardware proof: the test print over WebUSB/WebSerial or the bridge +
   the drawer kick on completion + the display line → W-200 (the test
   actions' transcripts in the evidence envelope — the honest class: the
   headless environment proves the builders + the bridge path; the physical
   device acks recorded as the owner's on-site checklist, disclosed).
7. The seeded EAN-13 weight barcode parses to the priced line end-to-end →
   W-201.
8. The RLS attack tests A1–A10 on all 7 tables → W-193 (the registry) →
   re-proven at the 472-catalog head W-205.
9. The CR-36 gates at the extended base → W-193 → W-205 (the full sweep).
10. The completion report + the triple flip + the archive + the tag →
    W-206/W-207.

## 4. The CR-36 gate mapping

| Gate | Wave |
|---|---|
| (a) SQL + Drizzle + ENTITY_CATALOG | W-193 (the four slots + the mirror + the seven rows) |
| (b) permissions zero-drift | W-193 (454 → 459, the CLI re-run green in the same increment) |
| (c) AR/EN parity | W-200…W-203 (the web waves; both counts green at the screens wave) |
| (d) docs:validate | the gates wave W-205 + every docs wave's own run |
| (e) RLS attack tests A1–A10 | W-193 (registry + specs) → re-proven at the 472 head W-205 |
| (f) feature-flag gating | W-193 (the catalog row) + the waves' `RequireFeature` gates |
| OA-02 sync-surface | W-204 (the assessment + the policy tests) |
| OA-04 ⌘K audit | W-203 (the four arms, the W-188 precedent) |
| OA-06 EXPLAIN budgets | W-193's spec rows for the seven tables' hot paths |
| OA-07 archive | W-207 (the byte-verified FLAT zip + the standing zips untouched) |
| The report registry | W-197 (`pos.gift-card-liability`) + W-194/W-195 (`pos.loyalty-activity`) — the count 154 → 156 with every reader extended in the same increment |

## 5. The gates law (every wave)

Every wave re-runs its own touched-family gates + the standing fast CLIs
(docs:validate · id-ledger · drift · i18n both counts) and pushes at its own
completion; the FULL battery (the NINETEEN + the 061 chunk isolates · the
chain-from-zero ×2 · the 47-part sweep · the 2,942 unit battery · typecheck ·
lint · every CLI) rides the gates wave W-205. The heap ceiling 2560 +
`--concurrency=1` + the preview-server stop for the gates window — the W-170
law as re-pinned this session (§0a).

## 6. The risks (the phase doc §7, the plan's own mitigations)

The offline double-spend (INV-044's reversal + the ceiling + the OA-02 honest
record) · the hardware matrix fragmentation (the capability detection + the
per-profile overrides + the bridge fallback + the test actions; the headless
gates prove the builders + the bridge path, the physical acks ride the owner's
on-site checklist — the honest class disclosed at W-200) · the weight-barcode
variety (the configurable rules + the parse test matrix, never hard-coded) ·
the liability accounting drift (G-77/G-78 as the close-cycle goldens + the two
reconciliation reports + the checklist entry) · the WhatsApp template approval
(the per-channel capability flags + the email fallback in the dispatch log —
the 041 provider plane already carries the shape).

## 7. The handoff

The completion report carries the wave ledger + the acceptance evidence + the
honesty record; the NEXT_ACTION flip names PHASE-062 (UX Excellence & Document
Design — CR-32) with the handoff notes from the phase doc §8 (the label
designer consumes the W-202 path · the surfaces join the saved-views/bulk
operations · the e-receipt templates join the print-template designer · the
display line gains theming). NOT production approval — تسليم لا قبول.
