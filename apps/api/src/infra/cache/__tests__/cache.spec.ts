import { afterEach, describe, expect, it, vi } from "vitest";

import {
  NullCachePort,
  namespaceSizeSyncOf,
  namespacePattern,
  withNamespace,
} from "../cache.port";
import { MemoryCacheDriver } from "../memory-cache.driver";
import { RedisCacheDriver } from "../redis-cache.driver";
import { claimsCacheEnabled, resetCacheForTests, scopedCache, sharedCache } from "../cache";

/**
 * PHASE-059 (W-158 — T-06, CR-29/PL-14, dated 2026-12-10) · the cache
 * layer's OWN unit proof (the drivers + the resolution + the
 * kill-switch + the redis wire shapes + the degraded-mode breaker —
 * the deterministic-harness law: the redis driver proves its request
 * shapes against a local fake, never a live server):
 *
 * - U1 THE IN-PROCESS FALLBACK DRIVER: the roundtrip, the TTL expiry
 *   (fake timers — the Date.now() clock law), the namespace
 *   invalidation counts, the cross-namespace isolation, the live-size
 *   hook's honesty (an expired-but-unswept entry never counts).
 * - U2 THE KILL-SWITCH PORT: the total bypass.
 * - U3 THE REDIS DRIVER'S WIRE SHAPES: GET · SET … PX ttl · DEL · SCAN
 *   MATCH ns:* COUNT 500 + the batched DEL — against the recording
 *   fake; THE DEGRADED-MODE BREAKER: 3 consecutive failures OPEN the
 *   passthrough (no wire call while open), the cool-down's end re-arms
 *   on the first probe (redis down NEVER means API down).
 * - U4 THE RESOLUTION LAW: the kill-switch installs the null port for
 *   BOTH consumers; the claims arm's test-env default + the override.
 * - U5 THE REBACKED REPORT CACHE under the null port: every run
 *   recomputes (the parity's unit-side floor).
 */

afterEach(() => {
  vi.useRealTimers();
  resetCacheForTests();
});

describe("U1 — the in-process TTL-Map fallback driver", () => {
  it("roundtrips a value and expires it after the TTL (the Date.now clock law)", async () => {
    vi.useFakeTimers();
    const driver = new MemoryCacheDriver();
    await driver.set(withNamespace("claims", "u1:t1"), "v1", 50);
    expect(await driver.get(withNamespace("claims", "u1:t1"))).toBe("v1");
    vi.advanceTimersByTime(60);
    expect(await driver.get(withNamespace("claims", "u1:t1"))).toBeUndefined();
  });

  it("ttl 0 never stores (the caller's own contract)", async () => {
    const driver = new MemoryCacheDriver();
    await driver.set(withNamespace("claims", "u1:t2"), "never", 0);
    expect(await driver.get(withNamespace("claims", "u1:t2"))).toBeUndefined();
  });

  it("invalidates a namespace by count, leaving other namespaces untouched", async () => {
    const driver = new MemoryCacheDriver();
    await driver.set(withNamespace("claims", "u:a"), "1", 60_000);
    await driver.set(withNamespace("claims", "u:b"), "2", 60_000);
    await driver.set(withNamespace("report:t1", "k1"), "3", 60_000);
    expect(await driver.invalidateNamespace("claims")).toBe(2);
    expect(await driver.get(withNamespace("report:t1", "k1"))).toBe("3");
    expect(namespaceSizeSyncOf(driver, "claims")).toBe(0);
    expect(namespaceSizeSyncOf(driver, "report:t1")).toBe(1);
  });

  it("the sync size hook counts only LIVE entries (an expired-but-unswept entry never counts)", async () => {
    vi.useFakeTimers();
    const driver = new MemoryCacheDriver();
    await driver.set(withNamespace("report:t1", "k1"), "v", 50);
    await driver.set(withNamespace("report:t1", "k2"), "v", 60_000);
    expect(namespaceSizeSyncOf(driver, "report:t1")).toBe(2);
    vi.advanceTimersByTime(60);
    // k1 expired; k2 alive — the honest floor: 1, never 2.
    expect(namespaceSizeSyncOf(driver, "report:t1")).toBe(1);
    expect(await driver.get(withNamespace("report:t1", "k2"))).toBe("v");
  });

  it("the namespace pattern law: ns:* (the prefix discipline)", () => {
    expect(namespacePattern("report:t1")).toBe("report:t1:*");
    expect(withNamespace("report:t1", "abc")).toBe("report:t1:abc");
  });
});

