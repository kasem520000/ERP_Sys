# W-275 (T-08 — THE ADOPTION DASHBOARDS) — work record

Wave: PHASE-065 W-275 · Task T-08 · D-14 (the platform plane) + D-13 (the advisory
health law) + D-04 (the definer law) · Dated 2026-12-18.
Base: the W-274 head (commit 1a02f995 — the FIRST platform-plane contracts:
registry/growth/ + migration 0243 + revenue-console.controller.ts +
platform-growth-board.tsx + the nav row; all studied verbatim as the template).

AUTHORING ONLY — no gates, no tests, no typecheck, no lint, no commit, no push
(the orchestrator owns the gates + the commit, the standing wave order).

## What landed

### 1. Migration `0244_growth_adoption_folds.sql` (the chain 243 → 244)

- **ZERO new tables — functions only** (the 0198/0240/0241/0242/0243 in-flight
  addition law verbatim; ENTITY_CATALOG stays 504, Drizzle mirrors unchanged,
  the permissions drift 483 unchanged).
- **§1 `erp.growth_feature_adoption_fold(p_from timestamptz, p_to timestamptz)`**
  RETURNS TABLE(module text, event_key text, events bigint, active_tenants
  bigint, plan_key text) — LANGUAGE plpgsql **STABLE SECURITY DEFINER**, SET
  search_path = public, erp; **the in-body platform-scope guard** (IF NOT
  erp.platform_scope_active() → RAISE 42501 with the bilingual message — the
  0241/0243 class verbatim); **OWNER TO erp_definer** (the BYPASSRLS role, the
  0240 ownership law), REVOKE from PUBLIC, **GRANT EXECUTE to erp_app ONLY**;
  bilingual COMMENT.
  - **THE WINDOW READING (disclosed at the header + the function's COMMENT):**
    half-open **[p_from, p_to) over occurred_at** — the caller binds the
    from-date's UTC start-of-day + the to-date's NEXT-day UTC start-of-day so
    the to-day is covered in full (the ai activity-queries' own `(dateTo + 1)`
    inclusive-window class); an event AT exactly the bound is excluded.
  - **THE GROUPING:** per (module, event_key) over the 0237 CHECK's own closed
    event vocabulary; events = COUNT(*), active_tenants = COUNT(DISTINCT
    tenant_id); **the NULL module dim renders as its OWN group** (GROUP BY
    module — the honest absent, never a dropped row).
  - **THE DOMINANT PLAN DIM (the 0241 dominant-currency class verbatim):** a
    LATERAL per group picking the most-frequent NON-NULL plan_key (ORDER BY
    COUNT(*) DESC, plan_key ASC LIMIT 1 — ties to the lowest code for a
    stable pick); a group with NO non-null dim renders the honest NULL (the
    W-272 disclosure: the live emit arms omit planKey).
  - Rows ordered by module ASC NULLS LAST, then event_key ASC.
- **§2 NO NEW FUNCTION FOR HEALTH (the work order's own letter, disclosed in
  the header):** the customer-health board reads customer_health_scores
  through the W-273 store's own board read (listCustomerHealthScores) — this
  slot adds NO health function and NO health table contact.
- The OA-06 budget disclosure: the bounded windowed aggregate over the
  telemetry register, the fleet fold's seq-scan window disclosed at the
  console's corpus sizes (the 0243 class; ix_usage_events_tenant_key_time
  serves the per-tenant axes).
