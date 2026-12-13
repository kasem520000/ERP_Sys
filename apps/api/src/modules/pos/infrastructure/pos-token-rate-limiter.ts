import { systemClock, type Clock } from "../../identity/domain/session-policy";
import { PosTokenRateLimitedError } from "../domain/pos-external-errors";

/**
 * PHASE-061 (W-199 — T-07, D-07): THE PER-TOKEN RATE LIMITER — the
 * external-POS token plane's sliding-window enforcement, IN MEMORY on
 * the hot path (the PHASE-003 RateLimiter substrate's own disclosed
 * class: "deliberately cheap — no DB write on the hot path"; the
 * interface is the contract, the Map is the substrate; multi-instance
 * deployments move the counter to the shared plane with the first
 * scale-out phase).
 *
 * THE HONEST DISCLOSURE (the 055 api-key limiter's counter-LEDGER
 * contrast, recorded): the 055 plane rides the api_usage_counters DB
 * ledger (its 0156 slot carried the table); the POS plane's registers
 * were bound at SEVEN tables (the plan §0b) and NO counters table was
 * planned — the per-token window (the 0214 rate_limit_per_minute
 * column) is enforced through the in-memory fixed-window counter, the
 * disclosed single-instance floor: a restart resets the counters (the
 * window is 60s — the burst exposure is one minute), and the
 * `last_used_at` stamp rides the token's own row THROTTLED (the D-06
 * law: never a per-request write — the 055 LAST_USED_THROTTLE_MS
 * shape). The refused calls COUNT (the counters reflect the CALLS,
 * never only the successes — the W-85 law carried).
 */

interface TokenWindow {
  count: number;
  windowStartMs: number;
}

/** The fixed window (seconds) — the token's own numeric column. */
const WINDOW_SECONDS = 60;

/** D-06's throttle window (ms): the `last_used` touch rides at most once
 * per window — the per-request write avoided by construction (the 055
 * LAST_USED_THROTTLE_MS shape verbatim). */
export const LAST_USED_THROTTLE_MS = 60_000;

/** The window-reset Retry-After semantics: the whole seconds to the
 * CURRENT bucket's end, rounded UP — never below 1 (the RATE_LIMITED
 * precedent's own `(ms + 999) / 1000 | 0` ceil idiom, exact integer
 * arithmetic). */
export function retryAfterSecondsOf(windowStartMs: number, nowMs: number): number {
  const remainingMs = windowStartMs + WINDOW_SECONDS * 1000 - nowMs;
  return Math.max(1, (remainingMs + 999) / 1000 | 0);
}

export class PosTokenRateLimiter {
  private readonly windows = new Map<string, TokenWindow>();

  constructor(private readonly clock: Clock = systemClock) {}

  /**
   * Record one call for the token and throw the typed 429 once the
   * token's own window saturates — the limit arrives from the RESOLVED
   * register row (the caller reads it once per request; the limiter
   * never re-reads). Called BEFORE any tenant work so the cheap
   * rejection dominates.
   */
  consume(tokenId: string, limitPerMinute: number): void {
    const nowMs = this.clock.now().getTime();
    const windowStartMs = (nowMs / (WINDOW_SECONDS * 1000) | 0) * WINDOW_SECONDS * 1000;
    const window = this.windows.get(tokenId);
    if (window === undefined || window.windowStartMs !== windowStartMs) {
      this.windows.set(tokenId, { count: 1, windowStartMs });
      return;
    }
    window.count += 1;
    if (window.count > limitPerMinute) {
      throw new PosTokenRateLimitedError(tokenId, retryAfterSecondsOf(windowStartMs, nowMs));
    }
  }

  /** @internal TEST-ONLY: zero EVERY window (the DB suite runs
   * sequentially in ONE process — the shared in-memory budgets never
   * leak between spec files). */
  resetAll(): void {
    this.windows.clear();
  }
}

/** The shared singleton — every push request funnels through ONE counter
 * plane (the LOGIN_LIMITER pattern). */
export const POS_TOKEN_LIMITER = new PosTokenRateLimiter();
