# Make Recipe — invoice-created · payment-received · partner-updated

> **Status:** DELIVERED (PHASE-055 W-92 — T-12, 2026-12-05) · **Tested by:**
> [`ipaas-recipes.db.spec.ts`](../../../../apps/api/src/__db__/api_platform/ipaas-recipes.db.spec.ts)
> (the Make arms) · The common contract: [README.md](README.md)

One scenario per flow. Make's custom-webhook trigger receives the platform's
delivery POST; the steps below are the platform-side contract the scenario
consumes. The vendor-side steps describe Make's standard trigger/module
capabilities in generic terms (the NO-FABRICATION rule).

## 1. The flows

| Flow | Subscribes to | The typical scenario |
|---|---|---|
| **invoice-created** | `invoice.created` | a router on `eventType` → a sheets row / an email |
| **payment-received** | `payment.received` | a router → a messaging module / a data store upsert |
| **partner-updated** | `partner.updated` | a router → an upsert keyed by `partnerId` |

## 2. The tested sequence (asserted by the spec, verbatim as numbered)

### Step 1 — Subscribe the scenario's custom-webhook URL (the platform side)

In the delivery console (`/settings/webhooks`), create the endpoint with the
scenario's webhook URL (`https` only) subscribed to the flow's event type. The
spec subscribes `invoice.created` and `payment.received` on the scenario's own
endpoint and asserts the eligibility floor + the show-once secret on creation.

### Step 2 — The trust floor: verify before any module routes

The scenario's first module after the webhook trigger recomputes the MAC over
`X-ERP-Timestamp` + `.` + the raw body with the stored `whsec_…` secret and
compares it to `X-ERP-Signature` (the formula in [README.md](README.md) §1.2).
**A failed verification routes to the scenario's error handler, never the
flow.** The spec asserts both arms: the delivered signature verifies with the
show-once secret, and a wrong secret never verifies.

### Step 3 — The payload tables (byte-asserted by the spec)

The `invoice.created` and `payment.received` payload tables are the same
byte-asserted tables as the [Zapier recipe](zapier.md) §5 — one contract, three
recipes. The envelope is [README.md](README.md) §1.2.

### Step 4 — The retry ladder + the recovery hop (the recipe's error-handler path)

A Make scenario that answers non-2xx (or times out) makes the platform retry
the SAME delivery (`id`) on the exponential ladder — 30s × 2^attempt — so the
scenario MUST be idempotent on `id`: the router's first filter is a
data-store lookup on the delivery `id` (seen → end). The spec pins the ladder's
first hop + the recovery: a 500-ing endpoint is retried (attempts 1,
`next_retry` = the ladder), then the SAME row **delivers on the next pass once
the scenario answers 2xx** — one `id`, two attempts, one business event.

### Step 5 — The auto-disable + the console path

At the attempt cap EIGHT the delivery lands `EXHAUSTED` and the endpoint is
auto-**DISABLED** (the typed reason rides the console). The recovery is the
console's: re-enable, optionally resend (the same row, the `seq` never moves),
then catch up with Step 6.

### Step 6 — Catch up after a pause (the streams replay)

With an API key holding `api.deliveries.view`, replay the endpoint's own
sequence from the last-seen cursor —
`GET /api/public/v1/streams/{invoice|payment|partner}?endpoint=<uuid>&cursor=<seq>`
([README.md](README.md) §1.3) — no gaps and no duplicates; `nextCursor` is the
resume point. The spec walks the invoice stream from cursor 0 and re-reads
from cursor 1 (the mid-sequence resume + the exhausted-cursor law).

## 3. The partner-updated flow

The same scenario shape over the `partner.updated` event — the byte-asserted
payload table lives in the [n8n recipe](n8n.md) §3 (the REAL-seam arm).
Reconcile accounts by `partnerId`; the update seam carries the entity's
CURRENT state (the event-carried state export).
