# PHASE-056 W-101 — THE PAYMENT RECONCILIATION — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs.

| Check | Result | Log |
|---|---|---|
| The 171-chain from zero — run 1 | **CHAIN_171_APPLIED — schema_version=171 · journal=171 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-1.log` |
| The 171-chain from zero — run 2 (السلسلة من الصفر مرتين) | **CHAIN_171_APPLIED — schema_version=171 · journal=171 · SCRATCH_STOPPED exit=0** | `chain-from-zero-2.log` |
| check:rls standalone | **OK — 412 catalog tables** (zero table delta — the 0165–0170 tables stand) | `check-rls.log` |
| The TEN standing isolates standalone (the pre-isolation mandate, honored FIRST) | **10/10 GREEN** (soak · fcm · email · the cmms sweep · the quality calibration sweep · the trade expiry sweep · the workflow escalation sweep · the treasury guarantees sweep · the tax obligation-reminder sweep · the webhook delivery retry sweep) | `db-isolate-*.log` |
| The payments family (this wave's own DB spec) | **23/23 GREEN** (the W-100 links family 16 + this wave's provider-events family: the ladder + the INV-041 replay proof + the already-paid floor + the forged-signature REJECT + the unconfirmed-claim IGNORE + the unresolvable-ref refusal + the unmapped-account rollback + G-73's zero-variance tie) | `db-payments-family.log` |
| identity-flows standalone | **21/21 GREEN** (the checklist iterates the registered surface — no new permission rows this wave, the 0169 keys stand) | `db-identity-flows.log` |
| The route-registry-affected folders | **readonly-sweep 6 · public-auth 7 · openapi-parity 4 · cdc-streams 6 · reservation-protection 10 GREEN** (the sweep iterates the FULL registered surface; PUBLIC_ROUTES 17 → 18 — the webhook's public row carries no permission, the public mirror + the OpenAPI parity derive from ROUTE_PERMISSIONS unchanged) | `db-*.log` |
| The api unit battery | **102 files · 1,286/1,286 GREEN** (+1 file · +11 tests: the HMAC scheme's sign/verify round-trip + the malformed/stale/mismatch refusals + the rotation window + the envelope's parse contract + the delivery builder + the PUBLIC_ROUTES row) | `unit-api.log` |
| typecheck (forced, 0 cached) | **8/8 clean** | `typecheck.log` |
| lint (forced, 0 cached) | **8/8 clean** | `lint.log` |
| depcruise | **clean — 2,577 modules · 19,521 dependencies** (+6: the reconciliation service + the webhook controller + the events store + the webhook domain) | `depcruise.log` |
| permissions drift | **410 = 410** (no keys this wave — the 0169 keys stand) | `permissions-drift.log` |
| docs:validate | **35/35** | `docs-validate.log` |
| id-ledger + self-test | **0 errors — implemented G 73 · INV 41 · BR 108** (G-73 + INV-041 flipped ATOMIC with this wave's canon rows — their writer landed; G-74 remains reserved for T-08's BNPL wave) | `id-ledger.log` |
| i18n AR/EN parity | **8,436 = 8,436, no empty values** (no delta — the web plane is W-110) | `i18n-parity.log` |
| manifests | **13/13 valid** | `manifests.log` |

Scope-label law note: the communication pair (outbox · digest-nudges) is NOT
re-run this wave — zero communication-scope changes (the template pair and the
source_type vocabulary are W-100's own seam; W-101 posts receipts, it never
sends messages).

## THE WAVE'S DELIVERY (T-06 — D-07/D-08's reconciliation rail end to end)

- **Migration 0171** (`0171_payment_link_provider_ref_resolution.sql` — the
  in-flight addition law's own dated slot, the 0159/0170 precedent verbatim;
  ZERO table delta, the chain 170 → 171): `erp.payment_link_by_provider_ref
  (p_provider_id, p_provider_ref)` — the pre-GUC inbound-webhook resolution
  (the 0170 token-twin): the provider's callback carries ONLY the provider's
  own objects, so (provider_id, provider_ref) resolves the tenant + the link
  BEFORE any tenant GUC can exist — the exact-match SECURITY DEFINER
  projection (erp_definer BYPASSRLS, EXECUTE to erp_app only — the
  0038/0058/0159/0170 pre-auth discipline).
- **The inbound provider webhook** (`PaymentWebhookController` —
  `POST /api/v1/payments/webhooks/:provider` on PUBLIC_ROUTES 17 → 18): PUBLIC
  by necessity (a payment provider cannot hold a session; the platform's own
  documented HMAC signature + the ±300s window ARE the authentication — the
  PHASE-014 billing-webhook precedent verbatim); idempotency-exempt per
  IDEMPOTENCY §1.5's provider-delivery class (the (provider, event) unique
  deduplicates BEFORE processing); the response is ALWAYS the honest
  outcome envelope (a duplicate re-reads the recorded outcome — 200 — the
  provider stops retrying).
- **The webhook domain** (`modules/payments/domain/provider-webhook.ts`): the
  platform's documented HMAC scheme (`t={unix},v1=HMAC-SHA256(secret,
  "{t}.{rawBody}")` with the 300-second tolerance + the S-11 dual-secret
  rotation window + constant-time compare) + the payload envelope contract
  (`{id, type, created_unix, data: {provider_ref, status, amount,
  currency}}` — the provider's event id is INV-041's dedup axis; fail-closed
  parse, no partial parse); the live providers' callback-auth configuration
  rides the DR-002 pre-production checklist, never a fabricated provider
  convention.
- **The ingestion ledger** (`modules/payments/infrastructure/provider-events.
  store.ts` — migration 0165's own face): the RECORD-BEFORE-PROCESSING insert
  racing the (provider_id, provider_event_id) UNIQUE (INV-041's floor) + the
  recorded-outcome re-read on a re-delivery + the
  RECEIVED → PROCESSED | IGNORED | REJECTED ladder with the 0165 shape floors
  (PROCESSED ⇔ processed_at; receipt_id ⇒ PROCESSED; REJECTED ⇔ error_detail)
  + the pre-GUC resolver.
- **THE RECONCILIATION SERVICE**
  (`modules/payments/application/payment-reconciliation.ts` — D-07/D-08):
  the ingest ladder — the 0171 pre-GUC resolution (the tenant is the
  resolution's OUTPUT) → RECORD BEFORE PROCESSING (a duplicate is INERT by
  replay: the recorded outcome re-read, never re-posted) → the signature
  verification (a refusal RECORDED REJECTED with its detail — the ledger
  never lies) → THE AUTHORITATIVE RE-FETCH through the port (never trust the
  callback alone — an unconfirmed claim is IGNORED, recorded) → the
  already-paid floor (a NEW event id on a paid link is a recorded no-op) →
  **THE RECEIPT POSTING through the EXISTING treasury receipt service**
  (create → the AR open-item allocations oldest first → post — D-08's
  one-posting-engine law, never a parallel posting path; the settlement
  destination the tenant's OWN designation `payments.links.
  settlement_cash_account`, fail-closed typed when unmapped with ZERO
  partial writes — the whole ingest UoW rolls back, the provider's retry
  lands fresh; the actor NULL — system provenance) → the link's PAID
  reflection at exactly this seam (D-09's law — never the lifecycle service,
  never a client).
- **The typed refusal family** (`payment-link-errors.ts`): the envelope
  shape (422) · the unresolvable provider ref (404 — A7 parity, no oracle on
  the public plane) · the unregistered provider (422 — the DR-002 closed set)
  · the unmapped settlement account (422 — fail-closed zero-partial-writes),
  wired into the ERROR_MODEL filter (the 404 parity family + the 422
  default).
- **The env keys**: `PAYMENTS_WEBHOOK_SECRET` +
  `PAYMENTS_WEBHOOK_SECRET_PREVIOUS` (the S-11 dual-secret rotation window),
  documented in `.env.example` (unset in dev/test → the documented LOCAL-ONLY
  default — the BILLING_WEBHOOK_SECRET envelope).
- **The canon rows** (the ID_LEDGER flip — ATOMIC with the writer): JOURNAL_
  RULES G-73 + note 25 · ACCOUNTING_INVARIANTS INV-041 · the ID_LEDGER
  reservation row (G-74 remains reserved for T-08's BNPL wave).

## THE HONEST CATCHES (none this wave — the first run of the family was green)

The wave's own DB-spec family (23/23) and the full battery passed on the
first run of this session — the W-100 catches (the COALESCE cast + the SoD
actor split) stand as the family's standing guards. One environmental
recovery is disclosed for honesty: the sandbox workspace had lost its
`node_modules` + the playwright chromium build — the battery re-ran on a
fresh `pnpm install --frozen-lockfile` + `playwright install chromium`
(zero code changes; the unit battery's one browser-dependent spec green
after the install).

NOT production approval — تسليم لا قبول.
