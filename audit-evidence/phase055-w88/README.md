# PHASE-055 — W-88 THE WEBHOOK ENGINE — the wave's evidence envelope

**Delivered 2026-12-05** (T-08; the standing order honored — this step
pushed at its own completion, on the W-87 OpenAPI head `c17a261`).

§0a first: the remote verified — `main @ c17a261` = the W-87 head (local =
remote 0/0 beyond the wave's own WIP; the NINE tag anchors intact).

## THE DELIVERY (T-08 — D-12, acceptance #5's engine arms)

**THE OUTBOUND WEBHOOK ENGINE** (the naming collision disclosed: the
standing `webhook.controller.ts` is the PHASE-014 INBOUND billing
surface — untouched, a different plane):

- **THE 052 BUS CONSUMER** (`WebhookBusConsumer` — the eight
  `workflow.*` topics, the first feed): the 052 alert-adapter envelope
  law verbatim — the synchronous tenant guard (the ambient tenant must
  BE the emitter's own; a rogue emission skips silently), the in-flight
  set + the drain surface, the catch-and-continue (a failed fan-out
  NEVER blocks the emitting chain). **THE OWN-UoW DISCLOSURE — the
  wave's headline honest catch, caught by the spec itself**: an async
  bus consumer CANNOT structurally ride the emitting transaction — the
  emitter's commit resets the transaction-local tenant GUC while the
  consumer's statements are still in flight (the RLS floor's own
  refusal, proven at the spec's bus arm); the webhook delivery rows
  are PLATFORM queue rows, never ledger rows — the fan-out opens the
  VERIFIED tenant's OWN transaction (the CDC emitters at the write
  seams are the AWAITED path — THEY ride the business act's own
  transaction, the seam's own law).
- **THE CDC EMITTERS (D-13's write-seam half)** — the three-entity
  whitelist (the iPaaS recipe set's own three): `invoice.created` (the
  sales-invoice POSTED seam — the event-carried state export after the
  ZATCA stamp) · `payment.received` (the treasury receipt POSTED seam —
  the money-in event, the idempotent-replay guard: a replay never
  re-emits) · `partner.updated` (the partners create/update seams — the
  consumer reconciles by the entity id). Every emitter is the
  application-layer emitter at the module's own posting seam (never a
  DB trigger, the audited-adapter law), best-effort (`emitCdcEvent`'s
  own catch-and-continue — a webhook failure NEVER blocks the business
  act).
- **THE SIGNATURE (D-12's letter)**: HMAC-SHA256 over
  `timestamp + "." + rawBody` — the `X-ERP-Signature: sha256=<hex>` +
  `X-ERP-Timestamp` header pair; the raw signing secret (`whsec_` +
  256 bits, base64url) exists exactly ONCE (the creation/rotation
  response — the show-once law, INV-040's own class); at rest the
  AES-256-GCM sealed triple (ciphertext + iv + tag — the
  sealed-credential pattern, the `WEBHOOK_SECRET_KEY` env seal with the
  identity fallback).
- **THE DELIVERY WORKER** (the retry ladder): the exponential backoff
  base 30s × 2^attempt (30 · 60 · 120 · 240 · 480 · 960 · 1920 ·
  EXHAUSTED), the attempt cap EIGHT, the auto-disable at the cap (the
  delivery EXHAUSTED — FAILED is never stored, one ladder to keep
  honest — + the endpoint DISABLED with the typed reason + the
  last_failure stamp); the worker transport = **the pg-boss fast lane**
  (`api_platform.webhook.deliver` — the fan-out's own best-effort
  per-delivery enqueue, the delivery row the source of truth) + **THE
  STANDBY SWEEP** (`api_platform.webhook.sweep`, every minute — THE
  CANDIDATE TENTH STANDING ISOLATE, declared at the master plan §3
  W-88; idempotent + plain-callable, the einvoicing precedent). A
  parked delivery (a disabled endpoint's pending row) probes once per
  hour — never hammered, never auto-EXHAUSTED by an absence.
- **THE DELIVERIES LEDGER** (0157's own register, the wave's first
  writer): the per-endpoint monotonic `seq` assigned at the row's
  creation — **THE ENDPOINT-ROW LOCK IS THE CONCURRENCY FLOOR** (the
  `SELECT … FOR UPDATE` serializes every concurrent seq assignment;
  behind the lock the `max(seq) + 1` reads the committed predecessor —
  no gaps, no duplicates, the uq backstop holds the impossible race).
- **THE QUOTA (the per-endpoint storm guard)**: settings-plane product
  data (`api.webhook_quota`, the per-endpoint trailing-hour budget,
  default 1,000/hour), counted from the ledger rows, fail-closed on a
  malformed stored row (the W-85 law — the spec proves it both ways).
- **THE MANAGEMENT ROUTES** (`presentation/webhooks.controller.ts` —
  ROUTE_PERMISSIONS **1,391 → 1,400**, nine rows): the endpoints board
  (the listing — the sealed triple NEVER in the response, the
  state-only display law) · the creation + the sealed rotation (the
  show-once raw, exactly INV-040's class) · the update (the
  https-transport floor + the eligibility floor: only declared event
  types subscribe — the eight workflow topics + the three CDC events) ·
  the disable/enable ladder (the console's acts) · the delivery console
  (the per-endpoint history + the payload viewer on
  `api.deliveries.view`) · **THE MANUAL RESEND** (`api.webhooks.manage`
  — the SAME row re-fired: the attempts ladder resets, the seq never
  moves, the stream replay never duplicates the event; a disabled
  endpoint's resend refuses typed 409).

**MIGRATION 0162 — THE 2201B FIX (the wave's second honest catch,
disclosed)**: 0157's `ck_webhook_endpoints_url_shape` carried `{4,500}`
and the sealed-secret ciphertext arm carried `{16,1024}` — BOTH above
PostgreSQL's 255 regex-repetition cap (the documented house law, the
0140 travel-requests precedent's own comment). The DDL itself SUCCEEDS
(PG compiles a CHECK's regex lazily — at EVALUATION time), so the
chain-from-zero runs green while the constraint is a loaded refusal —
**the first webhook_endpoints INSERT (this wave's engine, the register's
first writer) surfaced it**: «invalid regular expression: invalid
repetition count(s)». The dated fix slot (never a 0157 edit — the
journal's append-only law): both constraints rebuilt in the 2201B
shape (the open `{n,}` repetition + char_length() carries the upper
bound). **THE CHAIN 161 → 162 · the catalog 405 unchanged (zero table
delta) · the drift 401 = 401 unchanged.**

## THE WAVE'S BATTERY (every log this envelope)

| Check | The result |
|---|---|
| THE FAMILY (`__db__/api_platform/`: lifecycle 6 + public-auth 7 + rate-limits 6 + openapi-parity 4 + **webhook-engine 11 — the new spec**) | **34/34 GREEN** |
| THE REGISTRY WALKERS (affected by the 1,400 rows): identity-flows 21 + readonly-sweep 6 | **27/27 GREEN** |
| THE CDC AFFECTED MODULES (the emitter seams + the bus's own module + the settings registry): partners 13 · treasury 135 · sales 80 · workflow 120 · configuration 73 | **421/421 GREEN (47 files)** |
| typecheck (api) | clean |
| lint (api) | clean |
| depcruise (the new cross-module seams) | **no violations (2,542 modules, 19,238 dependencies)** |
| THE API UNIT BATTERY | **99 · 1,250 GREEN** |
| docs:validate | **34/34** |
| permissions drift | **401 = 401** |
| id-ledger | **0 errors — implemented G 72 · INV 39 · BR 108** |
| ROUTE_PERMISSIONS | **1,391 → 1,400** + SESSION_ROUTES 31 unchanged · PUBLIC_ROUTES 16 unchanged |
| the chain (the 2201B fix slot) | **161 → 162 · the journal 162 · the catalog 405 unchanged** |

## THE CONSTANTS (the wave's close)

the chain **162** · the catalog **405** · the drift **401 = 401** ·
ROUTE_PERMISSIONS **1,400** + SESSION_ROUTES 31 · PUBLIC_ROUTES 16 ·
PUBLIC_ROUTE_TABLE **1,321 unchanged** (the new rows ride the excluded
api.* namespace — the eligibility filter holds, the parity test green)
· the api unit **1,250 standing**. NEXT: W-89 — the CDC change streams
(the per-endpoint monotonic seq + the cursor replay endpoint
`/api/public/v1/streams/:entity?cursor=N` + the no-gaps/no-duplicates
proof on the seeded fixture sequence — acceptance #8's arm). NOT
production approval — تسليم لا قبول.
