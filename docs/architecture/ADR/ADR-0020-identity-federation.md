# ADR-0020 — Enterprise Identity Federation: Protocol Adapters, Explicit Account Linking, SCIM Trust Model, LDAP Bridge

> **Status:** ACCEPTED · **Date:** 2026-12-09 (PHASE-058, CR-28) · **Supersedes:** none (extends [ADR-0015](ADR-0015-authentication.md) — its "revisit triggers" are now honored: enterprise SSO + passkeys promoted to first-class)

## Context

Enterprise buyers (the Wave-3 market the Stage-14 "enterprise" gate serves — H-20/IN-28..32)
send a security questionnaire before any deal closes: SAML 2.0 / OIDC federated login with
JIT provisioning, SCIM 2.0 user lifecycle, an LDAP bridge for on-prem directories,
passwordless hardening (WebAuthn passkeys alongside TOTP with a tenant-enforced MFA
policy), and a session management center. ADR-0015 shipped the in-house identity stack
(argon2id + server sessions + TOTP + device tokens) and deliberately deferred federation
behind a port. PHASE-058 delivers the federation plane on the delivered baseline — the
password/TOTP login stack is on the do-not-touch list (the out-of-scope fence: the
shipped login path is NEVER narrowed or replaced).

## Decision

1. **Protocol adapters per tenant, metadata-first** (D-01/D-02/D-03):
   `sso_configurations` holds ONE configuration per tenant per protocol (the partial
   unique: one ACTIVE SAML + one ACTIVE OIDC). SAML configures through METADATA XML
   import (`samlify` at the exact resolved version — a direct api dependency, the 056
   decimal.js precedent), parsed + shape-validated at save, with a strict-verification
   harness: unsigned assertions, audience mismatches, and expired/not-yet-valid windows
   are typed rejections; the clock skew is bounded and declared. OIDC configures through
   the DISCOVERY URL (`openid-client` v6, the exact resolved version), the
   authorization-code + PKCE flow is mandatory, state + nonce are single-use, and the
   id-token is validated at iss · aud · exp · iat · nonce. A per-tenant
   test-this-configuration button runs the harness against the tenant's own IdP
   metadata BEFORE the status may go ACTIVE — the ladder DRAFT → VERIFIED → ACTIVE →
   SUSPENDED has no silent skips and no delete (the honest terminal).
2. **Explicit account linking, never implicit** (D-04): an assertion matching an
   existing user's email links ONLY when the domain is VERIFIED on the tenant's
   configuration; an unverified domain with JIT enabled is a typed rejection
   (`identity/sso-domain-not-verified`). JIT provisioning requires the three-way AND:
   domain verified AND domain in the JIT allowlist AND JIT enabled.
3. **The SCIM trust model** (D-05): `/scim/v2` Users + Groups (RFC 7644 shapes)
   authenticate through their OWN bearer middleware (the 055 public-api class — NOT
   session routes, NOT PUBLIC_ROUTES; the token IS the credential). `scim_tokens` are
   SHA-256 hashed at rest (the 055 api-keys discipline), rotatable with a rotation
   lineage, the plaintext shown EXACTLY ONCE on issuance/rotation, last-used
   timestamps audited, revocable from the console, and NEVER appear in logs
   (the log-scrub law). Group→role rules assign roles; every SCIM mutation writes a
   provisioning audit event.
4. **The LDAP bridge is server-side only** (D-06): `ldap_configurations` per tenant —
   connector profiles (host/LDAPS, bind DN through the secret envelope, search base,
   group filters, attribute map, sync schedule). The connector (`ldapts`, the exact
   resolved version) runs as a pg-boss sync/verify job (per-ACTIVE-tenant,
   entitlement-gated, degraded-boot, isolated failures never kill the batch); failures
   surface in the job console with actionable errors. No direct browser LDAP, ever.
5. **WebAuthn passkeys alongside TOTP** (D-07): `user_passkeys` (credential id, public
   key, transports, sign counter, nickname, last-used) through
   `@simplewebauthn/server` (the exact resolved version). The challenge is single-use
   server-side state; origin + RP ID bind at both registration and authentication; the
   sign-counter regression check runs (the clone-detection law). The recovery path is
   the EXISTING stack (password + TOTP + admin reset); passkeys satisfy MFA exactly as
   TOTP does; enrollment/management live in the user's security profile (self plane —
   SESSION_ROUTES, the notifications self-plane precedent).
