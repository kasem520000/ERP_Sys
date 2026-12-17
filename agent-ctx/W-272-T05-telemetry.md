# W-272 (T-05 — THE TELEMETRY) — work record

Wave: PHASE-065 W-272 · Task T-05 · D-11 (THE TELEMETRY PRIVACY LAW) · Dated 2026-12-17.
Base: the W-271 head (commit 40de64aa's module family; the growth store + specs studied verbatim).

## What landed (AUTHORING ONLY — no gates run, no commit, no push; the orchestrator owns gates + commit)

1. **The telemetry service** — `apps/api/src/modules/growth/application/telemetry-service.ts`
   (NEW): `record({tenantId, eventKey, module, entityType, featureKey, locale, planKey})` —
   THE EMIT ACT in the lawful order: (a) THE OPT-OUT FLOOR FIRST —
   `growth_settings.telemetry_opt_out` read through a per-process module-level
   tenant cache (TTL 60 s — `TELEMETRY_OPT_OUT_CACHE_TTL_MS`; the staleness
   bound DISCLOSED: the tenant's own settings write invalidates its entry
   in-process IMMEDIATELY, a foreign process's flip lands within the TTL);
   an opted-out tenant produces ZERO rows; (b) THE THROTTLE — the
   per-(tenant, eventKey, dims-digest) 15-MINUTE window, an in-memory
   `Map<string, admitted-at>` (the RateLimiter class shape — per-instance
   by design, DISCLOSED: the live arms' event keys are DISJOINT so
   separate maps are correct by construction; the window is consumed at
   ADMISSION, a failed insert honestly loses the window); (c) THE INSERT —
   append-only on the service's OWN `withTenant` UoW (fire-and-forget safe:
   never the caller's transaction). The vocabulary (0237's CHECK) is
   mirrored at the service BEFORE the insert — the typed
   `TelemetryEventKeyError`. Plus `settings()` (the trust-center mirror
   view: the closed event-key vocabulary + the five dimension names +
   `payload: "none"` + the 15-minute throttle window + the bilingual
   description of EXACTLY what is collected) and `setOptOut(tenantId,
   optOut, actor)` (ONE upserted row per tenant, the process-wide cache
   invalidation, the AUDITED write through the EXISTING trail — action
   `growth.telemetry.opt_out`, before/after, the attested actor; the
   ai-settings standing law). The module also exports
   `TELEMETRY_EMITTER` — the process-wide emit-only singleton for the
   non-Nest seam (the quota-seams precedent; setOptOut fails closed on
   it) + `__resetTelemetryStateForTests` (the sanctioned module-state
   reset hook).

2. **The typed error** — `domain/growth-errors.ts` (EDIT):
   `TelemetryEventKeyError` (DomainError, bilingual, 422-shaped) + the
   dated W-272 header note.

3. **The config** — `application/growth-config.ts` (EDIT):
   `TELEMETRY_THROTTLE_WINDOW_MS` (15 min) + `TELEMETRY_OPT_OUT_CACHE_TTL_MS`
   (60 s), each with its own disclosure comment.

4. **The store** — `infrastructure/growth.store.ts` (EDIT): the telemetry
   register section — `findGrowthSettings()` / `upsertGrowthSettings(flag)`
   (the uq-tenant upsert; ONE row per tenant; ambient tenant UoW) +
   `insertUsageEvent(input)` (the append-only write under
   `erp.current_tenant_id()`; NO update/delete function exists, ever). The
   store section header states the D-11 structural law (no payload column
   — the store has nothing but closed-set dims to write).

5. **THE SESSION INTERCEPTOR** — `infrastructure/telemetry-session.interceptor.ts`
   (NEW): the module.activity arm. The FROZEN route-family→module map
   (27 families → 24 modules: sales/pricing→sales, purchasing, inventory,
   items, partners, accounting, treasury, tax, pos, distribution,
   manufacturing, crm, projects, hr, payroll, assets, quality, trade,
   workflow, communication, analytics, bi→analytics, reporting, billing,
   payments, ai; UNMAPPED families — identity/audit/tenancy/platform/ux/
   notifications/public/portal/partner/governance/localization/sync/
   integrations/imports/onboarding/devices/streams/pay/configuration —
   emit NOTHING, by design: the adoption folds measure PRODUCT usage, not
   the session substrate). Best-effort fire-and-forget with a caught
   promise (a telemetry failure NEVER breaks a request); the emit is
   ENTRY-PLANE (post-guard, pre-handler — module USE, not handler
   outcome); the platform-operations tenant NEVER emits (the
   operator-exemption reading); locale = the session's user locale
   (normalized by the service); planKey OMITTED (disclosed — not cheaply
   available on the session plane).

   **THE MOUNTING CHOICE (disclosed in the interceptor + service + module
   headers):** registered globally as an `APP_INTERCEPTOR` through
   GrowthModule's own providers — the smallest diff (the repo's single
   existing interceptor, TenantContextInterceptor, is mounted the
   APP_INTERCEPTOR way from app.module; keeping this one in the family
   module leaves app.module.ts untouched and keeps the interceptor's
   TelemetryService dependency local to the family's injector).
   ORDER-INDEPENDENT by construction: record() opens its OWN withTenant
   UoW, so the interceptor neither depends on nor extends
   TenantContextInterceptor's transaction.

6. **THE REPORT-RUN ARM** — `modules/reporting/application/run-service.ts`
   (EDIT): the report.run emit at THE SINGLE RUN-REQUEST CHOKE POINT
   (RunService.run, after the parameter validation + the quota
   enforcement, before the cache lookup — every accepted run passes it
   exactly once; the pg-boss worker path is the continuation of a run
   that already passed; a cache hit is still a use). Binds the
   `TELEMETRY_EMITTER` singleton (the quota-seams precedent — a plain
   one-way module import, never a DI edge; reporting imports growth,
   growth never imports reporting — no cycle, depcruise-clean).
   module = the contract's PRIMARY data-source module (the registry's
   own closed vocabulary; the category as the fallback — all values fit
   the varchar(30) floor, verified); locale = the run's own locale
   param; entityType/featureKey/planKey null. PLATFORM-DRIVEN runs NEVER
   emit (the operator's console export is not tenant usage — the quota
   seam's own operator-exemption law, the same marker).

7. **THE ENTITY-CREATED ARM — DEFERRED, DISCLOSED** (honesty over
   fabrication): NO single honest choke point exists for core-entity
   creates (369 files call audit.record with heterogeneous action names;
   no shared write-path helper; binding the audit action strings would be
   a fabrication-prone parse). The service + the store + the vocabulary
   member (`entity.created`) + the entityType dim are READY; the emit
   point rides the W-273/W-276 windows where its consumers live.

8. **The settings controller** — `presentation/telemetry-settings.controller.ts`
   (NEW): `GET /api/v1/tenancy/telemetry` (the opt-out state + the
   bilingual description of EXACTLY what is collected — the
   trust-center mirror W-277's page renders) + `PUT
   /api/v1/tenancy/telemetry/opt-out` ({optOut: boolean}, zod .strict()).
   **THE PERMISSION KEY BOUND (disclosed):** the EXISTING owner key
   `tenancy.settings.manage` — verified as the tenancy settings
   controller's own key (`apps/api/src/modules/tenancy/presentation/tenancy.controller.ts`
   @RequirePermissions("tenancy.settings.manage") + the ROUTE_PERMISSIONS
   rows at /api/v1/tenancy/settings*); ZERO new permission keys (the
   0239 drift 483 unchanged) + NO feature flag (the ai.settings
   precedent: the settings are the owner's control plane, never a feature
   surface).

9. **The module wiring** — `growth.module.ts` (EDIT): the ONE-IMPORT
   amendment (disclosed in its header): `imports: [AuditModule]` (the
   ai.module precedent for audited settings writes; AuditModule imports
   NOTHING — the graph stays acyclic: tenancy → growth, growth imports
   neither tenancy nor reporting); the `TelemetryService` FACTORY
   provider (injects the real AuditService); the APP_INTERCEPTOR row;
   the new controller registered; TelemetryService exported.

10. **ROUTE_PERMISSIONS** — `infra/auth/route-permissions.ts` (EDIT): +2
    with ONE dated block — `GET /api/v1/tenancy/telemetry` + `PUT
    /api/v1/tenancy/telemetry/opt-out`, both on tenancy.settings.manage.
    **The count verified by enumeration: 1,800 → 1,802** (the W-270 block
    1,793 → 1,800 re-counted with a node script before the edit; 1,802
    re-verified after).

11. **THE PIN-SITE REPAIR (disclosed)** —
    `apps/api/src/modules/localization/__tests__/jofotara.spec.ts` (EDIT):
    the standing ROUTE_PERMISSIONS total pin was 1_792 — the growth
    waves' +8 (W-269 +1, W-270 +7) landed WITHOUT re-anchoring it (the
    pin-site sweep miss, the W-252 window's own class). Re-anchored
    1_792 → 1_802 with a dated comment covering the whole lag + this
    wave's +2 (ROUTE_PERMISSIONS is this wave's touched file — the same
    increment that would have tripped it).

12. **The unit spec** — `__tests__/telemetry-service.spec.ts` (NEW, the
    referral-service.spec mocked-store class): (i) the opt-out floor
    (ZERO rows; the burst never reaches the insert; the missing-row
    DEFAULT = telemetry ON) · (ii) the throttle (the injected clock: a
    6-burst → ONE insert; past the 15-min boundary → the next admits;
    different dims = different windows — the dims-digest law; the locale
    normalization) · (iii) the vocabulary refusal (the typed
    TelemetryEventKeyError BEFORE any store touch + the exact closed-set
    mirror) · (iv) the settings acts (the trust-mirror view; the upsert +
    the audit shape + the cache invalidation; the fail-closed unaudited
    singleton; the foreign-tenant floor) · (v) the opt-out cache (one read
    per TTL; the wall-clock expiry via fake timers; the flip's
    invalidation proven through the call counts).

13. **The DB spec** — `src/__db__/growth/telemetry.db.spec.ts` (NEW, the
    partner-program harness; the 66300000 probe block): **THE
    PAYLOAD-INSPECTION TEST** (L1: information_schema introspection — the
    EXACT closed column set + NO jsonb/json + NO text/array/bytea + all
    six business columns are bounded varchars) · L2 the emit path over
    the REAL store (the real flip through the REAL settings act → ZERO
    rows for the opted-out tenant; the normal tenant's burst → ONE row
    with the exact dims incl. the normalized locale) · L3 the throttle
    window over the injected clock (real DB writes; the 15-min boundary)
    · L4 the vocabulary CHECK's bite (a raw INSERT with 'page.viewed' →
    the 23514 constraint error) · L5 the settings acts (the read + the
    upsert's ONE-row-per-tenant floor + the TWO audited writes on the
    existing trail with the seeded real user actor).

## Docs: NOTHING this wave (per the work order: ENTITY_CATALOG SKIP —
the rows landed at W-268; IMPLEMENTATION_STATUS SKIP — W-281 owns it).

## The honest notes (for the orchestrator's gates)

- The readonly-sweep DB spec iterates EVERY ROUTE_PERMISSIONS row
  through the real Nest pipeline: my PUT route is state-changing + NOT
  in the read-only exemption list → the typed 403 fires in the
  TenantContextInterceptor BEFORE the controller's zod parse (guards →
  interceptors → pipes → handler) — the sweep's expectation holds by
  construction, no exemption added.
- The jofotara pin repair (item 11) is required for the unit gate to
  pass — it was already stale at the standing head (1_792 vs the live
  1_800); this wave would have tripped it at 1_802.
- The identity-flows checklist iterates the new rows' PERMISSION CLASS
  only (tenancy.* = tenant-plane; the owner template already holds
  tenancy.settings.manage) — no assertion breakage; platformGrants.size
  26 unaffected (no new keys).
- The PUBLIC_ROUTE_TABLE derivation EXCLUDES the tenancy.* namespace →
  no public mirror, no OpenAPI parity impact.
- The reporting DB specs' run paths now fire the report.run emit
  (fire-and-forget, caught): harmless append-only rows for their own
  fixture tenants (event_key 'report.run', the data-source module —
  disjoint from every growth spec's count filters).
