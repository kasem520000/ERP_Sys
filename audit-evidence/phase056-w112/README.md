# PHASE-056 — W-112 THE DOCS — the wave's evidence envelope

**Delivered 2026-12-07** (T-16; the standing order honored — this step pushed
at its own completion, on the W-111 reports head `d27bd1b`).

§0a first: the remote verified — `main @ d27bd1b` = the W-111 head (local =
remote; the working tree clean before this wave's edits).

## THE DELIVERY (T-16 — the canon docs + the catalogs + the integration guides)

- **THE CANON ROWS VERIFIED STANDING** (written ATOMIC with the writer waves
  — the 054 W-81 law): `JOURNAL_RULES` G-73 (W-101 — the reconciliation
  ledger tie) + G-74 (W-103 — the BNPL fee/cost entries) + the notes 25/26 ·
  `ACCOUNTING_INVARIANTS` INV-041 (W-101 — the duplicate-inert ingestion law,
  the ID_LEDGER's reserved wording) · **the DR-002 record RESOLVED at W-98**
  (Moyasar the production candidate; the documented-evidence evaluation
  matrix + the pre-production checklist — cross-referenced below from every
  doc this wave touched) — complete and binding, no delta needed at this
  wave.
- **THE CATALOGS**: **FEATURE_CATALOG** (+42 lines — the PHASE-056 six-flag
  horizontal pack: `billing.payment_links` · `billing.bnpl` ·
  `integrations.commerce` · `integrations.carriers` ·
  `integrations.marketplaces` · `integrations.bank_feeds` — seeded at the
  0169 grants block, all plans at the declared neutral zero, NO
  industry-template manifest enablements; the closed catalog's TRUE
  dependency edges verbatim: payment_links→sales.invoices ·
  bnpl→payment_links · commerce→sales.commerce_channels ·
  carriers→sales.invoices · marketplaces→commerce · bank_feeds→[]; the F1
  underscore law) + **NAVIGATION_MODEL** (§1 the treasury group's Contains
  column + payment links/events · the settings group's Contains column +
  store channels/carriers + the integrations module column; **§1.15 NEW** —
  the four registry rows `treasury.payment_links` (order 115) ·
  `treasury.payment_webhooks` (order 116) · `settings.integrations_channels`
  (order 131) · `settings.integrations_carriers` (order 132) with the
  delivered board descriptions; **§9 the phasing row** — the W-110 record:
  the four D-15 boards, NAV_ITEMS 147 → 151, the +193 i18n keys — 8,436 →
  8,629, the AR/EN parity by both counts) + **the COMPLETENESS_REGISTER's
  CR-26 row** (the delivered record: the adapters per DR-002 RESOLVED · the
  links rail · INV-041 + G-73 · G-74 · the sealed-token connections · the
  staging · the SP-API documented paths · the carriers (S-13 closed) · the
  bank feeds · the web plane · the reports 143 → 146 · the proof pack) +
  **ENTITY_CATALOG/REPORT_CATALOG verified standing** (the W-97 seven-table
  rows + the W-102 refunds additions; the W-111 three-contract rows —
  complete and binding, no delta needed at this wave).
- **THE INTEGRATION GUIDES** (`docs/api/integrations/README.md` — the
  per-provider + per-commerce-platform set): the dated W-112 header note ·
  the registry table's four status flips — the **payment provider row**
  DELIVERED (W-99 — DR-002 RESOLVED: Moyasar the production candidate;
  HyperPay/Tap/PayTabs sandboxed; the sandbox harness) · the **e-commerce
  platform row** DELIVERED (W-104/W-105 — the sealed-token store + the
  staging rail) · the **shipping providers row** DELIVERED (W-108 —
  Aramex/SMSA/DHL behind the PHASE-023 ShippingPort; S-13 closed) + **the
  bank feed aggregators row** NEW (W-109 — the file-hash dedup + the
  EXISTING-engine fence) · **§3.3 rewritten** (the delivered port surface —
  `PaymentsProviderPort` with the create/refund/re-fetch trio + the four
  adapters' documented conventions + INV-041's ingestion ladder + G-74's
  honesty floor + the manual fallback standing) · **§3.6 extended** (the
  W-109 aggregator feeds riding the EXISTING parser surface) · **§3.7
  extended** (the W-104 sealed-token OAuth store + the W-105 match ladder +
  the NEVER-AUTO-POST law + the W-106 write-back round trip) · **§3.8
  rewritten** (the delivered ShippingPort — quote/label/milestones + the
  041-channel notifications + the honest unvalidated-wire limits).
- **THE THREAT_MODEL hosted-checkout update**: §1 the system state (the
  PHASE-056 surfaces folded as *implemented*; DR-002 RESOLVED with the
  pre-production checklist still gating the live cutover) · B4's
  **callback-spoofing row** extended (the payments rail's HMAC scheme on the
  pre-GUC resolution + INV-041's record-before-processing + the inert replay
  + the REJECTED-with-detail + the authoritative re-fetch) · B4's
  **poisoned-commerce-import row** (the delivered sealed-token connectors +
  the staging's never-auto-post law) · B4's
  **payout-reconciliation-poisoning row** (G-73's tie + INV-041's proofs
  removing the forged-callback payoff) · **the hosted-checkout card-data
  scope row NEW** (the PCI scope stays out BY DESIGN — the provider's hosted
  page, the globally-unique 64-hex link token as the payer credential, no
  card data stored/logged/transited; DR-002's pre-production checklist
  gating the live cutover) · §6 the PHASE-056 re-score notes (the B4 L
  ratings hold on the delivered controls; the commerce/carrier/bank-feed
  surfaces re-score L).
- **`.env.example`**: THE HONEST CATCH — the two default bases the adapters
  read (`PAYMENTS_MOYASAR_BASE_URL` · `PAYMENTS_TAP_BASE_URL`) were missing
  from the payments block (W-99 documented the secrets, not the default
  bases); added with their documented defaults
  (`https://api.moyasar.com` · `https://api.tap.company` — the values the
  env schema itself defaults) + the dated note. The standing keys verified:
  the four providers' credentials + the bases + `PAYMENTS_LINKS_BASE_URL` +
  the webhook secret pair + the commerce OAuth credentials.
- **JOURNAL_RULES/ACCOUNTING_INVARIANTS**: verified standing (the G-73/G-74 +
  INV-041 rows — no delta; the ID_LEDGER's reserved wording).

## THE BATTERY (every log in this envelope, this session's own runs)

- §0a: the remote verified (`d27bd1b` = `origin/main`, tree clean before the
  edits).
- **docs:validate 35/35** (`docs-validate-w112.log`).
- **id-ledger 0 errors** (implemented G 74 · INV 41 · BR 108 — no flip; the
  canon flips are the closure W-114's own act) (`id-ledger-w112.log`).
- **no-fabricated-rates OK** — 63 production files · 16,140 lines · zero
  numeric rate literals (the carriers' tariffs + the BNPL fees stay the
  provider's own response or a documented fixture — the honesty floor)
  (`no-fabricated-rates-w112.log`).
- **typecheck 8/8 clean — the FORCED re-run, 0 cached**
  (`typecheck-w112.log`) · **lint 8/8 clean — the forced re-run**
  (`lint-w112.log`) · **depcruise clean — 2,629 modules · 19,966
  dependencies** (zero module delta — a docs-only wave;
  `depcruise-w112.log`).
- ZERO migration delta (the chain **174** · the catalog **412** · the drift
  **410 = 410** unchanged; zero code touched except `.env.example's`
  comment block — no env key changed).

## THE CONSTANTS (the wave's close)

the chain **174** · the catalog **412** · the drift **410 = 410** · the
report registry **146** · NAV_ITEMS 151 · i18n 8,629 = 8,629 unchanged. NEXT:
W-113 — the full local gates (T-17: the full battery + the FULL DB sweep at
the final head — the standing roster + this phase's additions (the payments
family 6 files + the integrations family 5 + the proof pack), every wave's
affected folders per the scope-label law; the pre-isolation mandate honored —
the TEN standing isolates + the candidates (the store-order import sweep ·
the carrier tracking poll sweep · the bank-feed fetch sweep) standalone
FIRST). NOT production approval — تسليم لا قبول.
