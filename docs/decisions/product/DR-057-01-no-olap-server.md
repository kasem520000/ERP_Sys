# DR-057-01 — No standalone OLAP server (R-12): the pivot engine over governed datasets is the cube-equivalent

> **Status:** ACCEPTED (decided in-phase at PHASE-057 W-128 — T-13, dated
> 2026-12-08; the boundary recorded with the phase's docs wave) · **Domain:**
> product/BI architecture boundary · **Phase:**
> [PHASE-057](../../implementation/phases/PHASE-057.md) (BI & Analytics, CR-27)
> **Owner:** Product Owner · **Approver:** Product Owner · **Source:**
> [PHASE-057](../../implementation/phases/PHASE-057.md) §2 item 10 (the
> boundary decision records) · **Related:**
> [ANALYTICS_DATASETS.md](../../reporting/ANALYTICS_DATASETS.md) (the governed
> registry contract), [REPORTING_ARCHITECTURE.md](../../reporting/REPORTING_ARCHITECTURE.md)

## Context

The BI & Analytics phase (CR-27) introduces the self-service report builder
over a governed dataset registry. A classical enterprise BI stack would pair
this with a standalone OLAP server (an Analysis Services / ClickHouse /
Apache Druid class component) holding pre-aggregated cubes. The platform's
scale posture — shared-schema multi-tenancy with RLS, a modular monolith,
zero externally-hosted analytical state ([ADR-0001](../../architecture/ADR/ADR-0001-modular-monolith.md),
[ADR-0005](../../architecture/ADR/ADR-0005-multi-tenancy.md)) — makes a second
analytical engine a new isolation boundary, a second deployment surface, and
a second data-ownership plane, with no workload at this platform's scale that
demands it.

The roadmap requirement R-12 names the pivot/cross-tab + drill-down +
drill-through pack; nothing in R-11…R-14 requires server-side cubes.

## Options

| Option | Consequences |
|--------|--------------|
| **A. Standalone OLAP server (cube engine beside the OLTP store)** | A second analytical engine: new tenant-isolation boundary (every cube row carries the tenant axis), new replication/ETL path (cubes diverge from the registers — the DATA-SLOT law's own contradiction), new operational surface (another deployable, another failure mode), at this platform's scale with no workload demanding it |
| **B. The pivot engine over the GOVERNED datasets (the cube-equivalent)** | The dataset registry (D-01) + the assembly law (D-02) + the OA-06 budgets (D-03) deliver the cube's honest equivalents: dimensions = the whitelisted grouping expressions, measures = the whitelisted aggregates, hierarchies = the declared drill-down graphs, and the pivot/cross-tab runs client-side over the executor's grouped rows (W-123). One engine, one isolation plane, every figure the owning module's own read |
| **C. Defer the decision and ship the builder without pivot support** | Leaves R-12's rendering pack unmet and the phase's acceptance #1/#8 half-delivered; the pivot demand is current, not speculative |

## Decision

**Option B** — no standalone OLAP server, now or as a standing commitment. The
cube-equivalent is the pivot engine over the governed datasets:

1. **The governed registry IS the dimension/measure catalog** — every
   dimension, measure, filter, and join is a whitelisted, reviewed-like-code
   declaration in the DATASETS registry
   (`apps/api/src/modules/analytics/registry/datasets.ts`); there is no
   cube definition surface beside it.
2. **The executor's grouped rows ARE the aggregation layer** — the builder
   executes parameterized picks inside the tenant's RLS session under the
   OA-06 budget law (EXPLAIN-first, `statement_timeout`), and the web pivots
   client-side (W-123's cross-tab). Drill-down re-runs with a finer
   whitelisted dimension; drill-through lands on the owning module's screen
   (PP-21).
3. **No new isolation plane** — tenant isolation stays the database's RLS
   session GUC (A1–A10); there is no second analytical store to protect.
4. **The reconsider trigger** — a measured workload where the governed-dataset
   executor's budget law cannot hold (per-tenant analytical query volume
   materially degrading the OLTP plane) reopens this record, never a
   speculative scale claim.

## Consequences

- The phase's docs (REPORT_CATALOG §13's PHASE-057 row,
  [ANALYTICS_DATASETS.md](../../reporting/ANALYTICS_DATASETS.md)) record the
  governed-dataset law as the standing contribution contract.
- The out-of-scope fence in the phase doc ("OLAP server
  (decision-recorded)") resolves to this record; a future OLAP proposal must
  supersede it with a new dated DR naming the measured workload.
- The KPI engine's materialized snapshots (W-119) remain the platform's own
  pre-aggregation surface — inside the one store, never a second engine.

## References

- [PHASE-057](../../implementation/phases/PHASE-057.md) §2 item 10 — the
  boundary slot this record fills.
- [ANALYTICS_DATASETS.md](../../reporting/ANALYTICS_DATASETS.md) — the
  governed registry contract (D-23).
- [ADR-0001](../../architecture/ADR/ADR-0001-modular-monolith.md) ·
  [ADR-0005](../../architecture/ADR/ADR-0005-multi-tenancy.md) — the single-deployable
  + shared-schema RLS posture this decision preserves.
