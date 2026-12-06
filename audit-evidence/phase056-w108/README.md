# PHASE-056 W-108 — THE CARRIERS — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs.

| Check | Result | Log |
|---|---|---|
| The 174-chain from zero — run 1 | **CHAIN_174_APPLIED — schema_version=174 · journal=174 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-1.log` |
| The 174-chain from zero — run 2 (السلسلة من الصفر مرتين) | **CHAIN_174_APPLIED — schema_version=174 · journal=174 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-2.log` |
| check:rls standalone | **OK — 412 catalog tables** (zero new tables — the 0174 vocabulary re-expression only) | `check-rls.log` |
| The TEN standing isolates standalone (the pre-isolation mandate, honored FIRST) | **10/10 GREEN** (soak · fcm · email · the cmms sweep · the quality calibration sweep · the trade expiry sweep · the workflow escalation sweep · the treasury guarantees sweep · the tax obligation-reminder sweep · the webhook delivery retry sweep) | `db-isolate-*.log` |
| The integrations family (4 specs) | **38/38 GREEN** (the connections 13 + the staging 12 + the write-back/push 5 + this wave's carriers 8: the tariff floor (the quote VERBATIM on the CS- register) + the A7 no-oracle + the unscripted-quote refusal (a fixture is required — never a fabricated tariff) + the label creation (LABEL_CREATED + the tracking + the artifact) + the lifecycle refusals + the milestone tracking (the append-only ledger — a re-poll never duplicates) + the status transitions (IN_TRANSIT · DELIVERED ⇔ delivered_at) + the 041-channel notifications (the outbox evidence: source_type CARRIER_SHIPMENT ×2) + the re-poll inertness + the invoice shipment panel (the "where is my order" answer)) | `db-integrations-family.log` |
| The migration-affected folders (the 0174 outbox source-type extension) | **the communication outbox 8/8 · the digest-nudges 4/4 GREEN** | `db-communication-outbox.log` · `db-communication-digest.log` |
| The route-registry-affected folders (+4 routes) | **identity-flows 21 · readonly-sweep 6 · public-auth 7 · openapi-parity 4 · cdc-streams 6 · reservation-protection 10 GREEN** | `db-*.log` |
| The api unit battery | **105 files · 1,323/1,323 GREEN** (the migration manifest's pinned tail updated to 0174 — the in-flight addition law's own record) | `unit-api.log` |
| typecheck (forced, 0 cached) | **8/8 clean** | `typecheck.log` |
| lint (forced, 0 cached) | **8/8 clean** | `lint.log` |
| depcruise | **clean — 2,607 modules · 19,763 dependencies** (+6 — the carrier rail) | `depcruise.log` |
| permissions drift | **410 = 410** (no keys this wave — the routes bind the seeded integrations.carriers.manage) | `permissions-drift.log` |
| docs:validate | **35/35** | `docs-validate.log` |
| id-ledger + self-test | **0 errors — implemented G 74 · INV 41 · BR 108** (unchanged — no canon identifier this wave) | `id-ledger.log` |
| i18n AR/EN parity | **8,436 = 8,436, no empty values** (the builtin template pair is a CODE-side catalog — the web plane's UI keys land at W-110) | `i18n-parity.log` |
| manifests | **13/13 valid** | `manifests.log` |

## THE WAVE'S DELIVERY (T-13 — D-12's carriers rail, S-13 CLOSED)

- **Migration 0174** (`0174_carrier_shipment_source.sql` — the in-flight
  addition law's own dated slot, the 0170 precedent verbatim): the outbound
  source-type vocabulary gains `'CARRIER_SHIPMENT'` — the milestone
  notifications' delivery-evidence seam (every carrier-milestone
  notification through the 041 channels carries (source_type, source_id) =
  ('CARRIER_SHIPMENT', the shipment's id); the notified_at stamp and the
  outbox ledger row join one-to-one); the CHECK re-expressed ADDITIVELY
  (the 0162/0170 class); zero new tables — the chain 173 → 174.
- **The carrier adapters** (`adapters/carrier-adapters.ts` — the
  PHASE-023 reserved ShippingPort EXTENDED to the full carrier surface
  (quote · createLabel · trackShipment), implemented never redesigned):
  DHL's documented REST surface (the probe-verified base
  `https://api.dhl.com` — `POST /rates` · `POST /shipments` ·
  `GET /track/shipments`; the documented mock sandbox the test base; the
  env-gated adapter — an unset API key does NOT register it) · Aramex +
  SMSA's HONEST LIMITS (the typed wire-not-validated refusals — the SOAP
  base responds but the exact WSDL paths are not statically verifiable
  (probed); the developer portals return no static surface — NEVER a
  fabricated SOAP envelope, NEVER a fabricated tariff; the documented
  fixture harness carries the e2e proof) · the FakeCarrier harness (the
  scripted quotes ARE documented fixtures; an unscripted quote REFUSES
  typed — the tariff floor).
- **The carriers store** (`infrastructure/carrier-shipments.store.ts` —
  the 0167 registers' ONLY writer): the CS- shipment register (the quote
  preserved VERBATIM + the extracted amount/currency/service; the
  LABEL_CREATED transition with the tracking number + the label artifact;
  the status ladder's own transitions) + the APPEND-ONLY milestone ledger
  (the insert + the notified_at stamp; NO DELETE, NO UPDATE — the 055
  delivery-ledger class).
- **The carriers service** (`application/carrier-shipments.ts`): QUOTE (the
  invoice's rate quote through the adapter → the CS- register row — the
  tariff floor: the carrier's response or a documented fixture, never a
  fabricated tariff) · CREATE LABEL (the label through the adapter →
  LABEL_CREATED) · TRACK (the milestones polled → the append-only ledger
  (the milestone + the epoch-ms occurred-at as the dedup axis — a re-poll
  never duplicates) + the status ladder's transitions (IN_TRANSIT at the
  movement milestone · DELIVERED ⇔ delivered_at · FAILED) + THE MILESTONE
  NOTIFICATIONS through the 041 channels (the outbox row IS the delivery
  evidence — migration 0174's seam; the recipient-missing typed refusal —
  never a fabricated send; the fail-closed render)) · THE INVOICE SHIPMENT
  PANEL (the shipments + the milestone history — the "where is my order"
  answer) — **S-13 CLOSED**.
- **The builtin template pair** (`template-catalog.ts`): the
  `shipments.milestone` pair ×6 (EMAIL/WHATSAPP/SMS × ar/en — the W-100
  payments.link pattern verbatim; the customer name + the invoice number +
  the tracking number + the milestone description).
- **The session-plane routes** (`presentation/carrier-shipments.controller.ts`
  + `route-permissions.ts`): POST `/api/v1/integrations/carriers/quotes` ·
  POST `.../shipments/:id/create-label` · POST `.../shipments/:id/track` ·
  GET `.../shipments?invoiceId=` — permission `integrations.carriers.manage`
  (the 0169 seeded key, owner-only) + the `integrations.carriers` feature
  gate (the 0169 seeded flag); ROUTE_PERMISSIONS 1,420 → 1,424 (+4).

## THE HONEST CATCHES (four, caught by this wave's own runs and fixed in the same increment)

1. **The invoice probe's JOIN shape** (the spec's first run): the probe
   used `i.deleted_at` (the sales_invoices register carries no such
   column — the payments probe's own LEFT JOIN + COALESCE shape adopted
   verbatim).
2. **The milestone-description column** (the same run): the 0167 events
   register's column is `milestone_description` (not `description`) —
   the store's insert + list fixed to the column's own name.
3. **The milestone dedup key** (the append-only arm's first run): the
   PG-rendered occurred-at never equals the carrier's wire timestamp —
   the dedup key normalizes to epoch ms (a re-poll never duplicates).
4. **The soak's queue-depth budget** (the battery's first run,
   environmental): the soak's queue depth sampled max 6 (> the ≤5 budget)
   WHILE concurrent CPU-heavy commands ran on the same box — the re-run
   STANDALONE passed cleanly (max 2 — the budget holds; the contention was
   this session's own concurrent work, disclosed here per the honesty
   law); the unit battery's one failure (the migration manifest's pinned
   tail expecting 0173) was the in-flight addition law's own record
   (updated to 0174, the standing pattern).

NOT production approval — تسليم لا قبول.
