# PHASE-056 W-97 — THE FOUNDATION — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs.

| Check | Result | Log |
|---|---|---|
| The 169-chain from zero — run 1 | **CHAIN_169_APPLIED — schema_version=169 · journal=169 · check-rls OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-1.log` |
| The 169-chain from zero — run 2 (السلسلة من الصفر مرتين) | **CHAIN_169_APPLIED — schema_version=169 · journal=169 · check-rls OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-2.log` |
| The A-suite chunk-smoke (identity-isolation + platform-isolation + migrations) | **3 files · 2,347/2,347 GREEN** (+42 = the SEVEN new tables' generated arms — 2,305 standing + 42; the identity-isolation triple updated IN THE SAME increment, the 055 W-95 catch's own lesson) | `isolation-a-suite.log` |
| identity-flows standalone | **21/21 GREEN** (the permissions count asserted 410 — the +8 keys both sides) | `identity-flows.log` |
| The api unit battery | **99 files · 1,250/1,250 GREEN** (standing; the migrations.spec last-tag 0169 + the drift spec's SEED_PATHS + the feature-catalog registration all green) | `unit-api.log` |
| typecheck (forced, 0 cached) | **8/8 clean** | `typecheck.log` |
| lint (forced, 0 cached) | **8/8 clean** | `lint.log` |
| permissions drift | **410 = 410** (matrix = seed, both sides together — the +8 `billing.*`/`integrations.*` keys, zero-drift from the first increment) | `permissions-drift.log` |
| docs:validate | **35/35** | `docs-validate.log` |
| id-ledger | **0 errors — implemented G 72 · INV 40 · BR 108** (no reservation consumption this wave; G-73…G-74 · INV-041 land with their writers) | `id-ledger.log` |
| i18n AR/EN parity | **8,436 = 8,436, no empty values** (no delta this wave — the web plane is W-110) | `i18n-parity.log` |
| depcruise | **clean — 2,559 modules · 19,397 dependencies** | `depcruise.log` |

## THE WAVE'S DELIVERY (the FIVE honest slots 0165–0169 per D-01)

- **0165_payment_links**: `payment_links` (the hosted-checkout rail — the link
  token GLOBALLY-unique 64-hex; the lifecycle shape floors; the provider axis
  on the adapter set) + `payment_provider_events` (**INV-041's dedup axis —
  (provider_id, provider_event_id) UNIQUE before processing**; the processing
  ladder with receipt_id ⇒ PROCESSED — G-73's tie substrate).
- **0166_commerce_channels**: `commerce_channel_connections` (the sealed-token
  OAuth store — the 055 envelope pattern) + `store_order_staging` (the natural
  key unique per connection; the match ladder with the D-11 never-auto-post
  floors; the SERVER-DECISION conflict policy).
- **0167_carriers**: `carrier_shipments` (the rate quote preserved verbatim —
  never a fabricated tariff) + `carrier_shipment_events` (append-only, the
  notified_at stamp — S-13's substrate).
- **0168_bank_feeds**: `bank_feed_imports` (the file_hash dedup — the standing
  bank_statements law; the lines land in the EXISTING reconciliation).
- **0169_integration_grants**: the data-only grants block — the EIGHT keys
  (drift 402 → 410; owner all eight + the accountant the four finance keys
  per the 0142 finance-plane precedent) + the SIX flags (business+enterprise;
  the template-composable letter recorded, NO manifest enablement).
- **Every mirror in the same increment**: journal +5 (idx 164–168) ·
  migrations.ts +5 · the spec's last-tag 0169 · the Drizzle mirror +7 tables ·
  ENTITY_CATALOG 405 → 412 (the header record + the new section) · the A-suite
  registry +7 (tables.registry.ts) · **the identity-isolation triple updated
  IN THE SAME INCREMENT** (the 055 W-95 catch's own lesson — seedFixtures +
  OWN_ROW + MISMATCHED_INSERT, the 5600000N block) · the closed-catalog
  registration at feature-catalog.ts (+6 flags) · the matrix §3.32 · the drift
  CLI's SEED_PATHS both faces (0169) · the identity-flows count 402 → 410 ·
  ROUTE_PERMISSIONS 1,402 unchanged (keys-seed-first).

## THE TWO HONEST CATCHES (both caught by this wave's own runs, both fixed in the same increment)

1. **The 2201B class (the 055 0162 precedent's exact shape)**: the sealed-token
   shape floors in 0166 were first written `{8,512}`/`{8,64}` — above PG's 255
   repetition cap (`invalid repetition count(s)` at the chunk-smoke's first
   run); re-expressed as the open `{n,}` + the char_length() bounds, the
   standing law. Disclosed in the migration header.
2. **The hyphen segment (the generic-csv convention)**: the 0168 source/format
   CHECKs were first written without the hyphen segment; the existing
   format-adapters' id shape (`generic-csv` — the treasury parser surfaces'
   own convention) admitted in the same increment (the drift CLI's key-shape
   convention). Disclosed in the migration header.

Both catches' failed first runs are superseded by the corrected runs recorded
above (the same-session re-run standing, ALL logs kept — the two-headed
protocol's disclosure law).
