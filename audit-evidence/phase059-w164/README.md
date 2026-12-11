# PHASE-059 W-164 (T-12) — THE SYSTEM-HEALTH PANEL — the evidence envelope

The tenant plane's ONE derived read (D-13's letter, the phase doc §4/T-12: «System health panel for
tenant admins (job lag, queue depth, incident notices) — no cross-tenant internals» — the
acceptance #6's own arm). THREE arms, ONE payload, ONE route — the **BR-039 derived-only law**
(matrix §3.35's own letter: «the tenant-facing health panel + the own-quota reads ride
SESSION_ROUTES — every tenant member reads their own aggregate; NO permission key, NO platform
leak»):

- **ARM 1 — THE QUEUES' HONEST AGGREGATE** (`infrastructure/health.store.ts`): ONE query over the
  boss catalog (`boss.queue` ⟕ `boss.job`, the outer-join so an idle queue shows all-zero counts,
  never a missing row) — per queue: the pending depth (created + retry), the active count, the
  failed count, and **THE LAG** (`GREATEST(0, max(now − start_after))` over the pending states —
  a scheduled future job floors at 0, never a negative backlog). **THE PAYLOAD DISCIPLINE,
  narrowed one step further than the jobs console**: the console renders the payload's contract
  axes (tenantId + correlationId); the health panel renders ONLY the five aggregate axes — the
  payload body, the tenant ids, the correlation ids NEVER ride (the E1 probe walks the whole
  serialized payload for the markers).
- **ARM 2 — THE TENANT-RELEVANT INCIDENT NOTICES**: the ACTIVE published incidents (the 0198
  public lane re-proven at this read — `publicIncidents` + the unresolved filter; the dark
  incident NEVER renders; the RESOLVED ones drop — history lives on the public /status page).
  The honest reading, disclosed at the service: there is NO per-tenant component-dependency
  register in the product — every PUBLISHED component IS the dependency surface.
- **ARM 3 — THE OWN-QUOTA USAGE READ**: the CALLING tenant's quota row + utilization bands (the
  four axes + the caller's own warning threshold + the overage policy + the last-sweep stamp) —
  through the standing `QuotaService.detail(tenantId)` (the reuse law); **the honest absent
  shape**: a tenant with no provisioned row renders `null` (never a fabricated zero-bands shape).

