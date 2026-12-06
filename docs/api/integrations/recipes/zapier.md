# Zapier Recipe — invoice-created · payment-received · partner-updated

> **Status:** DELIVERED (PHASE-055 W-92 — T-12, 2026-12-05) · **Tested by:**
> [`ipaas-recipes.db.spec.ts`](../../../../apps/api/src/__db__/api_platform/ipaas-recipes.db.spec.ts)
> (the Zapier arms) · The common contract: [README.md](README.md)

One Zap per flow. Zapier's webhook step (a **Catch Hook** trigger) receives the
platform's delivery POST; the steps below are the platform-side contract the
Zap's steps consume. The vendor-side steps describe Zapier's standard trigger/
action capabilities in generic terms (the NO-FABRICATION rule — nothing here
claims a specific Zapier API surface beyond what a Catch Hook and a Code step
definitionally provide).

## 1. The flows

| Flow | Subscribes to | The typical Zap action |
|---|---|---|
| **invoice-created** | `invoice.created` | create a row in a spreadsheet / notify the collections channel |
| **payment-received** | `payment.received` | post the receipt to Slack / update the finance dashboard |
| **partner-updated** | `partner.updated` | upsert the account in the external tool (by `partnerId`) |

## 2. The tested sequence (asserted by the spec, verbatim as numbered)

### Step 1 — Subscribe the Zap's catch URL (the platform side)

In the delivery console (`/settings/webhooks`), create a webhook endpoint with
the Zap's catch URL and the three event types. The URL must be **https**; only
declared event types subscribe (the eligibility floor). Keep the three flows on
ONE endpoint when the Zap fans out internally — the per-endpoint `seq` is the
ordering key, and one endpoint means one reconciliation sequence.

### Step 2 — Capture the show-once secret (INV-040's own class)

The creation response shows the signing secret (`whsec_…`) exactly **once**.
Store it immediately in Zapier's built-in secret storage (or the tenant's
secret store) — it never leaves the server again.

### Step 3 — Verify the signature in a Code step (the trust floor)

Every delivery POST carries `X-ERP-Timestamp` and `X-ERP-Signature`. The Zap's
code step (or the raw-hook variant that hands it the raw body) recomputes:

```
HMAC-SHA256(secret, timestamp + "." + rawBody)  ==  X-ERP-Signature   ( "sha256=" + hex )
```

and **stops the Zap** on mismatch — an unverified payload never reaches an
action. The spec recomputes the MAC with the show-once secret and compares
byte for byte; a wrong secret never verifies (the negative arm).

### Step 4 — Parse the envelope; deduplicate by `id`, order by `seq`

The body is the delivery envelope ([README.md](README.md) §1.2): `id`, `seq`,
`eventType`, `entityType`, `entityId`, `occurredAt`, `payload`. Retries
re-deliver the SAME `id` — the Zap's dedupe (by payload `id`) drops them; the
`seq` is the per-endpoint ordering key, never a global one.

### Step 5 — The payload tables (byte-asserted by the spec)

**`invoice.created`** (fires at the sales-invoice POSTED seam):

| Field | Type | Notes |
|---|---|---|
| `invoiceId` | uuid | the ERP invoice id — the reconciliation key |
| `invoiceNo` | text | the printed number |
| `status` | text | the posted status |
| `kind` | text | the invoice kind |
| `invoiceDate` / `dueDate` | date | ISO-8601 |
| `customerId` | uuid | the partner id (match against `partner.updated`) |
| `branchId` | uuid | the issuing branch |
| `currencyCode` | text | ISO-4217 |
| `totalNet` / `totalTax` / `totalGross` | decimal string | money-as-string, never a float (ADR-0009) |

**`payment.received`** (fires at the treasury receipt POSTED seam; idempotent
replays never re-emit):

| Field | Type | Notes |
|---|---|---|
| `paymentId` | uuid | the receipt id — the reconciliation key |
| `docNo` | text | the settlement's posted document number |
| `partnerId` | uuid | the paying partner |
| `method` | text | the receipt method |
| `currencyCode` | text | ISO-4217 |
| `amount` | decimal string | money-as-string (ADR-0009) |
| `valueDate` | date | ISO-8601 |
| `reference` | text/null | the external reference |
| `status` | text | always `POSTED` at this seam |

**`partner.updated`** (fires at the partner create AND update seams): see the
[n8n recipe](n8n.md) §3 — the same byte-asserted payload table.

### Step 6 — Catch up after a pause (the streams replay)

If the Zap was off or Zapier returned errors, do not re-fire anything: issue an
API key with the `api.deliveries.view` scope and replay the endpoint's own
sequence from the last-seen cursor:

```
GET /api/public/v1/streams/invoice?endpoint=<endpoint uuid>&cursor=<last-seen seq>
GET /api/public/v1/streams/payment?endpoint=<endpoint uuid>&cursor=<last-seen seq>
GET /api/public/v1/streams/partner?endpoint=<endpoint uuid>&cursor=<last-seen seq>
```

The response's `events[]` are the same envelopes (minus the POST), in seq
order, no gaps and no duplicates; `nextCursor` is the last event's own seq —
resume exactly there. An exhausted stream returns the same cursor with no
events.

## 3. The recovery story (what the spec pins, the console shows)

A catch URL that answers non-2xx makes the platform retry the SAME delivery on
the backoff ladder (30s × 2^attempt); at the attempt cap EIGHT the delivery
lands `EXHAUSTED` and the endpoint is auto-DISABLED (the console shows the
typed reason). Re-enable in the console (or the resend act re-fires the same
row — the `seq` never moves), then catch up with Step 6.