6. **The MFA policy ladder is additive** (D-08 — the 0172 lesson): the shipped
   `identity.mfa.policy` tenant setting is EXTENDED, never narrowed: the policy object
   gains `enforcement: "none" | "optional" | "required"` with the exception user list,
   defaulting to the shipped behavior (`enforcement` absent → the shipped plan/custom
   role resolution rides unchanged). With `required`, a non-MFA login is blocked
   (423 MFA_REQUIRED) and the exception list honored; both passkey and TOTP satisfy
   the mandate.
7. **The session center reads the shipped store** (D-09): the active-session list per
   user (device, last-seen, ip, ua) + the tenant-admin revocation extend the existing
   sessions store's controller — the shipped session middleware's semantics are
   untouched; revocation is audited; a revoked session's token fails at the next check.

The governance suite (DSR register, consent, retention, SoD, fraud engine, e-signature,
the v3.1 authority/resolutions/obligations registers) is deliberately NOT in this ADR's
scope — its operating model is [GOVERNANCE.md](../../legal/GOVERNANCE.md); this ADR
records the IDENTITY-federation architecture alone.

## Alternatives considered

| Alternative | Why not |
|-------------|---------|
| A hosted IdP broker (Auth0/Okta/WorkOS) | Adds cost/dependency per tenant; the tenant's OWN IdP relationship is the enterprise requirement (the buyer brings their IdP, we do not become one); Arabic-first branding + the offline/packaging posture; the strict-verification harness must be OURS to answer security questionnaires from shipped surfaces. |
| JWT-based federation (stateless assertions) | No server-side revocation; the shipped session middleware's semantics are the do-not-touch baseline; the tenant-resolved callback needs server-side state anyway (state + nonce single-use). |
| SCIM over the public-API token plane | The SCIM tokens are a SEPARATE credential class (the provisioning admin ≠ the API developer); the 055 public-api middleware class is reused, but the tokens never grant report/data-plane access — the trust model stays narrow. |
| Browser-side LDAP (ldapjs-in-browser / an LDAP gateway on the edge) | Credential exposure + the browser sandbox is the wrong trust boundary for directory credentials — the server-side-only law. |
| Event-sourced provisioning (a provisioning event store) | The append-only `audit_events` ledger already carries the provisioning audit trail (G-09's law: read surface over shipped infrastructure, no new ledger). |

## Consequences

- The identity module gains the federation registers (`sso_configurations`,
  `ldap_configurations`, `scim_tokens`, `user_passkeys` — migration 0182) and the
  two PUBLIC routes (the SSO login redirect + callback — the pre-session class; the
  callback resolves the tenant + configuration BEFORE any session exists) + the SCIM
  bearer plane + the SESSION_ROUTES self plane (passkeys + own sessions).
- Four NEW direct api dependencies, each declared at the exact resolved version with
  the dated note (the additive-review discipline): `samlify`, `openid-client`,
  `@simplewebauthn/server`, `ldapts` — `ldapts` never ships to the web.
- The `identity.enterprise_sso` feature flag (0187-seeded, template-composable,
  enterprise-first — starter at the declared neutral zero) gates the settings
  federation trio; the SSO login paths themselves ride NO feature edge (the
  pre-session routes are the 055 payment-links precedent — the public route resolves
  the tenant's own entitlement, never a global flag).
- The strict-verification harness is the acceptance #1 surface: unsigned assertions,
  audience mismatches, expired windows, unverified domains — every one a typed
  rejection, never a silent skip.
- The drift: the fifteen 0187-seeded permission keys (§3.34) + ROUTE_PERMISSIONS
  1,473 → 1,562 + SESSION_ROUTES 35 → 41 + PUBLIC_ROUTES 19 → 22.

## Revisit triggers

- PHASE-059 (Network & Perimeter Security) may add IP allowlisting + edge controls
  ahead of the SSO callback — this ADR's public-route class extends, never narrows.
- PHASE-064 (AI/ML fraud + anomaly detection) builds ON the deterministic rules
  substrate shipped with the governance suite — never a rewrite of the identity plane.
- A qualified trust-service signature demand (CA-qualified e-seal) would be a NEW ADR
  (the shipped e-signature is audit-grade, honestly worded — never a licensed
  trust-service signature).
