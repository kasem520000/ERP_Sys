# SECURITY — The Platform Security Overview (نظرة أمنية شاملة للمنصة)

> **Status:** STABLE · **Owner:** Security Architecture · **Updated:** 2026-12-09 (PHASE-058 W-148 — T-15, D-23)

The consolidated security posture of the platform — the entry document for the
security-review questionnaires enterprise buyers send. This overview binds the detailed
records; where this document and a detail document conflict, the detail document wins
and the conflict files as a defect:

- The architecture: [SECURITY_ARCHITECTURE.md](../architecture/SECURITY_ARCHITECTURE.md) ·
  [ADR-0015 (the shipped auth stack)](../architecture/ADR/ADR-0015-authentication.md) ·
  [ADR-0020 (the identity federation)](../architecture/ADR/ADR-0020-identity-federation.md)
- The isolation model: [SECURITY_AND_TENANT_ISOLATION.md](SECURITY_AND_TENANT_ISOLATION.md)
  (RLS defense-in-depth, tenant context, privileged paths)
- The authorization model: [AUTHORIZATION_MATRIX.md](AUTHORIZATION_MATRIX.md) (§3.34 —
  the fifteen 058 keys; §4 — the SoD + approval limits)
- The identity configuration: [SSO_PROVISIONING.md](SSO_PROVISIONING.md)
- The governance operations: [GOVERNANCE.md](../legal/GOVERNANCE.md)
- The threat model: [THREAT_MODEL.md](THREAT_MODEL.md) · the data protection:
  [DATA_PROTECTION.md](DATA_PROTECTION.md) · the secrets:
  [SECRETS_MANAGEMENT.md](SECRETS_MANAGEMENT.md) · the incident response:
  [INCIDENT_RESPONSE.md](INCIDENT_RESPONSE.md) · the test plan:
  [SECURITY_TEST_PLAN.md](SECURITY_TEST_PLAN.md)

## 1. Authentication (the shipped stack — do not touch)

argon2id password hashing (memory-hard, parameters stored per-hash) · opaque
server-side sessions (hashed in DB, absolute 12h + idle 30min, server-side revocation;
the browser holds only an httpOnly/Secure/SameSite cookie) · device tokens for the
desktop/Android planes (rotating refresh tokens bound to device ids, short-lived access
tokens, immediate revocation) · TOTP MFA (RFC 6238) with recovery codes · progressive
rate limiting + lockout · audited account recovery ([ADR-0015](../architecture/ADR/ADR-0015-authentication.md)).

## 2. Federation (PHASE-058 — the extension, never the narrowing)

SAML 2.0 (metadata-first import, the strict-verification harness: unsigned assertions /
audience mismatches / expired windows are typed rejections; the per-tenant
test-this-configuration button before any ACTIVE status) · OIDC (discovery bootstrap,
the mandatory authorization-code + PKCE flow, single-use state + nonce, the full
id-token validation) · **the explicit account-linking policy** (a domain must be
VERIFIED before an assertion links an existing user; JIT requires the three-way AND) ·
the SCIM 2.0 provisioning plane (hashed-at-rest bearer tokens, rotatable, last-used
audited, never in logs) · the server-side-only LDAP bridge. The shipped password/TOTP
login path is the out-of-scope fence: the federation adds methods, never narrows
([ADR-0020](../architecture/ADR/ADR-0020-identity-federation.md) ·
[SSO_PROVISIONING.md](SSO_PROVISIONING.md)).

## 3. Passwordless hardening — the passkeys + the MFA ladder

WebAuthn passkeys (`@simplewebauthn/server`): single-use server-side challenges,
origin + RP ID binding at both registration and authentication, the sign-counter
regression check (the clone-detection law), enrollment/management in the user's own
security profile (the self plane). A passkey satisfies MFA exactly as TOTP does; the
recovery path stays the EXISTING stack (password + TOTP + admin reset).

