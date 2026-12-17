# W-273 (T-06 — THE HEALTH SCORING) — work record

Wave: PHASE-065 W-273 · Task T-06 · D-13 (THE HEALTH LAW) · Dated 2026-12-18.
Base: the W-272 head (the telemetry emit service + the session interceptor, commit b18dd708's family; the growth store + specs studied verbatim).

## What landed (AUTHORING ONLY — no gates run, no commit, no push; the orchestrator owns gates + commit)

1. **The scoring service** — `apps/api/src/modules/growth/application/health-service.ts`
   (NEW): the D-13 advisory engine. **THE THREE AXES** (all 0–100, each a
   disclosed default rubric value in growth-config):
   - (a) **LOGIN CADENCE** — the distinct active days with a login-success
     audit row inside the 30-day window ÷ 30 × 100, read per-tenant through
     **withTenantOnTx on the platform UoW** (audit_events is RLS
     tenant-isolated: `tenant_id = erp.current_tenant_id()` — the platform
     GUC alone reads ZERO tenant rows; the lane is what makes the axis
     real, structurally). **The login audit action type bound (disclosed):
     the closed set `LOGIN_AUDIT_ACTIONS = ['user.login',
     'sso_login.succeeded', 'sso_login.user_provisioned']`** — `user.login`
     is the password-login success (login-service.ts: the row lands inside
     the target tenant's withTenant UoW); the SSO pair is the SSO login
     success (sso-login-service.ts; the provisioned variant fires on the
     user's FIRST SSO login — it is a login). `user.login_failed` /
     `user.locked` deliberately NEVER count.
   - (b) **MODULE BREADTH** — the distinct non-null `module` dims in
     usage_events inside the 30-day window ÷ **THE FROZEN MODULE UNIVERSE's
     cardinality × 100**. **The module-universe constant source: the
     W-272 session interceptor's own frozen route-family→module map — a
     NEW export `TELEMETRY_MODULE_UNIVERSE` + `TELEMETRY_MODULE_UNIVERSE_SIZE`
     added to `telemetry-session.interceptor.ts`, DERIVED at load from the
     SAME map (`[...new Set(Object.values(ROUTE_FAMILY_MODULES))]`) — the
     service IMPORTS the constant, never a copy.** The universe is the
     map's DISTINCT VALUES (25, not the 27 families: pricing→sales and
     bi→analytics fold — the module dim records VALUES, so the honest
     distinct-module ceiling is 25; counting families would cap the axis
     below 100). NOTE FOR THE LEDGER: the W-272 record's prose said "27
     families → 24 modules" — a miscount in prose; the map's distinct
     values are 25 (crm was the missed member). The constant derives at
     runtime, and the unit spec pins 25.
   - (c) **SUPPORT SIGNALS** — the tenant's OPEN support_tickets count
     (NEW · OPEN · IN_PROGRESS — the support console board's own open
     predicate; RESOLVED/CLOSED/SPAM never count), read on the platform
     lane (the 0193 platform_scope_only law): **support =
     max(0, 100 − 20 × openCount)** — the LINEAR SLIDE, disclosed as the
     plan's own PLACEHOLDER-free arithmetic reading (a scoring rubric,
     never a market rate).
   - **THE COMPOSITE (the weights DISCLOSED as the plan's default rubric)**:
     score = round(0.4 × login + 0.4 × breadth + 0.2 × support, 2), derived
     from the ROUNDED axis values (the stored row is self-consistent: a
     reader recomputing from the stored axes gets the stored composite).
   - **THE BAND (the thresholds documented)**: ≥ 75 HEALTHY · ≥ 50 WATCH ·
     else AT_RISK (the two constants ARE the whole ladder — 0237's CHECK).
   - **THE RISK FLAGS (a closed text[] vocabulary, documented, each flag
     DERIVED from the axes, never free text)**: 'no_recent_logins' (0 login
     days inside the 14-day window) · 'narrow_module_use' (breadth axis
     < 25) · 'open_support_tickets' (≥ 3 open) — in the vocabulary's fixed
     order.
   - `computeForTenant(tenantId, now?)` — the three axes' reads + the
     derivation, ONE platform UoW with the per-tenant lane inside; NO
     write (the pure compute).
   - `recomputeAll(now?)` — **THE SWEEP**: the platform UoW's bounded
     keyset batch read over the ACTIVE tenant fleet (pages of 200 on
     (created_at, id); the pages cover the whole fleet, the bound holds
     the working set), then per tenant ONE commit: the per-tenant compute
     (the withTenantOnTx lane inside) + the uq-tenant upsert (computed_by
     'SWEEP'). **THE ISOLATION LAW: one tenant's failure NEVER kills the
     batch — each act is its own commit** (a single fleet-wide UoW would
     let one tenant's failure poison the transaction — the 25P02
     aborted-transaction class; the per-tenant-commit shape is REQUIRED by
     the isolation law, disclosed in the header). Returns {computed, failed}.
   - `recomputeOne(tenantId, now?)` — **THE MANUAL ACT** (computed_by
     'MANUAL'): the tenant-existence pre-check + the same per-tenant
     compute + upsert, ONE commit; the honest typed not-found
     (HealthTenantNotFoundError) when the tenant resolves to no register
     row.
   - `board(limit?)` — the console board read (newest computed first, the
     honest LIMIT, clamped 1..200).
   - **ADVISORY ONLY (stated in the header)**: never an entitlement input,
     never a billing input, never a suspension trigger (D-13 + the phase
     doc §7's telemetry-privacy mitigation). The service reads
     audit_events (login actions only) + usage_events (the module dim
     only) + support_tickets (the open count only) and writes
     customer_health_scores — NOTHING else.

2. **The rubric config** — `application/growth-config.ts` (EDIT): the
   D-13 section — HEALTH_CADENCE_WINDOW_DAYS (30) ·
   HEALTH_NO_RECENT_LOGINS_WINDOW_DAYS (14) · HEALTH_WEIGHT_LOGIN (0.4) ·
   HEALTH_WEIGHT_BREADTH (0.4) · HEALTH_WEIGHT_SUPPORT (0.2) ·
   HEALTH_BAND_HEALTHY_FLOOR (75) · HEALTH_BAND_WATCH_FLOOR (50) ·
   HEALTH_SUPPORT_SLIDE_PER_TICKET (20) · HEALTH_NARROW_MODULE_USE_FLOOR
   (25) · HEALTH_OPEN_TICKETS_FLAG_FLOOR (3) · HEALTH_SWEEP_BATCH_SIZE
   (200) · HEALTH_BOARD_LIMIT (200) — each with its own disclosure
   comment; changing a number here is configuration, never architecture
   (RISK-003). D-13's «over 30/90d windows» letter read as the plan's own
   default: ONE 30-day cadence window for the axis + the 14-day flag
   window (the second window the law names).

3. **The module universe export** —
   `infrastructure/telemetry-session.interceptor.ts` (EDIT):
   `TELEMETRY_MODULE_UNIVERSE` (frozen, the distinct map values, derived AT
   LOAD from the SAME frozen map the interceptor reads — never a second
   list) + `TELEMETRY_MODULE_UNIVERSE_SIZE` (derived, never a literal).
   Disclosed: the DISTINCT VALUES not the family-key count.

4. **The typed error** — `domain/growth-errors.ts` (EDIT):
   `HealthTenantNotFoundError` (DomainError, bilingual, HEALTH_TENANT_NOT_
   FOUND, 404-shaped) + the dated W-273 header note.

5. **The store** — `infrastructure/growth.store.ts` (EDIT): the
   customer-health register section. **THE TX-PASSING SHAPE (the
   finops.store precedent, disclosed at the section head)**: unlike the
   partner functions (which wrap their own withPlatformScope), the health
   functions take the caller's tx EXPLICITLY — the D-13 compute act is
   ORCHESTRATED at the service (the platform UoW's handle is the SAME
   handle withTenantOnTx sets the tenant GUC on). Members:
   - `readLoginDayCounts(tx, since30, since14, loginActions)` — ONE query,
     the two FILTER arms (days30 + days14; the ARRAY[] constructor with
     individually-bound action literals — the custom-fields.store
     injection-safe shape);
   - `readActiveModuleCount(tx, since30)` — the distinct non-null module
     fold over usage_events;
   - `readOpenSupportTicketCount(tx, tenantId)` — the platform-lane open
     count over support_tickets;
   - `readHealthSweepTenantBatch(tx, after, limit)` — the ACTIVE-fleet
     keyset pages on (created_at, id); **"the ACTIVE + TRIAL fleet" reads
     as the single ACTIVE predicate, documented: TRIAL is the
     SUBSCRIPTION plane's status (a trial tenant is an ACTIVE tenant row
     carrying a TRIAL subscription — every TRIAL tenant is admitted);
     a SUSPENDED tenant keeps its pools frozen (the retention-sweep +
     quota-sweep convention)**;
   - `platformTenantExists(tx, tenantId)` — the manual act's probe (the
     finops.store precedent kept local: business modules never import
     each other's stores);
   - `upsertCustomerHealthScore(tx, input)` — the register's ONLY writer:
     the uq-tenant upsert (INSERT on first compute, refresh IN PLACE;
     numeric(5,2) bound as canonical 2-decimal strings; risk_flags as the
     ARRAY[] text[] bind; ADVISORY ONLY — touches NOTHING else);
   - `listCustomerHealthScores(tx, limit)` — the console board (the
     tenants-name join, newest computed first, the honest LIMIT).

6. **The sweep job** — `infrastructure/health-sweep.job.ts` (NEW):
   `platform.growth-health-sweep`, **daily 05:45 UTC — the LAST slot of
   the fleet's early-morning maintenance cluster (after the obligation
   alerts 05:15 + the guarantees/CRM reminders 05:30 — the advisory lane
   rides AFTER every operational sweep: a day's signals settle first, the
   score recomputes last; the file header lists the whole cluster)**. The
   registration is the sandbox-expiry.job shape verbatim (createQueue
   idempotent → work → schedule; the degraded boot; the worker runs the
   SAME implementation the console's run-now + the specs drive — the F-7
   one-path law). **The sweep job registration binding: GrowthModule now
   implements OnModuleInit (the CrmModule precedent — the family registers
   its OWN queue through the infra boss singleton `getBoss()`, an INFRA
   import that is NOT a Nest module edge; the module's ONE-IMPORT law
   still holds: imports: [AuditModule])**.

7. **The console API** —
   `presentation/health-console.controller.ts` (NEW): `@Controller("api/
   v1/platform/growth")` + `@PlatformScope()` — `POST /api/v1/platform/
   growth/health/recompute` (the manual all-tenants act — the run-now: the
   SAME implementation the scheduled sweep rides, rows stamped SWEEP; the
   register is the act's evidence — the quota run-now precedent) + `GET
   /api/v1/platform/growth/health` (the board read: per-tenant scores
   with bands + flags, newest computed first, ?limit clamped 1..200,
   default 200). Both on the **0239-seeded `growth.analytics.view` key**
   (matrix §3.41: platform_admin template ONLY; ZERO new permission keys)
   + NO feature flag (the console plane is never feature-gated — the 059
   law). ADVISORY ONLY stated in the header. **THE WAVE BOUNDARY
   (disclosed): api only — the web board rides W-275's dashboards wave
   (growth.customer-health on the 057 framework), and the per-tenant
   MANUAL act stays the service's own floor this wave (the W-270
   finalize precedent — its console route rides a later wave if the order
   wants it).**

8. **The module wiring** — `growth.module.ts` (EDIT): HealthScoringService
   (a plain dependency-free provider) + HealthConsoleController + the
   OnModuleInit job registration + the service exported (W-275's adoption
   dashboards will read the bands).

9. **ROUTE_PERMISSIONS** — `infra/auth/route-permissions.ts` (EDIT): +2
   with ONE dated block — POST /api/v1/platform/growth/health/recompute +
   GET /api/v1/platform/growth/health, both on growth.analytics.view.
   **The count verified by enumeration before the edit: 1,802 → 1,804**
   (sed/grep count of `method:` occurrences inside the array: 1,804 after).

10. **THE PIN-SITE RE-ANCHOR** — `modules/localization/__tests__/jofotara.spec.ts`
    (EDIT): the standing ROUTE_PERMISSIONS total pin re-anchored
    1,802 → 1,804 with a dated comment (the W-272 discipline, now
    standing — re-anchored in the SAME increment that adds the rows). This
    was the ONLY total-count pin in the repo (verified by search).

11. **The unit spec** — `__tests__/health-service.spec.ts` (NEW, the
    telemetry-service.spec mocked-store class; the growth.store + the
    tenant-context lanes mocked as pass-throughs): (i) THE THREE AXES
    (three cases each incl. the floors: 30/10/0 days → 100/33.33/0 ·
    25/3/0 modules → 100/12/0 · 0/2/5 open → 100/60/0) + the login-action
    bind + the window bounds from the `now` seam · (ii) THE COMPOSITE
    WEIGHTS (each weight in isolation: 60/60/20 + the mixed case's exact
    30.13 + the 100 ceiling) · (iii) THE BAND THRESHOLDS (the pure
    ladder's boundary arms 75/74.99/50/49.99 + the end-to-end 88 HEALTHY
    / 30.13 AT_RISK) · (iv) THE RISK FLAGS (each flag's floor + the fixed
    order + the empty set) · (v) THE SWEEP (the FULL-page keyset
    iteration — 201 upserts over the 200-row page + the short tail, the
    advancing cursor, the exact upsert shape with computed_by SWEEP +
    THE ISOLATION LAW: the second tenant's lane fails → computed 200 /
    failed 1, the failed tenant never reaches the writer) · (vi) THE
    MANUAL ACT (computed_by MANUAL + the typed not-found) · (vii) THE
    BOARD (the clamped bound) · (viii) THE MODULE UNIVERSE (the derived
    denominator pinned at 25 — the dated pin that forces the map-growth
    re-anchor).

12. **The DB spec** — `src/__db__/growth/health.db.spec.ts` (NEW, the
    telemetry.db.spec harness class; the 66310000 probe block): **L1 THE
    EXACT STORED ROW** — a tenant seeded with 10 distinct login-audit
    days inside 30d (5 inside 14d; offsets 1,4,7,10,13,16,19,22,25,28 —
    all clock-derived from the spec's fixed NOW) + 3 distinct
    usage_events modules + 2 OPEN + 1 RESOLVED support tickets →
    recomputeOne → **the EXACT stored row asserted**: login 33.33 ·
    breadth 12.00 · support 60.00 · score 30.13 · band AT_RISK ·
    risk_flags [narrow_module_use] · computed_by MANUAL — the formula
    verified end-to-end through the REAL store + the REAL lanes (the
    33.33 is ALSO the withTenantOnTx lane's proof) + the uq floor (ONE
    row per tenant after repeated acts); **L2 THE ADVISORY FLOOR** — the
    watched tenant's TRIAL subscription row is BYTE-UNCHANGED
    (row_to_json snapshot compared) across the manual act + the FULL
    sweep + the manual act again, and its entitlement set is untouched —
    the score NEVER touches subscriptions/entitlements; **L3 THE SWEEP
    ACT** — computed + failed === the ACTIVE-fleet count (failed 0),
    every probe row stamped SWEEP, the floors tenant (0.00 AT_RISK, ALL
    THREE flags) + the healthy tenant (100/80/100 axes → 92.00 HEALTHY,
    NO flags) verified; **L4 SWEEP vs MANUAL** — the lane stamp flips
    with the act (SWEEP → MANUAL → SWEEP), values stable, and the ghost
    tenant's typed not-found leaves no row; **L5 THE BOARD** — newest
    computed first (the just-recomputed probe leads), the tenant name
    joined, the honest LIMIT.

13. **THE PARTNER-PORTAL HEALTH ARM (deliverable 4) — VERIFIED, NO CODE
    NEEDED**: the W-271 projection chain is complete — migration 0241's
    `erp.growth_partner_portal_tenants` LEFT JOINs customer_health_scores
    and surfaces `health_band`; the growth store's `readPartnerPortalTenants`
    selects `health_band AS "healthBand"`; the portal service's
    `tenantsBoard` returns the rows; the portal controller serves them.
    W-273's sweep/manual acts now populate the register the portal reads.

## Docs: NOTHING this wave (per the work order: ENTITY_CATALOG SKIP — the
row landed at W-268; IMPLEMENTATION_STATUS SKIP — W-281 owns it; NAV
SKIP — D-12's console rows land with the web boards' waves).

## The honest notes (for the orchestrator's gates)

- **The isolation law's UoW choice (disclosed in the service header)**: the
  sweep is NOT one fleet-wide transaction — each tenant's compute+upsert
  is its OWN withPlatformScope commit. The task's letter ("withTenantOnTx
  per tenant") is honored INSIDE each per-tenant act; a single shared UoW
  would make one tenant's failure abort the whole batch's transaction
  (25P02), violating the standing isolation law.
- **The readonly-sweep DB spec** iterates every ROUTE_PERMISSIONS row
  through the real Nest pipeline but EXCLUDES `/api/v1/platform/` probes
  (the grace is a tenant-plane state) — my two platform rows never ride
  it; no exemption needed. The identity-flows checklist's platformGrants
  pin (26) is unaffected (no new keys). The PUBLIC_ROUTE_TABLE derivation
  includes growth.* routes (the namespace is not excluded — the W-270
  partner console precedent), and the OpenAPI parity spec DERIVES from the
  same table — both sides move together, no pin to trip.
- **The POST /recompute act carries NO audit row** (the growth family's
  own W-270 precedent: the register's own stamps are the evidence —
  computed_by is CHECK-closed to SWEEP/MANUAL and never carries an
  operator identity; the quota run-now precedent for the same class).
- **The DB spec's fleet-count assertion** reads the ACTIVE count in-spec
  immediately before the sweep (the DB suite is one sequential process —
  nothing else writes between) — it does NOT pin a fixed fleet number
  (the suite's corpus grows with every phase).
- **The unit spec's universe pin (25)** will trip when the frozen
  route-family map grows — that is BY DESIGN (the map's growth is a dated
  disclosed edit; the pin forces the re-anchor, the ROUTE_PERMISSIONS-pin
  class).
- The W-272 record's "24 modules" prose miscount (25 is the truth) is
  noted at item 1 — the constant derives at runtime from the map, so no
  code depends on either number.
