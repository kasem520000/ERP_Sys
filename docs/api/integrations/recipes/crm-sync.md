# CRM Sync Recipe Pattern — partners · leads · invoices

> **Status:** DELIVERED (PHASE-055 W-92 — T-12, 2026-12-05) · **Tested by:**
> [`ipaas-recipes.db.spec.ts`](../../../../apps/api/src/__db__/api_platform/ipaas-recipes.db.spec.ts)
> (the CRM arms) · The common contract: [README.md](README.md)

The documented API recipe for external-CRM synchronization (N-15): an external
CRM (any vendor — this is a **pattern**, not a per-vendor adapter) keeps its
account and deal records aligned with the ERP over the public API. The phase
doc's own boundary holds: **recipes + scopes, never a per-vendor adapter** —
the recipe documents the scoped key, the reads, the write, and the event
reconciliation; the vendor side is the integrator's own build.

## 1. The pattern's shape

| Plane | The recipe's step | The public API surface |
|---|---|---|
| Bootstrap | pull the partner master once | `GET /api/public/v1/partners/partners` (cursor pagination) |
| Bootstrap | pull the invoice history | `GET /api/public/v1/sales/sales-invoices` (cursor pagination) |
| Near-real-time | subscribe `partner.updated` | the webhook endpoint + the delivery console |
| Recovery | replay after downtime | `GET /api/public/v1/streams/partner?endpoint=…&cursor=…` |
| Lead intake | push the external CRM's form submissions in | `POST /api/public/v1/crm/leads` |

**Event-carried state export ONLY — never bidirectional sync.** The ERP is
the partner master's system of record; the external CRM follows. Writes cross
the boundary in ONE direction only (leads in); the partner master never
accepts a write from this recipe's key (the scope floor makes it structural —
§4 below).

## 2. The scoped key (the recipe's own scope set)

Issue the recipe's key in `/settings/api-keys` with **exactly** the scopes the
recipe touches — the least-privilege floor (INV-040's scope law; the scopes
mirror the 245-key permission matrix verbatim):

| Scope | Why |
|---|---|
| `partners.view` | the bootstrap pull + the mirror reads |
| `sales.invoices.view` | the invoice history pull (the deal/order context) |
| `crm.leads.manage` | the lead intake write |
| `api.deliveries.view` | the streams catch-up replay |

Present the key as `Authorization: Bearer erp_live_…` or `X-API-Key`. The
key's rate-limit tier applies (plan-tiered sliding windows — a 429 carries
`Retry-After`).

## 3. The tested sequence (asserted by the spec, verbatim as numbered)

### Step 1 — The bootstrap pull (the partners listing)

```
GET /api/public/v1/partners/partners?limit=20[&cursor=<nextCursor>]
```

The response is the paginated envelope — `data` (the partner rows) + `meta`
(`count`, `hasMore`, `nextCursor` when more). Walk the cursor until
`hasMore` is false. The spec asserts the fixture partner is visible through
the recipe's key and the invoices listing answers 200 the same way.

### Step 2 — The lead intake (the one write)

```
POST /api/public/v1/crm/leads            (Idempotency-Key header required)
{ "name": "ACME Trading", "nameAr": "شركة أكمة", "phone": "+966…", "email": "buyer@acme.test",
  "company": "ACME Holding", "source": "WEBSITE", "note": "Inbound from the website form" }
```

The lead lands in the ERP's own lead pipeline (`crm.leads` feature-gated,
BR-039); the response carries the created lead's id. The external CRM's form
submissions ride this path; the ERP's sales team qualifies and converts them
(`NEW_PARTNER`/`MERGE`) in-app — the conversion's partner then flows BACK to
the CRM through `partner.updated` (the loop closes through the events, never
through a bidirectional write).

**The write is audited with the KEY as actor** (INV-003's floor holds on the
public plane): the audit trail's actor is the API key itself — `actor_id`
stays NULL (no user did it) and the key rides the trail's own key-actor axis
(migration 0164, pinned by the spec at this very step).

### Step 3 — The near-real-time arm (the webhook)

Subscribe an endpoint to `partner.updated` (the console —
[README.md](README.md) §1.1); every partner create/update reaches the CRM's
upsert (reconcile by `partnerId`, the payload table in the
[n8n recipe](n8n.md) §3 — the same byte-asserted contract).

### Step 4 — The recovery arm (the streams replay)

`GET /api/public/v1/streams/partner?endpoint=<uuid>&cursor=<last-seen seq>`
with the recipe's key (its `api.deliveries.view` scope) — no gaps and no
duplicates ([README.md](README.md) §1.3).

### Step 5 — The scope floors (the boundary is the key's scope set)

- The recipe's key is **read-only on the partner master**: a partner update
  through the public twin refuses typed `API_KEY_SCOPE_REQUIRED` naming
  `partners.update` — the structural no-write floor.
- A key issued **without** `sales.invoices.view` cannot read the invoice
  history (the typed refusal names the missing scope).
- A key issued **without** `crm.leads.manage` cannot write leads (the same
  typed refusal).

The spec asserts all three floors at the HTTP level through the public plane.

## 4. What is deliberately NOT here

No per-vendor connector (Salesforce/HubSpot/etc. adapters are out of
scope by the phase doc's letter); no bidirectional partner sync; no lead
pull-back (the ERP's leads are intake-only). The iPaaS platforms can carry
this pattern too — the [Zapier](zapier.md)/[Make](make.md)/[n8n](n8n.md)
recipes' common contract is the same substrate.
