# PHASE-057 W-117 (T-02) — THE FOUNDATION — evidence envelope

Delivered 2026-12-07 (the standing order honored — this step pushed at its own
commit). The 056 W-97 pattern carried: every constant moves in ONE increment.

## The delivery

- **Migrations 0176–0179** (the master plan's four slots, bound at
  implementation start per §0b): `0176_reporting_core.sql` (report_definitions,
  report_views, report_shares, dashboard_layouts) · `0177_reporting_delivery.sql`
  (report_schedules, report_alerts, THE report_runs EXTENSION — schedule_id +
  delivery, additive-only; the ADDITIVE outbox source_type widening +REPORT_SCHEDULE
  +REPORT_ALERT, the union 8 → 10; the ADDITIVE notifications category widening
  +analytics, both domains, the union 22 → 23) · `0178_kpi_engine.sql`
  (kpi_definitions, kpi_snapshots) · `0179_analytics_grants.sql` (the DATA-ONLY
  grants block — the SIX analytics.* keys + the analytics.self_service plan grants).
- **The Drizzle mirror**: `schema.ts` — the EIGHT pgTable exports + the reportRuns
  extension columns (scheduleId + delivery), every constraint/index name mirroring
  the SQL 1:1.
- **ENTITY_CATALOG.md**: the EIGHT rows + the header changelog (412 → 420).
- **The permissions**: AUTHORIZATION_MATRIX.md §3.33 (the six keys, the
  BI-admin role grants, the entitlement/authorization divergence letter) +
  PERMISSION_SEED_MIGRATIONS extended in the SAME change + the drift spec's own
  copy extended in the SAME increment (the W-113 api-key-lifecycle-pin lesson,
  caught RED by the battery first, fixed here).
- **The feature flag**: FEATURE_DEPS (analytics.self_service → []) +
  FEATURE_CATALOG.md's PHASE-057 pack section + the 0179 §2 plan grants.
- **The isolation triple in the SAME increment** (the W-95/W-97 lesson): the 8
  registry rows (the six authored-content tables carrying deleteGranted — the
  A5 policy-confined-delete arm) + the fixtures + OWN_ROW + MISMATCHED_INSERT
  (the 5700000N id block).
- **The vocabulary widenings' code twins**: OutboxSourceType (+REPORT_SCHEDULE
  +REPORT_ALERT) + NotificationCategory (+analytics) + the cmms-schema standing
  proof's enumeration + dated note (the new member carried in the same
  increment).

## The gates at the wave head

| Check | Result | Log |
|---|---|---|
| THE 179-CHAIN FROM ZERO | **TWICE GREEN** (schema_version=179 · journal=179:0179_analytics_grants · check-rls OK — **420 catalog tables** both runs) | `chain-from-zero-{1,2}.log` |
| check:permissions-drift | **416 = 416 — ZERO DRIFT** (410 → 416, the +6 keys) | `identity-isolation-w117.log` |
| the identity-isolation suite | **2,376/2,376 GREEN** (the A1–A10 family × the 8 new tables — the fixtures + OWN_ROW + MISMATCHED_INSERT + the A5 delete-granted arm) | `identity-isolation-w117.log` |
| the cmms-schema standing proof | 32/32 GREEN (the 23-member category union, both domains) | `identity-isolation-w117.log` |
| the api unit battery | 106 files · **1,341/1,341 GREEN** | the wave envelope |
| typecheck + lint @erp/api (forced) | 8/8 + GREEN | the wave envelope |
| docs:validate | 35/35 | the wave envelope |
| check:id-ledger | 0 errors (no reservations this phase — لا كتابة خارجها) | the wave envelope |

## The honest catches (this wave's own — caught, fixed in the same increment)

1. **The drift spec's own copy lag** (the W-113 api-key-lifecycle-pin class,
   exactly): the battery's first run RED — the permissions-drift spec re-declares
   the seed-migrations list and lagged the 0179 entry. Fixed in the same
   increment (the spec's copy + the dated note).
2. **The A5 delete-granted arm**: the first isolation run RED on the six
   authored-content tables — the DELETE grant needs the registry's
   `deleteGranted` flag (the policy-confined-delete expectation). Fixed in the
   same increment.
