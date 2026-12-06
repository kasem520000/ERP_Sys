# PHASE-056 Master Plan — Payments & Commerce Integrations (المدفوعات وتكاملات التجارة)

Owner: orchestrator (main agent). Phase doc: `docs/implementation/phases/PHASE-056.md`
(T-01…T-17 are the canon task spine; this plan keeps those numbers and adds T-00).

Register: CR-26 · Wave 3 / Stage 14 — the FIFTH phase of Stage 14 (Enterprise
Platform); the preceding phases closed as deliveries at their tags before this
phase opens: 052 (CR-22, Workflow) at `phase/052`, 053 (CR-23, Accounting Depth
& Treasury) at `phase/053`, 054 (CR-24, Tax & Corporate Compliance) at
`phase/054`, 055 (CR-25, Public API & Webhooks Platform) at `phase/055`.

Authority chain: PHASE-056.md → [CR-26](../docs/planning/COMPLETENESS_REGISTER.md)
→ the delivered baseline (the payment-provider adapter port + the mandatory
manual fallback (PHASE-014 §2.2 — the port is the contract, implemented not
redesigned) · the PHASE-023 commerce channel port + the RESERVED ShippingPort
with its fake (integrations README §3.7/§3.8 — implementations land here) ·
the treasury receipt posting + `bank_statements`/`bank_statement_lines`
baseline with its parser/reconciliation surfaces (053) · the PHASE-041
communication hub channels (email/WhatsApp/SMS — the payment-link delivery
rails) · the PHASE-055 platform substrate (the OUTBOUND webhook engine's
sealed-secret pattern + the delivery ledger discipline · the INV-040 key
floor · the audit `actor_api_key_id` axis) · the workflow event bus (the
eight `workflow.*` topics — payment events join the CDC feeds at the write
seams) · the RLS isolation substrate (the GUC two-floors law, A1–A10) · the
reporting engine's contract machinery (the registry 143) · the web board
conventions (the 054/055 DATA-SLOT boards, NAV 147 · the ⌘K palette · the
FALLBACK_CRUMBS) · the AR/EN i18n discipline (8,436 by both counts) · the
jobs infra (pg-boss)) → the ID_LEDGER's 056 reservations (**G-73…G-74 ·
INV-041 — NO BR this phase** — لا كتابة خارجها; the 057 row reserves none,
never touched here) → this plan.

**Status: APPROVED BY THE OWNER'S LAUNCH DISPATCH 2026-12-06 (recorded at §1a
— سابقة 046–055: the dispatch ordering the PHASE-055 verification first, then
the PHASE-056 execution, with every completed step pushed at its own commit;
the implementation waves W-97…W-114 OPEN on the delivered base `abf785a`; the
approval is a launch authorization, NEVER production approval; تسليم لا
قبول).** This plan's evidence envelope: `audit-evidence/phase056-plan/`
(every log same-session). **The dispatch's standing orders carried verbatim:
«عند الانتهاء من أي خطوة ادفعها إلى المستودع» (every completed step pushed
at its own commit) · «تسليم لا قبول» — delivery, never acceptance, never
production approval — binds this plan and every wave it governs.** The
dispatch's FIRST clause was executed before this plan's first line: **THE
PHASE-055 verification** (§0a below — the closure verified at the tag
`phase/055` = `abf785a`, the tree reconciled ZERO-DIFF, the standing battery
re-run green THIS session at the delivered head INCLUDING the full DB sweep
369 · 5,295; the completion report's ten criteria read against the delivered
artifacts — VERDICT: delivered without errors, no gaps). The 055 completion
report §8 handoff is THIS PLAN'S DECLARED BASE: the payment and commerce
event ledgers shipped here become first-class BI data sources; the delivery
console pattern from 055 generalizes to the payment webhook console.

## 0a. THE LOCAL = REMOTE VERIFICATION (the standing law — this session's FIRST act, before the first line)

The owner's standing law from the 049 program: «البعيد مصدر الحقيقة الوحيد،
وكل موجة تبدأ بالتحقق أن المحلي = البعيد قبل أول سطر» — the remote is the
single source of truth, and every wave begins by verifying local = remote
before the first line. **This session executed exactly that, first — with a
disclosed recovery:**

