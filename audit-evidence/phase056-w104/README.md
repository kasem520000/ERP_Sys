# PHASE-056 W-104 — THE COMMERCE CONNECTIONS — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs.

| Check | Result | Log |
|---|---|---|
| The 173-chain from zero — run 1 | **CHAIN_173_APPLIED — schema_version=173 · journal=173 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-1.log` |
| The 173-chain from zero — run 2 (السلسلة من الصفر مرتين) | **CHAIN_173_APPLIED — schema_version=173 · journal=173 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-2.log` |
| check:rls standalone | **OK — 412 catalog tables** (zero new tables — the 0166 connections register shipped at W-97; this wave is the register's FIRST writer) | `check-rls.log` |
| The TEN standing isolates standalone (the pre-isolation mandate, honored FIRST) | **10/10 GREEN** (soak · fcm · email · the cmms sweep · the quality calibration sweep · the trade expiry sweep · the workflow escalation sweep · the treasury guarantees sweep · the tax obligation-reminder sweep · the webhook delivery retry sweep) | `db-isolate-*.log` |
| The integrations family (this wave's own DB spec) | **13/13 GREEN** (the sealed-token store: connect + the at-rest raw-token absence + the woocommerce keys' arrival + the https floor + the A7 no-oracle; the sealed rotation: the ONE-write refresh + the unsealed-old-refresh-token carry + the shopify/woocommerce refresh refusals; the health floor: the ok outcome verbatim + the auth-failure TOKEN_EXPIRED flip + the non-auth no-flip + the refresh recovery; the deliberate disconnect + the lifecycle's typed refusals; the cross-tenant RLS isolation arm) | `db-integrations-family.log` |
| The route-registry-affected folders (the scope-label law — +6 routes) | **identity-flows 21/21 · readonly-sweep 6/6 · public-auth 7/7 · openapi-parity 4/4 · cdc-streams 6/6 · reservation-protection 10/10 GREEN** | `db-identity-flows.log` · `db-readonly-sweep.log` · `db-public-auth.log` · `db-openapi-parity.log` · `db-cdc-streams.log` · `db-reservation-protection.log` |
| The api unit battery | **104 files · 1,312/1,312 GREEN** (+1 file · +17 tests: the sealed-envelope round-trip/tamper/fresh-iv arms + the OAuth grant parsers' documented shapes + the four platforms' order mappers) | `unit-api.log` |
| typecheck (forced, 0 cached) | **8/8 clean** | `typecheck.log` |
| lint (forced, 0 cached) | **8/8 clean** | `lint.log` |
| depcruise | **clean — 2,592 modules · 19,632 dependencies** (+10 modules — the integrations module boundary) | `depcruise.log` |
| permissions drift | **410 = 410** (no keys this wave — the 0169 eight stand; the routes bind the seeded integrations.channels.manage) | `permissions-drift.log` |
| docs:validate | **35/35** | `docs-validate.log` |
| id-ledger + self-test | **0 errors — implemented G 74 · INV 41 · BR 108** (unchanged — no canon identifier this wave) | `id-ledger.log` |
| i18n AR/EN parity | **8,436 = 8,436, no empty values** (no delta — the web plane is W-110) | `i18n-parity.log` |
| manifests | **13/13 valid** | `manifests.log` |

## THE PLATFORM DOCUMENTED-EVIDENCE PROBES (the D-06 discipline)

`platforms-documented-evidence.md` — this session's own probes: Salla's OAuth
token endpoint + the admin/v2 orders surface PROBE-VERIFIED (the RFC 6749 error
vocabulary + the 401 API-key demand); Zid's docs shell honest limit (the
HyperPay/PayTabs precedent class — the env-configured bases, the push arms
return `{accepted: 0}` until the checklist validates the wire); Shopify's
documented OAuth exchange + the Admin REST order resource (the docs page
fetched whole); WooCommerce's REST API docs fetched whole (the Basic
consumer_key:consumer_secret auth letter + the order/product schemas verbatim).

## THE WAVE'S DELIVERY (T-09 — D-10's commerce connections rail)

