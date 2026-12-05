# PHASE-055 — W-83 THE KEY LIFECYCLE — the wave's evidence envelope

**Delivered 2026-12-05** (T-03, the key lifecycle wave; the standing order
honored — this step pushed at its own completion, on the W-82 foundation head).

§0a first: the remote verified — `main @ 51f23c1` = the W-82 foundation head;
the NINE tag anchors intact; the working tree clean at HEAD.

## THE DELIVERY (T-03 — INV-040's first proof arms)

- **The module** `apps/api/src/modules/api_platform/` (the module wiring lands
  in app.module): domain/api-platform-errors (the typed refusals:
  API_KEY_INVALID the generic credential plane refusal — no existence
  disclosure; API_KEY_REVOKED; API_KEY_EXPIRED; API_KEY_ROTATION_PAIR_INVALID;
  API_SCOPE_UNKNOWN; API_SCOPE_PRIVILEGE_FLOOR) · infrastructure/api-key.store
  (the ONLY writer of api_keys; the SHA-256 the only credential form passing
  through any write path) · application/api-key-service (the lifecycle: issue
  with the show-once raw + the scope floor + the privilege floor; the rotation
  pair law — the successor insert + the old key's revocation + the link in ONE
  transaction; the immediate revocation; the throttled last_used; the
  resolveActive face — the W-84 guard's substrate) · presentation/
  api-keys.controller (the four lifecycle routes).
- **Migration 0159** (the D-01 in-flight addition law's own dated slot): the
  pre-auth resolution `erp.api_key_by_hash` — the exact-hash SECURITY DEFINER
  projection (the 0003 invitation_by_token precedent: unenumerable, revocable;
  RLS cannot serve the lookup because the tenant is the resolution's OUTPUT).
  **THE OWNERSHIP LAW caught at the spec**: FORCE RLS binds even the table
  owner, so the function is owned by the dedicated NOLOGIN BYPASSRLS role
  `erp_definer` (the 0003 §pre-GUC record verbatim — the first draft created it
  under erp_migrate and the spec honestly caught the zero-rows read).
- **ROUTE_PERMISSIONS 1,383 → 1,387**: the four lifecycle routes
  (`GET/POST /api/v1/platform/api-keys`, `POST …/:id/revoke` on
  platform.api.keys.manage, `POST …/:id/rotate` on platform.api.keys.rotate)
  with the dated note.

## THE WAVE'S BATTERY (every log this envelope)

| Check | The result |
|---|---|
| THE KEY LIFECYCLE SPEC (`__db__/api_platform/api-key-lifecycle.db.spec.ts` — the whole chain 159 applied from zero by the suite's own boot) | **6/6 GREEN** — the hashed-only creation (the raw returned once, the SHA-256 verified against the row, the WHOLE-ROW SCAN clean — the raw material in NO column of ANY row) · the resolution (the definer projection + the tenant; the unknown key refuses the generic invalid) · the scope floor (API_SCOPE_UNKNOWN + API_SCOPE_PRIVILEGE_FLOOR) · the rotation pair law (the successor ACTIVE + the old REVOKED with the link; a revoked key never rotates again — zero residue) · the revocation + the expiry + the throttled last_used · the matrix membership source (the seeded permissions table IS the catalog — 401) |
| typecheck (api) | **clean** (0 errors) |
| lint (api) | **clean** |
| THE API UNIT BATTERY | **99 · 1,250 standing GREEN** |
| docs:validate | **34/34** |
| permissions drift | **401 = 401** |
| id-ledger | **0 errors** |
| ROUTE_PERMISSIONS | **1,387 + SESSION_ROUTES 31** (the tsx recount) |

## THE HONEST CATCHES (all fixed in the same increment, the logs kept)

1. `count(*)::text + 1` — the text+int operator error (the cast order); fixed
   as `(count(*) + 1)::text`.
2. drizzle's template expands bare JS arrays into param lists — the scopes
   insert failed the array-in floor; fixed with the `ARRAY[...]::text[]`
   binding (recorded in the store's own comment for the W-88 webhook store to
   follow).
3. The synthetic actor ("actor-1") failed the audit FK + uuid shapes — the
   spec seeds a REAL fixture user (the controller always passes a session
   userId; the revoked_by CHECK floor demands the real actor).
4. **THE OWNERSHIP LAW** (the headline catch): the definer function created
   under erp_migrate read ZERO rows (FORCE RLS binds even the table owner) —
   fixed to the erp_definer NOLOGIN BYPASSRLS owner per the 0003 precedent,
   proven green by the resolution arm.
5. The controller import depths (one level) — the typecheck caught, fixed.

## THE CONSTANTS (the wave's close)

the chain 158 → 159 (0159 ZERO table delta — the catalog stays 405) · the
drift 401 = 401 · ROUTE_PERMISSIONS 1,383 → 1,387 · the api unit 1,250
standing. NEXT: W-84 — the scope model + the public auth guard (T-04: the
synthetic key-principal on the SAME SessionContext shape + the scope
enforcement + the tenant GUC path — RLS preserved on public paths). NOT
production approval — تسليم لا قبول.
