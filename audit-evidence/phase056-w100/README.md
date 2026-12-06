# PHASE-056 W-100 — THE PAYMENT LINKS — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs.

| Check | Result | Log |
|---|---|---|
| The 170-chain from zero — run 1 | **CHAIN_170_APPLIED — schema_version=170 · journal=170 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-1.log` |
| The 170-chain from zero — run 2 (السلسلة من الصفر مرتين) | **CHAIN_170_APPLIED — schema_version=170 · journal=170 · SCRATCH_STOPPED exit=0** | `chain-from-zero-2.log` |
| check:rls standalone | **OK — 412 catalog tables** (zero table delta — the 0165–0169 tables stand) | `check-rls.log` |
| The TEN standing isolates standalone (the pre-isolation mandate, honored FIRST) | **10/10 GREEN** (soak · fcm · email · the cmms sweep · the quality calibration sweep · the trade expiry sweep · the workflow escalation sweep · the treasury guarantees sweep · the tax obligation-reminder sweep · the webhook delivery retry sweep) | `db-isolate-*.log` |
| The payments family (this wave's own DB spec) | **16/16 GREEN** (the ladder + the expiry + the cancellation + the redirect + the delivery) | `db-payments-family.log` |
| identity-flows standalone | **21/21 GREEN** (the checklist iterates the +5 billing rows — every permission owner-held) | `db-identity-flows.log` |
| The route-registry-affected folders | **readonly-sweep 6 · public-auth 7 · openapi-parity 4 · cdc-streams 6 · reservation-protection 10 GREEN** (the sweep iterates the FULL registered surface; the public mirror + the OpenAPI parity derive the +5 billing rows + PUBLIC_ROUTES 16 → 17) | `db-*.log` |
| The communication-affected folders | **outbox 8 · digest-nudges 4 GREEN** (the template catalog's `payments.link` pair + the source-type vocabulary) | `db-communication-*.log` |
| The api unit battery | **101 files · 1,275/1,275 GREEN** (+1 file · +14 tests: the payment-links pure arms) | `unit-api.log` |
| typecheck (forced, 0 cached) | **8/8 clean** | `typecheck.log` |
| lint (forced, 0 cached) | **8/8 clean** | `lint.log` |
| depcruise | **clean — 2,571 modules · 19,476 dependencies** (+8: the errors + the store + the service + the two controllers) | `depcruise.log` |
| permissions drift | **410 = 410** (no keys this wave — the 0169 keys stand) | `permissions-drift.log` |
| docs:validate | **35/35** | `docs-validate.log` |
| id-ledger + self-test | **0 errors — implemented G 72 · INV 40 · BR 108** (no reservation consumption this wave; G-73…G-74 · INV-041 land with their writers) | `id-ledger.log` |
| i18n AR/EN parity | **8,436 = 8,436, no empty values** (no delta — the web plane is W-110) | `i18n-parity.log` |
| manifests | **13/13 valid** | `manifests.log` |

## THE WAVE'S DELIVERY (T-05 — D-09's payment-links rail end to end)

- **Migration 0170** (`0170_payment_link_public_resolution.sql` — the in-flight
  addition law's own dated slot, the 0159 precedent verbatim; ZERO table delta,
  the chain 169 → 170): `erp.payment_link_by_token(p_token)` — the pre-GUC
  payer resolution (the exact-token SECURITY DEFINER projection, erp_definer
  NOLOGIN BYPASSRLS-owned, EXECUTE to erp_app only — the 0038/0058/0159
  pre-auth discipline: one globally-unique 64-hex token resolves to exactly
  one row; unenumerable; the status/expiry/cancellation floors at the service)
  + the outbound `source_type` vocabulary's `'PAYMENT_LINK'` extension (the
  0162 constraint-re-expression class — the D-09 delivery-evidence seam).
- **The link lifecycle service** (`modules/payments/application/payment-links.ts`):
  ISSUED at issue (the invoice floors — POSTED only, the money floor through
  the domain-core Money helpers; the standing-live floor — the ladder never
  stacks live links; the PL- official number through the numbering engine;
  the provider's hosted page through the W-99 registry) → CANCELLED by the
  back office (the 0165 shape pair `cancelled_at + cancelled_by`; PAID/lapsed
  refuse typed) → **EXPIRED as the RUNTIME reading** of the lapsed 30-day
  documented constant (the stored row STAYS ISSUED — never a second stored
  transition) → **PAID is the provider event's reflection** (W-101's seam —
  never set by this service, never by a client).
- **The hosted-checkout redirect** (`PaymentRedirectController` —
  `GET /api/v1/pay/pl/:token` on PUBLIC_ROUTES 16 → 17): the token IS the
  credential (the invitation/agency-callback pattern); the resolution runs
  pre-GUC through the 0170 projection; a LIVE link 302s to THE PROVIDER'S
  hosted page (the PCI scope stays out — no card data ever transits; the
  customer-portal surfaces are 060's fence); unknown/malformed/foreign tokens
  render identically (A7 parity — no existence oracle).
- **The secure delivery** (the 041 channels on the template-catalog): the
  builtin `payments.link` pair (EMAIL ar/en + WHATSAPP ar/en + SMS ar/en —
  `payment_url` the token-bearing platform URL + `expiry_date`; FAIL-CLOSED
  rendering per §3.5) + the outbox evidence row (`source_type 'PAYMENT_LINK'`
  + `source_id` = the link — the row IS the delivery evidence) + the link
  row's `last_delivery_channel` + the partner's primary contact resolution
  (the dunning shape) + the explicit-recipient shape floors + the
  recipient-missing typed refusal (the register never fabricates a send).
- **The session-plane routes** (`PaymentLinksController`):
  POST/GET `/api/v1/billing/payment-links` · GET `/:id` · POST `/:id/cancel`
  · POST `/:id/deliver` — permission `billing.payment_links.manage` (the
  0169 seeded key — owner + accountant per the 0142 finance-plane precedent)
  + feature gate `billing.payment_links` (the 0169 seeded flag);
  **ROUTE_PERMISSIONS 1,402 → 1,407** (the billing.* namespace rides the
  public mirror — PUBLIC_ROUTE_TABLE 1,323 → 1,328) + the typed error family
  in the ERROR_MODEL filter (404 not-founds with A7 parity · 409 lifecycle
  conflicts · the 422 validation default).
- **The env key**: `PAYMENTS_LINKS_BASE_URL` (the payment-links public
  surface's own origin — the payer redirect + the provider callbacks built
  on it; documented in `.env.example`).

## THE HONEST CATCHES (both caught by this wave's own runs, fixed in the same increment)

1. **The COALESCE type mismatch** (the DB spec's first run): the invoice
   probe's `COALESCE(p.name, i.customer_id)` mixed text and uuid
   (`COALESCE types text and uuid cannot be matched` — PostgreSQL 42804);
   re-expressed as `i.customer_id::text` — the cast inside the COALESCE.
2. **The SoD actor separation** (the DB spec's first run): the fixture first
   created AND approved the invoice with the same actor — the BR-034
   SelfApprovalBlockedError; re-anchored on the dunning fixture's own
   S_SALES/S_ACTOR split (the creator ≠ the approver).

NOT production approval — تسليم لا قبول.