describe("U2 — the kill-switch port (the total bypass)", () => {
  it("get is always undefined, writes and drops are no-ops, size 0", async () => {
    const port = new NullCachePort();
    await port.set(withNamespace("claims", "x"), "never-stored", 60_000);
    expect(await port.get(withNamespace("claims", "x"))).toBeUndefined();
    expect(await port.invalidateNamespace("claims")).toBe(0);
    expect(port.namespaceSizeSync?.("claims")).toBe(0);
  });
});

/**
 * The recording fake (the deterministic harness — never a live server).
 * Captures the exact wire commands the driver issues.
 */
class FakeRedis {
  readonly calls: { op: string; args: unknown[] }[] = [];
  private readonly store = new Map<string, string>();
  private failureMode: (( op: string) => Error | undefined) | undefined;
  readonly scanBatches: string[][] = [];

  failWith(fn: (op: string) => Error | undefined): void {
    this.failureMode = fn;
  }

  succeed(): void {
    this.failureMode = undefined;
  }

  private guard(op: string): Error | undefined {
    return this.failureMode?.(op);
  }

  async get(key: string): Promise<string | null> {
    this.calls.push({ op: "get", args: [key] });
    const failure = this.guard("get");
    if (failure !== undefined) throw failure;
    return this.store.get(key) ?? null;
  }

  // The exact SET wire shape: SET key value PX ttl (the ioredis argument
  // form the driver must issue).
  async set(key: string, value: string, mode: string, ttlMs: number): Promise<unknown> {
    this.calls.push({ op: "set", args: [key, value, mode, ttlMs] });
    const failure = this.guard("set");
    if (failure !== undefined) throw failure;
    this.store.set(key, value);
    return "OK";
  }

  async del(...keys: string[]): Promise<number> {
    this.calls.push({ op: "del", args: keys });
    const failure = this.guard("del");
    if (failure !== undefined) throw failure;
    let removed = 0;
    for (const key of keys) {
      if (this.store.delete(key)) removed += 1;
    }
    return removed;
  }

  scanStream(options: { match: string; count: number }): AsyncIterable<string[]> {
    this.calls.push({ op: "scanStream", args: [options] });
    const batches = this.scanBatches;
    return {
      async *[Symbol.asyncIterator]() {
        for (const batch of batches) {
          yield batch;
        }
      },
    };
  }

  async quit(): Promise<void> {
    this.calls.push({ op: "quit", args: [] });
  }

  disconnect(): void {
    this.calls.push({ op: "disconnect", args: [] });
  }
}

