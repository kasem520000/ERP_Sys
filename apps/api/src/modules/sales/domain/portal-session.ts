import { createHmac, timingSafeEqual } from "node:crypto";

import { env } from "../../../config/env";

/**
 * PHASE-060 (W-186 — T-13, D-14, dated 2026-12-12): THE CUSTOMER-PORTAL
 * SESSION PLANE'S OWN SEAL — the scoped-token scheme (the 059
 * support-challenge convention's own class, adapted to the session
 * purpose):
 *
 *   token = "v1.{accountId}.{unix}.{hmac-sha256(secret, "portal-session:{accountId}:{unix}")}"
 *
 * THE SCOPED-PLANE LAW (D-14): the portal session is a SCOPED token
 * plane — NEVER a staff session, NEVER identity-inheritance. The token
 * carries ONLY the account pointer + the issued-at; the (tenant,
 * partner, contact) tuple NEVER rides the token — every resolution
 * re-reads the account row inside the resolved tenant scope (the
 * suspended-account revocation floor: a suspended login refuses at
 * EVERY subsequent request, not at the 12h lapse; the token carries no
 * revocation list because the register IS the revocation list).
 *
 * The 12h window matches the staff session's own 12h law (the M-01
 * sliding floor's twin for the portal plane). The dual-secret rotation
 * window (the S-11 class) keeps key rotations orderly: the previous
 * secret's unexpired sessions verify until their own window lapses.
 */

/** The portal session's validity window (12 hours — the staff session's own law). */
export const PORTAL_SESSION_TTL_SECONDS = 12 * 60 * 60;

/** The dev-default LOCAL-ONLY secret (the PORTAL_SESSION_SECRET envelope). */
export function portalSessionSecret(): string {
  if (env.PORTAL_SESSION_SECRET !== undefined && env.PORTAL_SESSION_SECRET !== "") {
    return env.PORTAL_SESSION_SECRET;
  }
  return "local-dev-customer-portal-session-secret";
}

/** The S-11 dual-secret rotation window (the support-challenge class verbatim). */
export function acceptedPortalSessionSecrets(): readonly string[] {
  const current = portalSessionSecret();
  const previous = env.PORTAL_SESSION_SECRET_PREVIOUS;
  if (previous === undefined || previous === "" || previous === current) {
    return [current];
  }
  return [current, previous];
}

/** Sign a portal session for an account at a moment (the plane's documented scheme). */
export function signPortalSession(accountId: string, atUnixSeconds: number, secret: string): string {
  const mac = createHmac("sha256", secret)
    .update(`portal-session:${accountId}:${atUnixSeconds}`)
    .digest("hex");
  return `v1.${accountId}.${atUnixSeconds}.${mac}`;
}

export type PortalSessionVerdict =
  | { readonly ok: true; readonly accountId: string; readonly issuedAt: number }
  | { readonly ok: false; readonly reason: "malformed" | "stale" };

/** Verify a presented portal-session token (constant-time, the window enforced). */
export function verifyPortalSession(
  presented: string,
  nowUnixSeconds: number,
  secrets: readonly string[] = acceptedPortalSessionSecrets(),
): PortalSessionVerdict {
  const match = /^v1\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(\d+)\.([0-9a-f]{64})$/
    .exec(presented.trim());
  if (match === null) {
    return { ok: false, reason: "malformed" };
  }
  const accountId = match[1]!;
  const timestamp = Number(match[2]);
  const presentedMac = match[3]!;
  if (
    !Number.isFinite(timestamp) ||
    nowUnixSeconds < timestamp ||
    nowUnixSeconds - timestamp > PORTAL_SESSION_TTL_SECONDS
  ) {
    return { ok: false, reason: "stale" };
  }
  const expected = Buffer.from(presentedMac, "hex");
  for (const secret of secrets) {
    const candidate = createHmac("sha256", secret)
      .update(`portal-session:${accountId}:${timestamp}`)
      .digest();
    if (candidate.length === expected.length && timingSafeEqual(candidate, expected)) {
      return { ok: true, accountId, issuedAt: timestamp };
    }
  }
  return { ok: false, reason: "malformed" };
}
