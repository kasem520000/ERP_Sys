# PHASE-056 W-105 — THE STORE ORDER STAGING — evidence envelope

Delivered 2026-12-06 (the standing order honored — this step pushed at its own
completion). The wave's own logs, this session's own runs.

| Check | Result | Log |
|---|---|---|
| The 173-chain from zero — run 1 | **CHAIN_173_APPLIED — schema_version=173 · journal=173 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-1.log` |
| The 173-chain from zero — run 2 (السلسلة من الصفر مرتين) | **CHAIN_173_APPLIED — schema_version=173 · journal=173 · [check-rls] OK — 412 catalog tables · SCRATCH_STOPPED exit=0** | `chain-from-zero-2.log` |
| check:rls standalone | **OK — 412 catalog tables** (zero new tables — the 0166 staging register shipped at W-97; this wave is the register's FIRST writer) | `check-rls.log` |
| The TEN standing isolates standalone (the pre-isolation mandate, honored FIRST) | **10/10 GREEN** (soak · fcm · email · the cmms sweep · the quality calibration sweep · the trade expiry sweep · the workflow escalation sweep · the treasury guarantees sweep · the tax obligation-reminder sweep · the webhook delivery retry sweep) | `db-isolate-*.log` |
| The integrations family (this wave's own DB spec + the W-104 connections family) | **25/25 GREEN** (the W-104 connections 13 + this wave's staging 12: the import ladder (SKU exact · name+price at the floor · the unmatched → REVIEW · the price drift → REVIEW) · the idempotent re-import (zero duplicate rows) · the SERVER-DECISION conflict (the previous payload preserved) · the conservative floor (a system-context import NEVER stamps MATCHED) · the never-auto-post refusal (the unmatched SKUs disclosed) · the human resolution (the MANUAL rule + the reviewed stamps) · the already-matched refusal · the CONFLICT refusal · the A7 no-oracle · the REAL draft mapping through the EXISTING service (a DRAFT — posting a human act) · the idempotent re-mapping · the foreign-currency floor) | `db-integrations-family.log` |
| The route-registry-affected folders (the scope-label law — +5 routes) | **identity-flows · readonly-sweep · public-auth · openapi-parity · cdc-streams · reservation-protection GREEN** | `db-*.log` |
| The api unit battery | **105 files · 1,323/1,323 GREEN** (+1 file · +11 tests: the confidence ladder's own law + the raw-line name extraction + the financial fingerprint's key-order safety) | `unit-api.log` |
| typecheck (forced, 0 cached) | **8/8 clean** | `typecheck.log` |
| lint (forced, 0 cached) | **8/8 clean** | `lint.log` |
| depcruise | **clean — 2,598 modules · 19,674 dependencies** (+6 — the staging rail) | `depcruise.log` |
| permissions drift | **410 = 410** (no keys this wave — the 0169 eight stand; the routes bind the seeded integrations.staging.manage) | `permissions-drift.log` |
| docs:validate | **35/35** | `docs-validate.log` |
| id-ledger + self-test | **0 errors — implemented G 74 · INV 41 · BR 108** (unchanged — no canon identifier this wave) | `id-ledger.log` |
| i18n AR/EN parity | **8,436 = 8,436, no empty values** (no delta — the web plane is W-110) | `i18n-parity.log` |
| manifests | **13/13 valid** | `manifests.log` |

## THE WAVE'S DELIVERY (T-10 — D-11's staging rail)

- **The staging store** (`infrastructure/store-order-staging.store.ts` — the
  0166 staging register's ONLY writer): the UPSERT-BY-NATURAL-KEY surface
  (the find-by-natural-key probe + the PENDING insert), the SERVER-DECISION
  conflict flag (the previous payload preserved in conflict_detail), the
  REVIEW transition (the below-floor queue), the human resolution (the
  reviewed stamps + the resolved summary), and the DRAFTED transition (the
  draft-invoice link — a DRAFTED row is still a DRAFT).
- **The staging service** (`application/store-order-staging.ts`):
  - THE IMPORT (the Idempotency-Key batch discipline carried verbatim — the
    PHASE-023 T8 law): the pull through the connection's channel port (the
    W-104 seam — the unsealed credential never leaves the integrations
    module) → the upsert-by-natural-key (a NEW order inserts PENDING then
    runs the match; an UNCHANGED re-import is skipped; a CHANGED financial
    re-import flags CONFLICT — ADR-0012, never last-write-wins) → the
    connection's own resume point (the cursor + the last successful pull).
  - THE ITEM MATCH RULES (D-11's ladder): SKU-exact (1.0) → barcode-exact
    (0.9) → name+price (0.6 — the item's own name exact + the base price
    exact; a name match with a drifting price is 0.4 — BELOW the floor, the
    queue); the CONFIDENCE FLOOR is the documented constant 0.6.
  - THE NEVER-AUTO-POST FLOOR: any line below the floor lands the row
    REVIEW — the draft mapping REFUSES until a human decides. The MATCHED
    stamp: a session-plane import (actor present) stamps the row (the
    operator's batch act — the audit + the import response disclose the
    summary); a SYSTEM-CONTEXT import (actor null) NEVER stamps — the
    all-matched row queues REVIEW (the conservative floor, never a
    fabricated human review — proven by the spec's system-context arm).
  - THE RESOLUTION (the human decision): every below-floor line maps to
    exactly one item → MATCHED with the resolving human's stamps (the
    MANUAL rule, confidence 1.0); the already-matched lines refuse typed;
    the CONFLICT rows refuse typed.
  - THE DRAFT MAPPING through the EXISTING SalesInvoiceService (never a
    parallel writer): MATCHED → a CREDIT DRAFT (the order's own lines +
    prices; the operator's customer + branch decisions; the foreign
    currency requires the operator's exchange rate — a human decision,
    never a guessed rate) → DRAFTED with the draft-invoice link. POSTING
    IS A HUMAN ACT (the draft's own submit path — proven by the spec's
    DRAFT assertion).
- **The session-plane routes** (`presentation/store-order-staging.controller.ts`
  + `route-permissions.ts`): POST `/api/v1/integrations/staging/imports` ·
  GET `/api/v1/integrations/staging` · GET `/:id` · POST `/:id/resolve` ·
  POST `/:id/map-draft` — ROUTE_PERMISSIONS 1,414 → 1,419 (+5); permission
  `integrations.staging.manage` (the 0169 seeded key, owner-only) + the
  `integrations.commerce` feature gate (the 0169 seeded flag).
- **The cross-module probes** (the 0027 infrastructure-level existence-read
  precedent): the items probes (by id/SKU/barcode/name) + the branches +
  the base-currency reads — read-only, never a cross-module write.

## THE HONEST CATCHES (two, caught by this wave's own runs and fixed in the same increment)

1. **The resolveMatch row-level ordering** (the spec's own first run): a
   MATCHED row hit the row-level REVIEW refusal before the line-level
   already-matched validation could surface its own typed reason — the
   row-level refusal now leads with its OWN typed message ("already
   matched") so the operator sees the honest reason, never a misleading
   REVIEW refusal on a matched row.
2. **The numeric scale in the draft assertion** (the same run): the
   invoice line's qty returns at its own 6dp scale ("2.000000" — the
   numeric column's shape); the spec's comparison moved to the numeric
   value (never a string-shape assumption).

NOT production approval — تسليم لا قبول.