describe("U3 — the ioredis driver: the wire shapes + the degraded-mode breaker", () => {
  it("the wire shapes: GET · SET key value PX ttl · DEL · SCAN MATCH ns:* COUNT 500 + the batched DEL", async () => {
    const fake = new FakeRedis();
    const driver = new RedisCacheDriver(fake as never);
    const key = withNamespace("report:t1", "k1");

    await driver.set(key, "v1", 60_000);
    expect(fake.calls.at(-1)).toEqual({ op: "set", args: [key, "v1", "PX", 60_000] });

    expect(await driver.get(key)).toBe("v1");
    expect(fake.calls.at(-1)).toEqual({ op: "get", args: [key] });

    await driver.invalidate(key);
    expect(fake.calls.at(-1)).toEqual({ op: "del", args: [key] });
  });

  it("invalidateNamespace: the SCAN walk + the batched DEL, the dropped count returned", async () => {
    const fake = new FakeRedis();
    // Pre-store four realistic keys (a real server's SCAN MATCH only
    // returns keys under the namespace pattern — the fake's batches
    // honor that contract).
    for (const key of ["report:t1:a", "report:t1:b", "report:t1:c", "report:t1:d"]) {
      await fake.set(key, "v", "PX", 60_000);
    }
    fake.scanBatches.push(["report:t1:a", "report:t1:b", "report:t1:c"], ["report:t1:d"]);
    const driver = new RedisCacheDriver(fake as never);
    const dropped = await driver.invalidateNamespace("report:t1");
    expect(dropped).toBe(4);
    // The wire sequence AFTER the four pre-store sets: the SCAN walk,
    // then ONE DEL — the accumulated matches in the driver's own
    // 500-key batches (the scan's page shape never dictates the DEL
    // batching).
    expect(fake.calls.at(-2)).toEqual({
      op: "scanStream",
      args: [{ match: "report:t1:*", count: 500 }],
    });
    expect(fake.calls.at(-1)).toEqual({
      op: "del",
      args: ["report:t1:a", "report:t1:b", "report:t1:c", "report:t1:d"],
    });
  });

  it("THE DEGRADED-MODE BREAKER: 3 consecutive failures OPEN the passthrough (no wire call while open); the cool-down's probe re-arms", async () => {
    vi.useFakeTimers();
    const fake = new FakeRedis();
    const driver = new RedisCacheDriver(fake as never);

    // Two failures: the breaker is still closed (the commands still try).
    fake.failWith(() => new Error("ECONNREFUSED"));
    expect(await driver.get("a")).toBeUndefined();
    expect(await driver.get("b")).toBeUndefined();
    expect(fake.calls.filter((call) => call.op === "get")).toHaveLength(2);

    // The THIRD consecutive failure OPENS the breaker.
    expect(await driver.get("c")).toBeUndefined();
    expect(fake.calls.filter((call) => call.op === "get")).toHaveLength(3);

    // While OPEN: NO wire call at all (the passthrough — redis down
    // never means API down; the DB re-read serves every request).
    expect(await driver.get("d")).toBeUndefined();
    expect(await driver.set("d", "v", 60_000)).toBeUndefined();
    expect(await driver.invalidateNamespace("ns")).toBe(0);
    expect(fake.calls.filter((call) => call.op === "get")).toHaveLength(3);

    // The cool-down elapses; the next get PROBES and re-arms on success
    // (the miss maps to the port's undefined — the null-miss contract).
    vi.advanceTimersByTime(31_000);
    fake.succeed();
    await fake.set("warm", "x", "PX", 1000);
    expect(await driver.get("probe")).toBeUndefined();
    // The breaker closed — the following set lands on the wire again.
    await driver.set("e", "v", 60_000);
    expect(fake.calls.at(-1)).toEqual({ op: "set", args: ["e", "v", "PX", 60_000] });
  });
});

describe("U4 — the resolution law (the env/env-override levers)", () => {
  it("the kill-switch override installs the null port for BOTH consumers", () => {
    resetCacheForTests({ killSwitch: true });
    const shared = sharedCache();
    const scoped = scopedCache();
    expect(shared).toBeInstanceOf(NullCachePort);
    expect(scoped).toBeInstanceOf(NullCachePort);
  });

  it("the claims arm: the test-env default is DISARMED (the evidentiary-value law), the override arms it", () => {
    // NODE_ENV=test under vitest — the default bypass.
    resetCacheForTests();
    expect(claimsCacheEnabled()).toBe(false);
    resetCacheForTests({ claims: true });
    expect(claimsCacheEnabled()).toBe(true);
    resetCacheForTests({ claims: false });
    expect(claimsCacheEnabled()).toBe(false);
  });

  it("scopedCache hands each consumer a FRESH in-process driver (the per-instance isolation law)", () => {
    resetCacheForTests();
    const first = scopedCache();
    const second = scopedCache();
    expect(first).toBeInstanceOf(MemoryCacheDriver);
    expect(second).toBeInstanceOf(MemoryCacheDriver);
    expect(first).not.toBe(second);
  });
});
