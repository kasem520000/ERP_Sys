# PHASE-058 · W-136 (T-04) — THE SCIM 2.0 PLANE · evidence envelope

Wave: W-136 (T-04, dated 2026-12-08). Register: CR-28/IN-30 (Enterprise
Identity & Governance). The standing order honored — this step pushed at
its own completion.

## What shipped (the D-05/D-20 settled readings, implemented)

- **THE SCIM TOKEN CONSOLE** — `scim-token-service.ts` + `scim.store.ts`
  + `scim-tokens.controller.ts` (the 055 api-keys discipline verbatim):
  the raw token mints at the server (`erp_scim_` + 256 bits, base64url)
  and returns EXACTLY ONCE in the issuance/rotation response; the ONLY
  stored form is its SHA-256 hash (GLOBALLY unique — one presented token
  resolves to exactly one row); the rotation pair (the successor issued +
  the old token revoked with rotated_from linked, one transaction); the
  honest revoke terminal (the row survives as frozen evidence — this
  register has NO delete); the last-used stamp rides the THROTTLED touch
  (the 055 D-06 law, carried as `SCIM_LAST_USED_THROTTLE_MS` — never a
  per-request write; a refused floor never stamps). Four session-plane
  routes (`identity.scim`-guarded, `identity.enterprise_sso`-gated):
  ROUTE_PERMISSIONS 1,481 → 1,485.
- **MIGRATION 0189** (the in-flight addition law — the 0159
  api_key_by_hash precedent): `erp.scim_token_by_hash(p_token_hash)` —
  the pre-auth SCIM bearer resolution (SECURITY DEFINER, read-only,
  STABLE; the row's `last_used_at` rides the SAME projection for the
  throttled touch; the tenant's live state rides the SAME single pre-GUC
  query). The chain 188 → 189; ZERO table delta.
- **MIGRATION 0190** (the in-flight addition law — the 0164 key-actor
  precedent VERBATIM, the wave's own honest catch surfaced by the DB
  spec): `audit_events.actor_scim_token_id` + the composite FK to
  `scim_tokens(id, tenant_id)` — the provisioning audit trails carry the
  TOKEN's identity (D-05's own letter: never a fabricated user), and the
  0164 resolution routes every non-user uuid onto actor_api_key_id — a
  scim uuid violated that FK and the write 500'd. The floor: a scim
  uuid rides its OWN axis; garbage still refuses at the api_keys FK.
  The store's ONE append statement resolves (user → actor_id; scim
  token → actor_scim_token_id; else → actor_api_key_id). The chain
  189 → 190; ZERO table delta (an ALTER).
