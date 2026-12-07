# DR-035-01 — Scheduled reports: CLOSED WITH CODE at PHASE-057 (W-120)

> **Status:** ACCEPTED (decision: CLOSED-WITH-CODE at PHASE-057 W-120, dated
> 2026-12-07 — the F-7 closure delivered; the PHASE-025-era "delivered"
> classification was RETRACTED 2026-11-10, then EARNED BACK with code) ·
> **Owner:** Product Owner · **Updated:** 2026-12-07 ·
> **Date:** 2026-11-10 (opened + decided in-phase, PHASE-035 T-07; closed
> with code at PHASE-057 W-120) · **Approver:** Product Owner ·
> **Source:** [PHASE-035](../../implementation/phases/PHASE-035.md) §2 item 6 (the
> silent-deviation resolution slot) ·
> **Related:** audit
> [§5.2 F-7](../../planning/gap-analysis/PROJECT_EVALUATION_2026-11-10.md) ("the most
> significant silent deviation"), [PHASE-057](../../implementation/phases/PHASE-057.md)
> (BI & Analytics), [REPORT_CATALOG §14](../../reporting/REPORT_CATALOG.md),
> [PERFORMANCE_TEST_PLAN §8](../../testing/PERFORMANCE_TEST_PLAN.md) (O-1),
> [SUBSCRIPTION_AND_ENTITLEMENTS §2](../../product/SUBSCRIPTION_AND_ENTITLEMENTS.md)

## Context

`reporting.scheduled_reports` (التقارير المجدولة — scheduled generation + email
delivery) is documented as a priority-3 feature with phase column `025` in
[FEATURE_CATALOG §12](../../product/FEATURE_CATALOG.md),
[SCOPE_AND_NON_GOALS](../../SCOPE_AND_NON_GOALS.md) listed it as a deliberate deferral
that "must be completed by PHASE-025", and
[SUBSCRIPTION_AND_ENTITLEMENTS §2](../../product/SUBSCRIPTION_AND_ENTITLEMENTS.md)
grants the key to the **enterprise** plan only. Read together, the docs claimed a
delivered PHASE-025 feature.

The 2026-11-10 audit (§5.2 **F-7** — "the most significant silent deviation" it found)
found **no code**: no `report_schedules` table, no scheduler service, no API route,
no scheduling field on `report_runs` — and the granted key has **no consumer**. Grep
at record time confirms it: the only occurrences of `reporting.scheduled_reports` in
`apps/` are the dependency map in
`configuration/domain/feature-catalog.ts`, the 0008 plan seed
(`0008_platform_seeds.sql`, the enterprise grant), and test fixtures mirroring that
seed — bookkeeping, not behavior. Nothing schedules, runs, or delivers anything.

What was always honest: [REPORT_CATALOG §14](../../reporting/REPORT_CATALOG.md) speaks
seam-language ("Subscriptions (post-MVP seam): scheduled runs land through the pg-boss
schedule + notification email adapter described in PRINTING_AND_EXPORT §7; contracts
need no changes") — no retraction needed there; the seam statement stays true.

## Options

| Option | Consequences |
|--------|--------------|
| **A. Ship a minimal scheduler inside PHASE-035** | Closes F-7 with code, but grows the truth-restoration phase (whose §2 explicitly scopes it out: "scheduled-reports implementation (057)"); a rushed scheduler competes with PHASE-057's governed scheduling/alerting design and duplicates it |
| **B. DEFER to PHASE-057; preserve the enterprise grant key; retract the delivered claim** | The documentation matches the code the same day; PHASE-057 (BI & Analytics — report alerts, subscriptions, KPI engine) gets the scheduling surfaces with their natural owning phase; the entitlement contract is untouched |
| **C. Remove the key from the enterprise plan** | Would make the docs "consistent" by breaking the entitlement contract: removing a granted key is a breaking plan change (the additive-activation discipline — grants may grow, never silently shrink), and PHASE-057 would have to re-add it |

## Decision

**Option B** was executed in full, and the consumer the key awaited has now
shipped: `reporting.scheduled_reports`'s enterprise-plan grant key resolved
to the PHASE-057 `analytics.self_service` flag + `analytics.schedules`
permission surface (the 0179 grants) — the schedule store, the cron delivery
engine, and the routes exist as code at PHASE-057 W-120 (T-05):

- `report_schedules` (migration 0177): the cron register — the 5-field
  expression validated by cron-parser at the CRUD seams, the IANA timezone,
  the EMAIL/WHATSAPP channel set, the frozen parameter snapshot, the due
  axis, the honest last-status record.
- **The scheduled-delivery engine** (`apps/api/src/modules/analytics/`):
  `application/schedule-service.ts` (the SC- numbering, the fire path, the
  per-tenant sweep body with per-schedule isolation) +
  `infrastructure/schedule-delivery-sweep.job.ts` (the pg-boss every-minute
  queue `analytics.report-schedule-sweep`, the entitlement gate, the
  degraded-boot registration) + `application/schedule-artifact.ts` (the
  builder result rendered through the reporting module's OWN CSV/XLSX/PDF
  renderers) + `presentation/schedule.controller.ts` (SIX session-plane
  routes on the 0179-seeded `analytics.schedules` key; ROUTE_PERMISSIONS
  1,444 → 1,450).
- **The dispatch**: per recipient per channel through the PHASE-041
  OutboundChannelPort (sourceType `REPORT_SCHEDULE`, the retry ladder
  1→5→25min owned by the outbox) — the acceptance #2 demo-of-record runs
  end-to-end in the DB suite (`src/__db__/analytics/schedule-delivery.db.spec.ts`,
  6 specs GREEN: fires on time → the run row linked to its schedule with
  its artifact → EMAIL AND WhatsApp delivered with retry evidence → the
  per-recipient delivery ledger on `report_runs.delivery`).

## Consequences

- [FEATURE_CATALOG §12](../../product/FEATURE_CATALOG.md) row corrected: phase column
  `025` → `057 (DEFERRED — DR-035-01, linked)`; priority stays 3. **The closure
  note (2026-12-07): delivered at PHASE-057 W-120 — the column's honest reading
  is now `057 (DELIVERED — DR-035-01 closed-with-code)`; the FEATURE_CATALOG
  row's own update rides the W-128 docs wave with the catalog's dated note.**
- [SUBSCRIPTION_AND_ENTITLEMENTS §2](../../product/SUBSCRIPTION_AND_ENTITLEMENTS.md)
  enterprise column annotated: the key is kept, its consumer ships with PHASE-057
  — **the consumer HAS NOW SHIPPED (the 0179 `analytics.self_service` plan
  grants + the W-120 delivery engine).**
- [PERFORMANCE_TEST_PLAN §8](../../testing/PERFORMANCE_TEST_PLAN.md) option **O-1**
  ("feature flags disable/reduce: scheduled reports, bulk exports, non-essential
  dashboard widgets") is no longer a no-op for scheduled reports: the
  `analytics.self_service` flag (0179 §2) gates the delivery routes and the
  sweep's per-tenant arm — the O-1 scheduled-reports example is now a real,
  flippable flag as of PHASE-057 W-120.
- **PHASE-057 intake registered the scheduling surfaces against this record**:
  the schedule store (`report_schedules`, 0177), the scheduler/delivery job
  (`analytics.report-schedule-sweep`), and the permission consumer
  (`analytics.schedules` — the 0179-seeded key, the DR's original
  `reporting.schedule.manage` intent resolved onto the BI-plane surface) —
  and the acceptance criterion #2 references this record (closed at W-120).

## References

- [PHASE-035](../../implementation/phases/PHASE-035.md) §2 item 6 — the
  silent-deviation resolution scope this record executes.
- [PHASE-057](../../implementation/phases/PHASE-057.md) — BI & Analytics, the owning
  phase for the scheduler and its consumer.
- Audit [§5.2 F-7](../../planning/gap-analysis/PROJECT_EVALUATION_2026-11-10.md) —
  the finding this record resolves.
- [REPORT_CATALOG §14](../../reporting/REPORT_CATALOG.md) — the already-honest seam
  language (no change required).
