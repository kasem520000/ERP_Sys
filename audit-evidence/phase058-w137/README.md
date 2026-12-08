# PHASE-058 · W-137 (T-05) — THE LDAP BRIDGE · evidence envelope

Wave: W-137 (T-05, dated 2026-12-08). Register: CR-29/IN-29 (Enterprise
Identity & Governance). The standing order honored — this step pushed at
its own completion.

## What shipped (the D-06 settled reading, implemented)

- **THE LDAP CONFIGURATION SERVICE** — `ldap-config-service.ts` +
  `ldap.store.ts` + `ldap-errors.ts` (the sso register's own class): the
  connector profile lands DRAFT with the bind credentials SEALED through
  the AES-256-GCM envelope (never a plain column, never rendered on any
  read — `hasSealedCredentials` is the only flag); the profile floors
  (bare host — never a URL; the DN shapes; the balanced filter; the
  five-field cron through cron-parser; the closed attribute-map target
  set email · fullName · externalId; the group→role map + the group
  filters' DN shapes); THE STATUS LADDER (never a silent skip): DRAFT →
  VERIFIED rides ONLY the test-this-configuration button (the harness
  binds against the real directory + verifies the search base exists —
  a typo'd DN surfaces at the button, never at 3 AM in the cron);
  VERIFIED → ACTIVE (ONE ACTIVE connector per tenant — the partial
  unique's typed face with the incumbent's own number); ACTIVE →
  SUSPENDED is the honest terminal (NO delete); SUSPENDED → ACTIVE
  re-enters through the same conflict floor; THE TESTED-ARTIFACT LAW: a
  profile change reverts VERIFIED/ACTIVE to DRAFT — the schedule + the
  maps + the sealed-credential rotation are NOT the tested artifact.
- **THE CONNECTION HARNESS** — `ldap-connection.ts` (D-06: `ldapts`
  9.3.6 — the exact resolved version declared at W-133; the client
  NEVER ships to the web): the narrow client seam (bind · search ·
  unbind), the explicit operation + connect timeouts (a wedged
  directory never wedges the batch), the verify harness (the test
  button's own arm), and the bounded user search — every refusal
  renders through THE ACTIONABLE-ERROR LAW (`LdapConnectionFailedError`
  with the URL + the cause the server gave).
- **THE SERVER-SIDE SYNC** (the acceptance #3 law): the scheduled
  sweep + the tenant's own run-now button ride the SAME implementation —
  bind (the sealed credentials opened server-side only), search the
  tenant's user filter (bounded at 500), map the closed attribute set
  onto platform users (link-by-email — the SCIM JIT class: an existing
  user links, a new user provisions with the never-guessable password
  hash), grant the group→role memberships through the memberOf axis ∩
  the configured map (ADDITIVE-ONLY — the sync grants, never revokes —
  the admin console owns that terminal), write the `ldap_sync.*` audit
  events, and mark the per-config register (OK with the honest count ·
  FAILED with the ACTIONABLE error text — the job console's own
  register: `last_sync_at` · `last_sync_status` · `last_sync_error`).
- **THE SYNC SWEEP** — `ldap-sync-sweep.job.ts` (the scorecard-sweep
  shape verbatim): every fifteen minutes, per ACTIVE tenant,
  entitlement-gated on `identity.enterprise_sso` (the 0187 §2 plan
  grants), each ACTIVE connector's OWN `sync_cron` decides due (the
  cron-parser next-fire-after-last-sync evaluation); one connector's
  failure NEVER kills the batch (the per-config isolation); the
  registration rides the degraded-boot discipline (the module's
  onModuleInit catch). ROUTE_PERMISSIONS 1,485 → 1,494 (the nine
  session-plane routes: the register read, the create, the detail, the
  PATCH, the test button, the activate, the suspend, the resume, and
  THE RUN-NOW SYNC).
- **THE DB SPEC** — `ldap.db.spec.ts` (THIRTEEN arms over real PG16,
  the chain 190 from zero, the fixture directory through the connect
  seam — the specs never touch a live network): the sealed-bind
  whole-row scan (the plaintext appears in NO column) · the seven
  profile floors (each refuses typed) · the ladder (the test button
  drives DRAFT → VERIFIED; the refused bind renders through the
  actionable-error law; the one-active conflict names the incumbent;
  the suspend/resume pair; the DRAFT activation refuses typed) · the
  tested-artifact law (the host change reverts; the schedule does not)
  · the sync round-trip (provisions both users + grants the mapped
  group's cloned viewer role + the ldap_sync.completed audit event +
  the register marks OK) · the idempotent re-sync (LINKS, no duplicate
  memberships — the additive-only law) · the rotated-bad credential
  (FAILED + the readable cause + the ldap_sync.failed audit event + the
  recovery path) · the entry floor (an entry without the mapped email
  refuses typed) · the due evaluation (explicit timestamps — the
  fired/not-fired/never-synced/unparsable quartet) · the sweep's
  entitlement gate + the isolation (the unreachable host marks the
  honest FAILED, the batch returns).

## The gates (this session, same head)

| Gate | Verdict | Log |
|---|---|---|
| ldap.db.spec (the wave's own suite — green TWICE consecutively, the run-scoped emails' stability proof) | 13/13 GREEN ×2 | `db-ldap.log` |
| the identity/ DB folder (scim + sso-core + sso-login + ldap — the whole 058 identity family) | 47/47 GREEN | `db-ldap.log` |
| identity-isolation + identity-flows + identity-http + jobs (regression — the W-133 A1–A10 battery) | 2,517/2,517 GREEN | `db-ldap.log` |
| drift CLI | 431 = 431 | `gates-w137.log` |
| docs:validate | 35/35 | `gates-w137.log` |
| typecheck (api) | 0 errors | `gates-w137.log` |
| lint (api) | 0 problems | `gates-w137.log` |
| api unit battery | 1,347/1,347 GREEN (107 files) | `gates-w137.log` |

## The honest catches (self-caught, fixed in the same increment, disclosed)

1. **The spec's persistence catch**: the first green run left the two
   fixture users in the shared DB — the re-run's provisioning arm found
   them already provisioned. Fixed by RUN-SCOPED fixture emails (the
   `ldap-ada-${RUN}` class) and proven by the twice-consecutive green
   runs in the evidence log.
2. **The due-arm's wall-clock catch**: the "5 minutes ago is not due"
   assertion depended on where the wall clock's minute boundary fell
   against the */15 fires (a 5-minute window spans a fire minute a third
   of the time). Fixed with EXPLICIT timestamps (10:04 anchor — 10:10
   not due, 10:20 due) — never the wall clock in a cron assertion.
3. **The cross-suite slot catch**: the ladder suite's resumed ACTIVE
   connector blocked the sync suite's beforeAll activation — the
   sso-core spec's own cross-spec slot hygiene law applied (the new
   suite frees the tenant's ACTIVE slot first).

NOT production approval — تسليم لا قبول.
