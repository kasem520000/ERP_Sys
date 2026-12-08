import { randomBytes } from "node:crypto";

import { SsoStateInvalidError } from "../domain/sso-errors";

/**
 * PHASE-058 (W-135 — T-03, CR-28/H-20/IN-28, dated 2026-12-08): THE
 * SINGLE-USE SSO LOGIN STATE REGISTER — the pre-session, server-side,
 * TTL-bounded, exactly-once state the two PUBLIC routes share (the
 * LOGIN_LIMITER's own in-memory substrate class — the platform's
 * process-local counter discipline; the multi-instance deployment note
 * rides the same acceptance as the login limiter's).
 *
 * THE D-03 SINGLE-USE LAW: every login redirect mints a fresh 128-bit
 * state; the callback POPS it (a second presentation of the same state
 * refuses typed SSO_STATE_INVALID — a replay never resolves twice). The
 * entry carries the tenant + configuration binding (the callback NEVER
 * trusts a client-supplied tenant — the state is the server's own word).
 *
 * THE TTL LAW: five minutes (the interactive login window); expired
 * entries refuse identically to unknown ones (never an oracle between
 * "expired" and "never existed").
 *
 * THE CAP LAW: 10,000 live entries (the burst discipline — a state-flood
 * cannot grow the register unboundedly; the eldest entries expire on
 * their own schedule and the sweep below collects them lazily).
 */

/** The interactive login window (D-03's own bound — five minutes). */
export const SSO_STATE_TTL_MS = 5 * 60_000;

/** The register's hard cap (the burst discipline). */
export const SSO_STATE_MAX_ENTRIES = 10_000;

export interface SsoLoginStateEntry {
  readonly tenantId: string;
  readonly configId: string;
  readonly protocol: "SAML" | "OIDC";
  /** SAML only: the AuthnRequest's id — the response's InResponseTo must
   * answer it (samlify's own inResponseTo check, fed by the register). */
  readonly requestId?: string;
  /** OIDC only: the PKCE verifier + the nonce (the callback's own
   * single-use pair — openid-client validates both at the exchange). */
  readonly pkceVerifier?: string;
  readonly nonce?: string;
  readonly email: string;
  readonly createdAt: number;
  readonly expiresAt: number;
}

interface StateStore {
  readonly map: Map<string, SsoLoginStateEntry>;
  lastSweepAt: number;
}

const store: StateStore = { map: new Map(), lastSweepAt: Date.now() };

/** Mint a fresh 128-bit state token (base64url — unguessable). */
export function mintStateToken(): string {
  return randomBytes(16).toString("base64url");
}

function sweep(now: number): void {
  if (now - store.lastSweepAt < 30_000 && store.map.size < SSO_STATE_MAX_ENTRIES) {
    return;
  }
  for (const [token, entry] of store.map) {
    if (entry.expiresAt <= now) {
      store.map.delete(token);
    }
  }
  store.lastSweepAt = now;
}

/** Record a fresh state entry (the login redirect's own act). */
export function putState(token: string, entry: Omit<SsoLoginStateEntry, "createdAt" | "expiresAt">): void {
  const now = Date.now();
  sweep(now);
  if (store.map.size >= SSO_STATE_MAX_ENTRIES) {
    // The cap law: the ELDEST entries are dropped first (never a silent
    // unbounded growth; the interactive window makes the eldest the
    // stalest by construction).
    const overflow = store.map.size - SSO_STATE_MAX_ENTRIES + 1;
    const iterator = store.map.keys();
    for (let i = 0; i < overflow; i += 1) {
      const eldest = iterator.next().value;
      if (eldest === undefined) {
        break;
      }
      store.map.delete(eldest);
    }
  }
  store.map.set(token, {
    ...entry,
    createdAt: now,
    expiresAt: now + SSO_STATE_TTL_MS,
  });
}

/**
 * THE SINGLE-USE POP (D-03): consume the state — the entry is REMOVED on
 * read (a replay never resolves twice). A missing/expired token refuses
 * typed SSO_STATE_INVALID.
 */
export function popState(token: string): SsoLoginStateEntry {
  const now = Date.now();
  const entry = store.map.get(token);
  store.map.delete(token);
  if (entry === undefined || entry.expiresAt <= now) {
    throw new SsoStateInvalidError();
  }
  return entry;
}

/** The register's own size (the specs' introspection arm — never used in
 * the request path). */
export function stateCount(): number {
  return store.map.size;
}
