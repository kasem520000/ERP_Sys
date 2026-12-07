# PHASE-056 — W-110 THE WEB PLANE — the wave's evidence envelope

**Delivered 2026-12-07** (T-15; the standing order honored — this step
pushed at its own completion, on the W-109 bank-feeds head `28cbec5`).

§0a first: the remote verified — `main @ 28cbec5` = the W-109 head
(a fresh sandbox: the clone from the remote, the single source of truth;
the working tree clean). The pnpm shim re-provisioned per the standing
law (npm-global 9.15.9, matching `packageManager`); `pnpm install
--frozen-lockfile` green (22.9s); the playwright chromium re-provisioned
(the zatca-qr-decode spec's environmental binary, the §0a recovery note's
own class).

## THE DELIVERY (T-15 — D-15, the four surfaces + the NAV registry)

- **THE FOUR SURFACES** (the 054/055 board conventions — the DATA-SLOT
  law: the register rows render VERBATIM, zero client-side
  recomputation; the identifiers render mono `dir=ltr`, never
  translated):
  - `/billing/payment-links`
    (`app/[locale]/billing/payment-links/page.tsx` +
    `components/payment-links-board.tsx`): the link register (linkNo ·
    the invoice join · the provider · the amount + currency + the
    refunded reflection VERBATIM · the lifecycle ladder · expires/
    lastDelivery/created) + **THE ISSUE DIALOG** (the invoice UUID + the
    provider picker (the four DR-002 candidates) + the description pair
    — the server's floors re-asserted on every write) + **THE CANCEL
    CONFIRM** (the deliberate act, the danger confirm) + **THE DELIVER
    DIALOG** (the 041 channels — EMAIL/WHATSAPP/SMS + the message
    locale + the optional recipient (the customer's registered contact
    when empty — the hint names the law; the outbox row IS the delivery
    evidence)) + **THE REFUND DIALOG** (the optional major-unit amount
    — omitted = the full unrefunded remainder, the hint names the law;
    the optional reason; the register re-read after the act — the
    server's own reflection, never a client-side computation) + **THE
    COPY AFFORDANCE** (the payer URL — the server-built shareable face
    of the credential).
  - `/billing/payment-webhooks`
    (`app/[locale]/billing/payment-webhooks/page.tsx` +
    `components/payment-webhook-console.tsx`): **THE PROVIDER-EVENTS
    BOARD** (the 055 delivery console pattern, the INBOUND reading —
    the W-101 ingestion ledger's own face: the provider ids · the event
    ids · the event types · the signature ladder · the outcome ladder
    (RECEIVED/PROCESSED/IGNORED/REJECTED) · the posted receipt's own
    join · the recorded error detail) + **THE PAYLOAD VIEWER** (one
    event's own row: the payload JSON — the provider's own recorded
    bytes, VERBATIM) + **THE FILTERED REFRESH** (the status ladder + the
    link-id filter — the register re-read) + **THE APPEND-EVIDENCE
    LAW** (the console offers NO resend/edit/delete — the row actions
    carry the payload viewer ALONE; the provider is the inbound party,
    a replayed delivery is proven inert by the (provider, event) dedup
    — INV-041's own floor, proven in the specs).
  - `/integrations/channels`
    (`app/[locale]/integrations/channels/page.tsx` +
    `components/commerce-channels-board.tsx`): the connections register
    (connectionNo · the platform · the store · the lifecycle ladder
    (CONNECTED/TOKEN_EXPIRED/DISCONNECTED/ERROR) · **THE HONEST HEALTH
    STATE VERBATIM** (lastCallOk/lastCallAt/lastError — never a
    fabricated healthy face) · the token expiry (the state alone —
    `channelsNeverExpires` for the non-expiring platforms) · lastSync/
    created) + **THE CONNECT DIALOG** (the per-platform credential
    shapes — salla/zid/shopify through the authorization code,
    woocommerce through the admin-created consumer key + secret; the
    hints name the per-platform laws) + **THE TOKEN REFRESH** (the
    honest per-platform refusal surfaces on confirm — never a hidden
    client-side rule) + **THE HEALTH CHECK** (the REAL last-call probe)
    + **THE DISCONNECT CONFIRM** (the deliberate act with its stamps).
  - `/integrations/carriers`
    (`app/[locale]/integrations/carriers/page.tsx` +
    `components/carriers-board.tsx`): **THE INVOICE-SHIPMENT PANEL**
    (D-12's own shape — the invoice UUID input loads the per-invoice
    register; the honest empty state before an invoice is entered) +
    **THE QUOTE DIALOG** (the invoice + the carrier picker (the three
    carriers) + the weight in grams + the optional destination country
    — the carrier's OWN rate as recorded, never a fabricated tariff) +
    **THE LABEL CONFIRM** (the LABEL_CREATED transition — the server's
    own ladder the authority) + **THE TRACK ACT** (the milestone sweep
    + the 041-channel notifications) + **THE MILESTONES VIEW** (the
    append-only ledger: the milestones mono LTR · the descriptions ·
    the occurred times · the notified-at stamps with the notified/
    not-notified badges — the 041-channel notification's own evidence).
- **THE API PLANE (the console's own plane)**:
  - `GET /api/v1/billing/payment-webhook-events` — the provider-events
    register read (the filters: linkId/status/limit), riding the
    W-101 service's own `listEvents` (the store's own comment named
    this plane). Permission `billing.payment_links.manage` (the 0169
    seeded key — the console is the links rail's ledger face) + the
    `billing.payment_links` feature gate (the 0169 seeded flag).
    **ROUTE_PERMISSIONS 1,427 → 1,428.**
  - `renderLink` (the payment-links controller): the 64-hex link token
    NEVER leaves the server (the 055 sealed-triple law's own class —
    the token IS the payer credential); the row carries the
    server-built **payerUrl** (the shareable face) + the provider's
    hosted URL.
  - `renderConnection` (the commerce-connections controller): the
    sealed token triple (ciphertext/iv/tag) NEVER leaves the server
    (the 055 `renderEndpoint` precedent — the state-only display law:
    tokenExpiresAt/tokenRotatedAt alone are the display state).
- **THE NAV REGISTRY + THE ⌘K PALETTE + THE FALLBACK_CRUMBS** (the
  sidebar stays registry-driven): `NAV_ITEMS` **147 → 151** —
  `treasury.payment_links` (order 115, `billing.payment_links` /
  `billing.payment_links.manage`, the `link` icon — the money-in
  pair's first face, after `treasury.vaults` (110)) ·
  `treasury.payment_webhooks` (order 116, the same family — the
  console is the rail's ledger face) · `settings.integrations_channels`
  (order 131, `integrations.commerce` / `integrations.channels.manage`,
  the `share` icon — the 055 api-platform succession after
  `billing.home` (130)) · `settings.integrations_carriers` (order
  132, `integrations.carriers` / `integrations.carriers.manage`, the
  `truck` icon). The ⌘K palette + the mobile tabs ride the same rows;
  the FALLBACK_CRUMBS +4 (the support-sessions rule — crumbs only).
- **THE I18N DISCIPLINE**: +193 keys — the interface + ar + en
  counted 193/193/193; **8,436 + 193 = 8,629 BY BOTH COUNTS**, no
  empty values; the identifiers render mono `dir=ltr`, locale-neutral;
  the RTL verification riding the standing discipline (the RTL lint
  rule caught its own class below).

## THE TWO HONEST CATCHES (both caught by this wave's own runs, fixed
in the same increment, disclosed in full)

1. **THE UNDECLARED DEPENDENCY (environmental, pre-existing — exposed
   by the fresh install)**: `store-order-staging.ts` (W-105) imports
   `decimal.js` without the dependency being declared in
   `apps/api/package.json` — it resolved in the original environment
   via a leftover hoisting state, but a fresh `pnpm install
   --frozen-lockfile` exposes the undeclared import (typecheck RED on
   the CLEAN HEAD, verified via `git stash` before any fix). The fix:
   the dependency declared (`decimal.js 10.6.0` — the exact lockfile
   version, +4 lockfile lines: the importer entry only).
2. **THE RTL LINT'S OWN CLASS (caught by the standing gate)**: the
   first lint run flagged four `pl-1`/`pl-2` hits in the wave's test
   fixtures — the fixture ROW IDS (`pl-1`/`pl-2`) matching the
   physical-direction utility pattern. The fix: the fixture ids
   renamed (`plink-*`) — the fixture vocabulary, never the rule
   (the rule stands, the fixtures comply).

## THE BATTERY ALL GREEN (every log this envelope, same session)

- **THE WEB WAVE'S OWN SPECS: 5 files · 31 arms**
  (`web-wave-specs-w110.log`): the nav pins (the +4 rows' exact ids,
  routes, feature keys, permissions, order slots, labels,
  branchScoped, the 147 → 151 count) · the payment-links board (7: the
  register VERBATIM · the issue act's exact body · the deliver act's
  exact body · the refund act's exact body + the re-read · the cancel
  flip · the typed refusal · the AR parity) · the payment webhook
  console (6: the ledger VERBATIM · the payload viewer with the
  REJECTED error detail · the append-evidence law (the row actions
  carry the payload viewer ALONE) · the filtered refresh · the typed
  refusal · the AR parity) · the store channels board (6: the honest
  health state · the woocommerce consumer-pair connect act · the
  disconnect flip · the refresh act · the typed refusal · the AR
  parity) · the carriers board (7: the honest empty state · the
  register VERBATIM (the carrier's OWN rate) · the quote act's exact
  body · the label confirm · the track act + the milestones view ·
  the typed refusal · the AR parity).
- **THE UNIT BATTERY 8/8**: api 105 · 1,323 (zero delta) · web
  **77 · 428** (72 · 397 + the wave's 5 · 31 — the arithmetic EXACT)
  · mobile 27 · 393 · desktop 16 · 274 · ui 3 · 43 · contracts 2 · 56
  · domain-core 6 · 38 · sync-core 5 · 36 — **241 files · 2,591
  GREEN** (the W-109 standing 236 · 2,560). **THE ONE HONEST CATCH
  (the W-91 class, disclosed)**: the first forced parallel run hit a
  single 5000ms timeout on the fixed-assets depreciation property
  test (UNRELATED) — re-run 8/8 GREEN + the spec standalone 17/17 in
  1.52s + the full api suite standalone 105 · 1,323 GREEN
  (`unit-api-flake-reproven-w110.log`).
- **THE ROUTE-REGISTRY-AFFECTED FOLDERS re-run per the scope-label
  law + the wave's DB-side re-proofs**
  (`db-route-affected-w110.log`): readonly-sweep 6/6 (the read-only
  grace sweep over EVERY registered route — the new read included) ·
  identity-flows 21/21 · public-auth 7/7 + openapi-parity 4/4 ·
  cdc-streams 6/6 + reservation-protection 10/10 · the payments DB
  family 33/33 + the integrations DB family 43/43 (the module's own
  suites re-proven after the controller render views).
- **typecheck 8/8 forced** (0 cached, 1m13s — `typecheck-w110.log`) ·
  **lint 8/8 forced** + **depcruise clean — 2,624 modules · 19,917
  dependencies** (+13 modules: the 4 boards + 4 pages + 5 specs)
  (`lint-w110.log`) · **docs:validate 35/35** · **id-ledger 0 errors**
  (implemented G 74 · INV 41 · BR 108 unchanged — no canon identifier
  this wave) · **the drift 410 = 410** · **manifests 13/13** · **i18n
  8,629 = 8,629 BY BOTH COUNTS** + mobile 371 standing · **tokens
  50/50 + contrast AA** · **capabilities** · **shells PASS/PASS** ·
  **boundary + both negative proofs**.

## NOT production approval — تسليم لا قبول

NEXT: W-111 — the reports + the proof pack (the THREE report contracts
`billing.payment-links` · `integrations.store-imports` ·
`integrations.shipments` — the registry 143 → 146, ALL PIN SITES
TOGETHER + the RLS matrix A1–A10 over the SEVEN new tables + the
INV-041 attack pack + the G-73/G-74 golden proofs + the cross-phase
gate pack).