- **The remote verified first:** `main @ abf785ae5edd…` = the tag `phase/055`
  (lightweight, pointing at the W-96 step-2 head — the archive
  `ERP_PLATFORM_PHASE055.zip` + the tag delivered as the closure's last step);
  `phase/054` @ `b889627c` · `phase/053` @ `7e42301e` (annotated `5a241a7`) ·
  `phase/052` @ `9f6681c` (`568814d`) · `phase/051` @ `c5175ff` (`38b444e`) ·
  `phase/050` @ `01f61a7` (`76dda77`) · `phase/049` @ `41c3701`
  (`1fd74e9`) · `phase/048` @ `ba459ff` (`d46fa87`) · `phase/047` @
  `5b73bd1` (`90fd428`) · `phase/046` @ `4ddb39f` (`88568da`) in place,
  untouched — **the TEN anchors re-proven by this session's history-secrets
  run (all TEN walked, 0 violations, the coverage asserted EXACT 203/203)**.
- **THE HONEST RECOVERY (this session's own environmental catch, disclosed in
  full):** the sandbox environment had purged untracked-and-tracked files
  beyond the repo's knowledge between sessions — **2,521 tracked working-tree
  files deleted** (the audit-evidence log corpus + four functional files:
  `.env.example` · `apps/web/__tests__/local-schema-parity.test.ts` ·
  `apps/web/next-env.d.ts` · `scripts/ci/local-gate.sh`), **the .ersys-git
  object store damaged** (the fetched pack file removed leaving its .idx/.rev
  orphaned; loose objects missing — `git restore` failing `unable to read
  sha1 file`), **node_modules gone**, the playwright browser cache gone, and
  the pnpm shim gone. **The recovery, executed before this plan's first
  line:** `git fetch --refetch origin` (the full history re-downloaded from
  the remote — the single source of truth) · the reflogs cleared ·
  `git reset --mixed main` + `git restore .` (all 2,521 files restored from
  HEAD) · **`git fsck --full` SILENT (zero errors)** · the working tree
  reconciled against `git archive abf785ae` extraction: **ZERO-DIFF — every
  file byte-identical, 0 differing, 0 local-only paths** ·
  `pnpm install --frozen-lockfile` (27.5s, the 272MB store) · the pnpm shim
  re-provisioned (`~/.npm-global/bin/pnpm` → corepack 9.15.9, matching
  `packageManager` — the standing law) · playwright chromium re-provisioned
  (`chromium_headless_shell-1248`, 120 MiB). **The catch class disclosed and
  the one test casualty honestly recorded:** the first unit-battery run was
  RED on exactly one spec (`zatca-qr-decode.spec.ts` — the missing browser
  binary, purely environmental; 1,247/1,250 passed) — re-provisioned, the
  same spec GREEN, the full api battery **1,250/1,250 GREEN**. Nothing in
  the repo was damaged: HEAD was already at the closure commit; the damage
  was environmental and local-only.
- **THE WORKING TREE RECONCILED TO THE REMOTE:** HEAD = the remote HEAD =
  `abf785a` (`git fetch origin` this session;
  `git rev-list --left-right --count origin/main...HEAD` = `0 0`; the
  working tree clean — nothing to commit, no untracked leftovers in the
  tracked planes).
- **The standing battery at the delivered head (this session's own runs, every
  log `audit-evidence/phase056-plan/`):** typecheck **8/8 clean — the forced
  re-run, 0 cached** (`pnpm run typecheck --force`; the two invocation-error
  first attempts — `-- --force` forwarding the flag to `tsc` (TS5093) —
  replaced by the corrected runs, disclosed) · lint **8/8 clean — the forced
  re-run, 0 cached** (same disclosure) · docs:validate **35/35** · id-ledger
  **0 errors — implemented G 72 · INV 40 · BR 108** + the self-test
  **ALL-PROBES OK** (probe (7) stands at G-73/PHASE-056, claimant PHASE-060 —
  the ELEVENTH move belongs to THIS phase's G-73 landing, verified against
  the tool, never assumed) · the drift CLI **402 = 402** (both sides equal) ·
  the unit battery **8/8 workspaces — 230 files · 2,487 standing GREEN** (api
  99 · 1,250 · web 72 · 397 · mobile 27 · 393 · desktop 16 · 274 · ui 3 · 43
  · contracts 2 · 56 · domain-core 6 · 38 · sync-core 5 · 36 — the arithmetic
  EXACT) · i18n AR/EN parity **8,436 = 8,436, no empty values** + mobile 371
  standing · depcruise **clean — 2,559 modules · 19,397 dependencies** ·
  history-secrets **0 violations** (the TEN anchors walked 046–055 — the
  resumable slices 6/6 + the finalize, the coverage asserted EXACT 203/203;
  the interrupted single-shot first attempt + a wrong-repo (GIT_DIR-unset)
  first invocation both kept in the envelope, disclosed) · **THE FULL DB
  SWEEP re-run as the verification clause's own proof: 369 files · 5,295/5,295
  GREEN** (the TEN standing isolates standalone FIRST — soak · fcm · email ·
  the cmms sweep · the quality calibration sweep · the trade expiry sweep ·
  the workflow escalation sweep · the treasury guarantees sweep · the tax
  obligation-reminder sweep · **the TENTH — the webhook delivery retry sweep**,
  all GREEN standalone; then the 21 chunks — chunk-smoke 3 · 2,305 ·
  chunk-perf 5 · 23 · chunk-a1…a9 · chunk-b1…b9 · chunk-api-platform — every
  chunk EXIT=0, the tally 5,238 + the isolates' 57 = **5,295 EXACT**; every
  log `audit-evidence/phase056-plan/db-*.log`).

## 0b. The owner's 055 closure + THE PHASE-056 LAUNCH DISPATCH (the declared base — carried into every wave)

- **The 055 closure verified (the dispatch's first clause, executed before this
  plan's first line):** the closure head = the archive head = the tag
  (`abf785a` = `phase/055`, pushed — the remote verified); the completion
  report `reports/PHASE-055-COMPLETION.md` records the ten acceptance
  criteria ALL CLOSED with the wave ledger W-0 `254a82d` + W-82…W-96 (every
  step pushed at its own commit); the final constants re-read against the
  tree THIS session: **the chain 164 (journal idx 163 — `0164_key_actor_audit`)
  · the catalog 405 · the RLS registry 401 · the drift 402 · ROUTE_PERMISSIONS
  1,402 + SESSION_ROUTES 31 + PUBLIC_ROUTES 16 + PUBLIC_ROUTE_TABLE 1,323 ·
  NAV_ITEMS 147 · the report registry 143 (the window 55) · i18n 8,436 +
  mobile 371 · unit 2,487 standing · the DB suite 369 · 5,295 · implemented
  G 72 · INV 40 · BR 108** — the battery above is the re-proof at the
  delivered head — VERDICT: **PHASE-055 delivered without errors and without
  gaps; the closure verified** (the tag exists at the archive head; the ten
  criteria's evidence envelopes read at `audit-evidence/phase055-w82…w96/`).
- **THE LAUNCH DISPATCH (2026-12-06, recorded verbatim in substance):** «قم
  الآن بالتحقق من المستودع … ومن أن المرحلة PHASE-055 تم إنجازها بدون أي
  أخطاء أو فجوات ثم ابدأ تنفيذ المرحلة PHASE-056، وعند الانتهاء من أي
  خطوة ادفعها إلى المستودع» — verify the repository and PHASE-055 without
  errors or gaps, then START executing PHASE-056, pushing every completed
  step to the repository (the credentials for the push are the owner's
  standing grant — kasem520000's remote, the token this session's own). The
  verification clause executed (§0a); the launch clause opens W-97…W-114 on
  the approved base `abf785a` — إذن إطلاق فقط وليست موافقة إنتاج.

## 0c. The continuity rules (the owner's standing list — carried verbatim, binding on all 056 waves)

1. **Same-session evidence:** every evidence log in
   `audit-evidence/phase056-*/` is this session's own run — never inherited,
   never replayed from cache (the typecheck cache-hit class and the
   invocation-error class are both replaced with the force/plain re-run and
   disclosed — §0a's own catches this session).
2. **Prior isolation + the two-headed protocol:** the pre-isolation mandate
   (the time-sensitive isolates run standalone BEFORE any heavy envelope in
   every DB wave) + the two-head protocol at every flake appearance (both
   heads re-proven, ALL logs kept, the disclosure at the claim site) — the
   standing isolate set: **the TEN** (soak · fcm · email · the cmms sweep ·
   the quality calibration sweep · the trade expiry sweep · the workflow
   escalation sweep · the treasury guarantees sweep · the tax
   obligation-reminder sweep · the webhook delivery retry sweep) + any new
   time-sensitive sweep this phase ships (candidates declared at their
   waves: the store-order import sweep (W-105) · the carrier tracking poll
   sweep (W-108) · the bank-feed fetch sweep (W-109) — each a candidate
   ELEVENTH standing isolate from its wave).
3. **The identifiers + the tags protected:** the nine annotated predecessors'
   identifiers + the 054/055 tags (`phase/054` = `b889627`,
   `phase/055` = `abf785a`) — دائمة لا تُمسّ; every history-secrets run
   samples all TEN anchors; every wave's §0a verifies them.
4. **The cumulative archive law:** أرشفة الأرشيف ممنوعة — the standing zips
   are never re-zipped; the evidence archive is ADDITIVE-ONLY (new files
   only; no moving, no deleting, no renaming of any existing evidence
   directory); the TWENTY-TWO standing zips 034_FINAL…055 verified untouched
   at this phase's own closure.
5. **RISK-033 at EIGHT incidents:** ZERO new target; the register row stays
   OPEN and **closes only by the owner's order** — never a closure criterion
   for 056; any new appearance is named, root-caused, two-head re-proven,
   and counted at the claim site.
6. **The standing recalls, as transferred in the 055 completion report §5
   (never restated narrower, never folded):** the verification gates (the
   ZATCA/ETA rows — open ONLY through archived official-source evidence; a
   verified wire adapter is a TRANSPORT SWAP, never a pipeline rework) · the
   intangibles' impairment testing at PHASE-066 L2-13 · the diluted EPS
   layer at PHASE-067 · the platform-wide @Inject latent class · the
   pnpm-shim law (re-provisioned this session, §0a) · RISK-031 stays OPEN
   by decision · the AS2/SFTP placeholder ports (until a partner's verified
   credentials exist) · the 054 recalls riding their own records.
7. **The probe-7 fixture standing:** `check:id-ledger --self-test` probe (7)
   stands at **G-73/PHASE-056, claimant PHASE-060** (the 055 closure's record
   — the ELEVENTH move); **THIS phase lands G-73…G-74 — the probe MOVES at
   the 056 closure flip** (the next fixture state per the checker's own
   documented law — verified against the tool at the closure, never
   assumed).
8. **The honesty floor for this phase's own headline (G-73 · G-74 ·
   INV-041):** the money-movement rails never fabricate — provider fees,
   BNPL costs, and carrier tariffs exist in the tree ONLY as the provider's
   API response or a DOCUMENTED fixture (the sandbox fee-model precedent),
   never a claimed tariff; card data NEVER touches the platform
   (hosted-checkout only — the PCI scope stays out); duplicate provider
   deliveries are proven inert by replay (INV-041); unmatched store items
   NEVER auto-post; the marketplace paths ship as documented paths with
   their limitation notes (the placeholder-port law until verified
   credentials exist — no fabricated endpoints).

## 0. Inputs consumed (the plan-first reads — one focused pass over the `abf785a` head, 2026-12-06, this session)

1. `docs/implementation/phases/PHASE-056.md` — the canon scope: the eleven
   in-scope items (DR-002 resolution · payment links · refunds · BNPL · the
   provider-event ledger · commerce connections · staging · push jobs +
   write-back · marketplace paths · carriers · bank feeds); the ten
   acceptance-criteria families §6; the out-of-scope fences (BNPL
   underwriting · full marketplace sync · loyalty/gift cards (061) ·
   customer-portal payment surfaces (060) · subscription billing (shipped,
   do not touch) · payroll/payout rails).
2. `docs/planning/ID_LEDGER.md` — the 056 row: **G-73…G-74 · INV-041 — NO
   BR** (the reserved wording is the canon — لا كتابة خارجها; the original
   plan's G-74/G-75/INV-040 numbering pre-dates the 044 wave's consumption —
   re-coordinated 2026-11-13, the phase doc §4's own note).
3. `reports/PHASE-055-COMPLETION.md` §5/§6/§8 — the open-items log transferred
   explicitly + the handoff consumed as this plan's §0b declared base (the
   event ledgers as BI sources; the delivery console pattern).
4. `apps/api/src/modules/tenancy/application/billing/provider-adapter.ts` —
   the PHASE-014 port itself: `createCheckoutSession` · `settleCheckout` ·
   `refund` · `listPayouts` (the sandbox adapter's documented FAKE fee model
   `SANDBOX_FEE_PERCENT/FIXED` — the fee-shape precedent for fixture-only
   numbers); the Stripe-style HMAC webhook signature scheme + the rotation
   window; the PHASE-023 refund/payout precedent.
5. `apps/api/src/modules/sales/adapters/commerce/commerce-port.ts` — the
   PHASE-023 T8 surface: `pullOrders/pushPrice/pushStock` (the
   UPSERT-BY-NATURAL-KEY + `Idempotency-Key` discipline · the
   SERVER-DECISION conflict policy) + **the RESERVED `ShippingPort` with its
   fake (its REAL implementations land here — rate quote first, extended at
   W-108)**.
6. `apps/api/src/modules/treasury/` — the receipt service (the receipt
   posting seam G-73 rides) + `bank_statements`/`bank_statement_lines` with
   the `file_hash` dedup + the parser/format-adapters surfaces (the
   bank-feed import target — NO new reconciliation engine).
7. `apps/api/src/modules/communication/` — the PHASE-041 hub: the
   channel-port (EMAIL/WhatsApp/SMS) + the template-catalog + the outbox
   (the payment-link delivery rails + the carrier milestone notifications).
8. `docs/decisions/product/DR-002-payment-provider-selection.md` — the OPEN
   decision record (since 2026-10-27): the weighted criteria · the A/B/C
   options · the "evidence spike, then decide" recommendation · the
   approval requirements (the owner's signature + security review + finance
   counter-signature — the launch dispatch this session is the ordering
   authorization; the resolution protocol recorded at D-06).
9. The 055 platform substrate — `apps/api/src/modules/api_platform/` (the
   sealed-secret envelope pattern (AES-256-GCM) + the delivery ledger
   discipline + the audit key-actor axis + the settings-plane product-data
   pattern for rate windows).
10. `apps/api/src/infra/auth/route-permissions.ts` — **ROUTE_PERMISSIONS
    1,402 + SESSION_ROUTES 31 + PUBLIC_ROUTES 16** (the inbound payment
    webhook route joins PUBLIC_ROUTES at its wave — the PHASE-014 billing
    webhook precedent, signature-verified).
11. The permissions matrix + seed + drift CLI — the 402 keys (matrix = seed,
    both sides equal; the 056 keys land BOTH SIDES TOGETHER at W-97 per the
    0152 §5 precedent); the drift count 402 → the W-97 pinned count.
12. The reporting engine (`apps/api/src/modules/reporting/` — the contract
    types + the registry folders 143 + the feed) — the THREE new contracts'
    shape source (the registry 143 → 146).
13. The web plane (`apps/web/app/[locale]/` — the 054 boards + the 055
    settings screens: `/settings/api-keys` + `/settings/webhooks` with the
    delivery console) — the T-15 screens' patterns (the DATA-SLOT law, the
    NAV registry rows 147, the ⌘K palette, the FALLBACK_CRUMBS).
14. The 0152/0158 grants migrations — the data-only grants block pattern
    (the FIVE-slot law this plan's §2 carries; the role-grant class
    precedent).
15. `docs/api/integrations/` — the standing integrations README + recipes set
    (the per-provider and per-platform guide set's home).
16. The standing constants re-verified this session (§0a) — the fingerprint
    baseline for §2.

## 1. Settled design decisions (from the plan-first reads — binding for all waves, amendable only by the owner's dated dispatch)

- **D-01 THE HONEST SLOTS:** the phase doc §4's `0107–0110` numbering is
  stale by its own note ("exact numbers assigned at implementation as the
  next free sequence"); the journal ends at `0164` (idx 163 — verified). The
  056 slots open at **0165** — **FIVE, not the doc's four**: the F1 lesson
  carried as standing law since 053/054/055 (the 0098/0103/0108/0116/0122/
  0130/0142/0152/0158 precedent — the data-only grants block is its OWN
  slot). The composition at §2; any in-flight addition lands as its own
  dated slot (the 055 precedent: 0159–0164 landed in-flight, every slot in
  the journal + the mirror + the A-suite).
- **D-02 THE MIRRORS:** **+7 tables** — the doc §4's own seven
  (`payment_links` · `payment_provider_events` ·
  `commerce_channel_connections` · `store_order_staging` ·
  `carrier_shipments` · `carrier_shipment_events` · `bank_feed_imports`) —
  SQL + Drizzle + `ENTITY_CATALOG.md` rows **405 → 412** +
  `tables.registry` + the RLS registry **401 → 408** + the A-suite extension
  over every new table (the generated isolation arms).
- **D-03 THE KEYS:** **+8 permission keys** (the doc §4's own eight areas,
  one key each): `billing.payment_links.manage` · `billing.refunds.manage` ·
  `billing.bnpl.manage` · `integrations.channels.manage` ·
  `integrations.staging.manage` · `integrations.carriers.manage` ·
  `integrations.bank_feeds.manage` · `integrations.marketplaces.manage` —
  landing BOTH SIDES TOGETHER at W-97 (the 0152 §5 + 0158 precedent; the
  drift 402 → 410, zero-drift from the first increment).
- **D-04 THE FLAGS:** **six feature flags** (`billing.payment_links` ·
  `billing.bnpl` · `integrations.commerce` · `integrations.carriers` ·
  `integrations.marketplaces` · `integrations.bank_feeds`) —
  BUSINESS+ENTERPRISE grants (the template-composable letter — the
  commerce/payments segment is the business-tier sellable-foundation
  promise this wave completes; STARTER NONE; the underscore-shape F1 law).
- **D-05 THE RESERVATIONS LAW:** **G-73…G-74 · INV-041 are the 056 canon**
  (the ID_LEDGER's reserved wording — لا كتابة خارجها); NO BR identifier
  this phase. G-73 = the payment reconciliation ledger tie (provider
  events ↔ receipts ↔ invoice balances — zero variance over the fixture
  set); G-74 = the BNPL fee/installment cost accounting (the provider fee +
  BNPL cost entries at capture, reconciled against the settlement
  statement); INV-041 = one payment event posts exactly one receipt (the
  idempotency floor).
- **D-06 THE DR-002 RESOLUTION PROTOCOL (the honest reading of the canon's
  T-03):** the record's own criteria (regional coverage/acquiring · AR/RTL
  checkout UX · settlement & reconciliation API quality · sandbox quality ·
  pricing · PCI scope) are decided on **documented evidence** — each
  candidate's public API reference, published pricing page, and checkout
  documentation cited to its public source in the record's evidence bundle.
  **The selection: Moyasar — the production candidate** (KSA-first
  acquiring: mada + cards + Apple Pay, AR-first hosted checkout, a clean
  REST surface with idempotent payment shapes, published pricing — the
  DR-002 regional-gateway option A default for the launch market); the
  remaining candidates (HyperPay · Tap · PayTabs) ship as **sandboxed
  adapters behind the unchanged port**. **The honesty floor:** the LIVE
  sandbox e2e against the provider's real sandbox endpoint is gated on the
  owner's account credentials — recorded as the pre-production checklist
  (the ZATCA/ETA verification-gate precedent: open ONLY through archived
  official-source evidence; never fabricated); the adapter's e2e proof this
  phase runs against the **documented wire shapes through the fake-provider
  harness** (the fake-eta pattern — the same shapes, recorded fixtures,
  never a fabricated live call). The record's status flips OPEN →
  **RESOLVED (PRODUCTION CANDIDATE — the pre-production checklist
  attached)** with the launch dispatch as the ordering authorization
  (تسليم لا قبول — the signature/finality classes ride the owner's
  standing review, never self-claimed).
- **D-07 THE PROVIDER-EVENT LEDGER (INV-041's substrate):**
  `payment_provider_events` records EVERY provider callback by
  `(provider_id, provider_event_id)` UNIQUE BEFORE processing; a
  re-delivery hits the unique and re-reads the recorded outcome — never
  double-post; the replay tests prove the duplicate inert (the webhook
  ingest discipline the 055 engine carries, applied to money).
- **D-08 THE RECEIPT POSTING SEAM:** the reconciled payment posts through
  the EXISTING treasury receipt service (never a parallel posting path —
  the one-posting-engine law); G-73's tie: Σ paid provider events − Σ
  receipts = 0 across the fixture set, the balance living in the GL at
  posting; refunds post reversal journals through the posting engine on
  their own source keys (full and partial); BNPL fees post per G-74's
  purpose-mapped entries.
- **D-09 THE PAYMENT LINKS:** the invoice → hosted link lifecycle
  (ISSUED → PAID | EXPIRED | CANCELLED; the expiry window 30 days — a
  documented constant, never a claimed policy); the link token carries its
  own random secret (the 055 show-once discipline — never a guessable
  sequence); delivery through the 041 channels (email/WhatsApp) on the
  template-catalog patterns; the hosted-checkout redirect is the provider's
  page (the PCI scope stays out — no card data stored, logged, or
  transited; the THREAT_MODEL update at the docs wave).
- **D-10 THE COMMERCE CONNECTIONS:** the OAuth token stores sealed at rest
  (the 055 AES-256-GCM envelope pattern — never plain columns); token
  refresh per platform (Salla/Zid/Shopify/WooCommerce); connection health
  surfaced in the integrations screen (the never-fabricated law: health
  reflects the REAL last-call outcome); the adapters speak the PHASE-023
  port's documented shapes (pull/push with the `Idempotency-Key` batch
  discipline and the SERVER-DECISION conflict policy — carried verbatim).
- **D-11 THE STAGING LAW:** store orders land in `store_order_staging`
  mapped to sales-invoice DRAFTS through the existing sales services; item
  match rules SKU-exact → barcode-exact → name+price fallback
  (confidence-scored); unmatched items queue for manual review and
  **NEVER auto-post** (the canon's own rule — an unmatched SKU lands in the
  review queue and the mapping refuses until a human decides).
- **D-12 THE CARRIERS:** Aramex/SMSA/DHL adapters behind the ShippingPort
  (rate quote, label generation, tracking milestones) attached to
  invoices; milestone events update the invoice shipment panel and notify
  through the 041 channels (S-13 closed); the adapters implement the
  carriers' documented API shapes with the e2e proof through the
  documented-shape harness (the D-06 floor); no fabricated tariffs (rate
  quotes are the carrier API's response or a documented fixture).
- **D-13 THE BANK FEEDS:** `bank_feed_imports` records the fetch; statement
  lines land in the EXISTING `bank_statements`/`bank_statement_lines`
  through the existing parser/reconciliation surfaces (the aggregator
  format adapter extends the format-adapters set); the `file_hash` dedup
  preserved (a re-fetch of the same statement is inert); NO new
  reconciliation engine (the canon's own fence).
- **D-14 THE MARKETPLACES:** Amazon/Noon SP-API — **documented paths**
  (connection model, order ingestion, limitation notes) in
  `docs/api/integrations/`; ingestion follows the staging pipeline where
  the API permits; the placeholder-port law until verified credentials
  exist (the AS2/SFTP precedent — no fabricated endpoints).
- **D-15 THE WEB PLANE:** the four surfaces on the 054/055 board
  conventions (the DATA-SLOT law, the NAV registry, the ⌘K palette, the
  FALLBACK_CRUMBS, AR/EN parity by both counts, the RTL verification):
  `/billing/payment-links` · `/integrations/channels` ·
  `/integrations/carriers` · the payment webhook console (the provider
  events board — the 055 delivery console pattern, W-88's ledger face);
  NAV_ITEMS 147 → +4 = 151 (the exact count lands at the wave per the
  registry walk); i18n ~+200 keys by both counts.
- **D-16 THE REPORTS:** +3 contracts (`billing.payment-links` ·
  `integrations.store-imports` · `integrations.shipments`) — the registry
  143 → 146 ALL PIN SITES TOGETHER (the 055 W-93 precedent); the window
  widening declared at the wave.
- **D-17 THE PCI SCOPE + THE SECRETS BASELINE:** hosted-checkout only (no
  card data stored, logged, or transited — the THREAT_MODEL update);
  provider credentials through the secrets baseline (env-typed, the
  `.env.example` documentation; sealed at rest where stored — the D-10
  envelope); nothing in this phase expands PCI scope.
- **D-18 THE WAVE NUMBERING + THE PROBE:** the 055 succession W-82…W-96 →
  **056 opens at W-97** (W-97…W-114 — eighteen waves: the canon's seventeen
  tasks + the plan's own reports/proof wave + the closure); the probe (7)
  MOVES at the 056 closure flip (the ELEVENTH move — G-73/G-74 land,
  implemented G 72 → 74; the next fixture state per the checker's own law,
  verified against the tool at the closure, never assumed).

## 1a. THE OWNER'S LAUNCH DISPATCH (2026-12-06 — the phase LAUNCHED; the authorization recorded)

The owner's dispatch (this session, verbatim in substance): «قم الآن
بالتحقق من المستودع ومن أن المرحلة PHASE-055 تم إنجازها بدون أي أخطاء أو
فجوات ثم ابدأ تنفيذ المرحلة PHASE-056، وعند الانتهاء من أي خطوة ادفعها
إلى المستودع» — the verification clause executed at §0a/§0b (PHASE-055
verified without errors and without gaps: the closure verified at the tag,
the tree reconciled ZERO-DIFF, the standing battery green at the delivered
head INCLUDING the full DB sweep 369 · 5,295, the ten criteria read closed
against the delivered artifacts and their evidence envelopes); the launch
clause opens the implementation waves W-97…W-114 on the base `abf785a` with
the standing orders carried verbatim (§0b). **This is a launch authorization,
NEVER production approval — تسليم لا قبول.** The plan's design decisions
D-01…D-18 are the plan's own settled readings of the canon phase doc + the
delivered tree (the 054/055 pattern: the plan as it stood, launched; any
amendment only by the owner's dated dispatch).

## 2. Migration inventory (the honest slots — journal ends at `0164`, idx 163; the fingerprint declared by design)

| Slot | File | The delivery |
|---|---|---|
| 0165 | `0165_payment_links.sql` | `payment_links` + `payment_provider_events` (+ the INV-041 shape floors: the lifecycle ladder CHECK (ISSUED/PAID/EXPIRED/CANCELLED) · the link token's own-secret shape · the expiry window · the provider-event `(provider_id, provider_event_id)` UNIQUE · the event-type ladder + the amount/currency shape + the processed/posted outcome columns) |
| 0166 | `0166_commerce_channels.sql` | `commerce_channel_connections` + `store_order_staging` (+ the platform ladder CHECK (salla/zid/shopify/woocommerce) · the sealed-token envelope columns (ciphertext + iv + tag — the 055 pattern) · the health/refresh shape · the staging row's match-state ladder (PENDING/MATCHED/REVIEW/CONFLICT/DRAFTED) + the confidence score + the raw-payload preservation + the review-queue shape) |
| 0167 | `0167_carriers.sql` | `carrier_shipments` + `carrier_shipment_events` (+ the carrier ladder CHECK (aramex/smsa/dhl) · the invoice FK axis + the tracking-number shape · the label artifact reference · the milestone event ladder + the notified-at shape + the append-only discipline) |
| 0168 | `0168_bank_feeds.sql` | `bank_feed_imports` (+ the aggregator source shape · the fetch window columns · the `file_hash` dedup axis (the existing law) · the line-count + the outcome ladder) |
| 0169 | `0169_integration_grants.sql` | **THE DATA-ONLY GRANTS BLOCK** (the 0152 §5/0158 pattern): the EIGHT `billing.*`/`integrations.*` permission keys + the SIX feature flags (BUSINESS+ENTERPRISE per D-04; STARTER NONE) + the role-grant split's own dated note |

The fingerprint at W-97's close: **the chain 164 → 169 · the catalog 405 →
412 · the RLS registry 401 → 408 · the drift 402 → 410 (the +8 keys, D-03's
count — zero-drift from the first increment, both sides together) · the
flags +6 · ROUTE_PERMISSIONS 1,402 unchanged (keys-seed-first — the
session-plane routes land with the service waves)** — every slot in the
journal + the Drizzle mirror + `migrations.ts/spec` + the A-suite, the chain
from zero re-proven TWICE at the wave's exit.

## 3. Task waves (the canon T-01…T-17 + the plan's own spine; the wave numbering — the 055 succession W-82…W-96 → **W-97…W-114**)

### W-0 — The master plan wave (T-00, orchestrator) — THIS WAVE
The plan (this document) + the §1a dispatch record + the plan evidence
envelope `audit-evidence/phase056-plan/` (the §0a battery logs + the 055
verification DB sweep logs). Exit: the plan pushed at its own commit under
the standing order.

### W-97 — The foundation (T-01 + T-02, orchestrator)
The FIVE migrations 0165–0169 + every mirror (the chain 164 → 169, the
catalog 405 → 412, the RLS registry 401 → 408, the drift 402 → 410 both
sides together, the six flags per D-04's letter, the A-suite extension
over every new table, the closed-catalog registration). Exit: acceptance
#1's migration arms green (the chain from zero TWICE + the mirrors + the
RLS matrix substrate standing).

### W-98 — The DR-002 resolution (T-03, orchestrator)
The decision record update per D-06: the documented-evidence evaluation
matrix (each criterion scored against the cited public sources) · the
selection (Moyasar — the production candidate) · the pre-production
checklist (the live-sandbox validation + credentials + fee-sheet
confirmation — the owner's ops step, the ZATCA/ETA precedent) · the
evidence bundle in the wave's envelope. Exit: the record's status flipped
with evidence attached (acceptance #2's record arm).

### W-99 — The provider adapters (T-04, orchestrator)
The port's payment-link face (the link-creating operations on the existing
port — `createPaymentLink` · `refund` · `listPayouts` carried) + the
Moyasar adapter (the production candidate — the documented REST shapes:
the payment/link creation, the webhook source verification, the refund
surface) + the HyperPay/Tap/PayTabs sandboxed adapters + the fake-provider
authority for the e2e proofs (the fake-eta pattern). Exit: acceptance #2's
adapter arms green (the authorize/capture/refund/webhook e2e through the
documented-shape harness).

### W-100 — The payment links (T-05, orchestrator)
The link lifecycle service (ISSUED → PAID/EXPIRED/CANCELLED — D-09's
shape) + the hosted-checkout redirect + the secure link delivery through
the 041 channels (email/WhatsApp on the template-catalog) + the
session-plane link-management routes (ROUTE_PERMISSIONS landing with the
service). Exit: acceptance #3's link arms green.

### W-101 — The payment reconciliation (T-06, orchestrator)
The `payment_provider_events` ingestion (D-07 — the inbound provider
webhook route on PUBLIC_ROUTES, signature-verified, the PHASE-014 billing
precedent) + the receipt posting through the existing treasury receipt
service (D-08) + **G-73's tie** (provider events ↔ receipts ↔ invoice
balances — the seeded fixture set reconciles to zero variance) + **INV-041
proofs** (the duplicated provider event delivery proven inert by replay).
Exit: acceptance #3's posting arms + acceptance #4 green.

### W-102 — The refunds (T-07, orchestrator)
The refund flow (full and partial) against paid invoices: the provider
refund call + the reversal journal through the posting engine (its own
source key) + the link/invoice state updates + the never-double-reverse
floor (the provider-event dedup rides the same ledger — a refund webhook
replay is inert). Exit: acceptance #5 green.

### W-103 — The BNPL capture (T-08, orchestrator)
The Tamara/Tabby-style installment plan recording at capture + the
provider fee + the BNPL cost entries (**G-74** — the purpose-mapped
entries, the fee shapes as the provider's response or documented
fixtures) + the settlement statement reconciliation. Exit: acceptance #6
green.

### W-104 — The commerce connections (T-09, orchestrator)
The OAuth token store (sealed at rest — D-10) + the Salla/Zid/
Shopify/WooCommerce adapters speaking the PHASE-023 port + the token
refresh + the connection health (the real last-call outcome) + the
session-plane connection-management routes. Exit: acceptance #7's
connection arms green.

### W-105 — The store order staging (T-10, orchestrator)
The staging import (the `Idempotency-Key` batch discipline carried) + the
item match rules (SKU → barcode → name+price fallback, D-11) + the review
queue + the sales-invoice DRAFT mapping through the existing services +
**the never-auto-post floor** (an unmatched SKU lands in review and the
mapping refuses). Exit: acceptance #7's staging arms green.

### W-106 — The push jobs + the fulfillment write-back (T-11, orchestrator)
The product/stock push jobs on the pg-boss schedule (with backoff — the
rate-limit respect) + the fulfillment/tracking status write-back to the
connected stores. Exit: acceptance #7's round-trip arm green.

### W-107 — The marketplace paths (T-12, orchestrator)
The Amazon/Noon SP-API documented paths (the connection model, the order
ingestion, the limitation notes — `docs/api/integrations/`) + the
ingestion where the API permits (the staging pipeline). Exit: the
documented paths + the honest-limit record.

### W-108 — The carriers (T-13, orchestrator)
The Aramex/SMSA/DHL adapters behind the ShippingPort (rate quotes, label
generation, tracking milestones — D-12) + the invoice shipment panel data
+ the milestone notifications through the 041 channels (**S-13 closed**)
+ the carrier-management routes. Exit: acceptance #8 green.

### W-109 — The bank feeds (T-14, orchestrator)
The aggregator statement import (`bank_feed_imports` + the lines into the
EXISTING `bank_statement_lines` through the parser surfaces — D-13; the
`file_hash` dedup; the re-fetch inert) + the feed-management routes. Exit:
acceptance #9's feed arms green.

### W-110 — The web plane (T-15, orchestrator)
The D-15 surfaces: `/billing/payment-links` · `/integrations/channels` ·
`/integrations/carriers` + the payment webhook console (the provider
events board — the 055 delivery console pattern) — the NAV registry + the
⌘K palette + the FALLBACK_CRUMBS + the AR/EN parity by both counts + the
RTL verification. Exit: acceptance #10's screen arms green (the console
renders + the parity).

### W-111 — The reports + the proof pack (orchestrator)
The THREE report contracts (`billing.payment-links` ·
`integrations.store-imports` · `integrations.shipments` — the registry
143 → 146, ALL PIN SITES TOGETHER) + **the proof pack**: the RLS matrix
A1–A10 over the SEVEN new tables + **the INV-041 attack pack** (the
duplicate-delivery inert replay + the cross-tenant link attack + the
tamper refusal) + **the G-73/G-74 golden proofs** (the zero-variance tie
+ the BNPL cost entries line-by-line) + the cross-phase gate pack. Exit:
the proof arms green.

### W-112 — The docs (T-16, orchestrator)
The canon docs: JOURNAL_RULES (G-73/G-74) · ACCOUNTING_INVARIANTS
(INV-041 — the ID_LEDGER's reserved wording) · the DR-002 record (already
flipped at W-98; cross-referenced) · ENTITY_CATALOG + REPORT_CATALOG +
FEATURE_CATALOG + NAVIGATION_MODEL + the COMPLETENESS_REGISTER's CR-26
row + the integration guides (per provider + per commerce platform — the
`docs/api/integrations` set) + the THREAT_MODEL hosted-checkout update +
`.env.example` (the provider credentials documentation). Exit:
docs:validate green; the canon rows binding.

### W-113 — The full local gates (T-17, orchestrator)
The full battery + the full DB sweep at the final head (the standing
roster + this phase's additions; the pre-isolation mandate honored — the
TEN standing isolates + any promoted from this phase's candidates,
standalone FIRST) + every discipline gate recorded in the evidence
envelope. Exit: the gates green at the final head.

### W-114 — Docs + closure (the completion, orchestrator)
**THE ID_LEDGER FLIP (implemented G 72 → 74 · INV 40 → 41; BR 108
unchanged — NO BR this phase; THE PROBE (7) MOVES per the checker's own
law — the ELEVENTH move, verified against the tool)** + the completion
report `reports/PHASE-056-COMPLETION.md` (the cumulative wave ledger with
every commit + the ten criteria CLOSED + the open-items log transferred
explicitly) + **THE TRIPLE FLIP** (the IMPLEMENTATION_STATUS row →
COMPLETE · the phase doc header → COMPLETE · NEXT_ACTION → PHASE-057
with its prerequisites) + the archive `ERP_PLATFORM_PHASE056.zip` (OA-07 —
FLAT, the commit-hash first, additive-only, every member byte-verified,
excluding every standing zip — أرشفة الأرشيف ممنوعة, the TWENTY-TWO
standing zips 034_FINAL…055 verified untouched 22/22) + the tag
`phase/056`. Exit: acceptance #10 (the closure).

## 4. Test matrix (the permanent suites; the pre-isolation mandate carried)

- **The standing isolate set (the TEN)** standalone BEFORE any heavy
  envelope in every DB wave — the pre-isolation mandate; the candidates
  this phase ships (the store-order import sweep · the carrier tracking
  poll sweep · the bank-feed fetch sweep) run standalone from their waves
  and are ELEVENTH-standing-isolate candidates at the closure's promotion
  review.
- **The new `__db__/payments/` family:** the link lifecycle spec (the
  ladder + the expiry + the cancellation) · the provider-events spec
  (INV-041's dedup + the duplicate-delivery inert replay + the
  signature-verification refusals) · the reconciliation spec (G-73's
  zero-variance tie over the fixture set) · the refunds spec (full/partial
  + the reversal journals + the never-double-reverse) · the BNPL spec
  (G-74's entries + the settlement reconciliation).
- **The new `__db__/integrations/` family:** the connections spec (the
  sealed-token store + the refresh + the health) · the staging spec (the
  match rules + the review queue + the never-auto-post) · the push/write-back
  spec (the round-trip) · the carriers spec (the quote/label/milestone +
  the notifications) · the bank-feeds spec (the import + the file-hash
  dedup + the existing-reconciliation landing) · the RLS matrix spec
  (A1–A10 over the SEVEN tables).
- **The unit ledger:** the additions counted per workspace (the adapters'
  pure functions + the match-rule scoring + the signature verification +
  the generator), the arithmetic EXACT at every wave's battery.
- **The web specs:** the three boards + the console (the listing verbatim ·
  the AR parity · the typed refusals with payload · the engine-figure
  verbatim arms).

## 5. Gate list (the exit bar — same as 043–055, no relaxations) + THE ARCHIVE FORM

typecheck 8/8 · lint 8/8 · depcruise clean · docs:validate · id-ledger 0
errors + the self-test all-probes OK · ROUTE_PERMISSIONS + SESSION_ROUTES ·
permissions drift (both sides equal) · i18n AR/EN parity BY BOTH COUNTS +
mobile + tokens + derivations · manifests · capabilities · the shells ·
the boundary tests · history-secrets (the TEN anchors walked) · check:rls
at the new catalog count · the migration chain from zero TWICE · the FULL
DB suite (the standing roster + this phase's additions, every wave's
affected folders re-run per the scope-label law + the full envelope at the
closure) · the unit battery 8/8 standing. **The archive form (OA-07):**
FLAT (zero directory entries), the commit-hash file FIRST (the closure
head's hash as the first entry), additive-only, every member
byte-verified against the git blob at the closure head, EXCLUDING every
standing platform zip (أرشفة الأرشيف ممنوعة — the TWENTY-TWO standing
zips 034_FINAL…055 verified untouched 22/22).

## 6. Governance red lines (carried, unchanged — the 049–055 set + the reservations law)

1. The remote is the single source of truth; every wave verifies local =
   remote at its §0a before the first line (this session's §0a discloses
   the recovery class — a purged working tree + damaged object store is
   recovered from the remote by refetch, never by guesswork).
2. The reservations law — «لا كتابة خارجها»: **G-73…G-74 · INV-041 are the
   056 canon** (the ID_LEDGER's reserved wording); NO BR identifier this
   phase; no writes outside the reserved slots.
3. Every completed step pushed at its own commit (the standing order);
   the tag `phase/056` — DELIVERY, never acceptance — at the archive step.
4. The honesty floor: **no fabricated money** — provider fees, BNPL costs,
   and carrier tariffs exist only as the provider's API response or a
   DOCUMENTED fixture (never a claimed tariff); the live provider sandbox
   e2e is gated on the owner's credentials (the D-06 protocol); card data
   NEVER touches the platform; duplicate deliveries are proven inert;
   unmatched items never auto-post; the marketplace paths ship as
   documented paths with their limits.
5. The additive-only law: migrations strictly increasing, the evidence
   archive additive-only, no history rewrites ever.
6. (…the 049–055 red-line set carried verbatim: the two-headed protocol ·
   the scope-label law · the ceiling law · the F1 literal-truth law · the
   typecheck-cache law · the reaping law — every wave's own §0a carries
   the full set.)

## 7. Open inputs for the owner (NONE — the plan launched on the canon; the settled readings recorded at §1a)

The 054/055 pattern's open inputs are NOT repeated: the owner's dispatch
launched the phase directly on the canon phase doc + this plan's settled
readings (D-01…D-18). Any amendment is the owner's dated dispatch, recorded
at the claim site; until then the plan binds as written. **The one recorded
follow-up riding its own record (never a closure criterion): the DR-002
pre-production checklist at D-06 — the live provider sandbox validation
against the owner's account credentials before any production cutover
(the ZATCA/ETA verification-gate precedent).**

---

W-0 DELIVERED with this plan — the launch recorded, the base verified, the
waves W-97…W-114 open. NEXT: W-97 — the foundation. NOT production approval —
تسليم لا قبول.
