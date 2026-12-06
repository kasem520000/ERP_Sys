# PHASE-056 W-106 — THE PUSH JOBS + THE FULFILLMENT WRITE-BACK — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs.

| Check | Result | Log |
|---|---|---|
| The 173-chain from zero — run 1 | **CHAIN_173_APPLIED — schema_version=173 · journal=173 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-1.log` |
| The 173-chain from zero — run 2 (السلسلة من الصفر مرتين) | **CHAIN_173_APPLIED — schema_version=173 · journal=173 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-2.log` |
| check:rls standalone | **OK — 412 catalog tables** (zero new tables — the registers stand; this wave is the ports' runtime) | `check-rls.log` |
| The TEN standing isolates standalone (the pre-isolation mandate, honored FIRST) | **10/10 GREEN** (soak · fcm · email · the cmms sweep · the quality calibration sweep · the trade expiry sweep · the workflow escalation sweep · the treasury guarantees sweep · the tax obligation-reminder sweep · the webhook delivery retry sweep) | `db-isolate-*.log` |
| The integrations family (the whole family — 3 specs) | **30/30 GREEN** (the W-104 connections 13 + the W-105 staging 12 + this wave's round-trip 5: the DRAFT-invoice refusal + the human posting path (submit → approve → post, the SoD actors split — BR-034) + the REAL outcome on the health floor + the refused write-back verbatim + the push job's honest counts + the refused push verbatim (the rate-limit respect)) | `db-integrations-family.log` |
| The route-registry-affected folders (the scope-label law — +1 route) | **identity-flows · readonly-sweep · public-auth · openapi-parity · cdc-streams · reservation-protection GREEN** | `db-*.log` |
| The api unit battery | **105 files · 1,323/1,323 GREEN** (no unit delta — the wave's arms are DB-side) | `unit-api.log` |
| typecheck (forced, 0 cached) | **8/8 clean** | `typecheck.log` |
| lint (forced, 0 cached) | **8/8 clean** | `lint.log` |
| depcruise | **clean — 2,601 modules · 19,713 dependencies** (+3 — the write-back service + the push job + the harness counters) | `depcruise.log` |
| permissions drift | **410 = 410** (no keys this wave — the write-back route binds the seeded integrations.staging.manage) | `permissions-drift.log` |
| docs:validate | **35/35** | `docs-validate.log` |
| id-ledger + self-test | **0 errors — implemented G 74 · INV 41 · BR 108** (unchanged — no canon identifier this wave) | `id-ledger.log` |
| i18n AR/EN parity | **8,436 = 8,436, no empty values** (no delta — the web plane is W-110) | `i18n-parity.log` |
| manifests | **13/13 valid** | `manifests.log` |

## THE WAVE'S DELIVERY (T-11 — the push jobs + the fulfillment write-back)

- **THE ADAPTER WRITE-BACK ARMS** (`adapters/commerce-adapters.ts` — the
  adapter interface's own arm): Shopify's documented two-step (the fetched
  fulfillment resource page: resolve the order's OPEN fulfillment orders via
  `GET /orders/{id}/fulfillment_orders.json`, then
  `POST /admin/api/{version}/fulfillments.json` with
  `line_items_by_fulfillment_order` + `tracking_info` + `notify_customer`)
  · WooCommerce's documented order update (`PUT /wp-json/wc/v3/orders/{id}`
  with status `"completed"` + the tracking meta — the fetched docs' own
  model) · Salla/Zid's HONEST LIMITS (the docs portals are JS-rendered
  shells — `accepted=false` with the reason, NEVER a fabricated success,
  the W-104 Zid push-arm precedent verbatim).
- **THE FULFILLMENT WRITE-BACK SERVICE**
  (`application/fulfillment-writeback.ts`): the floors — the staged row
  must be DRAFTED (a mapped draft exists) + the linked invoice must be
  POSTED (the human already posted it — the fulfillment is REAL, never a
  fabricated shipment; a DRAFT invoice refuses typed) + the connection must
  be live; the write-back rides the platform's own documented fulfillment
  surface; the REAL outcome lands on the connection's health floor (a
  refused write-back is a failed call, recorded verbatim) + the audit row.
- **THE PRODUCT/STOCK PUSH JOB** (`infrastructure/commerce-push.job.ts` —
  the dunning-sweep shape verbatim): per ACTIVE tenant with the
  `integrations.commerce` feature ENTITLED, per CONNECTED connection — a
  BOUNDED batch (the SWEEP_BOUND 200 law) of the sellable STOCK items'
  base prices + on-hand stock (`item_stock`'s own sum) pushed through the
  connection's channel port (the W-104 port arms); THE RATE-LIMIT RESPECT:
  a refused push is CAUGHT, never retried in-run — the schedule IS the
  backoff ladder; the health floor records EVERY outcome (the adapter
  gap, the port error, and the push results alike — never a skip); the
  cron `15 3 * * *` (after the dunning 02:45 + warranty 02:50 sweeps);
  the degraded-boot registration (the sales module's own discipline).
- **THE SESSION-PLANE ROUTE** (`presentation/store-order-staging.controller.ts`
  + `route-permissions.ts`): POST
  `/api/v1/integrations/staging/:id/fulfillment-writeback` — permission
  `integrations.staging.manage` (the 0169 seeded key) + the
  `integrations.commerce` feature gate; ROUTE_PERMISSIONS 1,419 → 1,420
  (+1).
- **THE FAKE'S OWN COUNTERS** (the documented-shape harness): the push
  counters (pricePushCount/stockPushCount) + the fulfillment call record
  (the round-trip's own evidence).

## THE HONEST CATCHES (three, caught by this wave's own runs and fixed in the same increment)

1. **The SoD actors** (the spec's own first run — BR-034): the staged
   draft's creator was also its approver — the draft now maps with the
   sales actor (S_SALES the creator) and the posting trio runs as the
   integration actor (S_ACTOR never approves their own draft — the SoD
   pair the payments spec set, re-learned here).
2. **The stale-row read** (the same run): the spec read the staging row
   BEFORE the draft mapping (the row's draft link read null) — the row is
   re-fetched after every transition (never a stale-link read).
3. **The on-hand column + the skip-shape** (the push job's own run): the
   on-hand sum read `qty_on_hand` (item_stock's own column is `qty`) and
   a port-construction error skipped the connection's health floor — the
   query fixed to the column's own name and the health-floor recording
   moved INSIDE every failure path (the adapter gap, the port error, and
   the push results alike — never a skip, the REAL last-call outcome
   always recorded).

NOT production approval — تسليم لا قبول.
