# Integration Recipes — Zapier · Make · n8n · CRM Sync

> **Status:** DELIVERED (PHASE-055 W-92 — T-12, 2026-12-05) · **Owner:** Offline & API Architecture
> · **Tested by:** [`apps/api/src/__db__/api_platform/ipaas-recipes.db.spec.ts`](../../../../apps/api/src/__db__/api_platform/ipaas-recipes.db.spec.ts)

The documented, **TESTED** connection recipes for the three named iPaaS platforms
(IN-22/N-12) and the CRM integration pattern (N-15). A recipe is never prose-only:
every recipe's **platform-side steps** — the endpoint subscription, the delivered
event's envelope + signature, the payload tables, and the catch-up replay — are
asserted by the spec above against the fake delivery harness (the W-88 engine's
own injection point) and the public API plane. The **vendor-side steps** describe
each platform's standard webhook/HTTP capabilities in generic terms — the
NO-FABRICATION rule ([../README.md](../README.md) §4) governs: nothing here
claims a vendor API surface beyond the platform's definitional capabilities
(receive a webhook, verify a signature, transform, call a REST API).

## 1. The common contract (every recipe rides the same substrate)

Delivered by PHASE-055 waves W-82…W-91; the recipes are its *consumer
documentation*. The exact laws live in the engine source
([`apps/api/src/modules/api_platform/application/webhook-engine.ts`](../../../../apps/api/src/modules/api_platform/application/webhook-engine.ts))
and the console lives at `/settings/webhooks` (UX-09).

### 1.1 The event surface (the eligibility floor)

An endpoint subscribes to **declared event types only** — the eight `workflow.*`
topics (the PHASE-052 bus feed) and the three CDC entity events (D-13's
whitelist, the recipe set's own three):

| Event type | Fires at | Entity axis |
|---|---|---|
| `invoice.created` | the sales-invoice POSTED seam | `invoice` |
| `payment.received` | the treasury receipt POSTED seam (idempotent replays never re-emit) | `payment` |
| `partner.updated` | the partner create AND update seams (a create IS the entity's first state export) | `partner` |

### 1.2 The delivered envelope + the signature

Every delivery is ONE HTTPS POST with two headers and one JSON body:

```
X-ERP-Timestamp: <unix seconds, 10 digits>
X-ERP-Signature: sha256=<hex>        HMAC-SHA256( secret, "<timestamp>.<raw body>" )
Content-Type: application/json
```

```json
{
  "id": "<delivery uuid — stable, one POST per attempt>",
  "seq": 1,
  "eventType": "invoice.created",
  "entityType": "invoice",
  "entityId": "<the invoice's uuid>",
  "occurredAt": "<ISO-8601>",
  "payload": { "…": "the event-carried state export — see each recipe's payload table" }
}
```

- **The secret** (`whsec_…`) is shown exactly **once** at endpoint
  creation/rotation (INV-040's own class); at rest it is sealed. Store it in the
  tenant's secret store the moment it is revealed.
- **The reconciliation key** is the pair `(endpoint, seq)` — per-endpoint,
  gap-free, monotonic. Deduplicate by `id`; order by `seq`.
- **The retry ladder**: a failing endpoint is retried on the exponential backoff
  ladder (30s × 2^attempt), the attempt cap is **EIGHT** — at the cap the
  delivery lands `EXHAUSTED` (never `FAILED`) and the endpoint is auto-**DISABLED**
  with the typed reason. Re-enable and manual resend live in the delivery
  console; a manual resend re-fires the SAME row and **never moves the seq**.

### 1.3 The catch-up replay (the recovery source)

A missed event is never lost: the CDC streams read the delivery ledger itself.
With an API key holding the `api.deliveries.view` scope:

```
GET /api/public/v1/streams/{invoice|payment|partner}?endpoint=<endpoint uuid>&cursor=<last-seen seq>&limit=50
```

returns `{ entity, endpoint, cursor, nextCursor, hasMore, events[] }` — every
event after the cursor in seq order, **no gaps and no duplicates by
construction**. An exhausted stream returns the same cursor with no events.
This is event-carried state export only — **never bidirectional sync** (the
phase doc's own boundary).

## 2. The recipes

| Recipe | The flows | The vendor-side shape |
|---|---|---|
| [Zapier](zapier.md) | invoice-created · payment-received · partner-updated | a Zap per flow: Catch Hook → verify → action |
| [Make](make.md) | invoice-created · payment-received · partner-updated | a scenario per flow: custom webhook → verify → modules |
| [n8n](n8n.md) | partner-updated (the CDC pattern) | a workflow: Webhook node → Crypto verify → HTTP catch-up |
| [CRM sync pattern](crm-sync.md) | partners · leads · invoices | the documented API recipe riding the public API — recipes + scopes, never a per-vendor adapter |

## 3. What the spec pins (the tested-sequence law)

The spec asserts, for each recipe, the **platform-side steps verbatim as the
doc numbers them**: the subscription (the eligibility floor + the show-once
secret), the delivered POST (URL · headers · HMAC recomputed with the show-once
secret and compared byte for byte · the envelope · the payload table), the
recovery arms (the retry hop + the auto-disable + the console's re-enable path),
and the catch-up replay through the public streams twin. Where a flow's write
seam is exercised, the partner flow rides the REAL `PartnerService` seam; the
invoice/payment arms drive the seams' own emitter with the payload shapes the
seams pass (the W-88 precedent, disclosed in the spec header) — the payload
tables in the docs are byte-asserted, never paraphrased.

**The CRM pattern's tested write surfaced and fixed a real platform defect
(migration 0164 — the key-actor audit floor):** the first public-plane audited
write ever exercised found that the synthetic key-principal's actor could not
ride `audit_events.actor_id` (its FK points at `users`). The fix: the audit
trail gained its own key-actor axis — `actor_api_key_id` with the composite FK
to `api_keys` — and the store's single append statement resolves the actor (a
user uuid rides `actor_id`; a key uuid rides `actor_api_key_id`; garbage keeps
riding the FK and refuses). A key-principal write's trail names the KEY.
