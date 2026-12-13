import { describe, expect, it } from "vitest";

import {
  PosTokenRateLimitedError,
  PosTokenScopeUnknownError,
  PosTokenScopesRequiredError,
} from "../domain/pos-external-errors";
import {
  PosTokenRateLimiter,
  LAST_USED_THROTTLE_MS,
  retryAfterSecondsOf,
} from "../infrastructure/pos-token-rate-limiter";
import { POS_TOKEN_SCOPES, generateRawPosToken, sha256Hex } from "../application/pos-api-token-service";

/**
 * PHASE-061 (W-199 — T-07): the pure half of the external-POS token
 * plane — the in-memory fixed-window limiter's own arithmetic (the
 * PHASE-003 substrate), the token generator + the hash-only form, and
 * the scope vocabulary floors.
 */

/** A deterministic clock for the window tests (the full Clock shape —
 * sleep is never exercised by the limiter). */
function fixedClock(atMs: number) {
  return { now: () => new Date(atMs), sleep: async () => undefined };
}

describe("the per-token rate limiter (the in-memory fixed window)", () => {
  it("admits within the window and refuses typed over it (the refused calls COUNT)", () => {
    const limiter = new PosTokenRateLimiter(fixedClock(Date.parse("2026-12-13T10:00:00Z")));
    limiter.consume("tok-1", 2);
    limiter.consume("tok-1", 2);
    expect(() => limiter.consume("tok-1", 2)).toThrow(PosTokenRateLimitedError);
  });

  it("the window resets at the NEXT minute boundary (the fixed bucket)", () => {
    let at = Date.parse("2026-12-13T10:00:10Z");
    const limiter = new PosTokenRateLimiter({
      now: () => new Date(at),
      sleep: async () => undefined,
    });
    limiter.consume("tok-2", 1); // 10:00:10 — allowed
    expect(() => limiter.consume("tok-2", 1)).toThrow(PosTokenRateLimitedError);
    at = Date.parse("2026-12-13T10:01:05Z"); // the NEXT bucket
    expect(() => limiter.consume("tok-2", 1)).not.toThrow();
  });

  it("tokens are isolated by their own windows (the per-token numeric column)", () => {
    const limiter = new PosTokenRateLimiter(fixedClock(Date.parse("2026-12-13T10:00:00Z")));
    limiter.consume("tok-A", 1);
    expect(() => limiter.consume("tok-B", 1)).not.toThrow();
    expect(() => limiter.consume("tok-A", 1)).toThrow(PosTokenRateLimitedError);
  });

  it("the Retry-After is the ceiled seconds to the CURRENT bucket's end, never below 1", () => {
    const windowStart = Date.parse("2026-12-13T10:00:00Z");
    expect(retryAfterSecondsOf(windowStart, windowStart + 45_000)).toBe(15);
    expect(retryAfterSecondsOf(windowStart, windowStart + 59_000)).toBe(1);
    expect(retryAfterSecondsOf(windowStart, windowStart + 60_000)).toBe(1); // never below 1
    expect(retryAfterSecondsOf(windowStart, windowStart + 1)).toBe(60);
  });

  it("the last-used throttle window rides the D-06 law (60s — never a per-request write)", () => {
    expect(LAST_USED_THROTTLE_MS).toBe(60_000);
  });
});

describe("the token generator + the hash-only form (the show-once law)", () => {
  it("generates the pos_live_ raw with 256 bits of entropy (52 chars, unguessable)", () => {
    const a = generateRawPosToken();
    const b = generateRawPosToken();
    expect(a.startsWith("pos_live_")).toBe(true);
    expect(a).not.toBe(b);
    expect(a.length).toBe("pos_live_".length + 43);
  });

  it("the ONLY stored credential form is the SHA-256 hex of the raw (never the raw itself)", () => {
    const raw = generateRawPosToken();
    const hash = sha256Hex(raw);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain("pos_live_");
    expect(sha256Hex(raw)).toBe(hash); // deterministic
  });
});

describe("the scope vocabulary (the 0214 seeded set)", () => {
  it("carries exactly the orders:push + catalog:read pair", () => {
    expect([...POS_TOKEN_SCOPES].sort()).toEqual(["catalog:read", "orders:push"]);
  });
});

describe("the scope vocabulary floors (the typed refusals)", () => {
  it("the vocabulary is enforced at the service seam (imported floors, never a parallel list)", async () => {
    const { PosApiTokenService } = await import("../application/pos-api-token-service");
    const service = new PosApiTokenService({ record: async () => undefined } as never);
    await expect(
      service.issue(null, "t", {
        name: "x",
        nameAr: null,
        scopes: [],
        rateLimitPerMinute: 60,
        expiresAt: null,
        description: null,
        descriptionAr: null,
      }),
    ).rejects.toBeInstanceOf(PosTokenScopesRequiredError);
    await expect(
      service.issue(null, "t", {
        name: "x",
        nameAr: null,
        scopes: ["pos:everything"],
        rateLimitPerMinute: 60,
        expiresAt: null,
        description: null,
        descriptionAr: null,
      }),
    ).rejects.toBeInstanceOf(PosTokenScopeUnknownError);
  });
});
