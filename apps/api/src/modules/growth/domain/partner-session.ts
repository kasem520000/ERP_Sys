import { createHmac, timingSafeEqual } from "node:crypto";

import { env } from "../../../config/env";

/**
 * PHASE-065 (W-271 — T-04, D-09, dated 2026-12-17): THE PARTNER PORTAL
 * SESSION PLANE'S OWN SEAL — the 060 customer-portal session scheme
 * (portal-session.ts, the W-186 record) mirrored onto the partner plane
 * with ITS OWN HMAC DOMAIN:
 *
 *   token = "v1.{partnerId}.{unix}.{hmac-sha256(secret, "partner-session:{partnerId}:{unix}")}"
 *
 * THE SCOPED-PLANE LAW (D-09): the partner session is a SCOPED token
 * plane — NEVER a staff session, NEVER identity-inheritance, NEVER a
 * customer-portal session (its own HMAC domain: a partner token never
 * verifies as a portal token and vice versa — the domains differ by
 * construction, the cross-plane contamination is structurally
 * impossible). The token carries ONLY the partner pointer + the
 * issued-at; NO status, NO margin, NO brand rides the token — every
 * resolution re-reads the partner row (the suspended floor: a suspended
 * or retired partner's live session dies at its NEXT request, not at
 * the 12h lapse; the register IS the revocation list).
 *
 * The 12h window matches the staff session's own 12h law (the portal
 * plane's own twin). The dual-secret rotation window (the S-11 class)
 * keeps key rotations orderly: the previous secret's unexpired
 * sessions verify until their own window lapses.
 */

/** The partner session's validity window (12 hours — the portal plane's own law). */
export const PARTNER_SESSION_TTL_SECONDS = 12 * 60 * 60;

/** The dev-default LOCAL-ONLY secret (the PARTNER_SESSION_SECRET envelope). */
export function partnerSessionSecret(): string {
  if (env.PARTNER_SESSION_SECRET !== undefined && env.PARTNER_SESSION_SECRET !== "") {
    return env.PARTNER_SESSION_SECRET;
  }
  return "local-dev-partner-portal-session-secret";
}

/** The S-11 dual-secret rotation window (the portal plane's class verbatim). */
export function acceptedPartnerSessionSecrets(): readonly string[] {
  const current = partnerSessionSecret();
  const previous = env.PARTNER_SESSION_SECRET_PREVIOUS;
  if (previous === undefined || previous === "" || previous === current) {
    return [current];
  }
  return [current, previous];
}

/** Sign a partner session for a partner at a moment (the plane's documented scheme). */
export function signPartnerSession(
  partnerId: string,
  atUnixSeconds: number,
  secret: string,
): string {
  const mac = createHmac("sha256", secret)
    .update(`partner-session:${partnerId}:${atUnixSeconds}`)
    .digest("hex");
  return `v1.${partnerId}.${atUnixSeconds}.${mac}`;
}

export type PartnerSessionVerdict =
  | { readonly ok: true; readonly partnerId: string; readonly issuedAt: number }
  | { readonly ok: false; readonly reason: "malformed" | "stale" };

/** Verify a presented partner-session token (constant-time, the window enforced). */
export function verifyPartnerSession(
  presented: string,
  nowUnixSeconds: number,
  secrets: readonly string[] = acceptedPartnerSessionSecrets(),
): PartnerSessionVerdict {
  const match = /^v1\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(\d+)\.([0-9a-f]{64})$/
    .exec(presented.trim());
  if (match === null) {
    return { ok: false, reason: "malformed" };
  }
  const partnerId = match[1]!;
  const timestamp = Number(match[2]);
  const presentedMac = match[3]!;
  if (
    !Number.isFinite(timestamp) ||
    nowUnixSeconds < timestamp ||
    nowUnixSeconds - timestamp > PARTNER_SESSION_TTL_SECONDS
  ) {
    return { ok: false, reason: "stale" };
  }
  const expected = Buffer.from(presentedMac, "hex");
  for (const secret of secrets) {
    const candidate = createHmac("sha256", secret)
      .update(`partner-session:${partnerId}:${timestamp}`)
      .digest();
    if (candidate.length === expected.length && timingSafeEqual(candidate, expected)) {
      return { ok: true, partnerId, issuedAt: timestamp };
    }
  }
  return { ok: false, reason: "malformed" };
}
