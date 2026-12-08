# PHASE-058 · W-135 (T-03) — THE LOGIN INTEGRATION · evidence envelope

Wave: W-135 (T-03, dated 2026-12-08). Register: CR-28/H-20/IN-28 (Enterprise
Identity & Governance). The standing order honored — this step pushed at its
own completion.

## What shipped (the D-03/D-04/D-20 settled readings, implemented)

- **MIGRATION 0188** (the in-flight addition law — the 0181 report-share
  precedent): `erp.sso_login_resolve(p_email_domain)` — the pre-GUC
  email-domain resolution (SECURITY DEFINER, read-only, STABLE; only ACTIVE
  rows resolve — the activation ladder's own letter; the 0181 unenumerable
  class). The chain 187 → 188; ZERO table delta (a function —
  ENTITY_CATALOG stays 437; the Drizzle mirror unchanged).
- **THE SINGLE-USE STATE REGISTER** — `sso-login-state.ts` (the
  LOGIN_LIMITER's own in-memory substrate class): every redirect mints a
  128-bit state; the callback POPS it (a replay never resolves twice —
  typed SSO_STATE_INVALID); TTL 5 minutes; the 10,000-entry cap with the
  eldest-drop law.
- **THE LOGIN SERVICE** — `sso-login-service.ts`:
  - `resolveRedirect(email)` — the email-first login surface: the domain
    resolves the tenant + its ACTIVE configuration through 0188 (the
    protocol preference SAML-first, the deterministic convention,
    disclosed); the SAML AuthnRequest redirect (the requestId anchored in
    the state register — the response's InResponseTo must answer it) or
    the OIDC PKCE authorization URL (S256 MANDATORY; the URL's OWN state
    + nonce + PKCE pair are the register's entry — bound at construction).
  - `completeLogin(payload)` — the single callback (the SPA relay
    contract): pops the state, verifies STRICTLY (SAML: samlify's
    signature + audience + window + InResponseTo through the REAL XSD
    schema validator; OIDC: openid-client's authorizationCodeGrant —
    iss · aud · exp · iat · nonce + the PKCE verifier), applies THE
    ACCOUNT-LINKING POLICY (D-04: the ASSERTION email's domain must be
    VERIFIED — typed SSO_DOMAIN_NOT_VERIFIED, never a link, never a
    provisioning; the JIT three-way AND provisions the least-privileged
    default; an existing user links with the membership floor), and
    issues the session through the SAME SessionService the password login
    rides (the provisioning transaction COMMITS first — the sessions FK
    sees the JIT user; the shipped stack untouched).
- **THE LOGIN CONTROLLER** — `sso-login.controller.ts`: TWO public routes
  (GET `/api/v1/identity/sso/login` + POST `/api/v1/identity/sso/callback`
  — the pre-session class; both rate-limited per-IP through the
  LOGIN_LIMITER's own class; PUBLIC_ROUTES 19 → 21).
- **THE HONEST DEPENDENCY** — `@authenio/samlify-node-xmllint@2.0.0` (the
  FIFTH federation dependency, declared at the exact resolved version):
  samlify's own law demands a schema validator; the pure-JS xmllint (no
  Java, no system binary) validates every inbound SAML message against
  the SAML 2.0 XSD — set ONCE at the module that owns the samlify
  integration.
- **THE DB SPEC** — `sso-login.db.spec.ts` (FIVE arms over real PG16, the
  chain 188 from zero): the redirect resolution (+ the typed unknown
  domain) · THE FULL SAML ROUND-TRIP against a REAL RSA-2048 signature
  (the spec wears the IdP hat — the same fixture private key the
  metadata's certificate publishes — provisioning + session issuance +
  the re-login link without re-provisioning) · the replay + tamper arms
  (typed rejections both) · the D-04 arms (the unverified-domain
  assertion refuses typed; JIT disabled + unknown user refuses typed) ·
  the OIDC round-trip (the stubbed issuer serves discovery + JWKS + the
  token endpoint; the id-token is a REAL RS256 JWT carrying the nonce
  the redirect minted).

## The gates (this session, same head)

| Gate | Verdict | Log |
|---|---|---|
| sso-login + sso-core (one process, order-independent — the cross-spec slot hygiene) | 16/16 GREEN | `db-sso-login.log` |
| migrations.db.spec + migrations.spec (the 188 chain from zero; the last-tag + journal pins) | 7/7 · 4/4 GREEN | `db-sso-login.log` |
| identity-isolation (the W-133 A1–A10 battery, re-run at the W-135 head) | 2,478/2,478 GREEN | `db-sso-login.log` |
| identity-flows + identity-http (regression + the route × role checklist) | 35/35 GREEN | `db-sso-login.log` |
| drift CLI | 431 = 431 | `gates-w135.log` |
| docs:validate | 35/35 | `gates-w135.log` |
| typecheck (api) | 0 errors | `gates-w135.log` |
| lint (api) | 0 problems | `gates-w135.log` |
| api unit battery | 107 files · 1,347/1,347 GREEN | `gates-w135.log` |

## The honest catches (self-caught, fixed in the same increment)

1. **THE DEFINER PROJECTION'S COLUMN-CASE MISMATCH**: the store's login
   resolution consumed `SELECT *` from the 0188 function — the snake_case
   output landed in a camelCase-typed row (`samlMetadata` undefined → the
   misleading "stored metadata no longer parses"). Fixed with the aliased
   SELECT (the api-keys' KEY_COLUMNS convention).
2. **THE PKCE/STATE BINDING BUG**: the OIDC redirect originally minted its
   OWN state/nonce/PKCE pair for the register while the authorization URL
   carried buildAuthorizationUrl's DIFFERENT pair — the challenge in the
   URL and the verifier in the register were never the same pair (the
   production issuer would reject the exchange). Fixed by binding the
   BUILT URL's own values into the register.
3. **THE SESSIONS-FK VISIBILITY**: the session issuance rode a separate
   pool connection while the JIT user row was still UNCOMMITTED inside the
   provisioning transaction (the FK violation). Fixed by committing the
   provisioning first — the session issues after the withTenant block (the
   invitation-accept atomicity reading).
4. **THE CROSS-SPEC SLOT HYGIENE** (the full-suite run's own class): the
   specs share one embedded PG — the one-active-per-protocol slots leaked
   between the sso-core and sso-login specs when vitest ordered sso-login
   first. Fixed with the beforeAll slot-freeing discipline in BOTH specs
   (order-independent, re-proven both orders).
5. **THE SCHEMA VALIDATOR DEPENDENCY**: samlify refuses to verify inbound
   messages without a registered schema validator (the first strict
   verification attempt surfaced it) — the honest fifth dependency
   declared and wired at the owning module.

## The D-02/D-03 disclosure (this wave's deltas)

- The chain **187 → 188** (migration 0188 — a FUNCTION; ENTITY_CATALOG
  stays 437; the Drizzle mirror unchanged; the migrations.spec last-tag
  pin flipped with the dated note).
- ROUTE_PERMISSIONS **1,481 UNCHANGED** (the two new routes are PUBLIC —
  the pre-session class; PUBLIC_ROUTES **19 → 21**; PUBLIC_ROUTE_TABLE
  **1,394 UNCHANGED** — the identity.* namespace is excluded from the
  public mirror by design, the D-09 filter).
- The permissions drift **431 = 431 UNCHANGED** · SESSION_ROUTES
  **UNCHANGED** (the self plane is the W-138/W-139 waves' own rows).
- api package.json: +`@authenio/samlify-node-xmllint@2.0.0` (the fifth
  federation dependency, the additive-review discipline).

NEXT (W-136, T-04): THE SCIM 2.0 PLANE — Users/Groups endpoints +
scim_tokens bearer auth + the group→role rules + the provisioning audit.
NOT production approval — تسليم لا قبول.
