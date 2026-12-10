import { namespacePattern, type CachePort } from "./cache.port";

/**
 * PHASE-059 (W-158 — T-06, D-06, dated 2026-12-10): THE IN-PROCESS
 * TTL-MAP FALLBACK DRIVER — the no-REDIS_URL mode's own port (ADR-0008's
 * original posture carried verbatim: no cache infrastructure required
 * to run; ADR-0021 §2 keeps it as the ALWAYS-available fallback so the
 * platform's hot paths stay cache-aside- disciplined even cacheless).
 *
 * THE CLOCK LAW: expiry checks read `Date.now()` — the same clock the
 * original PHASE-013 report cache used — so the suite's fake timers
 * (`vi.useFakeTimers()`, which mocks Date with the timers) drive the
 * expiry deterministically (never a monotonic the fakes cannot reach).
 * Expired entries drop lazily at read time (the get's own sweep —
 * the PHASE-013 law) and on invalidation walks.
 *
 * THE SCOPING LAW (the fresh-environment isolation catch, designed
 * in): the DB suite runs `singleFork + isolate: false` — ONE worker
 * process carries every spec file's module state, and the reporting
 * specs RE-SEED fixed-uuid tenants with fresh data. A PROCESS-WIDE
 * shared memory driver would serve spec 1's stale entries to spec 7 —
 * so the RESOLUTION law (cache.ts) hands each scoped consumer
 * (every ReportCache instance) its OWN fresh MemoryCacheDriver under
 * the fallback (the PHASE-013 per-instance isolation, preserved), while
 * the shared singleton (the session-claims path) stays process-wide
 * with the TTL as its bound. The redis driver — when configured — is
 * shared by design (its keys are tenant-scoped and its data is the
 * production fleet's own).
 */

interface Entry {
  readonly value: string;
  readonly storedAt: number;
  readonly ttlMs: number;
}

export class MemoryCacheDriver implements CachePort {
  private readonly entries = new Map<string, Entry>();

  async get(key: string): Promise<string | undefined> {
    const entry = this.entries.get(key);
    if (entry === undefined) {
      return undefined;
    }
    if (this.expired(entry)) {
      // The lazy sweep (the PHASE-013 law): an expired entry dies at
      // its own read — never served, never left behind.
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    if (ttlMs <= 0) {
      return; // ttl 0 = no store (the caller's own contract)
    }
    this.entries.set(key, { value, storedAt: Date.now(), ttlMs });
  }

  async invalidate(key: string): Promise<void> {
    this.entries.delete(key);
  }

  async invalidateNamespace(namespace: string): Promise<number> {
    const prefix = namespacePattern(namespace).slice(0, -1); // "ns:"
    let dropped = 0;
    for (const key of this.entries.keys()) {
      if (key.startsWith(prefix)) {
        this.entries.delete(key);
        dropped += 1;
      }
    }
    return dropped;
  }

  namespaceSizeSync(namespace: string): number | undefined {
    const prefix = namespacePattern(namespace).slice(0, -1);
    // The live count: expired-but-unswept entries do not count (the
    // honest floor — size is what a reader could actually serve).
    let live = 0;
    for (const [key, entry] of this.entries) {
      if (key.startsWith(prefix) && !this.expired(entry)) {
        live += 1;
      }
    }
    return live;
  }

  /** Test hook: drop everything (the reset law). */
  clear(): void {
    this.entries.clear();
  }

  private expired(entry: Entry): boolean {
    return Date.now() - entry.storedAt >= entry.ttlMs;
  }
}
