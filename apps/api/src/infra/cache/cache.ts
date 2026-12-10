import { env } from "../../config/env";

import { NullCachePort, type CachePort } from "./cache.port";
import { MemoryCacheDriver } from "./memory-cache.driver";
import { RedisCacheDriver } from "./redis-cache.driver";

/**
 * PHASE-059 (W-158 — T-06, D-06, dated 2026-12-10): THE CACHE
 * RESOLUTION — the two-consumer law + the kill-switch, resolved from
 * the env at FIRST USE (lazily, so the DB harness's `reloadEnv()`
 * rebinding covers the resolution too):
 *
 * - CACHE_KILL_SWITCH=1 → the NullCachePort for EVERY consumer (the
 *   emergency lever: the whole cache bypassed — parity-proven).
 * - REDIS_URL set → the shared RedisCacheDriver (lazyConnect — the
 *   process never waits on redis at boot; the degraded-mode breaker
 *   fail-opens when redis is down).
 * - unset → the in-process fallback: sharedCache() hands the
 *   process-wide singleton (the session-claims path's own L1);
 *   scopedCache() hands each consumer a FRESH MemoryCacheDriver — the
 *   PHASE-013 per-instance isolation law preserved (each ReportCache
 *   keeps its own store; the DB suite's `singleFork + isolate: false`
 *   never lets one spec file's entries leak into another's).
 *
 * THE TWO CANON HOT PATHS (D-06: those two ONLY — never a general
 * free-for-all): the session-claims read (identity.store's
 * effectivePermissions — the `claims:` namespace, TTL-bounded) and the
 * report snapshot read (the reporting module's ReportCache — the
 * `report:{tenantId}:` namespace, the posting-event invalidation). No
 * other consumer mounts without a plan amendment.
 */

/** The test override (the parity spec's own lever). */
interface TestOverrides {
  readonly killSwitch?: boolean;
  /**
   * The session-claims path's explicit lever (the parity spec's): true =
   * the claims cache-aside ARMED even under NODE_ENV=test (the wave's own
   * DB proof against the real projection); false = disarmed.
   */
  readonly claims?: boolean;
}

let globalOverrides: TestOverrides = {};
/** The process-wide shared port (lazily resolved; the claims path). */
let shared: CachePort | undefined;
/** The shared redis driver (one connection per process, when configured). */
let redisDriver: RedisCacheDriver | undefined;

function killSwitchOn(): boolean {
  return globalOverrides.killSwitch === true || env.CACHE_KILL_SWITCH === 1;
}

/**
 * THE CLAIMS PATH'S OWN ARM (the evidentiary-value law): the
 * session-claims cache-aside runs in development/production, and is
 * BYPASSED under NODE_ENV=test — the standing DB suite's permission
 * assertions (grant → assert → revoke → assert; the hr-bridge SoD law's
 * before/after identity proof) must read the REAL projection every
 * time: a cached second read would pass FOR THE WRONG REASON (the
 * W-156b "A2 arm" catch's own class — the assertion's evidentiary
 * value, never masked by the optimization). The wave's parity spec
 * arms the path explicitly against the real projection
 * (`resetCacheForTests({ claims: true })`).
 */
export function claimsCacheEnabled(): boolean {
  if (globalOverrides.claims === true) {
    return true;
  }
  if (globalOverrides.claims === false) {
    return false;
  }
  return env.NODE_ENV !== "test";
}

function resolveRedis(): CachePort {
  if (redisDriver === undefined) {
    redisDriver = RedisCacheDriver.connect(env.REDIS_URL!);
  }
  return redisDriver;
}

/**
 * THE SHARED PORT — the process-wide hot-path port (the session-claims
 * read): the one shared memory singleton under the fallback (the
 * per-process L1 — its keys are user:tenant scoped, its TTL the
 * safety bound), the one shared redis driver when configured.
 */
export function sharedCache(): CachePort {
  if (killSwitchOn()) {
    return new NullCachePort();
  }
  if (env.REDIS_URL !== undefined) {
    return resolveRedis();
  }
  if (shared === undefined) {
    shared = new MemoryCacheDriver();
  }
  return shared;
}

/**
 * THE SCOPED PORT — the per-consumer port (each ReportCache instance):
 * a FRESH in-process driver per call under the fallback (the PHASE-013
 * per-instance isolation preserved — the DB suite's singleFork law
 * never leaks one spec's entries into another's), the SHARED redis
 * driver when configured (the cross-instance snapshot sharing — the
 * driver's own reason to exist).
 */
export function scopedCache(): CachePort {
  if (killSwitchOn()) {
    return new NullCachePort();
  }
  if (env.REDIS_URL !== undefined) {
    return resolveRedis();
  }
  return new MemoryCacheDriver();
}

/**
 * The test lever: install overrides (the parity spec flips the
 * kill-switch mid-suite) and/or reset the singletons (the fresh-boot
 * law — a new PG never inherits the previous boot's claims).
 */
export function resetCacheForTests(next?: TestOverrides): void {
  globalOverrides = next ?? {};
  shared = undefined;
}

/** Close the redis connection at process teardown (the lifecycle). */
export async function closeCache(): Promise<void> {
  await redisDriver?.close().catch(() => undefined);
  redisDriver = undefined;
  shared = undefined;
}