- **Journal idx 244 (when 1797504000000) + the `_schema_state` marker 244 +
  the manifest append in `infra/db/migrations.ts`** (the dated comment block)
  + **the growth-foundation spec chain pin 243 → 244** (the W-269 pattern:
  the dated block + schema_version 244 + MIGRATIONS.length 244 + the tail-9
  growth block 236…244 + the journal's NINE growth entries — all updated).

### 2. The two contracts (registry/growth/ — the W-274 pattern exactly)

- **`feature-adoption.contract.ts` — `growth.feature-adoption`**: plane
  **"platform"** (D-14); requiredPermission `growth.analytics.view` (NO new
  key — the drift 483 unchanged); dataSources `source("growth", ...)` naming
  `GrowthAdoptionQueriesService.featureAdoptionRead` (the 0244 definer fold
  `erp.growth_feature_adoption_fold` over **usage_events**, the platform-scope
  UoW read); params `from`/`to` (ISO dates, zod refine from ≤ to) + locale;
  columns: module, eventKey, events, activeTenants, planKey (the absent
  renders "—" — the honest absent, never a fabricated dim); the
  **`growth.adoption-vocabulary` block-on-fail** (the 0237 CHECK's own closed
  event set + non-negative counts re-proven over the rendered rows — the ai
  disposition class); totals: the window events Σ + the active
  (module, event key) pair count; the notes disclose the half-open window +
  the dominant plan dim + the NULL module group.
- **`customer-health.contract.ts` — `growth.customer-health`**: plane
  **"platform"**; same permission; dataSources naming the **W-273 health
  board read** (HealthScoringService.board over **customer_health_scores**
  through the growth store — ONE path, the register's own rows verbatim, zero
  parallel computation); params `limit` (int 1..200, **default 200** — the
  W-273 board's own bound) + locale; columns: tenantName, band (status
  column), score, the three axes (loginCadenceScore/breadthScore/
  supportScore), riskFlags, computedAt; the **`growth.health-band-law`
  block-on-fail** (the 0237 band ladder + the W-273 closed flag vocabulary +
  the 0..100 score floor re-proven over the rendered rows); **THE BOUNDED
  REGISTER LAW DISCLOSED** (the honest 200-row render bound — the ai
  activity-report's own class, the notes + the totals carry it) + **THE D-13
  ADVISORY LAW carried at the contract** (never an entitlement input, never a
  billing input, never a suspension trigger).
- **The registry: `index.ts` REPORT_CONTRACTS 162 → 164** (both registered
  at the array tail with the dated block; the import site carries the W-275
  block with the window 65 STANDING disclosure — the growth data-source
  module registered at W-274, the new pair rides the SAME module) +
  `services.ts` gains `growthAdoptionQueries: GrowthAdoptionQueriesService`
  (the interface + the ctor + the import, all three sites) + `contract.ts`
  gains the ReportParams members `from`/`to` (ISO dates) + `limit` (int) with
  the dated comments + `runtime.ts`'s growth category/module comments carry
  the W-275 dated extension (the descriptions stay accurate).
- **ALL PIN SITES TOGETHER:** `report-pack-wiring.spec.ts`
  (toHaveLength 162 → **164**, dated comment) + `reporting-unit.spec.ts`
  (result.count + snapshot, 162 → **164**, dated comments — the W-274 reader's
  copy class) + `fixtures.ts`/`reporting.module.ts` ALREADY carry
  growth.analytics.view (no change) + REPORT_CATALOG.md (below).

### 3. The queries service — `registry/growth/growth-adoption-queries.ts` (NEW)

The W-274 growth-revenue-queries pattern verbatim with the same disclosed
plane difference: **the adoption read opens its OWN withPlatformScope UoW**
(never the ambient tenant tx — the fold's in-body guard would refuse it);
`featureAdoptionRead(from, to)` binds the UTC day bounds (integer-ms date
arithmetic: utcDayStart + nextUtcDayStart — the to-day covered in full) and
casts the counts `::int` at the wire (the ai activity-queries' `count(*)::int`
class — node-pg's bigint-as-string never reaches the envelope's arithmetic);
`customerHealthBoardRead(limit)` **delegates to the W-273 board's own read
verbatim** (a private `new HealthScoringService()` — stateless, zero deps —
ONE path, no second SQL).

### 4. The console reads — `presentation/adoption-console.controller.ts` (NEW)

A NEW growth console controller (the W-274 revenue console's own class
verbatim): `@Controller("api/v1/platform/growth")` + **@PlatformScope** +
**growth.analytics.view** on both routes; **both drive the reporting ENGINE**
(the runs-are-audit-evidence law):
- **GET /api/v1/platform/growth/adoption?from=YYYY-MM-DD&to=YYYY-MM-DD** —
  drives `growth.feature-adoption` through the engine (the zod: ISO dates +
  the from ≤ to refine; the run envelope returned).
- **GET /api/v1/platform/growth/health-board?limit=** — drives
  `growth.customer-health` through the engine (the loose wire limit: absent/
  malformed → the contract's default 200; a present integer passes to the
  contract's own 1..200 typed floor).
- The platformDriven run-context (the platform.quota-usage precedent's
  exemption class): PLATFORM_TENANT_ID + the operator's own permission set +
  platformDriven: true + ownTenantBaseCurrency inside the tenant UoW.
- Registered in `growth.module.ts` (the W-275 header note — no new imports:
  the engine edge is the W-274 ReportingCoreModule one).
- **ROUTE_PERMISSIONS 1,806 → 1,808** (verified the current count = 1,806
  first; +2 with the dated block) + **the jofotara standing pin re-anchored
  1,806 → 1,808** with the dated comment (the same-increment discipline).

### 5. The web board extension — `components/platform-growth-board.tsx`

TWO new sections (the existing W-274 sections preserved byte-for-byte):
- **THE ADOPTION TABLE** [module, event key, events, active tenants,
  dominant plan] — **the month picker binds the adoption query's day
  window** (monthWindow: the month's first day → the month's last day via
  integer-ms UTC arithmetic; the fetch `platform/growth/adoption?from=&to=`),
  bounded max-h-96 overflow-y-auto.
- **THE HEALTH BOARD** [tenant, band chip, score, risk flags] — one read on
  mount (month-independent, `platform/growth/health-board`), **the band chips
  mirror the partner portal's own chip classes verbatim**
  (healthBandClass: bg-success-weak/text-success-text · bg-warning-weak/
  text-warning-text · bg-danger-weak/text-danger-text + the sunken default),
  bounded max-h-96 overflow-y-auto.
- **NO new nav row** (the platform.growth-analytics row already points
  here — verified against the W-274 nav-rows test).
- **i18n: 15 new keys ×2 locales ×3 blocks** (the Dictionary interface + the
  ar object + the en object — ALL THREE): growthBoardAdoptionTitle/
  AdoptionEmpty/ColModule/ColEventKey/ColEvents/ColPlan +
  growthBoardHealthTitle/HealthEmpty/ColTenant/ColBand/ColScore/ColFlags +
  growthBoardBandHealthy/BandWatch/BandAtRisk (≈ the task's "~16 ×2").

### 6. The specs

- **DB `apps/api/src/__db__/growth/adoption-folds.db.spec.ts` (NEW)** — the
  revenue-folds spec pattern verbatim; the probe id block 66330000 (disjoint
  from 66010000/66320000); the window 2027-02-01 → 2027-02-28 (disjoint from
  every standing spec's telemetry corpus — the foundation's L8 corpus rides
  2027-01, the telemetry/health specs ride the real clock):
  - **THE EXACT ROWS**: 2 tenants × 3 modules seeded (billing/reporting/
    inventory × the closed vocabulary) → the fold's FOUR exact rows asserted
    by index: (billing, module.activity) events 5 / 2 tenants / dominant
    'business' (business×3 vs enterprise×1); (inventory, entity.created) 2/1/
    'enterprise'; (inventory, feature.adopted) 2/2/ the 1-1 tie → 'business'
    (the lowest code); (reporting, report.run) 2/1/ **NULL** (the all-null
    honest absent).
  - **THE WINDOW'S EDGES**: an event BEFORE the window (2027-01-15) + an
    event AT exactly the exclusive bound (2027-03-01T00:00:00Z) both NEVER
    count.
  - **THE PLATFORM GUARD**: the raw app-role pool call
    (`getPool().query("SELECT * FROM erp.growth_feature_adoption_fold($1,$2)")`)
    REJECTS (the in-body 42501 RAISE).
  - **THE CONTRACT REGISTRATION**: both contracts' plane === "platform" +
    category "growth" + growth.analytics.view + the declared data sources
    (usage_events / customer_health_scores on the growth module).
- **The unit touch**: the report-pack-wiring pin (above) + the
  reporting-unit pair (above).
- **REPORT_CATALOG.md**: the header "Updated" line prepends the W-275 entry
  (registry 162 → 164, the window 65 standing, ALL PIN SITES TOGETHER) · the
  growth section's D-14 blurb now reads "the 0243/0244 SECURITY DEFINER
  folds + the W-273 advisory board read" · **the growth table's TWO new
  rows** (growth.feature-adoption + growth.customer-health, the full
  provenance columns) · **the §13 matrix PHASE-065 row extended** (the
  adoption pair recorded, registry 160 → 164, the window 65 standing).

## The fold's exact column semantics (the final report's own ask)

`erp.growth_feature_adoption_fold(p_from, p_to)` — one row per (module,
event_key) with occurred_at ∈ [p_from, p_to) (half-open; the caller binds the
from-day's UTC midnight + the to-day's NEXT-day UTC midnight):
- `module text` — the usage_events.module dim VERBATIM (NULL renders as its
  own group — the honest absent, never a dropped row);
- `event_key text` — the 0237 CHECK's own closed vocabulary member;
- `events bigint` — the group's row count (COUNT(*));
- `active_tenants bigint` — the group's DISTINCT tenants;
- `plan_key text` — the dominant NON-NULL plan_key dim within the group (max
  frequency, ties → the lowest code, the 0241 class); all-NULL group → the
  honest NULL (the W-272 live-arms omission disclosed).

## Anything uncertain (honesty ledger)

1. **The health contract's limit refusal vs the W-273 console's clamp**: the
   W-273 board ROUTE clamps an over-max limit to 200; the CONTRACT's zod
   (1..200) gives an over-max limit the TYPED PARAM REFUSAL — the two surfaces
   differ by design (the contract-param law: the zod floor, never a silently
   clamped board), disclosed at the contract's own THE PARAM LAW note. If the
   orchestrator prefers the clamp class at both sites, it is a one-line change
   at the controller (pass Math.min(parsedLimit, 200)).
2. **The adoption wire casts the fold's bigints to int** (`::int` at the
   queries service — the ai activity-queries' own class) so the envelope's
   totals arithmetic is integer-exact; the FUNCTION's own signature keeps
   bigint exactly as the work order specifies.
3. **The DB spec drives the folds through the queries service** (the W-274
   revenue-folds shape) — NOT a full engine run: the W-274 precedent kept the
   run-row register (report_runs at the platform tenant) out of the fold
   specs; the platform tenant is not part of seedTenants. The full-run proof
   rides the W-282 gates sweep's engine-level chunks.
4. **The board's health read renders the risk flags as the joined technical
   vocabulary keys** (no_recent_logins, … — the register's own closed set,
   locale-neutral); the band chips ARE localized (the partner portal's own
   class — the portal renders the flags identically as technical keys).

## Files created / modified

Created (6): `apps/api/migrations/0244_growth_adoption_folds.sql` ·
`apps/api/src/modules/reporting/registry/growth/growth-adoption-queries.ts` ·
`apps/api/src/modules/reporting/registry/growth/feature-adoption.contract.ts` ·
`apps/api/src/modules/reporting/registry/growth/customer-health.contract.ts` ·
`apps/api/src/modules/growth/presentation/adoption-console.controller.ts` ·
`apps/api/src/__db__/growth/adoption-folds.db.spec.ts`.

Modified (15): `apps/api/migrations/meta/_journal.json` (idx 244) ·
`apps/api/src/infra/db/migrations.ts` (manifest + dated block) ·
`apps/api/src/__db__/growth/growth-foundation.db.spec.ts` (chain pins
243 → 244) · `apps/api/src/modules/reporting/application/contract.ts`
(ReportParams from/to/limit) · `apps/api/src/modules/reporting/registry/
index.ts` (162 → 164) · `apps/api/src/modules/reporting/registry/services.ts`
(growthAdoptionQueries ×3 sites) · `apps/api/src/modules/reporting/registry/
runtime.ts` (the two dated comment extensions) ·
`apps/api/src/modules/reporting/__tests__/report-pack-wiring.spec.ts` (164) ·
`apps/api/src/modules/reporting/__tests__/reporting-unit.spec.ts` (×2 pins
164) · `apps/api/src/modules/growth/growth.module.ts` (the controller + the
header note) · `apps/api/src/infra/auth/route-permissions.ts` (+2, 1,808) ·
`apps/api/src/modules/localization/__tests__/jofotara.spec.ts` (1,808) ·
`apps/web/components/platform-growth-board.tsx` (two new sections) ·
`apps/web/i18n/dictionaries.ts` (15 keys × 3 blocks) ·
`docs/reporting/REPORT_CATALOG.md` (header + 2 rows + the blurb + §13).
