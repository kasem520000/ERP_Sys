# PHASE-055 — W-85 THE RATE LIMITS + THE IP ALLOWLISTS — the wave's evidence envelope

**Delivered 2026-12-05** (T-05; the standing order honored — this step pushed
at its own completion, on the W-84 scope-model head `101aebc`).

§0a first: the remote verified — `main @ 101aebc` = the W-84 head (local =
remote 0/0; the working tree carried the wave's own WIP, disclosed below);
the NINE tag anchors intact.

## THE DELIVERY (T-05 — D-10, acceptance #3's arms)

- **THE PER-KEY RATE LIMITER**
  (`application/api-rate-limiter.ts` — the wave's new engine): the
  enforcement is the PUBLIC GUARD'S OWN STEP, after the key resolution and
  BEFORE the route/scope checks (a flooding key gets its 429s even on
  unknown routes; the counters reflect the CALLS, refused ones included).
  One short tenant UoW per call (the resolution's own tenant — RLS on every
  tenant-owned touch): the allowlist read → the windows read → BOTH bucket
  bumps (minute + hour, atomic upsert-increments) → the throttled
  `last_used` touch.
- **THE PLAN-TIERED WINDOWS — SETTINGS-PLANE PRODUCT DATA** (never
  scattered literals): the `api.rate_limit_windows` registry entry
  (STARTER/BUSINESS/ENTERPRISE × perMinute/perHour; the documented defaults
  60/1,000 · 300/5,000 · 1,200/20,000 — declared product decisions, not
  tax rates) read through the standing effective-setting merge and
  RE-VALIDATED through `parseSettingValue` — **FAIL-CLOSED on a malformed
  stored row** (the typed refusal, never an unbounded pass; the write path
  validates on every route, the read-side floor guards direct DB
  tampering — the arm proves it both ways).
- **THE 429 TYPED ENVELOPE** (`API_KEY_RATE_LIMITED`): the window-reset
  Retry-After semantics — the whole seconds to the CURRENT minute bucket's
  end (`(ms + 999) / 1000 | 0`, never below 1 — the RATE_LIMITED
  precedent's own integer idiom); the Retry-After header rides the error
  filter's `retryAfterOf` mapping; the details carry the keyId + the
  retryAfterSeconds pair.
- **THE IP ALLOWLIST — THE EXACT-MATCH LAW**: the empty list = allow-all;
  a non-empty list requires the source IP to match one entry EXACTLY
  (CIDR parsing deliberately NOT shipped); the disallowed source refuses
  typed `API_KEY_IP_NOT_ALLOWED` (403) BEFORE it draws any rate budget — a
  refused source is not a caller. The source extraction is the
  sessions-controller `clientIp` pattern verbatim (the first
  x-forwarded-for value behind the trusted proxy, else the socket's own
  remote address).
- **THE THROTTLED `last_used`** (D-06's law riding at the guard): the
  resolution's own `lastUsedAt` stamp decides — the touch rides the
  bumping UoW's commit at most once per 60s window, never a per-request
  write.
- **THE MANAGEMENT ROUTES** (ROUTE_PERMISSIONS **1,388 → 1,391**, the
  session plane): `GET/PUT /api/v1/platform/api-keys/:id/allowlist`
  (`api.allowlists.manage` — the whole-list replacement in ONE
  transaction, the before/after pair audited; the zod floor `z.union([z.ipv4(),
  z.ipv6()])` refuses a CIDR/malformed literal typed 422) ·
  `GET /api/v1/platform/api-keys/:id/usage` (`api.usage.view` — the
  ledger rows VERBATIM + the tier's effective window pair from the same
  settings plane — the DATA-SLOT law: the console renders the same
  numbers the enforcement used).
- **THE ERROR FILTER'S PHASE-055 EXTENSION**: the rate-limit floor → 429
  + the Retry-After header; the allowlist floor joins the 403 family
  (the scope floor's own class).

## THE WAVE'S BATTERY (every log this envelope)

| Check | The result |
|---|---|
| THE RATE-LIMITS SPEC (`__db__/api_platform/rate-limits.db.spec.ts` — the full Nest pipeline over real PG: the 429 arm, the counters arm, the allowlist law, the editor floor, the throttled touch, the fail-closed floor) | **6/6 GREEN** |
| THE FAMILY (`api-key-lifecycle` 6 + `public-auth` 6 + `rate-limits` 6 + `identity-flows` 21 — the route × role checklist rides identity-flows) | **39/39 GREEN** |
| THE AFFECTED CONFIGURATION PLANES (the settings-registry member's own folder) | **11 files · 73/73 GREEN** |
| typecheck (api) | clean |
| lint (api) | clean |
| THE API UNIT BATTERY | **99 · 1,250 standing GREEN** |
| docs:validate | **34/34** |
| permissions drift | **401 = 401** (no new keys — the routes ride the 0158 seed) |
| id-ledger | **0 errors — implemented G 72 · INV 39 · BR 108** |
| ROUTE_PERMISSIONS | **1,391 + SESSION_ROUTES 31** |

## THE HONEST CATCHES (all fixed in the same increment, the logs kept)

1. **THE ROLLBACK LAW (the wave's headline catch)**: the first draft threw
   the 429 INSIDE the counters' own UoW — the transaction rolled the
   refused call's counter bumps BACK with the refusal (the counters arm
   caught it: the minute sum read 3 where 4 calls were made). The fix:
   the limit floors evaluate AFTER the bumping UoW commits (the bumps are
   durable when the 429 throws); the allowlist + malformed-settings
   refusals land BEFORE the bumps inside the UoW (nothing to roll back).
   Disclosed at the limiter's own header — the counters-arm's first RED
   was the catch's own evidence.
2. **THE ZOD V4 FORMATS LAW**: `z.string().ip()` is the v3 shape — v4
   ships the format validators top-level (`z.ipv4()`/`z.ipv6()`; the
   union is the editor's floor).
3. **THE ADR-0009 LINT LAW**: `Math.floor`/`Math.ceil` are restricted
   even for time arithmetic — the house integer idioms (`x | 0` floor;
   `(ms + 999) / 1000 | 0` ceil — the identity rate-limiter's own
   precedent) replaced them.
4. **THE DRIZZLE EXECUTE CONSTRAINT**: `execute<T>` demands
   `Record<string, unknown>` — interfaces lack the implicit index
   signature; the UsageWindowRow interface became a type literal.
5. **THE NEVER-PUSHED W-83 LOG** (disclosed at the wave's start): an
   untracked `audit-evidence/phase055-w83/api-platform-family.log` (a
   2-file/12-test family run from the W-83→W-84 transition) was found in
   the working tree — committed AS-IS with this wave (the archive is
   additive-only; the run it records was superseded by W-84's committed
   `post-rename-family.log` 33/33).

## THE CONSTANTS (the wave's close)

the chain **161 unchanged** (a CODE-ONLY wave — no migration; the tables
ride the W-82 foundation 0156) · the catalog **405 unchanged** · the drift
**401 = 401** unchanged · **ROUTE_PERMISSIONS 1,388 → 1,391** +
SESSION_ROUTES 31 · the api unit **1,250 standing**. NEXT: W-86 — the
public API surface's own waves (the openapi.json pre-auth route + the
streams + the BI feeds ride W-87/W-89/W-90; W-84's guard + mirror table
are already standing). NOT production approval — تسليم لا قبول.
