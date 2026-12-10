import type { Request } from "express";

import { withTenant } from "../../../infra/db/tenant-context";
import { readEffectiveSetting } from "../../../infra/settings/setting-reader";
import { parseSettingValue } from "../../configuration/domain/settings-schema";
// PHASE-059 (W-157 — T-05, D-05): the platform API key plane's quota
// seam (the monthly API-call axis — the dependency-lean seam module).
import { enforceApiCallQuota } from "../../platform_ops/application/quota-seams";
import type { ResolvedApiKey } from "../infrastructure/api-key.store";
import * as store from "../infrastructure/api-key.store";
import { ApiKeyIpNotAllowedError, ApiKeyRateLimitedError } from "../domain/api-platform-errors";

/**
 * PHASE-055 (W-85 — T-05, D-10, dated 2026-12-05): THE PER-KEY RATE LIMITER
 * + THE IP ALLOWLIST FLOOR — the public guard's own enforcement step, run
 * AFTER the key resolution and BEFORE the route/scope checks (the plan's
 * own letter: the enforcement is the guard's step, never controller logic;
 * a flooding key gets its 429s even on unknown routes — the counters
 * reflect the CALLS, never only the successes).
 *
 * THE DESIGN (D-10, all four floors in ONE short tenant UoW):
 *
 * 1. THE IP ALLOWLIST — the exact-match law: the empty list = allow-all;
 *    a non-empty list requires the source IP to match one entry EXACTLY
 *    (CIDR parsing deliberately NOT shipped — recorded at AUTHENTICATION,
 *    never a silent parse). The disallowed source refuses typed
 *    `API_KEY_IP_NOT_ALLOWED` (403 at the filter) BEFORE it draws any
 *    rate budget — a refused source is not a caller.
 * 2. THE WINDOWS — settings-plane PRODUCT DATA, never scattered literals:
 *    the `api.rate_limit_windows` registry entry (STARTER/BUSINESS/
 *    ENTERPRISE × perMinute/perHour) read through the standing
 *    effective-setting merge (stored row ∪ registry default) and
 *    validated by the registry's own zod schema — FAIL-CLOSED on a
 *    malformed stored row (parseSettingValue's typed refusal; the write
 *    plane validates on every path, so this floor guards direct DB
 *    tampering).
 * 3. THE SLIDING-WINDOW COUNTERS — the `api_usage_counters` ledger: the
 *    minute + hour buckets bumped ATOMICALLY (one upsert-increment per
 *    bucket inside the SAME transaction — the refused calls bump too);
 *    the tier-exceeding call refuses typed `API_KEY_RATE_LIMITED` (429 at
 *    the filter) with the window-reset Retry-After semantics (the seconds
 *    to the CURRENT bucket's end, ceiled, never 0 — the RATE_LIMITED
 *    precedent).
 * 4. THE THROTTLED `last_used` — D-06's law: never a per-request write;
 *    the touch rides only when the resolution's own `lastUsedAt` is older
 *    than the throttle window (or absent) — the same UoW, no extra round
 *    trip.
 *
 * INV-040 (the phase's only reserved id): nothing here persists or logs
 * key material — the limiter touches counters + the allowlist + one
 * throttled timestamp, never any credential form.
 */

/** The bucket pair the ledger carries (the 0156 CHECK's own floors). */
const MINUTE_SECONDS = 60;
const HOUR_SECONDS = 3600;

/** D-06's throttle window (ms): the `last_used` touch rides at most once
 * per window — the per-request write avoided by construction. */
export const LAST_USED_THROTTLE_MS = 60_000;

/** The settings-plane windows shape (the registry schema's own output —
 * `api.rate_limit_windows`). */
export interface RateLimitWindows {
  readonly STARTER: { readonly perMinute: number; readonly perHour: number };
  readonly BUSINESS: { readonly perMinute: number; readonly perHour: number };
  readonly ENTERPRISE: { readonly perMinute: number; readonly perHour: number };
}

/** The tier's configured pair (the key's own tier, read from the settings
 * plane — the plan-tiered windows, never scattered literals). */
export function tierWindowsOf(windows: RateLimitWindows, tier: ResolvedApiKey["rateLimitTier"]) {
  return windows[tier];
}

/** The source-address extraction — the sessions-controller `clientIp`
 * pattern verbatim: the FIRST x-forwarded-for value behind the trusted
 * proxy, else the socket's own remote address (the proxy is the trust
 * boundary — AUTHENTICATION records the convention). */
export function clientIpOf(request: Request): string {
  const forwarded = request.header("x-forwarded-for");
  if (forwarded !== undefined && forwarded !== "") {
    return forwarded.split(",")[0]!.trim();
  }
  return request.ip ?? "unknown";
}

/** The bucket start (the FIXED sliding windows — floor to the bucket
 * boundary; the retry ladder reads the same rows the limiter writes).
 * Integer floor by the house `| 0` idiom — no floating-point rounding
 * (the ADR-0009 discipline applies to time bookkeeping the same way). */