**THE SESSION PLANE** (`presentation/health.controller.ts`): `GET /api/v1/tenancy/system-health`
— **SESSION_ROUTES 41 → 42** (the registry row; NO permission key — the notifications self-plane
class); the anonymous + tenant-less shapes render the `UnauthenticatedError` floor (the api-keys
module twin's own belt); the tenant is derived ENTIRELY from the session's `activeTenantId` —
never from a body/header claim (S-03). Reads carry no audit row (the SLO precedent — the derived
plane's own law); the panel has NO write path anywhere.

**THE WEB PLANE**: `/{locale}/system-health` (the tenant route — every member; the
support-sessions page pattern) + `components/system-health-board.tsx` — the queues table (the
depth axes + the human-learned lag format "3m"/"2h 05m" — the ToInt32 `| 0` precedent, ADR-0009's
own carve-out for non-money integer division + the tone badges: no-backlog success / >5min
warning), the incident notices card (the severity + ladder badges via the standing W-162 label
maps + the bilingual title pair + the empty state), the quota card (the caller's own bands with
the warning-threshold tone line + the honest absent notice) + the FALLBACK_CRUMBS row. **NO
migration** — zero table delta; the chain stands at 199; catalog 447.

**THE NAV ROW** (`packages/contracts/src/navigation.ts`): the `home.system-health` row (order 45
after workflow.tasks, the `activity` icon — already standing in the @erp/ui registry) — **NO
permission key, NO feature gate** (the notifications.inbox precedent: SESSION_ROUTES, every
member — the row's own pin test asserts the absence). **NAV_ITEMS 175 → 176** — all three
standing count pins traveled in the same increment (the reader-copy law).

**THE I18N SET**: the 23-key set (`systemHealth*`) — AR/EN parity by both counts:
**9,762 → 9,785 = 9,785**, no empty values. Mobile **371 = 371 UNCHANGED**.

## The proofs

- `__db__/platform-ops/system-health.db.spec.ts` — **4 arms against the REAL embedded PostgreSQL
  + the REAL boss catalog + the REAL 0193 registers + the REAL 0198 public lane + the REAL
  quota engine**: E1 THE HONEST AGGREGATE (two real jobs enqueued on a dedicated queue — one
  130s old, one fresh; the depth ≥ 2 + the lag ≥ 125s land; the serialized-payload probe walks
  the whole panel for the tenant id + the correlation id + the payload markers — NONE ever
  ride; every queue row carries EXACTLY the five aggregate axes); E2 THE OWN-QUOTA DERIVED READ
  (A provisioned with the distinctive 77 marker, B with 42, a third tenant with NO row: A's
  panel carries A's bands and never B's marker; B's carries B's own; the row-less tenant renders
  the honest null); E3 THE INCIDENT NOTICES (through the REAL status acts: the published
  component's ACTIVE incident renders; the DARK incident (its own showPublicly false) NEVER;
  the RESOLVED incident drops — plus the notice's severity + component key axes); E4 THE LEAK
  ATTACK (the standing isolation law re-proven at this wave's own rows: erp_app with NO GUC
  reads 0 rows on tenant_quotas + status_components + status_incidents; the withTenant(B) plane
  reads B's row only — A's marker NEVER renders on B's side).
- The combined regression (the platform-ops folder ×10 + jobs.db.spec + identity-flows +
  migrations + offboarding-purge): **14 files / 96 tests GREEN** (W-163's 13/92 + this wave's
  1/4). The readonly-sweep + identity-flows route checklists consume the widened SESSION_ROUTES
  registry automatically (the new row probed through the real pipeline).
- The wave's own web specs: `system-health-board.test.tsx` (4 arms — the queues' aggregate + the
  human-learned lag + the honest-aggregate note; the notices + the quota bands with the
  threshold tones; the honest absent shapes; the AR parity) + `system-health-nav-rows.test.tsx`
  (3 arms — the declared row's exact axes + **the NO-GATE law** (`not.toHaveProperty` on both
  gates), the order slot, both label sides) — **7/7 GREEN**; the three standing NAV_ITEMS pins
  traveled (175 → 176) — GREEN.
- THE PRE-ISOLATION MANDATE: the NINETEEN standing isolates honored — see
  `isolates-progress-w164.log` + the isolate logs (every run its own fresh embedded-PG boot; the
  parsed `Tests N passed` lines the gate).
- The api unit battery: **1,386/1,386** (110 files — unchanged). The web unit battery:
  **621/621** (117 files — 115 standing + the wave's 2).
- The drift CLI: **441 = 441** (zero new keys — the panel rides NO key). docs:validate:
  **35/35**. id-ledger: **0 errors** (G 74 · INV 42 · BR 108 — unchanged; the 059 row carries
  NONE — لا كتابة خارجها). check:deps: **11 manifests, 0 violations**.
- i18n parity: **9,785 = 9,785** (the 23-key set) · mobile **371 = 371** (unchanged).
- typecheck (the FULL monorepo, --concurrency=1): **8/8**. lint: **8/8**.
- ROUTE_PERMISSIONS **1,597** (unchanged) / SESSION_ROUTES **42** (+1) / PUBLIC_ROUTES **30**
  (unchanged) / NAV_ITEMS **176** (+1) — counted at this head (`registry-counts-w164.log`).

## The honest catches (self-caught, fixed in the same increment)

1. **THE BADGE-VOCABULARY CATCH:** the board's first draft used the ui `Badge` tones
   `success|warning|danger` — the component's vocabulary is `neutral|primary` only. Fixed to the
   status-page-board's own token-class span pattern (the `TONE_CLASSES` map — the precedent's
   exact classes).
2. **THE NULL-NARROWING CATCH:** `payload.quotas.bands.map(...)` inside the ternary lost TS's
   `!== null` narrowing across the callback boundary — fixed with the local `const quotas`
   alias (the narrowing law for property chains in callbacks).
3. **THE PHYSICAL-DIRECTION LINT CATCH (the W-162 class, second occurrence):** the test's
   `"No active incidents right now"` literal tripped the `erp-ui/no-physical-direction` rule's
   regex (the `'right now'` false positive) — fixed to the W-162 shape: the anchored regex
   `/^No active incidents/` (the exact precedent's own fix).
4. **THE UNUSED-IMPORT CATCH:** the spec's first draft carried `withPlatformScope` unused —
   caught by typecheck, removed in the same increment.

NOT production approval — تسليم لا قبول. NEXT (W-165, T-13): THE CI/CD PIPELINES — the
deployment workflows with environment-promotion approval gates + the deployment runbooks + the
Helm charts + the multi-region optionality + the SDAIA note (OA-03).
