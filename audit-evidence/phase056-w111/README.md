# PHASE-056 — W-111 THE REPORTS + THE PROOF PACK — the wave's evidence envelope

**Delivered 2026-12-07** (D-16; the standing order honored — this step pushed
at its own completion, on the W-110 web-plane head `0d78d77`).

§0a first: the remote verified — `main @ 0d78d77` = the W-110 head (local =
remote `0d78d77 0d78d77`; the NINE+ anchors walked by this envelope's
history-secrets run). **The recovered-session disclosure**: the sandbox was
recycled mid-wave — the working tree arrived carrying the W-111 increment's
first draft (the three contracts + the queries service + the wiring + the
pins + the REPORT_CATALOG header/§13 row) UNCOMMITTED on the verified head;
this session completed the increment (the §9 catalog rows + the status
filters + the proof pack + the battery + this envelope) and pushed it as
ONE commit. The pnpm shim standing (9.15.9 inside the project, matching
`packageManager`); the frozen-lockfile install green.

## THE DELIVERY (D-16 — the three report contracts + the proof pack)

- **THE THREE REPORT CONTRACTS** (registry 143 → 146, ALL PIN SITES
  TOGETHER — the catalog rows + the queries service + the locator entry +
  the `payments_integrations` data-source module + the window widening
  55 → 56, declared + the pins + the DB spec in the same increment):
  - **`billing.payment-links`**
    (`registry/payments_integrations/payment-links.contract.ts` ·
    `billing.payment_links.manage`): the link register's own read at the
    tenant's breadth — the lifecycle axes (linkNo · provider · amount +
    currency · the ladder ISSUED/PAID/EXPIRED/CANCELLED/REFUNDED · paidAt
    · the cumulative refunded amount) + the provider-event and
    posted-receipt counts joined INSIDE the SQL from the ingestion
    ledger's own rows (G-73's tie surfaces as the ledger's own counts —
    the DATA-SLOT law, zero parallel computation); **the 64-hex link
    token NEVER selected** (the payer credential — the W-110 renderLink
    law's own report cousin); the status filter narrows.
  - **`integrations.store-imports`**
    (`registry/payments_integrations/store-imports.contract.ts` ·
    `integrations.staging.manage`): the staging register's own read with
    the match ladder VERBATIM (pending/matched/review/conflict/drafted/
    failed — the never-auto-post discipline's own face) + the minimum
    per-line confidence extracted INSIDE the SQL from the match summary's
    own record + the connection join (platform · store · connection No);
    **the sealed token triple NEVER selected**; the match-ladder filter
    narrows.
  - **`integrations.shipments`**
    (`registry/payments_integrations/shipments.contract.ts` ·
    `integrations.carriers.manage`): the carrier register's own read with
    the rate axes VERBATIM (the carrier's own response figures — never a
    fabricated tariff) + the status ladder + the tracking number + the
    milestone count joined INSIDE the SQL from the append-only ledger's
    own rows; the status filter narrows.
  - **THE QUERIES SERVICE**
    (`payments-integrations-queries.ts` — the registry query-service
    convention, the 052 workflow / 055 api-platform pattern verbatim:
    stateless reader over the ambient tenant transaction, zero injected
    dependencies, zero parallel computation; the credential columns never
    selected — the 056 sealed-credential law's own read face).
  - **THE WIRING**: the registry +3 (the count comment) · the locator
    (`paymentsIntegrationsQueries`) · the `ReportCategory` union + billing
    + integrations · the `DataSourceModule` union + payments_integrations ·
    the runtime's `CATEGORIES` + `SOURCE_MODULES` +
    `MODULE_DATA_PHASE` registration (payments_integrations: 56) +
    **the window widening 55 → 56, declared** (REGISTERED_PHASE_WINDOW) ·
    the reporting module's known-permission catalog +3
    (`billing.payment_links.manage` · `integrations.staging.manage` ·
    `integrations.carriers.manage` — the §12 module-register reuse rule,
    the same keys the boards + the routes ride) · the fixtures + the
    consolidation spec's own catalogs +3 (the same keys) ·
    REPORT_CATALOG's three rows + the §13 readiness row + the dated
    header.
  - **THE PINS 143 → 146** (ALL PIN SITES TOGETHER — every site flipped
    in the same increment, each with the dated note): report-pack-wiring ·
    reporting-unit · golden · industry-018 · industry-019 ·
    consolidation-contracts · depth-reports · cmms-reports ·
    quality-reviews-hazards · trade-reports · the api-platform proof
    pack's own registry pin.
- **THE PROOF PACK** (`__db__/payments/proof-pack.db.spec` — 15 arms):
  - **THE RLS MATRIX A1–A10 over the SEVEN new tables** (payment_links ·
    payment_provider_events · commerce_channel_connections ·
    store_order_staging · carrier_shipments · carrier_shipment_events ·
    bank_feed_imports): the victim world seeded through the REAL services
    (the issued + paid + BNPL links + the events through the links/
    reconciliation services' own seams; the connection through the W-104
    exchange; the staged order through the W-105 import — the SKU-exact
    match; the shipment + the milestones through the W-108 quote → label
    → track ladder — the 041-channel notifications riding the outbox; the
    feed through the W-109 import — the EXISTING parser surfaces), the
    attacker the DEDICATED BOUNDARY TENANT (empty by construction), every
    probe through the app-role path: A1 no-GUC reads fail closed · A2 the
    attacker's GUC never exposes the victim's rows (the paired witness
    ≥ 1 per table) · A3 forged-tenant INSERTs refuse 42501 with zero
    residue (the census law) · A4 staged UPDATE hijacks touch 0 rows
    byte-identically (all seven tables) · A5 DELETEs denied (no DELETE
    grant by design — the frozen-evidence law) · A7 id-probes leak no
    existence · **A8 THE COMPOSITE-FK LAW** (the pg_constraint walk — the
    NINE child FKs (links→invoices · events→links + receipts ·
    staging→connections + invoices · shipments→invoices · shipment
    events→shipments · feeds→cash accounts + statements) every one
    carrying the tenant axis) · A9+A10 the FK-chain joins + UNION ALL + a
    recursive CTE stay confined.
  - **THE INV-041 ATTACK PACK**: the duplicate-delivery inert replay (the
    SAME event id re-delivered — duplicate=true, the recorded outcome
    re-read, Σ receipts never moves) + **the cross-tenant link attack**
    (the attacker's ambient session cancels the victim's link — the typed
    `PaymentLinkNotFoundError`, no existence oracle; the link SURVIVES the
    attack byte-identically) + the tamper refusal (the tampered signature
    RECORDED REJECTED with its detail — never dropped, never a receipt,
    the link never moves).
  - **THE G-73/G-74 GOLDEN PROOFS**: the zero-variance tie (Σ PROCESSED
    provider events − Σ receipts = 0 across the fixture set; the paid
    link's own invoice AR open item settles to 0.0000 by the receipt's
    allocation) + the BNPL cost entries line-by-line (the balanced fee
    entry — DR the purpose-mapped BANK_CHARGES 7.5000 · CR the settlement
    cash GL 7.5000; the compensating cash movement OUT (INV-019) 7.5000;
    the provider's plan recorded VERBATIM in the event payload
    {installments 4 · MONTHLY · fee_amount 750}; the settlement statement
    tie gross 250.0000 − fee 7.5000 = net 242.5000 EXACTLY).
  - **THE CROSS-PHASE GATE PACK** — the family re-run in this envelope
    (below): the payments + integrations families' proofs re-run together
    at the final head (the ladder + the refunds never-double-reverse +
    the BNPL flag-off floor + the sealed-token store + the staging
    never-auto-post + the write-back round trip + the carriers append-only
    ledger + the bank-feed dedup) + the api-platform proof pack's registry
    pin + the flipped report pins.
- **THE FOUR HONEST CATCHES fixed in the same increment, disclosed**:
  (1) the first draft's contracts carried `parameters: { locale }` alone
  while the catalog rows name the ladder filters — the three contracts
  gained the status/matchStatus filter parameters (the W-93
  webhook-deliveries precedent: the register's own ladder the filter
  axis, narrowing never recomputation). (2) the first proof-pack draft
  opened its settlement bank on a FREE GL — the family run caught the
  starvation (the refunds spec's own picker found the pool empty: "no
  free postable GL on tenant S"); fixed to the W-103 dedicated-GL pattern
  (1123, under the 1120 Banks group — never purpose-mapped, never another
  picker's pick). (3) the first draft referenced the error class by
  string only — the typecheck's unused-import refusal named it; re-anchored
  on `PaymentLinkNotFoundError.name`. (4) the first chain-from-zero
  scratch attempt was a MISFIRE (a session-local scratch script queried
  `__drizzle_migrations` outside the `drizzle` schema — no product code
  touched); the standing `apps/api/scripts/chain-from-zero.ts` ran green
  TWICE and its logs are the canonical evidence below.

## THE WIRING (the constants)

ZERO migration delta (the chain **174** stands — W-109's 0174; the catalog
**412** unchanged, check-rls OK at 412 on both fresh chain-from-zero boots)
· the drift **410 = 410** unchanged (zero permission delta — the contracts
ride the EXISTING §12 module-register keys) · ROUTE_PERMISSIONS **1,428** +
SESSION_ROUTES 31 + PUBLIC_ROUTES 18 + PUBLIC_ROUTE_TABLE 1,329 unchanged
(zero route delta) · NAV_ITEMS **151** unchanged · **the report registry
143 → 146** (the window 55 → 56, declared) · i18n 8,629 = 8,629 unchanged
(zero delta — the report labels are the registry's own bilingual surfaces,
never the web dictionary).

## THE BATTERY (every log in this envelope, this session's own runs)

- §0a: the remote verified (`0d78d77` = `origin/main`; the recovered
  session's in-flight increment disclosed above; the anchors walked by the
  history-secrets run).
- **THE CHAIN FROM ZERO — TWICE** (`chain-from-zero-1.log` +
  `chain-from-zero-2.log`): **CHAIN_174_APPLIED — schema_version=174 ·
  journal=174 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED
  exit=0** both runs (the standing `apps/api/scripts/chain-from-zero.ts`).
- **THE FAMILY (the cross-phase gate pack)** — 11 files · **103 GREEN**
  (`family-w111.log`: the payments family 6 files (payment-links 16 ·
  provider-events 7 · refunds 6 · bnpl 4 · **proof-pack 15 — the new
  spec**) + the integrations family 5 files (connections 13 · staging 12 ·
  writeback-push 5 · carriers 8 · bank-feeds 5) + the api-platform proof
  pack's registry pin 12; a fresh embedded-PG boot = the full 174-chain
  from zero).
- **THE PROOF PACK ISOLATED** (the pre-isolation mandate): **15/15 GREEN**
  (`proof-pack-isolated-w111.log` — a fresh chain-from-zero boot).
- **THE FLIPPED REPORT PINS** — 7 files · **61 GREEN**
  (`report-pins-w111.log`: golden + industry-018/019 + depth-reports +
  cmms-reports + quality-reviews-hazards + trade-reports; the
  consolidation + report-pack-wiring + reporting-unit pins ride the api
  unit battery below).
- **typecheck 8/8 clean — the FORCED re-run, 0 cached**
  (`typecheck-w111.log`) · **lint 8/8 clean — the forced re-run**
  (`lint-w111.log`).
- **unit**: the full battery **8/8 — 241 files · 2,591 GREEN**
  (`unit-w111.log`: api 105 · 1,323 + web 77 · 428 + mobile 27 · 393 +
  desktop 16 · 274 + ui 3 · 43 + contracts 2 · 56 + domain-core 6 · 38 +
  sync-core 5 · 36 — the arithmetic EXACT, zero unit delta: the proof pack
  is a DB spec; the flipped pins are the standing specs' own rows).
- **i18n AR/EN parity 8,629 = 8,629** + mobile **371 = 371** (zero delta)
  (`i18n-parity-w111.log`).
- **depcruise clean — 2,629 modules · 19,966 dependencies**
  (`depcruise-w111.log`; +5 modules / +49 deps from W-110's 2,624 — the
  three contracts + the queries service + the proof pack spec).
- **docs:validate 35/35** (`docs-validate-w111.log`) · **id-ledger 0
  errors** (implemented G 74 · INV 41 · BR 108 — no flip; the canon flips
  are the closure W-114's own act) · **drift 410 = 410**
  (`permissions-drift-w111.log`) · **capabilities**
  (`capabilities-shells-w111.log`) · **tokens + contrast AA**
  (`tokens-contrast-w111.log`) · **manifests 13/13** (`manifests-w111.log`)
  · **shells PASS/PASS** · **boundary + both negative proofs**
  (`boundary-w111.log`) · **history-secrets 0 violations — 11,717
  allowlisted fixture hits, the anchors walked**
  (`history-secrets-w111.log`).

## THE CONSTANTS (the wave's close)

the chain **174** · the catalog **412** · the drift **410 = 410** · the
report registry **146** (the window **56**) · ROUTE_PERMISSIONS 1,428 ·
PUBLIC_ROUTE_TABLE 1,329 · NAV_ITEMS 151 · i18n 8,629 = 8,629. NEXT: W-112 —
the docs (the canon set: JOURNAL_RULES G-73/G-74 cross-referenced at
W-101/W-103's own writer waves · the DR-002 record cross-referenced ·
ENTITY_CATALOG + REPORT_CATALOG + FEATURE_CATALOG + NAVIGATION_MODEL + the
COMPLETENESS_REGISTER's CR-26 row + the integration guides + the
THREAT_MODEL hosted-checkout update + `.env.example`). NOT production
approval — تسليم لا قبول.
