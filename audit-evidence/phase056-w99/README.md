# PHASE-056 W-99 — THE PROVIDER ADAPTERS — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs.

| Check | Result | Log |
|---|---|---|
| The api unit battery | **100 files · 1,261/1,261 GREEN** (+1 file · +11 tests: the payments adapters' battery) | `unit-api.log` |
| typecheck (forced, 0 cached) | **8/8 clean** | `typecheck.log` |
| lint (forced, 0 cached) | **8/8 clean** (after the wave's honest catch below) | `lint.log` |
| depcruise | **clean — 2,563 modules · 19,407 dependencies** (+4: the payments port + the adapters + the module + the battery) | `depcruise.log` |
| id-ledger | **0 errors** | `id-ledger.log` |
| docs:validate | **35/35** | `docs-validate.log` |

## THE WAVE'S DELIVERY (T-04 — the DR-002 adapter set behind the payments port)

- **The payments port** (`modules/payments/domain/payments-port.ts`): the
  tenant invoice-collection plane (the PHASE-014 platform-billing port stays
  untouched — its own subscription plane): `createPaymentLink` ·
  `refundPayment` · `fetchPaymentLink` (the callback-verification floor —
  never trust the callback alone: the authoritative re-fetch through the
  authenticated API) + **the fake authority** (the documented-shape harness —
  the fake-eta pattern: the documented Moyasar invoice-object shapes
  in-process, zero live-endpoint knowledge).
- **The Moyasar adapter** (the PRODUCTION CANDIDATE): the documented REST —
  `POST /v1/invoices` (the smallest-currency-unit amounts per the documented
  examples 1.00 SAR = 100 · 1.00 KWD = 1000; the `callback_url`/`success_url`/
  `back_url`/`expired_at` shapes; the documented basic-auth secret-key
  convention) · the payment refund operation · the authoritative invoice
  re-fetch.
- **The Tap adapter** (sandboxed): the documented Charges API — `POST
  /v2/charges` (the bearer sk_test/sk_live convention — the test-mode key IS
  the sandbox; the required amount/currency/customer/source/redirect shapes;
  the hosted `transaction.url` checkout page) · the refunds API · the
  authoritative charge re-fetch.
- **The configured-base adapters** (hyperpay · paytabs — sandboxed): the
  documented hosted-checkout PATTERN behind env-configured bases — **the
  placeholder-port law**: their API portals are JS-rendered marketing shells
  (not statically fetchable — the captures at phase056-w98); NO wire endpoint
  fabricated from memory; the unconfigured base refuses typed, naming the
  DR-002 pre-production checklist (the exact wire-field validation rides
  checklist item 1 with the owner's account credentials).
- **The battery** (`__tests__/payments-adapters.spec.ts` — 11 tests): the
  documented smallest-currency-unit convention (SAR 2dp · KWD 3dp + the money
  floor) · **the fake-authority e2e** (acceptance #2's adapter arms: issue →
  hosted checkout → the authoritative re-fetch → the full refund → the
  partial refund leaving the invoice paid — the never-over-refund floor at
  the service) · the Moyasar request-construction + response-parsing arms
  (the documented body verbatim against the fetch stub) · the Tap arms · the
  configured-base refusal + pattern arms.
- **The wiring**: the payments module (the adapter registry from the env
  configuration) into app.module; the env schema (+8 documented keys: the
  bases + the credentials — the production-candidate base defaults to the
  documented `https://api.moyasar.com`; the configured-base pair defaults to
  empty — the placeholder-port law) + `.env.example` documentation.

## THE HONEST CATCH (caught by this wave's own lint run, fixed in the same increment)

- **The ADR-0009 class**: the minor-unit conversion helpers were first
  written with `Math.round`/`Math.trunc` (the floating-point rounding law);
  rewritten on the domain-core `Money` decimal helpers (`Money.fromString →
  toMinorUnits(): bigint` / `Money.fromMinorUnits → format()`) with the
  money floor (strictly positive amounts) and the wire floor (integer minor
  units — a fractional value refuses typed). The lint's own law disclosed.

## THE HONEST LIMITS (recorded in the adapters' own headers)

- The adapters' live sandbox validation rides the DR-002 pre-production
  checklist item 1 (the owner's account credentials) — the W-99 proofs run
  against the DOCUMENTED wire shapes (the fetch-stub arms assert the
  documented request bodies verbatim; the fake authority exercises the
  documented ladders end to end); never a fabricated live call.
- The PCI floor: hosted checkout only — every adapter returns the
  provider's hosted URL; no card data ever transits the platform.
