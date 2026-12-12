import { describe, expect, it } from "vitest";

import {
  PORTAL_SESSION_TTL_SECONDS,
  signPortalSession,
  verifyPortalSession,
} from "../domain/portal-session";

/**
 * PHASE-060 (W-186 — T-13, D-14) · `portal-session.spec` — THE SCOPED
 * SEAL'S OWN LAWS (the support-challenge spec's own class, adapted to
 * the session purpose):
 *
 * - the round trip: a signed session verifies with its accountId + the
 *   issued-at inside the window;
 * - THE SHAPE-UNIFORM FLOOR (the SCIM bearer class): a malformed token,
 *   a tampered signature, and an expired window render the IDENTICAL
 *   refusal shape (never a distinct reason on the wire — the service
 *   maps every failure to the ONE typed error);
 * - the window: before issuance refuses (stale — a future-dated token
 *   is a replay attempt), past the 12h TTL refuses (stale), at the
 *   boundary verifies;
 * - the HMAC floor: a wrong secret never verifies (constant-time
 *   compare, never an exception leak);
 * - the rotation window (the S-11 class): the PREVIOUS secret's
 *   unexpired sessions verify through the dual-secret acceptance until
 *   their own window lapses.
 */

const ACCOUNT = "018f0000-0000-7000-8000-000000000001";
const SECRET_A = "secret-a";
const SECRET_B = "secret-b";

describe("portal session seal (D-14 — the scoped token plane)", () => {
  it("round-trips: a signed session verifies with its account pointer", () => {
    const now = 1_800_000_000;
    const token = signPortalSession(ACCOUNT, now, SECRET_A);
    const verdict = verifyPortalSession(token, now + 60, [SECRET_A]);
    expect(verdict).toEqual({ ok: true, accountId: ACCOUNT, issuedAt: now });
  });

  it("rejects malformed shapes with the uniform refusal", () => {
    const now = 1_800_000_000;
    for (const bad of [
      "",
      "v1.not-a-uuid.1800000000.deadbeef",
      `v2.${ACCOUNT}.1800000000.${"a".repeat(64)}`,
      `v1.${ACCOUNT}.not-a-number.${"a".repeat(64)}`,
      `v1.${ACCOUNT}.1800000000`,
      `v1.${ACCOUNT}.1800000000.${"z".repeat(64)}`,
      `v1.${ACCOUNT}.1800000000.${"a".repeat(63)}`,
    ]) {
      const verdict = verifyPortalSession(bad, now, [SECRET_A]);
      expect(verdict).toEqual({ ok: false, reason: "malformed" });
    }
  });

  it("rejects a wrong secret with the same refusal (no exception leak)", () => {
    const now = 1_800_000_000;
    const token = signPortalSession(ACCOUNT, now, SECRET_A);
    const verdict = verifyPortalSession(token, now + 60, [SECRET_B]);
    expect(verdict).toEqual({ ok: false, reason: "malformed" });
  });

  it("enforces the 12h window: future-dated refuses, past the TTL refuses, at the boundary verifies", () => {
    const now = 1_800_000_000;
    const token = signPortalSession(ACCOUNT, now, SECRET_A);
    // A future-dated token is a replay attempt — refuses as stale.
    expect(verifyPortalSession(token, now - 1, [SECRET_A])).toEqual({ ok: false, reason: "stale" });
    // Inside the TTL verifies.
    expect(verifyPortalSession(token, now + PORTAL_SESSION_TTL_SECONDS, [SECRET_A]).ok).toBe(true);
    // One second past the TTL refuses.
    expect(verifyPortalSession(token, now + PORTAL_SESSION_TTL_SECONDS + 1, [SECRET_A])).toEqual({
      ok: false,
      reason: "stale",
    });
  });

  it("accepts the PREVIOUS secret's unexpired sessions through the rotation window (S-11)", () => {
    const now = 1_800_000_000;
    const oldToken = signPortalSession(ACCOUNT, now - 3_600, SECRET_A);
    // The dual-secret acceptance: the rotated deployment still honors
    // the unexpired sessions sealed with the previous key.
    expect(verifyPortalSession(oldToken, now, [SECRET_B, SECRET_A]).ok).toBe(true);
    // ...and never a token sealed with an unknown third key.
    const foreign = signPortalSession(ACCOUNT, now - 3_600, "secret-c");
    expect(verifyPortalSession(foreign, now, [SECRET_B, SECRET_A]).ok).toBe(false);
  });

  it("never verifies a session signed for another account (the pointer law)", () => {
    const now = 1_800_000_000;
    const other = "018f0000-0000-7000-8000-000000000002";
    const token = signPortalSession(ACCOUNT, now, SECRET_A);
    const verdict = verifyPortalSession(token, now, [SECRET_A]);
    expect(verdict.ok && verdict.accountId).not.toBe(other);
    // The mac binds the account id: swapping the pointer breaks the mac.
    const parts = token.split(".");
    const tampered = `v1.${other}.${parts[2]}.${parts[3]}`;
    expect(verifyPortalSession(tampered, now, [SECRET_A]).ok).toBe(false);
  });
});
