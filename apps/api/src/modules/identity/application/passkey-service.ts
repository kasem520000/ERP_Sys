import { Inject, Injectable } from "@nestjs/common";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";

import { env } from "../../../config/env";
import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  PasskeyAssertionInvalidError,
  PasskeyAttestationInvalidError,
  PasskeyCounterRegressionError,
  PasskeyNicknameRequiredError,
  PasskeyNotFoundError,
} from "../domain/passkey-errors";
import { popChallenge, recordChallenge } from "../infrastructure/passkey-challenge-state";
import * as store from "../infrastructure/passkey.store";

/**
 * PHASE-058 (W-138 — T-06, CR-28/IN-31/IN-32/G-20, dated 2026-12-08): THE
 * PASSKEY SERVICE (D-07 — the master plan's settled WebAuthn law):
 *
 * - `@simplewebauthn/server` 14.1.0 (the exact resolved version declared
 *   at W-133; the client NEVER ships to the server's plane — this service
 *   is the only import site).
 * - THE ORIGIN + RP ID BINDING enforced at BOTH registration and
 *   authentication (the expected origin/rpID derive from the platform's
 *   own WEB_BASE_URL — never a client-supplied value; the specs override
 *   them through the harness seam, the LDAP connect class).
 * - THE SINGLE-USE CHALLENGE (the register's own law): every options call
 *   mints a fresh 128-bit challenge; the verification POPS it — a replay
 *   never verifies twice.
 * - THE SIGN-COUNTER REGRESSION CHECK (the clone-detection law): an
 *   authenticator reporting a counter at or below the stored one (with a
 *   positive counter) is a cloned credential — the typed refusal, never
 *   a silent pass.
 * - THE RECOVERY PATH is the EXISTING stack (password + TOTP + admin
 *   reset) — the passkey register NEVER touches it; the revoke is the
 *   honest terminal (`active = false`, the row survives).
 * - A PASSKEY SATISFIES MFA EXACTLY AS TOTP DOES: the login seam (the
 *   LoginService's MFA step) verifies the presented assertion through
 *   this service's `verifyAssertion` — the same gate TOTP rides.
 *
 * This service NEVER posts (ledger-free by design — the red line §6.3).
 */

/** The platform's own WebAuthn binding (D-07: the origin + RP ID derive
 * from the deployed web base — never a client-supplied value). */
function webAuthnBinding(): { rpID: string; origin: string } {
  const origin = env.WEB_BASE_URL;
  return { rpID: new URL(origin).hostname, origin };
}

/** The harness seam (the LDAP connect class): the DB specs override the
 * binding (a local origin the fixture authenticator answers for — BOTH
 * fields ride together: the rpID and its origin are one binding). */
export interface PasskeyHarnessOptions {
  readonly rpID: string;
  readonly origin: string;
}

