/**
 * PHASE-059 (W-158 — T-06, CR-29/PL-14, D-06, dated 2026-12-10): THE
 * CACHE PORT — the platform's one cache contract (ADR-0021 §2): a
 * minimal string-keyed get/set/invalidate surface with NAMESPACE
 * invalidation, carried by TWO drivers — the ioredis driver (REDIS_URL
 * set) and the in-process TTL-Map fallback (unset) — plus the
 * CACHE_KILL_SWITCH bypass port (the whole cache disabled by env, the
 * emergency lever). The two canon hot paths ride it cache-aside (the
 * session-claims read + the report snapshot read — D-06's OWN letter:
 * those two ONLY, never a general caching free-for-all); pg-boss
 * remains the queue of record — THE CACHE NEVER FRONTS THE QUEUE
 * (ADR-0008's own fence: Redis enters as an OPTIONAL cache driver, the
 * queue never moves off PostgreSQL).
 *
 * THE HONEST LAWS (each proven in this wave's specs):
 * - A cache miss is a FALL-THROUGH, never a failure: the consumer
 *   re-reads its source of truth (cache-aside) — the cache is an
 *   optimization, never a dependency.
 * - A cache DRIVER failure is a fall-through too: the redis driver's
 *   degraded-mode breaker (infra/redis-cache.driver.ts) fails OPEN to
 *   the passthrough shape after consecutive failures — redis down
 *   never means API down (get → undefined, set/invalidate → no-ops
 *   while the breaker is open, the DB re-read serving every request).
 * - The namespace is the invalidation unit: every key carries its
 *   namespace as the `ns:` prefix (withNamespace); a tenant's entries
 *   drop in ONE call (the posting-event invalidation law).
 * - Values are strings (the callers serialize — JSON, opaque to the
 *   port); TTL is milliseconds, enforced by the driver (the redis PX
 *   server-side; the in-process Date.now() checks) and RE-checked by
 *   the consumer where its own semantics cap tighter (the report
 *   cache's 60 s current-window cap).
 * - CACHE_KILL_SWITCH=1 installs the null port for EVERY consumer
 *   (sharedCache and scopedCache alike): get ALWAYS undefined, writes
 *   no-ops — behavior identical to the uncached path, proven by the
 *   parity tests (D-06: «parity tests with the cache on and off»).
 */

/** The namespace-prefixed key law: `{namespace}:{key}`. */
export function withNamespace(namespace: string, key: string): string {
  return `${namespace}:${key}`;
}

/** The namespace's wire pattern (SCAN MATCH / in-process prefix). */
export function namespacePattern(namespace: string): string {
  return `${namespace}:*`;
}

export interface CachePort {
  /** One key's value; undefined = miss (never an error for the caller's flow). */
  get(key: string): Promise<string | undefined>;
  /** Store one entry for ttlMs (<= 0 = no store — the caller's own contract). */
  set(key: string, value: string, ttlMs: number): Promise<void>;
  /** Drop one key (idempotent). */
  invalidate(key: string): Promise<void>;
  /**
   * Drop EVERY key under the namespace prefix — returns the dropped
   * count (the posting-event invalidation's own evidence).
   */
  invalidateNamespace(namespace: string): Promise<number>;
  /**
   * Dev/test hook (OPTIONAL, synchronous): the namespace's live entry
   * count — exact under the in-process driver (its maps are live);
   * unsupported (undefined) under the shared redis driver (the honest
   * "cannot answer synchronously" — never a fabricated count).
   */
  namespaceSizeSync?(namespace: string): number | undefined;
}

/**
 * THE KILL-SWITCH PORT (CACHE_KILL_SWITCH=1): the total bypass — every
 * consumer reads through every time. The parity tests prove the two
 * canon paths behave identically against it (the same permission sets,
 * the same report envelopes — only the cache's own observables differ).
 */
export class NullCachePort implements CachePort {
  async get(_key: string): Promise<string | undefined> {
    return undefined;
  }

  async set(_key: string, _value: string, _ttlMs: number): Promise<void> {
    // No store — the kill-switch law.
  }

  async invalidate(_key: string): Promise<void> {
    // No-op — nothing was ever stored.
  }

  async invalidateNamespace(_namespace: string): Promise<number> {
    return 0;
  }

  namespaceSizeSync(_namespace: string): number | undefined {
    return 0;
  }
}

/**
 * The optional sync-size hook's reader: undefined = the driver cannot
 * answer synchronously (the shared redis driver's own honest floor —
 * never a fabricated count).
 */
export function namespaceSizeSyncOf(port: CachePort, namespace: string): number | undefined {
  return port.namespaceSizeSync?.(namespace);
}
