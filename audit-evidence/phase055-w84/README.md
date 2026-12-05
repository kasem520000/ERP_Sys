# PHASE-055 — W-84 THE SCOPE MODEL + THE PUBLIC AUTH GUARD — the wave's evidence envelope

**Delivered 2026-12-05** (T-04; the standing order honored — this step pushed
at its own completion, on the W-83 lifecycle head).

§0a first: the remote verified — `main @ dd74fe9` = the W-83 lifecycle head;
the NINE tag anchors intact; the working tree clean at HEAD.

## THE DELIVERY (T-04 — D-07/D-08/D-09)

- **THE GENERATED PUBLIC ROUTE TABLE**
  (`application/public-route-table.ts`): the `/api/public/v1/*` mirror,
  generated from `ROUTE_PERMISSIONS` (never hand-listed) — every included
  row mirrors VERBATIM (the same path under the versioned public prefix
  `/api/v1/X` ⇔ `/api/public/v1/X`, the same method, the SAME permission).
  **THE ELIGIBILITY FILTER (D-09's deterministic derivation)**: the
  EXCLUDED namespaces — `platform.*` (the platform-staff plane), `identity.*`
  (the session plane), `tenancy.*` (the tenant lifecycle plane), and `api.*`
  (the API-platform MANAGEMENT plane — a key can never manage keys: the
  privilege-escalation floor, the acceptance #2 class).
- **THE PUBLIC AUTH GUARD** (`infra/auth/public-api.middleware.ts`): the key
  presentation (Bearer first, then X-API-Key) → the resolution (W-83's
  resolveActive face — the typed refusals ride the standing filter) → **THE
  SYNTHETIC KEY-PRINCIPAL on the SAME SessionContext shape** (principalKind
  "api_key" — the tenant resolved FROM the key; permissions = the key's
  scope set; the audit trails carry the KEY's id, never a fabricated user) →
  **the typed scope pre-check** (the route's registry row must exist in the
  mirror table — else API_KEY_ROUTE_NOT_PUBLIC — and the row's permission
  must be in the key's scopes — else API_KEY_SCOPE_REQUIRED with the
  missing scope NAMED) → **the URL rewrite** onto the SAME handlers (the
  ordinary controller stack: the envelope, the idempotency law, the ERROR
  filter, the tenant GUC through the services' own withTenant — RLS
  preserved on public paths).
- **THE RAW REGISTRATION** (`application/public-api-guard-registrar.ts`): the
  guard registers as a PATHLESS raw express middleware at
  provider-instantiation time (BEFORE the routes mount). **THE EXPRESS 5
  FINDINGS (disclosed, empirical)**: the consumer's forRoutes path-bound
  layers strip req.url for everything after them AND restore it around the
  layer — a URL rewrite through them never reaches the router (proven by
  probe); a pathless app.use layer neither strips nor restores — the
  rewrite propagates (proven by probe: 200 through the twin). The module
  class constructor injection of HttpAdapterHost CRASHED the DI (disclosed)
  — the registrar PROVIDER is the supported shape.
- **THE INTERCEPTOR'S KEY BRANCH** (`infra/context/tenant-context.interceptor.ts`):
  the synthetic principal rides the SAME tenant floors — the SUSPENDED
  tenant's keys refuse, the expired SANDBOX tenant's keys refuse, the
  write-plane read-only grace law rides the same projection — and the SAME
  tenant UoW (withTenant — RLS on every tenant-owned touch). The tenant
  state arrives from the resolution itself (migration 0160's tenants join —
  the SAME single pre-GUC query the guard ran; never a second lookup).
- **Migrations 0160 + 0161** (the in-flight addition law's own dated slots):
  0160 the resolution's tenant-state extension (DROP+CREATE — PG refuses a
  return-type change on CREATE OR REPLACE, the honest catch) · **0161 THE
  API KEY NAMESPACE RENAME COMPANION — THE 0060 LAW (the wave's headline)**:
  `platform.*` is the NEVER-TENANT-ASSIGNABLE namespace (matrix §3.10 + the
  identity-flows checklist's own law), and the API-platform settings keys
  are TENANT-plane — they ship as **api.\*** (the PHASE-052 W-43 ruling (ب)
  precedent VERBATIM), NOT the phase doc §4's platform.api.\* letter. 0158
  amended with the F1-style dated correction note; 0161 converges any DB
  that applied the one-wave earlier spelling (idempotent: DELETE the seven
  platform.api.* rows + re-INSERT as api.* + re-grant the owner). The ROUTE
  PATHS keep the /api/v1/platform/api-keys settings-plane grouping (paths
  are not keys); the FOUR FEATURE FLAGS keep platform.api.* (the
  ENTITLEMENT plane's own namespace).
- **THE SCOPE-SET UPDATE ROUTE** (PUT /api/v1/platform/api-keys/:id/scopes on
  api.scopes.manage — ROUTE_PERMISSIONS 1,387 → 1,388): the same validation
  floor as issuance (⊆ the matrix, ⊆ the issuer's own set — the privilege
  floor holds on every edit, never only the first).
- The error filter's PHASE-055 block: the credential plane (401), the
  scope/privilege floors (403), the not-found + eligibility (404, A7
  parity), the rotation conflict (409); the validation floors fall to the
  422 default.

## THE WAVE'S BATTERY (every log this envelope)

| Check | The result |
|---|---|
| THE PUBLIC AUTH SPEC (`__db__/api_platform/public-auth.db.spec.ts` — the full Nest pipeline over real PG) | **6/6 GREEN** — the same-handler proof (a key-authenticated request reaches the ORDINARY controller through the twin: the rewrite + the synthetic principal + the PermissionsGuard's second floor all ride) · the scope enforcement floor (acceptance #2's arm: the narrow-scope key refused typed with the missing scope NAMED in the payload) · the eligibility filter (the excluded plane refuses typed — a key can never manage keys) · the presentation floor (401 typed + the generic invalid, no existence disclosure) · the X-API-Key form · the derivation (the mirror table excludes the four documented namespaces, mirrors verbatim) |
| THE FAMILY (post-rename) | **33/33 GREEN** (the lifecycle 6 + the public-auth 6 + identity-flows 21 — INCLUDING the route × role checklist that caught the naming collision) |
| THE 161-CHAIN FROM ZERO | CHAIN_161_APPLIED — schema_version=161 · journal=161 → [check-rls] OK — 405 catalog tables |
| typecheck (api) | clean |
| lint (api) | clean |
| THE API UNIT BATTERY | **99 · 1,250 standing GREEN** |
| docs:validate | **34/34** |
| permissions drift | **401 = 401** (the seven keys renamed, never added) |
| id-ledger | **0 errors** |
| ROUTE_PERMISSIONS | **1,388 + SESSION_ROUTES 31** |

## THE HONEST CATCHES (all fixed in the same increment, the logs kept)

1. **THE EXPRESS 5 STRIP/RESTORE LAW** (the headline): the consumer's
   forRoutes path-bound layers strip req.url for downstream layers — a
   public-plane rewrite through them never reaches the router. The honest
   mechanism: the PATHLESS raw registration at provider-instantiation time
   (before the routes mount). The module-class constructor injection of
   HttpAdapterHost crashed the DI — the registrar provider is the fix.
2. **THE PATH PREFIX BUG**: the mirror table first generated
   `/api/public/api/v1/...` (the prepend shape) instead of the doc's
   `/api/public/v1/...` (the replace-`/api/`-with-`/api/public/` shape) —
   the eligibility test caught it.
3. **THE TENANT-CONTEXT INTERCEPTOR**: the first synthetic principal failed
   the membership lookup (TenantContextRequiredError) — the interceptor's
   key branch consumes the resolution's own tenant state (migration 0160),
   never a membership; the suspended/sandbox/grace floors apply EXACTLY as
   to a user.
4. **PG refuses a return-type change on CREATE OR REPLACE** — the 0160
   extension DROPs + CREATEs (the 0136 DROP+ADD precedent).
5. **THE NAMING COLLISION (the 0060 law — the identity-flows checklist's
   own catch)**: platform.api.* keys are tenant-plane; platform.* is never
   tenant-assignable — the rename to api.* (0158 amended + the 0161
   companion; the 052 W-43 precedent verbatim).

## THE CONSTANTS (the wave's close)

the chain 159 → 161 (two in-flight dated slots, ZERO table delta — the
catalog stays 405) · the drift 401 = 401 (renamed, never added) ·
ROUTE_PERMISSIONS 1,383 → 1,388 · the api unit 1,250 standing. NEXT: W-85 —
the rate limits + the IP allowlists (T-05: the sliding-window counters +
the 429 typed envelope with Retry-After + the exact-match allowlists). NOT
production approval — تسليم لا قبول.
