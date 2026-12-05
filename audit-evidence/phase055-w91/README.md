# PHASE-055 — W-91 THE WEB PLANE — the wave's evidence envelope

**Delivered 2026-12-05** (T-11; the standing order honored — this step
pushed at its own completion, on the W-90 BI-feeds head `e880b15`).

§0a first: the remote verified — `main @ e880b15` = the W-90 head (local =
remote `0 0`; the working tree clean; the NINE tag anchors intact —
the fetch re-brought `phase/052`…`phase/054` to the local refs, all nine
walked). The pnpm shim re-provisioned per the standing law (corepack
resolves 9.15.9 inside the project, matching `packageManager`).

## THE DELIVERY (T-11 — D-15, acceptance #6's arms)

- **THE TWO SCREENS** (the 054 board conventions — the DATA-SLOT law:
  the register rows render VERBATIM, zero client-side recomputation):
  - `/settings/api-keys` (`app/[locale]/settings/api-keys/page.tsx` +
    `components/api-keys-board.tsx`): the register listing (keyNo · the
    bilingual name · the display prefix · the tier · the scopes count ·
    the status ladder · expires/lastUsed/created) + **THE ISSUE DIALOG**
    (the name/nameAr/description/descriptionAr · the tier select · the
    optional ISO expiry · **THE SCOPE PICKER** — D-07's privilege floor:
    the checkbox list offers exactly the issuing principal's OWN
    permission set, the session's resolved permissions, sorted; the hint
    names the law) + **THE SHOW-ONCE REVEAL** (INV-040: the raw key
    exists exactly once on the issue/rotation response — the warning
    panel with copy + dismiss; dismissed, gone forever) + **THE ROTATION
    PAIR** (the confirm names D-06's successor-pair law — the successor
    inherits name/scopes/expiry, the pair linked in ONE transaction) +
    **THE REVOCATION** (immediate, the danger confirm) + **THE ALLOWLIST
    EDITOR** (one exact IP literal per line; the empty list = allow-all;
    the hint names D-10's exact-match law, no CIDR) + **THE USAGE
    PANEL** (the W-85 counters' DATA-SLOT read: the tier's effective
    pair + the ledger windows VERBATIM — never a recomputed sum).
  - `/settings/webhooks` (`app/[locale]/settings/webhooks/page.tsx` +
    `components/webhooks-console.tsx`): **THE ENDPOINTS BOARD** (the
    register listing VERBATIM: endpointNo · the url (mono, LTR) · the
    event-type badges (the contract identifiers, never translated) · the
    status ladder · lastSuccess/lastFailure/created) + **THE CREATE
    DIALOG** (the https-only url + the description pair + **THE EVENT
    PICKER** — D-12's eligibility floor: the eleven declared types only,
    the eight `workflow.*` topics + the three CDC events, grouped; the
    hint names the floor) + **THE SHOW-ONCE SECRET REVEAL** (INV-040's
    own class: the `whsec_` raw secret exists exactly once on the
    creation/rotation response; the sealed triple NEVER leaves the
    server — the state-only display law) + **THE EDIT DIALOG** + **THE
    ENABLE/DISABLE LADDER** (the accounting-recurring precedent: two
    static actions, the server's own ladder the authority) + **THE
    SEALED SECRET ROTATION** + **THE DELIVERY CONSOLE** (UX-09: the
    per-endpoint history — the last 100 ledger rows VERBATIM: the seq ·
    the event type · the status ladder · the attempts · the HTTP status
    · deliveredAt/nextRetryAt; **THE PAYLOAD VIEWER** — one delivery's
    own row: the payload JSON + the response digest + the entity
    identity; **THE MANUAL RESEND** — the console's own act under
    `api.webhooks.manage`: the SAME row re-fired, the attempts ladder
    resets, the seq NEVER moves; the typed `WEBHOOK_ENDPOINT_DISABLED`
    refusal named in the wording).
- **THE NAV REGISTRY + THE ⌘K PALETTE + THE FALLBACK_CRUMBS** (the
  sidebar stays registry-driven): `NAV_ITEMS` +2 — `settings.api_keys`
  (order 128, `platform.api.keys` / `api.keys.manage`, the `lock` icon)
  · `settings.webhooks` (order 129, `platform.api.webhooks` /
  `api.webhooks.manage`, the `send` icon) — both after
  `settings.workflows` (127) per the plan's own letter; the ⌘K command
  menu rides the resolved navigation (no second wiring); the
  FALLBACK_CRUMBS +2 rows (the support-sessions rule — nav-fetch
  failure only).
- **THE I18N DISCIPLINE**: +140 keys (the interface + ar + en — all
  three sections counted 140/140/140) — the declared delta 8,296 + 140
  = **8,436 by BOTH COUNTS** (ar=8,436 keys, en=8,436 keys, no empty
  values); the event-type identifiers render as the contract surface
  they are (mono, dir=ltr, locale-neutral — never translated); the
  RTL verification rides the standing discipline (the AR board test
  arm + the tokens/contrast gates).
- **THE TYPED REFUSAL LOCALIZER** (`lib/messages.ts`):
  `localizedApiPlatformError` (the A7-parity not-founds render the one
  shared `errorsNotFound` wording, no existence disclosure; the
  privilege floor · the scope-unknown · the rotation-pair · the url ·
  the event-type floors · the disabled endpoint all named) +
  `localizedApiKeyStatus` / `localizedWebhookStatus` /
  `localizedDeliveryStatus` (EXHAUSTED — never FAILED: W-88's own
  naming law).
- **THE VIEW TYPES** (`lib/api-types.ts`): `ApiKeyRegisterRow` (the
  hash column stripped at the controller — the prefix alone is the
  display credential) · `ApiKeyShowOnceResult` · `ApiKeyUsageView` ·
  `ApiKeyAllowlistView` · `WebhookEndpointView` (the sealed triple
  never in the shape) · `WebhookSecretShowOnceResult` ·
  `WebhookDeliveryRow` · `WebhookResendResult`.

## THE HONEST DISCLOSURES

1. **The two-headed protocol exercised on the forced unit battery**
   (`unit-parallel-forced-w91.log`): ONE 5000ms timeout on
   `depreciation-math.spec.ts` (the fixed-assets property test —
   UNRELATED to this wave's surfaces) under the 8-workspace turbo
   parallel load. Both heads re-proven per the standing law: the spec
   standalone 17/17 in 2.62s + the FULL api suite standalone
   **99 · 1,250 GREEN** (`unit-api-w91.log`); the first head (the
   pre-envelope `pnpm test`) was 8/8 GREEN. Verdict: load-shaped flake,
   both logs kept.
2. **The row-actions labels ride the house precedents**: the
   enable/disable ladder ships TWO static actions (the
   accounting-recurring precedent — the server's own ladder is the
   authority); the rotate/revoke dialogs open regardless of the row's
   state and the server's typed refusal surfaces on confirm (never a
   client-side state rule the server does not carry).
3. **The typecheck cache-hit class caught and replaced** (the standing
   §0a law): the first envelope capture hit the FULL-TURBO cache (8/8
   cached) — replaced with `--force` re-runs, 0 cached, both logs
   superseded (only the forced runs kept in this envelope).

## THE WIRING (the constants)

- `ROUTE_PERMISSIONS 1,402` UNCHANGED (a web-plane wave — no new routes;
  the screens ride the W-83…W-88 session-plane routes:
  `platform/api-keys` ×8 + `platform/webhooks` ×9) · `SESSION_ROUTES
  31` · `PUBLIC_ROUTES 16` · `PUBLIC_ROUTE_TABLE 1,323` unchanged (the
  openapi parity untouched — no public-surface delta) · `NAV_ITEMS`
  145 → **147** (+2) · the drift **402 = 402** unchanged (no new keys) ·
  the chain 163 unchanged (zero migrations) · the catalog 405 unchanged.

## THE BATTERY (every log in this envelope, this session's own runs)

- §0a: the remote verified (`e880b15` = `origin/main`, `0 0`, tree
  clean; the NINE anchors walked).
- **typecheck 8/8 clean — the FORCED re-run, 0 cached**
  (`typecheck-w91.log`).
- **lint 8/8 clean — the forced re-run, 0 cached** (`lint-w91.log`).
- **unit 8/8 — 230 files · 2,487 tests** (`unit-w91.log` +
  `unit-api-w91.log` + `unit-parallel-forced-w91.log`): api **99 ·
  1,250** · web **72 · 397** (69 · 382 standing + the wave's 3 files ·
  15 arms) · mobile 27 · 393 · desktop 16 · 274 · ui 3 · 43 ·
  contracts 2 · 56 · domain-core 6 · 38 · sync-core 5 · 36 — the
  arithmetic **2,472 standing + 15 new = 2,487 EXACT**.
- **i18n AR/EN parity 8,436 = 8,436, no empty values** (the declared
  delta +140; `i18n-parity-w91.log`) + mobile **371 = 371** standing
  (`mobile-i18n-w91.log`).
- **depcruise clean — 2,554 modules · 19,349 dependencies**
  (`depcruise-w91.log`; +7 modules / +274 deps from W-90's 2,547).
- **docs:validate 34/34** (`docs-validate-w91.log`).
- **id-ledger 0 errors** (implemented G 72 · INV 39 · BR 108 — no flip
  this wave; the INV-040 flip is the closure W-96's own act) + the
  self-test all-probes OK.
- **drift 402 = 402** (`permissions-drift-w91.log`) · capabilities
  agree (`capabilities-w91.log`).
- **tokens 50/50 + the §16 contrast AA floor** (`tokens-w91.log`) ·
  **manifests 13/13** (`manifests-w91.log`) · **shells PASS/PASS**
  (`shells-w91.log`) · **boundary PASS + the negative proofs**
  (i18n + the four UI rules — `boundary-w91.log`).
- **registry counts** (`registry-counts-w91.log`): ROUTE_PERMISSIONS
  1,402 · SESSION_ROUTES 31 · PUBLIC_ROUTES 16 · NAV_ITEMS 147 (the two
  new rows pinned verbatim).
- The web wave's own specs isolated: **3 files · 15 arms GREEN**
  (`web-wave-specs-w91.log`).

A WEB-PLANE WAVE: zero migration delta (the chain 163 stands), zero
DB-suite delta (no DB folders affected — the scope-label law), zero
public-surface delta (the openapi parity untouched).

NEXT: W-92 — the iPaaS + CRM recipes (D-17: the three recipe docs with
the tested example flows against the fake delivery harness + the CRM
recipe pattern doc). NOT production approval — تسليم لا قبول.