**The MFA policy ladder is additive** (the 0172 lesson — never a narrowing): the
tenant's `identity.mfa.policy` gains `enforcement: "none" | "optional" | "required"`
with the exception user list, defaulting to the shipped plan/custom role resolution
(`enforcement` absent → the shipped behavior rides unchanged). With `required`, a
non-MFA login is blocked (423 MFA_REQUIRED) and the exception list is honored.

## 4. The session management center

The active-session list per user (device, last-seen, ip, user agent — the shipped
sessions store's own columns) + the tenant-admin revocation: revocation is audited,
and a revoked session's token fails at the NEXT check (the shipped session
middleware's semantics untouched — the extension reads + revokes, never rewrites the
check).

## 5. Authorization + the segregation of duties

The permission catalog seeds through migrations (zero drift — the drift CLI pins
matrix 431 = seed 431 at the 058 base) · the fifteen 058 keys: `identity.sso|scim|ldap|passkeys`
+ `governance.dsr|consent|retention|audit|risk|fraud|sod|signatures|authority|resolutions|contracts`
([AUTHORIZATION_MATRIX §3.34](AUTHORIZATION_MATRIX.md)) · the SoD matrix beyond
`SELF_APPROVAL_BLOCKED`: role-pair conflict rules **evaluated at role-grant time**
(a conflicting pair is blocked with a readable explanation; the exception records
approver/reason/expiry and auto-lapses) · the signing-authority matrix ("who may sign
what up to how much" — checked at e-signature time) · the §4 approval limits +
`SELF_APPROVAL_BLOCKED` baselines ride unchanged.

## 6. Data protection + the retention law

Row-Level Security on every tenant table (defense-in-depth under the ambient tenant
transaction — A7 parity: a foreign tenant's row never resolves, never an existence
oracle) · the append-only `audit_events` ledger (the field-level audit surfaces render
it per record — a read surface, no new ledger) · the GDPR/CCPA DSR register with the
honest export (money as wire strings; the credential columns never render) · **the
erase is ANONYMIZATION, never deletion — INV-042**: journal-bearing records keep
their postings + balances, the PII scrubs, and a legal hold blocks both the erase and
the retention automation with the block RECORDED · the marketing-consent register
behind the send-suppression check ([GOVERNANCE.md](../legal/GOVERNANCE.md) ·
[DATA_PROTECTION.md](DATA_PROTECTION.md)).

## 7. Secrets + the sealed-at-rest discipline

The secrets envelope ([SECRETS_MANAGEMENT.md](SECRETS_MANAGEMENT.md)) seals the OIDC
client secrets, the LDAP bind credentials, and every integration credential class;
the SCIM tokens + the 055 api keys + the sealed signatures follow the hashed-at-rest +
plaintext-shown-once discipline; no secret ever renders in a log (the log-scrub law)
or in a report export (the sealed-column law — the evidence payloads never selected).

## 8. The compliance posture (what we honestly are)

Audit-grade e-signature — **NEVER a licensed trust-service signature** (no CA-qualified
certificate; the honest wording binds the UI, the docs, and the completion report) ·
deterministic fraud detection — no AI/ML this phase (the 064 fence) · SOC 2 / ISO
27001 readiness surfaces from the shipped registers (external certification itself
stays out of scope and is recorded as such) · the data-residency option documentation
+ the scheduled-and-recorded penetration-test engagement record + the bug-bounty
policy stub (the compliance readiness records — [GOVERNANCE.md §12](../legal/GOVERNANCE.md)).

## 9. The verification evidence

Every gate this posture claims runs in the repository's own CI discipline: the RLS
attack suite (A1–A10) at the extended base · the typed-rejection harness specs · the
INV-042 golden proof (the journal-bearing anonymization + the legal-hold supremacy +
the golden close-cycle) · the drift CLI (431 = 431) · the i18n AR/EN parity (9,561 =
9,561) · the unit battery (the standing count) — every log in the per-wave evidence
envelopes under `audit-evidence/`.