@Injectable()
export class PasskeyService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /** The registration options (the self plane's enrollment start): the
   * user's existing credentials are EXCLUDED (a second enrollment on the
   * same authenticator is refused by the browser itself — the platform
   * never guesses). */
  async startEnrollment(
    tenantId: string,
    userId: string,
    userEmail: string,
    harness?: PasskeyHarnessOptions,
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    const binding = harness ?? webAuthnBinding();
    return withTenant(tenantId, async () => {
      const existing = await store.listPasskeysForUser(userId);
      const options = await generateRegistrationOptions({
        rpName: "Universal Business ERP",
        rpID: binding.rpID,
        userID: new TextEncoder().encode(userId),
        userName: userEmail,
        userDisplayName: userEmail,
        excludeCredentials: existing.map((row) => ({ id: row.credentialId })),
        authenticatorSelection: {
          residentKey: "preferred",
          userVerification: "preferred",
        },
      });
      recordChallenge(options.challenge, "registration", userId);
      return options;
    });
  }

  /** The enrollment completion: the attestation verifies (the origin + the
   * RP ID binding + the challenge POP) and the credential lands with the
   * nickname (the never-guessable public key rides its own column). */
  async completeEnrollment(
    actorId: string,
    tenantId: string,
    userId: string,
    nickname: string,
    response: RegistrationResponseJSON,
    harness?: PasskeyHarnessOptions,
  ): Promise<store.PasskeyRow> {
    if (nickname.trim().length === 0 || nickname.length > 80) {
      throw new PasskeyNicknameRequiredError();
    }
    const binding = harness ?? webAuthnBinding();
    const challenge = challengeOf(response.response.clientDataJSON);
    popChallenge(challenge, "registration", userId);
    let verified: Awaited<ReturnType<typeof verifyRegistrationResponse>>;
    try {
      verified = await verifyRegistrationResponse({
        response,
        expectedChallenge: challenge,
        expectedOrigin: binding.origin,
        expectedRPID: binding.rpID,
      });
    } catch (error) {
      throw new PasskeyAttestationInvalidError(
        error instanceof Error ? error.message : String(error),
      );
    }
    if (!verified.verified || verified.registrationInfo === undefined) {
      throw new PasskeyAttestationInvalidError("the verifier refused the attestation");
    }
    const { credential } = verified.registrationInfo;
    return withTenant(tenantId, async (tx) => {
      const id = await store.insertPasskey(tx, {
        userId,
        credentialId: credential.id,
        // The verifier's public key is a COSE Uint8Array — the register
        // stores its base64url form (the verification's own read decodes
        // it back; the column never carries a secret).
        publicKey: Buffer.from(credential.publicKey).toString("base64url"),
        transports: credential.transports ?? [],
        nickname: nickname.trim(),
      });
      await this.audit.record({
        action: "passkey.enrolled",
        entityType: "user_passkey",
        entityId: id,
        actorId,
        after: { nickname: nickname.trim() },
      });
      const rows = await store.listPasskeysForUser(userId);
      const row = rows.find((candidate) => candidate.id === id);
      if (row === undefined) {
        throw new PasskeyNotFoundError(id);
      }
      return row;
    });
  }

  /** The assertion options (the PUBLIC pre-session class — discoverable
   * credentials: the options disclose NO user identity; the challenge is
   * the only server state). */
  async startAssertion(harness?: PasskeyHarnessOptions): Promise<PublicKeyCredentialRequestOptionsJSON> {
    const binding = harness ?? webAuthnBinding();
    const options = await generateAuthenticationOptions({
      rpID: binding.rpID,
      userVerification: "preferred",
    });
    recordChallenge(options.challenge, "assertion");
    return options;
  }

  /** The login-time assertion verification (the MFA-satisfaction seam —
   * "a passkey satisfies MFA exactly as TOTP does"): the challenge POPS,
   * the credential resolves (the user must own it), the signature + the
   * origin + the RP ID verify, and THE CLONE-DETECTION LAW runs (the
   * counter regression refuses typed). */
  async verifyAssertion(
    tenantId: string,
    userId: string,
    response: AuthenticationResponseJSON,
    harness?: PasskeyHarnessOptions,
  ): Promise<void> {
    const binding = harness ?? webAuthnBinding();
    const challenge = challengeOf(response.response.clientDataJSON);
    popChallenge(challenge, "assertion");
    return withTenant(tenantId, async () => {
      const credential = await store.findActivePasskeyByCredentialId(response.id);
      if (credential === undefined || credential.userId !== userId) {
        // The A7 discipline at the credential plane: an unknown or
        // foreign credential renders identically (never an oracle).
        throw new PasskeyAssertionInvalidError("the credential is not enrolled for this user");
      }
      let verified: Awaited<ReturnType<typeof verifyAuthenticationResponse>>;
      try {
        verified = await verifyAuthenticationResponse({
          response,
          expectedChallenge: challenge,
          expectedOrigin: binding.origin,
          expectedRPID: binding.rpID,
          credential: {
            id: credential.credentialId,
            publicKey: await cosePublicKeyOf(credential),
            counter: credential.signCount,
            transports: [...credential.transports],
          },
        });
      } catch (error) {
        // THE CLONE-DETECTION MAPPING (the verifier's own law — "the
        // counter in the DB is greater than or equal to the counter in
        // the response" — surfaces as the TYPED refusal, never the raw
        // library error).
        if (
          error instanceof Error &&
          /Response counter value .* was lower than expected/.test(error.message)
        ) {
          throw new PasskeyCounterRegressionError(credential.credentialId);
        }
        throw new PasskeyAssertionInvalidError(
          error instanceof Error ? error.message : String(error),
        );
      }
      if (!verified.verified) {
        throw new PasskeyAssertionInvalidError("the verifier refused the assertion");
      }
      const nextCounter = verified.authenticationInfo.newCounter;
      // THE CLONE-DETECTION LAW: the counter must strictly advance once it
      // has left zero (the counterless-authenticator class is the 0
      // exemption — the shipped counter floor's own letter).
      if (nextCounter > 0 && nextCounter <= credential.signCount) {
        throw new PasskeyCounterRegressionError(credential.credentialId);
      }
      await store.updatePasskeyUsage(credential.id, nextCounter);
      await this.audit.record({
        action: "passkey.verified",
        entityType: "user_passkey",
        entityId: credential.id,
        actorId: userId,
      });
    });
  }

  /** The self plane's register read. */
  async listPasskeys(tenantId: string, userId: string): Promise<readonly store.PasskeyRow[]> {
    return withTenant(tenantId, () => store.listPasskeysForUser(userId));
  }

  /** The self plane's revoke (the honest terminal; the recovery path is
   * the EXISTING stack — password + TOTP + admin reset). */
  async revokePasskey(
    actorId: string,
    tenantId: string,
    userId: string,
    id: string,
  ): Promise<void> {
    await withTenant(tenantId, async () => {
      const rows = await store.listPasskeysForUser(userId);
      const row = rows.find((candidate) => candidate.id === id);
      if (row === undefined) {
        throw new PasskeyNotFoundError(id);
      }
      await store.deactivatePasskey(id, userId);
      await this.audit.record({
        action: "passkey.revoked",
        entityType: "user_passkey",
        entityId: id,
        actorId,
        before: { nickname: row.nickname },
      });
    });
  }
}

/** The clientDataJSON's own challenge (the raw base64url the ceremony
 * echoes back — the server never trusts a separately-transported
 * challenge; the response's own client data is the carrier). */
function challengeOf(clientDataJSON: string): string {
  let parsed: { challenge?: unknown };
  try {
    parsed = JSON.parse(Buffer.from(clientDataJSON, "base64url").toString("utf8"));
  } catch {
    throw new PasskeyAssertionInvalidError("the client data is malformed");
  }
  if (typeof parsed.challenge !== "string" || parsed.challenge.length === 0) {
    throw new PasskeyAssertionInvalidError("the client data carries no challenge");
  }
  return parsed.challenge;
}

/** The stored public key (base64url COSE) as the verifier's own
 * WebAuthnCredential shape expects (Uint8Array — the store's dedicated
 * read; the list face deliberately omits the key material). */
async function cosePublicKeyOf(
  credential: store.PasskeyRow,
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await store.readPublicKey(credential.id);
  if (key === undefined) {
    throw new PasskeyAssertionInvalidError("the stored public key is absent");
  }
  return new Uint8Array(Buffer.from(key, "base64url")) as Uint8Array<ArrayBuffer>;
}