function bucketStart(now: Date, seconds: number): string {
  const bucketMs = seconds * 1000;
  return new Date((now.getTime() / bucketMs | 0) * bucketMs).toISOString();
}

/** The window-reset Retry-After semantics: the whole seconds to the
 * CURRENT bucket's end, rounded UP — never below 1 (the RATE_LIMITED
 * precedent's own `(ms + 999) / 1000 | 0` ceil idiom, exact integer
 * arithmetic). */
export function retryAfterSecondsOf(windowStartIso: string, windowSeconds: number, now: Date): number {
  const remainingMs = Date.parse(windowStartIso) + windowSeconds * 1000 - now.getTime();
  return Math.max(1, (remainingMs + 999) / 1000 | 0);
}

/**
 * THE ENFORCEMENT — the reads + the bumps in ONE short tenant UoW (the
 * resolution's own tenant, RLS-scoped like every tenant-owned touch),
 * then THE FLOORS EVALUATED AFTER THE COMMIT (the wave's own honest
 * catch, caught by the counters arm: a 429 thrown INSIDE the same
 * transaction rolls the refused call's own counter bumps back — the
 * minute sum read 3 where the honest count was 4; the counters must
 * reflect the CALLS, refused ones included, so the limit refusals are
 * thrown only AFTER the bumping UoW commits). The allowlist + the
 * malformed-settings refusals land BEFORE the bumps inside the UoW (a
 * refused source is not a caller — nothing to roll back); the UoW
 * commits on every normal return, refused call or not.
 */
export async function enforceKeyFloors(
  resolved: ResolvedApiKey,
  sourceIp: string,
): Promise<void> {
  const decision = await withTenant(resolved.tenantId, async (tx) => {
    // 1. THE IP ALLOWLIST — the exact-match law (the empty list = allow-all).
    //    Refused BEFORE any bump: a refused source is not a caller.
    const allowlist = await store.listAllowlistIps(tx, resolved.id);
    if (allowlist.length > 0 && !allowlist.includes(sourceIp)) {
      throw new ApiKeyIpNotAllowedError(resolved.id);
    }

    // 2. THE WINDOWS — settings-plane product data, fail-closed on a
    //    malformed stored row (the registry schema's own refusal —
    //    landed before the bumps, nothing to roll back).
    const windows = parseSettingValue(
      "api.rate_limit_windows",
      await readEffectiveSetting("api.rate_limit_windows"),
    ) as RateLimitWindows;
    const tier = tierWindowsOf(windows, resolved.rateLimitTier);

    // 3. THE SLIDING-WINDOW BUMP — both buckets, atomically, in this UoW
    //    (the refused calls' bumps ride the SAME commit).
    const now = new Date();
    const minuteStart = bucketStart(now, MINUTE_SECONDS);
    const hourStart = bucketStart(now, HOUR_SECONDS);
    const minuteCount = await store.bumpUsageCounter(tx, resolved.id, minuteStart, MINUTE_SECONDS);
    const hourCount = await store.bumpUsageCounter(tx, resolved.id, hourStart, HOUR_SECONDS);

    // 4. THE THROTTLED `last_used` (D-06): the resolution's own stamp
    //    decides — never a per-request write; the touch rides the bumping
    //    UoW's commit (a 429'd call is still a use).
    const lastUsedMs =
      resolved.lastUsedAt === null ? Number.NEGATIVE_INFINITY : Date.parse(resolved.lastUsedAt);
    if (now.getTime() - lastUsedMs >= LAST_USED_THROTTLE_MS) {
      await store.touchLastUsed(tx, resolved.id);
    }

    return { tier, minuteStart, hourStart, minuteCount, hourCount, now };
  });

  // THE 429 FLOOR — AFTER THE COMMIT (the wave's own law, disclosed in the
  // header): the window-reset semantics on both buckets; the refused
  // call's bumps are already durable when this throws.
  if (decision.minuteCount > decision.tier.perMinute) {
    throw new ApiKeyRateLimitedError(
      resolved.id,
      retryAfterSecondsOf(decision.minuteStart, MINUTE_SECONDS, decision.now),
    );
  }
  if (decision.hourCount > decision.tier.perHour) {
    throw new ApiKeyRateLimitedError(
      resolved.id,
      retryAfterSecondsOf(decision.hourStart, HOUR_SECONDS, decision.now),
    );
  }
  // PHASE-059 (W-157 — T-05, D-05): THE QUOTA SEAM — the monthly
  // API-call axis (the platform key plane's own budget, separate from
  // the sliding windows above): the bump + the ceiling ride their own
  // short tenant UoW (the refused calls bump too — the W-85 law carried
  // by the seam module); a BLOCK-policy ceiling refuses the call typed
  // QUOTA_EXCEEDED (429 at the filter) with the window-reset semantics;
  // the WARN policy passes + the band records its deduped warning.
  await enforceApiCallQuota(resolved.tenantId);
}
