# n8n Recipe — partner-updated (the CDC pattern)

> **Status:** DELIVERED (PHASE-055 W-92 — T-12, 2026-12-05) · **Tested by:**
> [`ipaas-recipes.db.spec.ts`](../../../../apps/api/src/__db__/api_platform/ipaas-recipes.db.spec.ts)
> (the n8n arms) · The common contract: [README.md](README.md)

One n8n workflow keeps an external system's partner mirror current. The
platform-side steps below are byte-asserted by the spec — the partner flow is
the recipe set's REAL-seam arm (a partner created through the real service
fires the event at the seam). The vendor-side steps describe n8n's standard
node capabilities in generic terms (the NO-FABRICATION rule): a Webhook node
receives the POST, the workflow verifies the signature, a Switch node routes
on `eventType`, an HTTP Request node performs the catch-up replay.

## 1. The flow

**partner-updated** — the ERP's partner master is the system of record; the
external system's account mirror follows. Reconcile by `partnerId`; every
event carries the entity's **current** state (the event-carried state export —
never bidirectional sync).

## 2. The tested sequence (asserted by the spec, verbatim as numbered)

### Step 1 — Subscribe the Webhook node's URL

Create the endpoint in the delivery console (`/settings/webhooks`) with the
workflow's webhook URL (`https` only) subscribed to `partner.updated`. The
spec creates it through the same management route the console rides and
asserts the show-once `whsec_…` secret on the creation response.

### Step 2 — The delivery POST: the signature + the envelope

The workflow's first node verifies `X-ERP-Signature` (the formula in
[README.md](README.md) §1.2) and stops on mismatch; the spec recomputes the
MAC with the show-once secret and compares byte for byte. The body is the
envelope ([README.md](README.md) §1.2) — `id`, `seq`, `eventType`,
`entityType` (`partner`), `entityId`, `occurredAt`, `payload`.

### Step 3 — The payload table (byte-asserted, the REAL-seam arm)

**`partner.updated`** (fires at the partner create AND update seams — a create
is the entity's first state export):

| Field | Type | Notes |
|---|---|---|
| `partnerId` | uuid | the ERP partner id — the reconciliation key |
| `code` | text | the printed partner code (the exchange's stable business key) |
| `kind` | text | CUSTOMER / SUPPLIER / BOTH |
| `name` | text | the primary name |
| `nameAr` | text/null | the Arabic name |
| `taxNumber` | text/null | the registration number |
| `status` | text | the partner status |
| `creditLimit` | decimal string/null | money-as-string (ADR-0009) |

The spec creates a REAL partner through the real `PartnerService` and asserts
the delivered payload verbatim — then updates the same partner and asserts the
SECOND event carries the entity's new current state (the update seam's own
law).

### Step 4 — The dedupe + ordering law (the mirror's upsert floor)

Order by the endpoint's own `seq` (per-endpoint, gap-free, monotonic);
deduplicate by the delivery `id` (retries re-deliver the same `id`). The two
partner events ride the mirror as one upsert each, keyed by `partnerId`.

### Step 5 — The catch-up replay (the HTTP Request node's job)

After downtime, replay the endpoint's own sequence from the last-seen cursor
with an API key holding `api.deliveries.view`:

```
GET /api/public/v1/streams/partner?endpoint=<endpoint uuid>&cursor=<last-seen seq>
```

The spec walks the two-event sequence from cursor 0 (both events, in order, no
gaps, no duplicates) and the exhausted cursor (no events, the same cursor) —
the structural floor the mirror's recovery rides.
