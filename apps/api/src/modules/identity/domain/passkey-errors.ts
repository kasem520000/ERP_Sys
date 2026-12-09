import { DomainError } from "@erp/domain-core";

/**
 * PHASE-058 (W-138 — T-06, CR-28/IN-31/IN-32/G-20, dated 2026-12-08): the
 * passkey plane's typed error family (D-07 — the master plan's settled
 * WebAuthn law: `@simplewebauthn/server` 14.1.0, the exact resolved
 * version declared at W-133; the challenge is single-use server-side
 * state; origin + RP ID binding enforced at both registration and
 * authentication; the sign-counter regression check runs — the
 * clone-detection law; the recovery path is the EXISTING stack (password
 * + TOTP + admin reset); a passkey satisfies MFA exactly as TOTP does).
 *
 * Codes are stable API contracts (ERROR_MODEL §4). This module NEVER posts
 * (ledger-free by design — the passkey register gates authentication, it
 * never journals; the red line §6.3).
 */

/** The nickname floor (the register's own required act). */
export class PasskeyNicknameRequiredError extends DomainError {
  constructor() {
    super("PASSKEY_NICKNAME_REQUIRED", "the passkey must carry a nickname (1–80 chars)");
  }
}

/** THE SINGLE-USE CHALLENGE STATE's refusal (D-07: the challenge is
 * server-side state — a replay never verifies twice; an absent or expired
 * challenge refuses identically, no oracle on which). */
export class PasskeyChallengeInvalidError extends DomainError {
  constructor() {
    super(
      "PASSKEY_CHALLENGE_INVALID",
      "the passkey challenge is absent, expired, or already used — request fresh options",
    );
  }
}

/** THE ATTESTATION REFUSAL (the enrollment's verification — the origin
 * and RP ID binding, the algorithm floor; the cause the verifier gave
 * rides the message: the enrollment never guesses). */
export class PasskeyAttestationInvalidError extends DomainError {
  constructor(cause: string) {
    super("PASSKEY_ATTESTATION_INVALID", `the passkey attestation is invalid: ${cause}`, { cause });
  }
}

/** THE ASSERTION REFUSAL (the authentication's verification — the
 * signature, the origin binding, the RP ID). */
export class PasskeyAssertionInvalidError extends DomainError {
  constructor(cause: string) {
    super("PASSKEY_ASSERTION_INVALID", `the passkey assertion is invalid: ${cause}`, { cause });
  }
}

/** THE CLONE-DETECTION LAW (D-07 — the sign-counter regression): an
 * authenticator reporting a counter at or below the stored one (with a
 * positive counter) is a cloned credential — the typed refusal, never a
 * silent pass. */
export class PasskeyCounterRegressionError extends DomainError {
  constructor(credentialId: string) {
    super(
      "PASSKEY_COUNTER_REGRESSION",
      `the passkey ${credentialId.slice(0, 12)}… reported a non-increasing sign counter — the credential may be cloned; revoke it and re-enroll`,
      { credentialId },
    );
  }
}

/** The A7 discipline on the self plane: unknown and foreign passkey ids
 * render identically (404 — the row is the user's own or it is not). */
export class PasskeyNotFoundError extends DomainError {
  constructor(id: string) {
    super("PASSKEY_NOT_FOUND", `passkey ${id} does not exist for this user`);
  }
}
