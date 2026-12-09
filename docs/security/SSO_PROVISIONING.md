# SSO_PROVISIONING — The Federated Identity Configuration Guide (دليل تهيئة الهوية الموحدة)

> **Status:** STABLE · **Owner:** Identity Architecture · **Updated:** 2026-12-09 (PHASE-058 W-148 — T-15, D-23; the architecture record is [ADR-0020](../architecture/ADR/ADR-0020-identity-federation.md))

The tenant-administrator's guide to the enterprise identity federation: SAML 2.0, OIDC,
SCIM 2.0 provisioning, and the LDAP bridge. All four surfaces live under `/settings`
(`/settings/sso` · `/settings/scim` · `/settings/ldap`), gated on the
`identity.enterprise_sso` entitlement flag (0187-seeded, template-composable,
enterprise-first — starter at the declared neutral zero) and the 0187-seeded
`identity.*` permission keys ([AUTHORIZATION_MATRIX §3.34](AUTHORIZATION_MATRIX.md)).

**The out-of-scope fence (binding)**: the shipped password/TOTP login stack is NEVER
touched — the federation plane adds methods, never narrows the existing path. A user
with a platform password can always sign in with it (unless the tenant's own policies
say otherwise, which is the tenant's choice, not the plane's).

## 1. SAML 2.0 — metadata-first configuration (`/settings/sso`)

1. **Create the configuration** with the IdP's **metadata XML** (pasted verbatim into
   the create dialog — parsed + shape-validated at save; `samlMetadata` is REQUIRED for
   the SAML protocol and the OIDC fields must be absent — the protocol-payload XOR
   floor). The tenant's SP entity id + ACS URL display on the board for the IdP side's
   own configuration.
2. **Verify the email domains** the tenant owns (`verifiedDomains` — the account-linking
   policy's own floor: an assertion matching an existing platform user's email links
   ONLY when the domain is verified here).
3. **Press the test-this-configuration button** — the per-tenant harness runs the
   strict-verification checks against the imported metadata BEFORE the status may go
   ACTIVE: unsigned assertions, audience mismatches, and expired/not-yet-valid windows
   are typed rejections; the clock skew is bounded and declared. The button is the
   ladder's ONLY DRAFT → VERIFIED driver (D-02's acceptance law).
4. **Activate** — the configuration goes ACTIVE (one ACTIVE SAML + one ACTIVE OIDC per
   tenant — the partial unique). The ladder DRAFT → VERIFIED → ACTIVE → SUSPENDED has
   NO delete: the honest terminal (a deleted configuration would orphan the audit
   trail); suspend/resume are the deactivation acts.
5. **JIT provisioning rules** (`jitRules`: enabled, allowed domains, default role) —
   JIT requires the three-way AND: the domain verified AND in the JIT allowlist AND JIT
   enabled. An unverified domain with JIT enabled is a typed rejection
   (`identity/sso-domain-not-verified`).
6. **Attribute mapping** (`attributeMapping`: IdP claim → platform user field) — the
   login redirect is tenant-resolved; the callback resolves the tenant + configuration
   BEFORE any session exists (the public pre-session route class).

## 2. OIDC — discovery-URL bootstrap (`/settings/sso`)

1. **Create the configuration** with the **discovery URL** + the **client id + the
   client secret** (the secret is sealed through the secret envelope — the 055/056
   pattern, the column carries the sealed triple, never the plaintext). The discovery
   document is fetched + validated at save.
2. The flow is the **authorization-code + PKCE** (mandatory); state + nonce are
   single-use; the id-token validates at iss · aud · exp · iat · nonce (D-03's law —
   every check a typed rejection, never a silent skip).
3. The verify/test/activate ladder is the SAML ladder verbatim (the same button, the
   same honest terminal, the same one-ACTIVE-per-protocol partial unique).

## 3. SCIM 2.0 — the provisioning token console (`/settings/scim`)

1. **Issue a token** (name + optional expiry): the raw `erp_scim_…` token shows
   **EXACTLY ONCE** on issuance (the copy affordance + the law's wording; never stored
   beyond the dialog session). The register holds the SHA-256 hash at rest (the 055
   api-keys discipline), the token prefix as the only display fragment, the throttled
   last-used stamp, and the rotation lineage.
