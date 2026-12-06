# PHASE-056 W-102 — THE REFUNDS — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs.

| Check | Result | Log |
|---|---|---|
| The 172-chain from zero — run 1 | **CHAIN_172_APPLIED — schema_version=172 · journal=172 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-1.log` |
| The 172-chain from zero — run 2 (السلسلة من الصفر مرتين) | **CHAIN_172_APPLIED — schema_version=172 · journal=172 · SCRATCH_STOPPED exit=0** | `chain-from-zero-2.log` |
| check:rls standalone | **OK — 412 catalog tables** (zero new tables — the 0172 refund shape is additive columns + re-expressed constraints on the standing tables) | `check-rls.log` |
| The TEN standing isolates standalone (the pre-isolation mandate, honored FIRST) | **10/10 GREEN** (soak · fcm · email · the cmms sweep · the quality calibration sweep · the trade expiry sweep · the workflow escalation sweep · the treasury guarantees sweep · the tax obligation-reminder sweep · the webhook delivery retry sweep) | `db-isolate-*.log` |
| The payments family (this wave's own DB spec) | **29/29 GREEN** (the W-100 links family 16 + the W-101 provider-events family 7 + this wave's refunds family 6: the full-refund end-to-end arm + the partial-refund/never-over-refund/remainder arm + the lifecycle floor + the join-key floor + the never-double-reverse replay arm + the forged-refund-webhook REJECT) | `db-payments-family.log` |
| identity-flows standalone | **21/21 GREEN** (the checklist iterates the registered surface — the +1 refund route rides the billing.* namespace the checklist already covers) | `db-identity-flows.log` |
| The route-registry-affected folders | **readonly-sweep 6 · public-auth 7 · openapi-parity 4 · cdc-streams 6 · reservation-protection 10 GREEN** (the sweep iterates the FULL registered surface; ROUTE_PERMISSIONS 1,407 → 1,408 — the billing.* namespace rides the public mirror, PUBLIC_ROUTE_TABLE 1,328 → 1,329 auto-derived) | `db-*.log` |
| The api unit battery | **103 files · 1,294/1,294 GREEN** (+1 file · +8 tests: the refunds route rows + the typed refusal family + the envelope's optional payment_ref parse arms) | `unit-api.log` |
| typecheck (forced, 0 cached) | **8/8 clean** | `typecheck.log` |
| lint (forced, 0 cached) | **8/8 clean** | `lint.log` |
| depcruise | **clean — 2,581 modules · 19,556 dependencies** (+4: the refunds service + the refunds controller) | `depcruise.log` |
| permissions drift | **410 = 410** (no keys this wave — the 0169 refunds key stands) | `permissions-drift.log` |
| docs:validate | **35/35** | `docs-validate.log` |
| id-ledger + self-test | **0 errors — implemented G 73 · INV 41 · BR 108** (no reservation consumption this wave — G-74 remains reserved for T-08's BNPL wave) | `id-ledger.log` |
| i18n AR/EN parity | **8,436 = 8,436, no empty values** (no delta — the web plane is W-110) | `i18n-parity.log` |
| manifests | **13/13 valid** | `manifests.log` |

Scope-label law note: the communication pair (outbox · digest-nudges) is NOT
re-run this wave — zero communication-scope changes (W-101's note stands:
W-102 posts journals, it never sends messages).

## THE WAVE'S DELIVERY (T-07 — D-08's refunds rail end to end)

- **Migration 0172** (`0172_payment_link_refunds.sql` — the in-flight addition
  law's own dated slot, the 0159/0170/0171 precedent; the 0162
  constraint-re-expression class): the refund shape on `payment_links` —
  `provider_payment_ref` (the provider's payment id recorded at the paid
  event's seam from the envelope's `data.payment_ref` — the refund call's join
  key, fail-closed typed when NULL, never a guess) + `refunded_at` +
  the cumulative `refunded_amount` (the never-over-refund bounds at the
  schema itself: 0 ≤ Σ ≤ amount) + the status ladder's REFUNDED terminal (a
  partial refund KEEPS the row PAID; the FULL remainder flips REFUNDED with
  its stamp) + the paid-shape floor re-expressed (PAID/REFUNDED ⇔ paid_at —
  a REFUNDED link KEEPS its stamp: the refund is a POST-PAID transition) +
  the `cash_movements` source vocabulary's 'payment_link_refund' extension
  (the 0162 class verbatim — the compensating movement's own provenance).
- **The envelope's optional `payment_ref`** (`provider-webhook.ts` — the
  platform's own documented envelope contract): the provider's payment id when
  the callback carries one (the adapters normalize the real providers'
  callbacks into the platform envelope at the edge); parsed fail-closed (an
  empty or mistyped value refuses — no partial parse) and recorded on the
  link at the paid processing seam (W-101's ingest — one line, the seam
  exactly where the platform first learns the payment id).
- **THE REFUNDS SERVICE** (`modules/payments/application/payment-refunds.ts`):
  the request ladder — the lifecycle floor (only a PAID link refunds; typed
  409) → the never-over-refund money floor (omitted = the full unrefunded
  remainder; outside (0, remainder] refuses typed 422 with ZERO residue) →
  the join-key floor (the provider's payment ref never guessed — typed 422
  when the envelope carried none) → the mirror-anchor floor (the link's
  PROCESSED event's posted receipt — G-73's tie guarantees it; the receipt's
  own rate is the refund journal's anchor, never a parallel rate source) →
  **THE PROVIDER REFUND CALL** (always the explicit major-unit decimal amount
  — the full remainder for a full refund; the provider's refundRef the
  auditable trail) → **THE REVERSAL JOURNAL through the EXISTING posting
  engine on its OWN source key** (`payment_link_refund:{refundId}:post` —
  INV-013 single-use): DR the AR control line (the partner's receivable
  re-opens through the engine's own INV-009 subledger effects — the
  platform's reversal semantics) · CR the settlement cash GL account, at the
  RECEIPT'S OWN RATE (zero FX residual on the mirror) → the cash movement OUT
  (INV-019's substrate) → the link's refund reflection (the cumulative
  markLinkRefunded — the full flip lands in ONE UPDATE) → the audit row.
- **The session-plane route** (`PaymentRefundsController` —
  `POST /api/v1/billing/payment-links/:id/refund`): permission
  `billing.refunds.manage` (the 0169 seeded refunds' own key per D-03's
  one-key-per-area letter) + the `billing.payment_links` feature gate;
  **ROUTE_PERMISSIONS 1,407 → 1,408** (the billing.* namespace rides the
  public mirror — PUBLIC_ROUTE_TABLE 1,328 → 1,329) + the typed error family
  in the ERROR_MODEL filter (the 409 lifecycle floor; the 422 money/join-key
  floors by the default).
- **THE NEVER-DOUBLE-REVERSE FLOOR (acceptance #5's replay arm)**: a refund
  WEBHOOK delivery NEVER posts — the ingest's re-fetch floor records it
  IGNORED (a fully-refunded link reads "refunded" — the not-paid floor
  catches it; a partially-refunded link reads "paid" — the already-paid floor
  catches it), and its replay re-reads the recorded outcome through the
  (provider, event) unique (INV-041's floor) — Σ refund journals never moves;
  G-73's tie holds over the refund world (Σ PROCESSED events − Σ receipts =
  0 — the back-office refund act owns the reversal journal, the ledger never
  lies about the no-op).
- **The catalog rows** (`ENTITY_CATALOG.md` — the payment_links row's refund
  shape + the header's W-102 note; the catalog stays 412).

## THE HONEST CATCHES (three, all caught by this wave's own runs and fixed in the same increment)

1. **The paid-shape floor** (the DB spec's first run — PG 23514 on
   `ck_payment_links_paid_shape`): the 0165 floor `PAID ⇔ paid_at` broke on
   the REFUNDED flip (the link keeps its paid_at — the refund is a POST-PAID
   transition, the stamp its history); re-expressed in 0172 as
   `status IN ('PAID','REFUNDED') ⇔ paid_at`.
2. **The receipts doc-number column** (the anchor probe's first run — PG
   42703): the column is `receipt_no`, never `doc_no`; the probe re-pointed.
3. **`max(uuid)` does not exist** (the spec's figures query — PG 42883): the
   partner column casts to text BEFORE the aggregate.

NOT production approval — تسليم لا قبول.
