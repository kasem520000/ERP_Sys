# PHASE-057 W-119 (T-04) — THE KPI ENGINE — evidence envelope

Delivered 2026-12-07 (the standing order honored — this step pushed at its own
commit).

## The delivery

- **The service** `apps/api/src/modules/analytics/application/kpi-service.ts`
  (D-08): the definitions CRUD (KPI- numbering, the dataset/measure
  closed-catalog validation, THE WINDOW-PAIR LAW — both refs resolve on the
  dataset or neither) + `materializeKpiSnapshot` (the value = the dataset's
  OWN aggregation over the period window through the executor — the DATA-SLOT
  law; a failure records FAILED + the readable error_detail — NEVER a silent
  zero) + `materializeAllKpis` (the sweep body — per-KPI isolation, one
  failure never kills the batch) + `kpiSeries` (the snapshots ascending — the
  tiles' spark source).
- **The store** (0178's registers): the definitions CRUD + `upsertKpiSnapshot`
  (the recompute REPLACES the period's snapshot through the uq (tenant, kpi,
  period_start) — nothing accumulates) + the snapshot listings.
- **The sweep job** `infrastructure/kpi-snapshot-sweep.job.ts` (the
  scorecard-sweep shape verbatim): the nightly pg-boss queue
  `analytics.kpi-snapshot-sweep` (02:20 UTC), per-ACTIVE-tenant `withTenant`
  scopes, the analytics.self_service entitlement gate, the degraded-boot
  registration.
- **The controller** `presentation/kpi.controller.ts` — SEVEN session-plane
  routes (kpis CRUD + the manual materialization trigger + the trend series)
  on the 0179-seeded `analytics.kpi_engine` key + the
  `analytics.self_service` flag. ROUTE_PERMISSIONS 1,437 → 1,444.
- **The DB spec** `src/__db__/analytics/kpi-engine.db.spec.ts` (FOUR specs) +
  the shared fixtures module (`src/__db__/analytics/fixtures.ts` — the
  dedicated analytics tenant's idempotent seeded book, both specs riding it).

## The gates at the wave head

| Check | Result | Log |
|---|---|---|
| the analytics DB specs (builder + kpi) | 2 files · 11/11 GREEN | `kpi-db-w119.log` |
| the identity-flows suite (the route × role checklist over the seven new routes) | 21/21 GREEN | `kpi-db-w119.log` |
| the api unit battery | 106 files · 1,341/1,341 GREEN | `kpi-db-w119.log` |
| typecheck + lint @erp/api (forced) | GREEN + GREEN | the wave envelope |

## The honest notes

- The current-period-so-far semantics (the trend law's own finding): JAN 15's
  window [Jan 1, Jan 15] carries the Jan 10 invoice only — the value is the
  dataset's own aggregation over the window, never a lookahead; the spec's
  dated note records it.
- The standalone-boot catch: the KPI spec's first standalone run RED — the
  tenant seed lived in the builder spec (the suite's order discipline); fixed
  by extracting the shared idempotent fixtures module both specs ride.