2. **Point the IdP's SCIM client** at `/scim/v2` (RFC 7644): `POST /scim/v2/Users`,
   `PATCH /scim/v2/Users/:id`, `GET /scim/v2/Users?filter=…`, and the Groups surface
   (`GET /scim/v2/Groups`) — bearer-token authenticated through the SCIM plane's OWN
   middleware (never the session routes; the token IS the credential). The token NEVER
   appears in logs (the log-scrub law).
3. **Group→role rules**: the SCIM groups map to platform role keys — a user's group
   membership drives their role assignment; every SCIM mutation writes a provisioning
   audit event (the who/what/when the security questionnaire asks for).
4. **Rotate** (the rotation pair: the new token issued, the old one revoked with
   `rotatedFrom` linked) or **revoke** (the frozen-evidence confirm) from the console.

## 4. The LDAP bridge — the server-side connector (`/settings/ldap`)

1. **Create the connector profile**: host + port (+ LDAPS toggle), the bind DN + the
   bind password (sealed through the secret envelope at the service), the search base,
   the user filter, the group filters + the group→role map, the attribute map, and the
   sync schedule (cron).
2. **The connector is SERVER-SIDE ONLY** — no direct browser LDAP, ever (D-06's law;
   `ldapts` never ships to the web). The sync/verify job is a pg-boss sweep:
   per-ACTIVE-tenant, entitlement-gated, degraded-boot, isolated failures never kill
   the batch.
3. **The honest sync state** renders on the board: `lastSyncAt` · OK | FAILED, with the
   actionable error text in the act dialog; the failures surface in the job console
   (the acceptance #3 law).
4. **Run-now sync** — the confirm dialog names the SERVER-SIDE-ONLY law; the run rides
   the same implementation the scheduled sweep rides.

## 5. The passkey self-plane + the MFA ladder (the user's own surface)

The WebAuthn passkeys enroll + manage in the user's own security profile (the self
plane — session routes, the notifications self-plane precedent; NO permission key for
one's own passkeys). A passkey satisfies MFA exactly as TOTP does; the recovery path
is the EXISTING stack (password + TOTP + admin reset). The tenant's MFA policy
(`identity.mfa.policy` — extended, never narrowed, the additive ladder): with
`enforcement: "required"`, a non-MFA login is blocked (423 MFA_REQUIRED) and the
exception list honored; `enforcement` absent → the shipped plan/custom role resolution
rides unchanged.

## 6. The troubleshooting ladder (every refusal typed, every word honest)

| Symptom | The typed refusal | The act |
|---|---|---|
| The IdP's assertion fails the harness | unsigned / audience mismatch / expired window — the typed reason renders in the test-this-configuration result | Fix the metadata/clock at the IdP, re-test — the button is the only VERIFIED driver |
| A JIT login for an unverified domain | `identity/sso-domain-not-verified` | Verify the domain on the configuration (§1.2) or drop it from the allowlist |
| A SCIM call 401s | The bearer token is revoked/expired — the register's own state shows which | Rotate (the pair) or issue a fresh token |
| The LDAP sync FAILED | The actionable error text (bind failure / unreachable host / filter shape) rides the act dialog | Fix the profile, run-now — the same implementation the sweep rides |
| The MFA-required block (423) | `MFA_REQUIRED` | Enroll a passkey/TOTP or join the tenant's exception list (the tenant admin's own act) |

## 7. Related documents

- [ADR-0020 — the identity-federation architecture](../architecture/ADR/ADR-0020-identity-federation.md)
- [ADR-0015 — the shipped auth stack (argon2id + sessions + TOTP + device tokens)](../architecture/ADR/ADR-0015-authentication.md)
- [SECURITY.md — the platform security overview](SECURITY.md) · [GOVERNANCE.md — the governance suite operating model](../legal/GOVERNANCE.md)
- [ENVIRONMENT_CONFIGURATION.md](../operations/ENVIRONMENT_CONFIGURATION.md) (the SP entity id + the redirect base)