- **THE SCIM 2.0 PLANE** — `scim.controller.ts` (`/scim/v2`, RFC 7644):
  POST Users (201 + Location), GET Users (the ListResponse §3.4.2 + the
  closed filter subset `userName eq "…"` / `active eq true|false`), GET
  Users/:id (A7 parity — unknown == foreign), PATCH Users/:id (the
  closed set: active · userName · name.givenName · name.familyName —
  the PatchOp translated at the seam, anything else refuses typed),
  DELETE Users/:id (the deactivate terminal: 204; the row survives, the
  memberships go REVOKED, the sessions die), GET Groups (the READ
  surface over the tenant's configured group→role rules — the rules are
  the settings plane's own act, NEVER SCIM-mutated), GET
  ServiceProviderConfig (the honest capability statement: the closed
  sets disclosed). The plane renders SCIM resources verbatim — NEVER
  the platform envelope; the errors ride the RFC 7644 §3.12 envelope
  (the error filter's own /scim/v2 branch with the RFC's scimType
  where it has one: invalidValue · invalidPath).
- **THE BEARER MIDDLEWARE** — `scim-auth.middleware.ts` +
  `scim-guard-registrar.ts` (the 055 public-api guard registrar's own
  class: the pathless raw express middleware on the adapter's instance
  at PROVIDER-INSTANTIATION time): the presented token IS the credential
  (NEVER a session, NEVER PUBLIC_ROUTES — D-20's own letter); the
  resolution runs through 0189; the revoked/expired/unknown floors
  refuse typed; the suspended-tenant + expired-sandbox floors refuse
  typed at the middleware (the same floors the session plane enforces);
  the SYNTHETIC scim principal (the 055 key-principal class: the
  SessionContext shape with the api_key marker + the resolved tenant —
  RLS preserved, one tenant's token can never reach another's data).
- **THE GROUP→ROLE RULES** (D-05): the `identity.scim.group_roles`
  tenant setting (the closed `Record<string, string>` — displayName →
  role key); a user created under a group WITHOUT a rule refuses TYPED
  at the provisioning seam (never a silent default role — the
  provisioning never guesses); a create with `active: false` lands the
  honest terminal directly (RFC 7644 §4.1's own letter).
- **THE PROVISIONING SERVICE** — `scim-provisioning-service.ts` +
  `scim-errors.ts`: the Users resource maps to a platform user (userName
  IS the email — the enterprise IdP's login name); the groups grant the
  tenant's cloned roles; every SCIM mutation writes its
  `scim_provision.*` audit event (the actor = the TOKEN, through the
  0190 axis); the deactivate revokes the memberships + kills the
  tenant's sessions (the same honest terminal the admin console rides).
- **THE DB SPEC** — `scim.db.spec.ts` (EIGHTEEN arms over real PG16,
  the chain 190 from zero): the show-once law (the whole-row scan
  proves the raw material appears in NO column of ANY row) · the
  throttled last-used stamp (the second resolution inside the window
  does not move it) · the rotation pair · the revoke/unknown/expired
  typed refusals (the A7 discipline) · the provisioning round-trip (the
  role granted + the audit event carries the TOKEN) · the group-rule
  floor · the duplicate userName conflict · the A7 pair · the closed
  patch set (the deactivate revokes memberships + kills sessions; the
  rename + its clash floor; the empty patch refuses typed) · the
  ListResponse's filtered page + the RLS arm (tenant B never renders
  tenant A's users) · the Groups READ surface · the middleware's five
  arms (the synthetic principal · the missing presentation · the
  non-scim passthrough · the suspended-tenant floor · the generic
  invalid).

## The gates (this session, same head)

| Gate | Verdict | Log |
|---|---|---|
| scim.db.spec (the wave's own suite) | 18/18 GREEN | `db-scim.log` |
| migrations.db.spec + migrations.spec (the 190 chain from zero; the last-tag + journal pins) | 7/7 · 4/4 GREEN | `db-scim.log` |
| identity-isolation (the W-133 A1–A10 battery, re-run at the W-136 head) | 2,478/2,478 GREEN | `db-scim.log` |
| identity-flows + identity-http (regression) | 35/35 GREEN | `db-scim.log` |
| sso-core + sso-login + mfa-policy (the 058 siblings + the settings neighbor) | 25/25 GREEN | `db-scim.log` |
| drift CLI | 431 = 431 | `gates-w136.log` |
| docs:validate | 35/35 | `gates-w136.log` |
| typecheck (api) + the full forced gate | 0 errors · 8/8 | `gates-w136.log` |
| lint (api) + the full forced gate | 0 problems · 8/8 | `gates-w136.log` |
| api unit battery | 1,347/1,347 GREEN (107 files) | `gates-w136.log` |

## The honest catches (self-caught, fixed in the same increment, disclosed)

1. **The 0164 FK catch → MIGRATION 0190** (the wave's own): the
   provisioning audit trails carry the TOKEN's identity per D-05, but
   the 0164 key-actor resolution routes every non-user uuid onto
   actor_api_key_id — a scim_tokens uuid violated the api_keys FK and
   the audited write 500'd. Fixed by the 0190 axis (the 0164 precedent
   verbatim), proven by the spec's actor-axis arm
   (`actorScimTokenId` set · `actorId` NULL).
2. **The unaliased projection catch**: the first `resolveTokenByHash`
   ran `SELECT *` against the 0189 function — the snake_case outputs
   rendered every camelCase field undefined and the revoked floor fired
   on `undefined !== null`. Fixed by the explicit aliased projection;
   disclosed at the store.
3. **The spec's own CHECK catch**: the DBA-hat expiry UPDATE violated
   the row's `expires_at > created_at` CHECK — the fixture now moves
   the whole window (both columns), never fabricating a clock.
4. **The environmental catch (the §0a class)**: the combined
   `turbo run typecheck lint --force` (16 parallel tasks) crashed
   @erp/web#typecheck with exit 137 (OOM on the memory-constrained
   container) — the sequential re-run proves both gates green
   (typecheck 8/8 · lint 8/8); the disclosure rides `gates-w136.log`.

NOT production approval — تسليم لا قبول.
