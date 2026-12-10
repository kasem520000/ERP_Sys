import { createHmac, timingSafeEqual } from "node:crypto";

import { env } from "../../../config/env";

/**
 * PHASE-059 (W-163 — T-11, D-11, dated 2026-12-10): THE PUBLIC SUPPORT
 * PORTAL'S IN-HOUSE ANTI-BOT CHALLENGE — the signed-timestamp scheme
 * (the payments-webhook convention's own class, adapted to the
 * challenge purpose):
 *
 *   token = "{unix}.{hmac-sha256(secret, "support-challenge:{unix}")}"
 *
 * D-11's own letter: «public submission rides rate limiting + the
 * in-house challenge (signed-timestamp + honeypot + the limiter — NO
 * third-party JS on the public plane; a hosted-captcha upgrade stays
 * a config decision, disclosed)». The challenge binds NOTHING but
 * time — it is not a session, not a cookie, not a user identity: the
 * GET hands a fresh signed timestamp, the POST must present one whose
 * signature verifies and whose age is inside the window. The
 * honeypot field (the "company_website" seam) and the per-IP limiter
 * are the OTHER two arms; the three together are the in-house floor —
 * the hosted-captcha upgrade (reCAPTCHA/hCaptcha) stays a config
 * decision, disclosed here, never a silent dependency.
 */

/** The challenge's validity window (10 minutes — form-fill tolerance). */
export const SUPPORT_CHALLENGE_TOLERANCE_SECONDS = 600;

/** The dev-default LOCAL-ONLY secret (the SUPPORT_CHALLENGE_SECRET envelope). */
export function supportChallengeSecret(): string {
  if (env.SUPPORT_CHALLENGE_SECRET !== undefined && env.SUPPORT_CHALLENGE_SECRET !== "") {
    return env.SUPPORT_CHALLENGE_SECRET;
  }
  return "local-dev-support-challenge-secret";
}

/** The S-11 dual-secret rotation window (the PHASE-024 class, verbatim). */
export function acceptedSupportChallengeSecrets(): readonly string[] {
  const current = supportChallengeSecret();
  const previous = env.SUPPORT_CHALLENGE_SECRET_PREVIOUS;
  if (previous === undefined || previous === "" || previous === current) {
    return [current];
  }
  return [current, previous];
}

/** Sign a challenge timestamp (the platform's documented scheme). */
export function signSupportChallenge(atUnixSeconds: number, secret: string): string {
  const mac = createHmac("sha256", secret).update(`support-challenge:${atUnixSeconds}`).digest("hex");
  return `${atUnixSeconds}.${mac}`;
}

export type SupportChallengeVerdict =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "malformed" | "stale" };

/** Verify a presented challenge token (constant-time compare, the window enforced). */
export function verifySupportChallenge(
  presented: string,
  nowUnixSeconds: number,
  secrets: readonly string[] = acceptedSupportChallengeSecrets(),
): SupportChallengeVerdict {
  const match = /^(\d+)\.([0-9a-f]{64})$/.exec(presented.trim());
  if (match === null) {
    return { ok: false, reason: "malformed" };
  }
  const timestamp = Number(match[1]);
  const presentedMac = match[2];
  if (
    presentedMac === undefined ||
    !Number.isFinite(timestamp) ||
    Math.abs(nowUnixSeconds - timestamp) > SUPPORT_CHALLENGE_TOLERANCE_SECONDS
  ) {
    return { ok: false, reason: "stale" };
  }
  const expected = Buffer.from(presentedMac, "hex");
  for (const secret of secrets) {
    const candidate = createHmac("sha256", secret)
      .update(`support-challenge:${timestamp}`)
      .digest();
    if (candidate.length === expected.length && timingSafeEqual(candidate, expected)) {
      return { ok: true };
    }
  }
  return { ok: false, reason: "malformed" };
}
