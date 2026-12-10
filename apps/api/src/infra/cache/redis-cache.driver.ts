import Redis from "ioredis";

import { childLogger } from "../observability/logger";

import { namespacePattern, type CachePort } from "./cache.port";

/**
 * PHASE-059 (W-158 — T-06, D-06, dated 2026-12-10): THE IOREDIS
 * DRIVER — the REDIS_URL mode's own port (ADR-0008's Redis deferral
 * REVISITED by ADR-0021 §2: Redis enters as an OPTIONAL cache driver —
 * the queue NEVER moves off PostgreSQL, the cache never fronts
 * pg-boss).
 *
 * THE WIRE SHAPES (the exact commands, proven against the local fake
 * in this wave's unit spec — the deterministic-harness law):
 * - get    → GET key
 * - set    → SET key value PX ttlMs (the TTL enforced SERVER-side)
 * - invalidate → DEL key
 * - invalidateNamespace → SCAN cursor MATCH `ns:*` COUNT 500, the
 *   matched keys DELeted in batches of 500 (the O(keyspace) invalidation
 *   walk — a namespace drop is rare (posting events) and bounded).
 *
 * THE CONNECTION LAW: `lazyConnect: true` (no boot dependency on
 * redis — the process starts whether or not redis answers), `maxRetriesPerRequest:
 * 1` + `enableOfflineQueue: false` (a command against a down redis
 * FAILS FAST — never a hung request queueing behind reconnect
 * retries: THE CACHE MUST NEVER TAKE THE API DOWN).
 *
 * THE DEGRADED-MODE BREAKER (the fail-open law): after 3 consecutive
 * command failures the driver OPENS (passthrough for a 30 s cool-down
 * window: get → undefined, set/invalidate → resolved no-ops — the DB
 * re-read serves every request); the first command after the window
 * PROBES (a real get — one cheap key) and re-arms on success. The
 * transitions log through the platform logger (warn on open, info on
 * close) — never silent, never a request-facing failure either way.
 */

/** The breaker's own laws (the fail-open posture's constants). */
const BREAKER_FAILURE_THRESHOLD = 3;
const BREAKER_COOL_DOWN_MS = 30_000;
const SCAN_COUNT = 500;

const log = childLogger({ module: "cache-redis" });

export class RedisCacheDriver implements CachePort {
  private readonly client: Redis;
  private consecutiveFailures = 0;
  private degradedUntil = 0;

  constructor(client: Redis) {
    this.client = client;
  }

  /** The ioredis connection factory (lazyConnect + fail-fast). */
  static connect(url: string): RedisCacheDriver {
    return new RedisCacheDriver(
      new Redis(url, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
      }),
    );
  }

  /** The breaker's state (the observability hook; the transitions log). */
  private get degraded(): boolean {
    return Date.now() < this.degradedUntil;
  }

  private onFailure(error: unknown): void {
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= BREAKER_FAILURE_THRESHOLD && !this.degraded) {
      this.degradedUntil = Date.now() + BREAKER_COOL_DOWN_MS;
      // The transition log (never silent — the operator sees the fail-open).
      log.warn(
        {
          action: "cache-redis-degraded-open",
          coolDownMs: BREAKER_COOL_DOWN_MS,
          consecutiveFailures: this.consecutiveFailures,
          err: error,
        },
        "redis cache degraded mode OPEN — passthrough (the DB re-read serves every request)",
      );
    }
  }

  private onSuccess(): void {
    if (this.degradedUntil !== 0 && !this.degraded) {
      log.info(
        { action: "cache-redis-degraded-closed" },
        "redis cache degraded mode CLOSED — the driver re-armed",
      );
      this.consecutiveFailures = 0;
      this.degradedUntil = 0;
    }
    this.consecutiveFailures = 0;
  }

  /** One guarded command: the breaker short-circuits while open; a
   * failure counts toward opening; success re-arms. */
  private async guarded<T>(op: () => Promise<T>, fallback: T): Promise<T> {
    if (this.degraded) {
      return fallback;
    }
    try {
      const result = await op();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure(error);
      return fallback;
    }
  }

  async get(key: string): Promise<string | undefined> {
    // The cool-down probe: a get through the guard — success re-arms
    // (the breaker's own recovery path, exercised on real traffic).
    // Redis's NULL miss maps to the port's own undefined (the contract).
    return this.guarded(
      async () => (await this.client.get(key)) ?? undefined,
      undefined,
    );
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    if (ttlMs <= 0) {
      return; // ttl 0 = no store (the caller's own contract)
    }
    // The PX wire shape: the TTL enforced server-side (never a
    // client-side clock the driver would have to sweep).
    await this.guarded(() => this.client.set(key, value, "PX", ttlMs), undefined);
  }

  async invalidate(key: string): Promise<void> {
    await this.guarded(() => this.client.del(key), undefined);
  }

  async invalidateNamespace(namespace: string): Promise<number> {
    if (this.degraded) {
      return 0;
    }
    // The SCAN walk (never KEYS — the production keyspace is never
    // blocked); the matched keys DELeted in batches.
    try {
      const pattern = namespacePattern(namespace);
      const stream = this.client.scanStream({ match: pattern, count: SCAN_COUNT });
      const matched: string[] = [];
      for await (const batch of stream) {
        matched.push(...(batch as string[]));
      }
      let dropped = 0;
      for (let i = 0; i < matched.length; i += SCAN_COUNT) {
        const removed = await this.client.del(...matched.slice(i, i + SCAN_COUNT));
        dropped += Number(removed);
      }
      this.onSuccess();
      return dropped;
    } catch (error) {
      this.onFailure(error);
      return 0;
    }
  }

  /** Test/observability hook: the underlying client (the lifecycle owner). */
  async close(): Promise<void> {
    await this.client.quit().catch(() => this.client.disconnect());
  }
}

