# PHASE-057 W-118 (T-03) — THE BUILDER EXECUTOR — evidence envelope

Delivered 2026-12-07 (the standing order honored — this step pushed at its own
commit).

## The delivery

- **The executor** `apps/api/src/modules/analytics/application/dataset-executor.ts`
  (D-03): EXPLAIN first (FORMAT JSON — never ANALYZE, never a double
  execution), the fail-closed `checkBudget` (the typed
  `analytics/budget-exceeded` naming the dataset's OA-06 budget), then the
  execution under the transaction-local statement_timeout — plus the canonical
  params hash (the run ledger's idempotency key half).
- **The store** `infrastructure/analytics.store.ts`: the definitions CRUD +
  the builder run rows on the SHARED report_runs ledger (report_key =
  `builder:{definitionId}`) + `parameterizedSql` (every VALUE a bound drizzle
  parameter — the raw-SQL ban's own spine) + **THE OWN-TRANSACTION DISCIPLINE**
  (the bank-feeds 0168 law, carried): the run row commits BEFORE the
  execution; the SUCCEEDED/FAILED terminal transitions commit in their OWN
  transactions — the honest failure record SURVIVES the caller's rollback.
- **The service** `application/builder-service.ts`: the definitions CRUD
  (RD- numbering through the platform's NumberingService — CC-03 atomic
  sequences) + the run orchestration (the structured parameter overrides ride
  the SAME whitelist validation) + the ad-hoc live preview; the raw-SQL ban
  re-validated at EVERY seam (create/update/run).
- **The controller** `presentation/analytics.controller.ts` + the module
  (registered in app.module): the NINE session-plane routes (datasets · query
  preview · reports CRUD · run · runs) — all on the 0179-seeded
  `analytics.report_builder` key + the `analytics.self_service` flag.
- **ROUTE_PERMISSIONS 1,428 → 1,437** (nine rows, the dated count note).
- **The DB spec** `src/__db__/analytics/builder.db.spec.ts` (SEVEN specs): the
  CRUD + re-run with different parameters (acceptance #1 — the RD- numbering,
  the wire major-unit strings verbatim, the EXPLAIN-within-budget evidence);
  THE RAW-SQL BAN at the create seam (unknown ids typed; the injection-shaped
  VALUE rides a parameter and matches nothing); the OA-06 budget law (the hot
  path within budget + the fail-closed typed arm); the POS channel pin (the
  scope-condition law); the sales_by_item join graph; the disallowed-operator
  typed failure RECORDED in the ledger (the never-mask law).

## The gates at the wave head

| Check | Result | Log |
|---|---|---|
| the builder DB spec | 7/7 GREEN | `builder-db-w118.log` |
| the identity-flows suite (the route × role checklist over the nine new routes + the 416 pin) | 21/21 GREEN | `builder-db-w118.log` |
| the api unit battery | 106 files · 1,341/1,341 GREEN | `builder-db-w118.log` |
| typecheck + lint @erp/api (forced) | GREEN + GREEN (the ADR-0009 catch below) | the wave envelope |

## The honest catches (this wave's own — caught, fixed in the same increment)

1. **The ADR-0009 lint class (the 056 W-99 catch, repeated by the same rule):**
  the executor's error message used `Math.round` and the store's
  statement_timeout used `Math.floor` — caught by the wave's own lint run;
  rewritten (the raw estimate in the message; the registry's integer budget
  interpolated as declared).
2. **The 25P02 run-ledger catch:** the first DB spec run RED —
  `ck_report_runs_finished_requires_started` (the inline run row needs
  started_at before the terminal transition) — fixed with the lifecycle's
  started_at + the own-transaction restructure below.
3. **THE OWN-TRANSACTION DISCIPLINE (the W-101 class, caught by the never-mask
  spec arm):** the first failure-recording path wrote the FAILED terminal in
  the CALLER's ambient transaction — rolled back with it, the failure record
  LOST. Restructured on the bank-feeds 0168 law: the run row commits BEFORE
  the execution, the terminal transitions commit in their OWN transactions —
  the failure record survives (the spec's never-mask arm proves it).
4. **The identity-flows 416 pin (the same class as the wave's drift-spec
  copy):** the seed-catalog pin 410 → 416 with the dated comment — caught RED
  by the route-checklist run, fixed in the same increment.
