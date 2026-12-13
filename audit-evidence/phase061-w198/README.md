# PHASE-061 W-198 (T-06) — THE E-RECEIPTS — the evidence envelope

The wave's own gates, every log same-session at this wave's head
(`e0371243` — the W-197 head). The wave delivers the phase doc's acceptance
#4: **an e-receipt is dispatched by email and by WhatsApp through the
PHASE-041 channel ports with the checkout toggle honored; the dispatch
records (status, retries, fallbacks) appear in the channel message log** —
never a second send path (BR-067).

## The delivery (the wave ledger's own letter)

- **THE HONEST FIFTH SLOT — migration `0216_pos_e_receipt`**: the plan's
  D-01 bound the phase's slots at four (0212–0215, "no fifth slot needed" —
  a claim about TABLE slots). The e-receipt seam demands the OUTBOX
  `source_type` CHECK widened: POS_E_RECEIPT joins the union **10 → 11
  members** (the 0170/0174/0177 ADDITIVE full-union re-expression — never a
  narrowing). DATA-ONLY: zero tables (the catalog 472 UNCHANGED), zero RLS
  rows; the miss disclosed at the migration's own header + the manifest
  comment (the chain **215 → 216**, the migrations.ts pin + the journal +
  the migration spec's own copy extended in the same increment).
- **THE E-RECEIPT SERVICE** (`pos/application/e-receipt-service.ts`): the
  checkout toggle's own writer — NONE|EMAIL|WHATSAPP|BOTH, an absent field
  resolving the tenant's `pos.e_receipt_default` settings row (the D-15
  honest re-bind: a tenant_settings row, NEVER a column; documented
  fail-closed default NONE). Every send rides
  **OutboxService.enqueue** carrying (source_type, source_id) =
  ('POS_E_RECEIPT', the sales invoice's id) — the 056 PAYMENT_LINK
  delivery-evidence precedent: the outbox row IS the dispatch record.
  **THE CONTACT RESOLUTION**: the partner's contacts, primary-first; a
  channel with NO contact on file SKIPS honestly (the audited
  `pos.e_receipt_skipped`). **THE BEST-EFFORT LAW** (disclosed): the sale
  is a POSTED RECEIPT the customer walked out with — every dispatch
  failure is caught + audited (`pos.e_receipt_failed`) and the sale STANDS
  (the deliberate degrade-the-feature-never-the-sale; NOT the W-194
  swallowed-rollback class — the invariants are already satisfied at the
  hook). **THE CONSENT POLICY documented** (the 058 seam's own letter): the
  sends are TRANSACTIONAL — NO consentPurpose is ever declared (an ABSENT
  consent row never widens; a WITHDRAWN marketing row never suppresses a
  receipt) — recorded in the service header, the outbox source-type
  comment, and the settings row's description; the OA-02 assessment +
  POS_RETAIL.md ride their own waves (W-204/W-205).
- **THE TEMPLATES** (`communication/application/template-catalog.ts`): the
  `pos.e_receipt` builtin pair — EMAIL + WHATSAPP × AR/EN (4 rows). The
  SAFE receipt vocabulary only (the port's whitelist law):
  customer_name · invoice_number · invoice_date · total_amount — never
  item lines, never tender references, never card numbers.
- **THE CHECKOUT TOGGLE — THREE pin sites together (D-06)**: the POS
  controller's sale schema (the additive `eReceipt` field) · the
  `PosSaleService.submit` input (the dispatch hook INSIDE the sale's UoW)
  · the contracts' `posSaleCommandSchema` (the offline command carries the
  toggle verbatim — old clients without the field still validate; the
  sync handler passes it through; absent → the tenant default
  server-side).
- **THE COUNTER UI** (`apps/web/components/pos-counter.tsx` + the
  `PosOutboxEntry.sale` mirror + 6 i18n keys ×2): the tender dialog gains
  the e-receipt Select (rendered only when a customer is on the sale — a
  walk-in has no contacts to resolve, the honest floor, never a hidden
  send); the toggle travels with the ONLINE submit + the OFFLINE queued
  payload + the drain (the `Edit & resend` path restores it with the
  cart); the per-sale default NONE resets with the cart at every
  completion path. **i18n 10,208 → 10,214 ×2 AR/EN** (the honest extended
  count — the e-receipt family's first tranche; the plan's ~15-key band
  continues at the panel/screens waves).

## The logs (this session)

- `e-receipt-family-w198.log` — **10 files · 62/62 GREEN**: the W-198
  e-receipt suite itself (6/6 — E1 the toggle honored: the outbox row IS
  the dispatch record, POS_E_RECEIPT × the invoice id, QUEUED, the SAFE
  vocabulary rendered (the invoice number + the date + the total + the
  customer's name), the communication_log timeline row + the dispatched
  audit row · E2 BOTH channels: one outbox row per channel, the WhatsApp
  row body-only · E3 the missing-contact skip: the sale posts, the skip
  audited, ZERO outbox rows · E4 the best-effort law: the non-E.164 phone
  refused at the enqueue's own validation, the failure audited, the sale
  STANDS · E5 the tenant default row drives the absent toggle; its removal
  restores the fail-closed NONE (the honest cleanup) · E6 the explicit
  NONE never enqueues — zero audit noise) — TOGETHER WITH the pos family
  re-proven on the shared sale path (the pos golden 5/5 · the loyalty
  core 8/8 · the loyalty sweep+tiers 6/6 · the gift cards 6/6 · the
  gift-card liability 4/4 · the EXPLAIN budgets 8/8) + the sales goldens
  (golden 10/10 · composites 4/4 · returns 5/5) — the e-receipt hook
  rides every checkout and the whole family stands.
- `chain-from-zero-1.log` + `chain-from-zero-2.log` — **×2 GREEN**: the
  scratch embedded PG applies the FULL chain from zero —
  **CHAIN_216_APPLIED** (applied 216 = journal 216 = schema_version 216)
  · the widened union verified live (members=11, POS_E_RECEIPT=true) ·
  check-rls OK (472 catalog tables) · the scratch stopped clean.
- `api-battery-w198.log` — the FULL api unit battery **117 files ·
  1,471 GREEN** (the standing count) — INCLUDING the re-pinned golden
  effective-configs (below).
- `web-battery-w198.log` — the web unit battery **118 files · 627 GREEN**
  (the standing count; the counter UI + dictionary additions hold).
- `contracts-battery-w198.log` — the contracts battery **60 GREEN** (the
  standing count; the additive posSaleCommandSchema field holds).
- `typecheck-w198.log` + `typecheck-web-w198.log` — api + web typecheck
  GREEN (exit 0, the heap ceiling 2560; contracts typecheck exit 0 in the
  session transcript).
- `lint-w198.log` + `lint-web-w198.log` — api + web lint GREEN (exit 0,
  zero output; contracts lint exit 0 in the session transcript).
- `id-ledger-w198.log` — **0 errors**: implemented **G 78 · INV 44 ·
  BR 108** (unchanged this wave — no new ids; the wave rides the 0215
  `pos.e_receipts` key seeded at W-193).
- `drift-w198.log` — **459 = 459** zero-drift (no new permission keys
  this wave).
- `docs-validate-w198.log` — **35/35 PASS**.
- `i18n-w198.log` — **10,214 = 10,214 BY BOTH COUNTS** (the +6 ×2
  e-receipt counter keys — the honest extended count from the standing
  10,208).
- `mobile-i18n-w198.log` — the mobile parity unchanged (371 = 371).

## The honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE GOLDEN PIN FAMILY (the W-189 pin-site law, honored at the same
   increment)**: the new `pos.e_receipt_default` SETTINGS_REGISTRY key
   lands in EVERY tenant's policy map as a platform default, so the
   golden effective-configs' 37 pinned resolved_hash values ALL moved —
   the first battery run surfaced 38 failing tests (37 pins + the §5
   shape family). ALL 37 pins re-pinned by re-running the compose
   pipeline over the post-0216 fixtures (the recorded re-pin procedure —
   a temp probe script, run once, deleted), with the dated PHASE-061
   W-198 review note at the spec's notes head (the 044 T-08 / 045 T-11 /
   053 W-57 all-moved precedent); the battery re-proven **1,471 GREEN**
   with the spec 41/41.
2. **THE CHAIN-SCRIPT RESOLUTION CLASS (environmental, disclosed)**: the
   session's first chain-from-zero attempt imported `embedded-postgres`
   bare from THIS evidence folder (ERR_MODULE_NOT_FOUND — the package
   lives in apps/api's node_modules); re-bound to the W-193
   `createRequire` resolution shape (resolve against
   apps/api/package.json) — the class the W-193 script already pinned;
   both runs re-proven GREEN in the repaired shape.

## NEXT

W-199 (T-07 — THE EXTERNAL POS API): `pos_api_tokens` (the
issue/revoke/rotate acts + the rate limiter) + the order-push endpoint
(PUBLIC_ROUTES 31 → 32 + the token plane + Idempotency-Key + the payload
contract) + the submit-seam integration (never a second sale path) + the
typed error family in the filter + the DB spec.