- **The integrations module** (`modules/integrations/` — the module boundary,
  +10 modules): the four platform adapters behind the PHASE-023
  commerce-port contract (`adapters/commerce-adapters.ts` — Salla/Zid/
  Shopify/WooCommerce, each speaking pullOrders/pushPrice/pushStock + the
  OAuth surfaces + the health probe) + the sealed-token envelope
  (`domain/commerce-oauth.ts` — the 055 webhook-secret pattern verbatim:
  AES-256-GCM ciphertext+iv+tag triples, INTEGRATION_SECRET_KEY falling back
  to IDENTITY_SECRET_KEY, dev-derived key, production fail-closed) + the
  normalized OAuth grant parsers (RFC 6749 for Salla/Zid; Shopify's documented
  `{access_token, scope}` offline shape; WooCommerce's admin-created keys
  arrive at connect — no exchange exists, the documented key shape) + the
  typed refusal family (`domain/commerce-connection-errors.ts`).
- **The sealed-token store** (`infrastructure/commerce-connections.store.ts`
  — the 0166 register's ONLY writer): the sealed triples only (a raw platform
  token NEVER passes through any write path — the at-rest law proven by the
  spec's raw-token absence arm); the sealed rotation in ONE write
  (token_rotated_at — the 055 sealed-rotation law); the health floor
  (`recordCallOutcome` — the REAL last-call outcome verbatim, the
  TOKEN_EXPIRED transition riding the same write on auth failures); the
  deliberate disconnect with its stamps (a state, never a removal).
- **The connections service** (`application/commerce-connections.ts`): the
  connect ladder (the platform ladder → the https floor → the exchange → the
  sealed insert with the CC-YYYY-NNNNNN official number through the numbering
  engine — fail-closed: a refused exchange creates NOTHING) + the refresh
  (Salla/Zid only — the honest per-platform readings refuse typed on
  Shopify's offline tokens + WooCommerce's admin keys, re-connect is the
  path, never a fabricated refresh) + the health probe (the REAL last-call
  outcome) + the disconnect + the audit rows at every act.
- **The session-plane routes** (`presentation/commerce-connections.controller.ts`
  + `route-permissions.ts`): POST/GET `/api/v1/integrations/channels` · GET
  `/:id` · POST `/:id/refresh` · POST `/:id/health-check` · POST
  `/:id/disconnect` — ROUTE_PERMISSIONS 1,408 → 1,414 (+6); permission
  `integrations.channels.manage` (the 0169 seeded key, owner-only per the
  0158 integration-admin class) + the `integrations.commerce` feature gate
  (the 0169 seeded flag, business+enterprise); the integrations.* namespace
  rides the public mirror (PUBLIC_ROUTE_TABLE auto-derived — the openapi-parity
  4/4 arm covers the derivation).
- **The env configuration** (`config/env.ts` + `.env.example`): the
  INTEGRATION_SECRET_KEY envelope key + the per-platform credentials/bases
  (an adapter whose credentials are unset is NOT registered — the typed
  connect refusal discloses the env gap, never a half-configured live
  adapter).
- **The documented-shape harness fake** (`FakeCommerceAdapter` — the
  fake-eta pattern): the scripted exchange/refresh/health outcomes + the
  scripted pull batches; TEST-ONLY (never registered in the production DI —
  W-99's law).

## THE HONEST CATCHES (three, caught by this wave's own runs and fixed in the same increment)

1. **The text[] binding shape** (the spec's first DB run — PG 42804 class):
   the granted_scopes array bound as a single flattened parameter; re-expressed
   as the escaped ARRAY[...]::text[] literal (the webhook store's own pattern)
   in the same increment.
2. **The Playwright chromium loss** (the unit battery's first forced run —
   the W-101 environmental-recovery class, disclosed): the sandbox recycling
   had taken the chromium headless shell; reinstalled (`npx playwright install
   chromium`), the battery re-ran green on its own evidence.
3. **The check-rls standalone invocation** (the battery's step 5): the bare
   `pnpm check:rls` needs MIGRATE_DATABASE_URL (the checker's own documented
   contract); re-run through the scratch-PG harness (the chain-from-zero
   script's own shape) — OK — 412 catalog tables, SCRATCH_STOPPED exit=0.

NOT production approval — تسليم لا قبول.
