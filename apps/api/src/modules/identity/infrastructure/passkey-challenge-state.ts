import { randomBytes } from "node:crypto";

import { PasskeyChallengeInvalidError } from "../domain/passkey-errors";

/**
 * PHASE-058 (W-138 — T-06, CR-28/IN-31/IN-32/G-20, dated 2026-12-08): THE
 * SINGLE-USE WEBAUTHN CHALLENGE REGISTER — the server-side, TTL-bounded,
 * exactly-once challenge state both WebAuthn ceremonies share (D-07's own
 * letter: "the challenge is single-use, server-side state"; the
 * sso-login-state register's own class — the LOGIN_LIMITER's in-memory
 * substrate discipline; the multi-instance deployment note rides the same
 * acceptance).
 *
 * THE SINGLE-USE LAW: every options call mints a fresh 128-bit challenge;
 * the verification POPS it (a replay never verifies twice). The
 * registration entries carry the enrolling user's binding; the assertion
 * entries carry none (discoverable credentials — the options call
 * discloses no user identity).
 *
 * THE TTL LAW: five minutes (the interactive window); expired entries
 * refuse identically to unknown ones (never an oracle between "expired"
 * and "never existed").
 *
 * THE CAP LAW: 10,000 live entries (the burst discipline — a challenge
 * flood cannot grow the register unboundedly; the sweep collects lazily).
 */

/** The interactive window (the sso register's own bound — five minutes). */
export const PASSKEY_CHALLENGE_TTL_MS = 5 * 60_000;

/** The register's hard cap (the burst discipline). */
export const PASSKEY_CHALLENGE_MAX_ENTRIES = 10_000;

export interface PasskeyChallengeEntry {
  readonly kind: "registration" | "assertion";
  /** Registration only: the enrolling user's own binding (the completion
   * must answer the same user — a cross-user challenge never verifies). */
  readonly userId?: string;
  readonly createdAt: number;
  readonly expiresAt: number;
}

interface ChallengeStore {
  readonly map: Map<string, PasskeyChallengeEntry>;
  lastSweepAt: number;
}

const store: ChallengeStore = { map: new Map(), lastSweepAt: Date.now() };

/** Mint a fresh 128-bit challenge (base64url — unguessable, the raw
 * material handed to @simplewebauthn/server's own options builders). */
export function mintChallenge(): string {
  return randomBytes(16).toString("base64url");
}

/** Record a minted challenge (its kind + the optional user binding). */
export function recordChallenge(
  challenge: string,
  kind: "registration" | "assertion",
  userId?: string,
): void {
  sweep();
  if (store.map.size >= PASSKEY_CHALLENGE_MAX_ENTRIES) {
    const eldest = store.map.keys().next();
    if (eldest.done !== true) {
      store.map.delete(eldest.value);
    }
  }
  const now = Date.now();
  store.map.set(challenge, {
    kind,
    userId,
    createdAt: now,
    expiresAt: now + PASSKEY_CHALLENGE_TTL_MS,
  });
}

/** POP a challenge (the exactly-once law): the kind must match, the
 * optional user binding must match, and the TTL must hold — every other
 * presentation refuses identically (never an oracle between the refusal
 * reasons). */
export function popChallenge(
  challenge: string,
  kind: "registration" | "assertion",
  userId?: string,
): void {
  sweep();
  const entry = store.map.get(challenge);
  store.map.delete(challenge);
  if (
    entry === undefined ||
    entry.kind !== kind ||
    entry.expiresAt <= Date.now() ||
    (kind === "registration" && entry.userId !== userId)
  ) {
    throw new PasskeyChallengeInvalidError();
  }
}

/** The lazy sweep (expired entries leave the map on their own schedule —
 * the cap never depends on the sweep firing). */
function sweep(): void {
  const now = Date.now();
  if (now - store.lastSweepAt < PASSKEY_CHALLENGE_TTL_MS) return;
  for (const [challenge, entry] of store.map) {
    if (entry.expiresAt <= now) {
      store.map.delete(challenge);
    }
  }
  store.lastSweepAt = now;
}

/** The test-plane reset (the spec isolation seam — production never
 * calls it). */
export function resetChallengeStore(): void {
  store.map.clear();
  store.lastSweepAt = Date.now();
}
