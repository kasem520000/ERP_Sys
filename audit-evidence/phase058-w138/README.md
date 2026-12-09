# PHASE-058 · W-138 (T-06) — THE PASSKEYS + THE MFA LADDER · evidence envelope

Wave: W-138 (T-06, dated 2026-12-08). Register: CR-28/IN-31/IN-32/G-20
(Enterprise Identity & Governance). The standing order honored — this
step pushed at its own completion.

## What shipped (the D-07/D-08 settled readings, implemented)

- **THE PASSKEY SERVICE** — `passkey-service.ts` (D-07:
  `@simplewebauthn/server` 14.1.0 — the exact resolved version declared
  at W-133): the registration options (the user's existing credentials
  excluded — the browser itself refuses a second enrollment on the same
  authenticator), the enrollment completion (the attestation verifies:
  the origin + the RP ID binding + the challenge POP; the credential
  lands with the nickname + the counter at zero; the public key stores
  as its base64url COSE form — never a secret), the PUBLIC assertion
  options (discoverable credentials — the options disclose NO user
  identity; the single-use challenge is the only server state), the
  login-time assertion verification (the challenge POPS, the
  credential resolves — the user must own it, the signature + the
  origin + the RP ID verify through the REAL verifier), the self
  plane's register read + the revoke (the honest terminal; the recovery
  path is the EXISTING stack — password + TOTP + admin reset).
- **THE SINGLE-USE CHALLENGE REGISTER** — `passkey-challenge-state.ts`
  (the sso-login-state register's own class): every options call mints
  a fresh 128-bit challenge; the verification POPS it (a replay never
  verifies twice); TTL five minutes; the 10,000-entry cap; the
  registration entries carry the enrolling user's binding (a
  cross-user challenge never verifies).
- **THE CLONE-DETECTION LAW** (D-07 — the sign-counter regression):
  the verifier's own refusal ("the counter in the DB is greater than
  or equal to the counter in the response") maps to the TYPED
  `PasskeyCounterRegressionError`, never a silent pass — plus the
  service's own second-layer check (defense in depth).
- **THE MFA LADDER** (D-08 — the additive reading, the 0172 lesson):
  the shipped `identity.mfa.policy` object GAINS `enforcement: "none" |
  "optional" | "required"` + `except_user_ids` (the settings schema's
  additive fields); the resolver `mfaMandatedForUser` — ABSENT (or
  "optional") rides the shipped plan/custom role resolution UNCHANGED;
  "none" makes MFA optional tenant-wide; "required" mandates it for
  every user except the exception list (the honored exception rides
  the SHIPPED role reading — a plan-mandated role stays mandated —
  never a narrowing).
- **THE LOGIN SEAM** — the LoginService's MFA gate gains the passkey
  arm (D-07: a passkey satisfies MFA exactly as TOTP does): the factor
  floor counts an active passkey exactly as a confirmed TOTP factor;
  the presented assertion verifies through the same gate (the login
  schema's additive `passkeyResponse` field); a factor-holding user
  presenting NEITHER refuses the same 423 MFA_REQUIRED; the
  enrollment-bootstrap case only fires when the user holds NEITHER.
  The shipped password/TOTP stack's semantics are NOT touched.
- **THE SELF PLANE** — `passkeys.controller.ts` (the notifications
  self-plane pattern, SESSION_ROUTES 35 → 39): the enrollment options,
  the enrollment completion, the own register read (the display
  fragment only — never the public key material), and the revoke; the
  PUBLIC assertion-options twin (the pre-session class, rate-limited
  per-IP through the LOGIN_LIMITER — PUBLIC_ROUTES 21 → 22).
- **THE DB SPEC** — `passkeys.db.spec.ts` (TWELVE arms over real PG16,
  the chain 190 from zero): THE AUTHENTICATOR HAT — the spec mints a
  REAL ECDSA P-256 keypair per enrollment and builds genuine WebAuthn
  artifacts (the CBOR "none" attestation + the COSE public key through
  the verifier's own isoCBOR encoder; the assertion's authenticatorData
  + clientDataJSON + the ECDSA signature over their concatenation) —
  NOTHING stubbed at the verification seam, the REAL verifier runs on
  every arm: the enrollment round-trip (+ the replay + the
  wrong-origin refusal) · the assertion round-trip (the counter +
  last-used advance; the replay; THE CLONE-DETECTION LAW; the tampered
  signature; the A7 discipline on a foreign user's credential) · the
  recovery path (the revoke + the surviving row + the A7 pair) · the
  ladder's five pure arms · THE LOGIN INTEGRATION (the passkey login
  WITH the assertion and NOT with a code; the non-MFA refusal under
  "required"; the exception user's ride; the fresh user's 423 with
  enrollmentRequired — the shipped class).

## The gates (this session, same head)

| Gate | Verdict | Log |
|---|---|---|
| passkeys.db.spec (the wave's own suite — the REAL verifier on every arm) | 12/12 GREEN | `db-passkeys.log` |
| the identity/ folder + mfa-policy + offboarding (the 058 family + the login-dep consumers) | 75/75 GREEN | `db-passkeys.log` |
| isolation + identity-flows + identity-http + jobs + sandbox + lifecycle (regression) | 2,540/2,540 GREEN | `db-passkeys.log` |
| drift CLI | 431 = 431 | `gates-w138.log` |
| docs:validate | 35/35 | `gates-w138.log` |
| typecheck (api + the full forced gate) | 0 errors · 8/8 | `gates-w138.log` |
| lint (api) | 0 problems | `gates-w138.log` |
| api unit battery | 1,347/1,347 GREEN (107 files) | `gates-w138.log` |

## The honest catches (self-caught, fixed in the same increment, disclosed)

1. **The verifier's UV demand**: the first fixture attestation set
   UP|AT only — @simplewebauthn's verifier demands user verification
   by default (`requireUserVerification`); the fixture now sets
   UP|UV|AT (the strict default KEPT — the stricter reading, never
   loosened at the service to make the fixture pass).
2. **The shared-credential catch**: the first fixture used one
   module-level credential id — the register's unique constraint
   (tenant, user, credential) refused the second enrollment. Fixed by
   the FixtureAuthenticator CLASS: each enrollment mints a FRESH
   keypair + credential id, exactly like a real device.
3. **The library-first clone detection**: the service's own counter
   check never fired — the REAL verifier refuses the regression first
   with its own message; the catch now MAPS the verifier's refusal to
   the typed `PasskeyCounterRegressionError` (the service's second
   layer stays — defense in depth).
4. **The login harness binding**: the login integration's assertion
   carried the fixture origin while the login call fell back to the
   deployed WEB_BASE_URL — the LoginDeps gained the OPTIONAL harness
   binding (the LDAP connect class; production passes none and rides
   the deployed base).

NOT production approval — تسليم لا قبول.
