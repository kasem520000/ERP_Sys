import { createHash } from "node:crypto";

import type { ReportResult } from "./contract";
import { scopedCache } from "../../../infra/cache/cache";
import { namespaceSizeSyncOf, withNamespace, type CachePort } from "../../../infra/cache/cache.port";

/**
 * PHASE-013 T10 · the report cache (REPORTING_ARCHITECTURE §6): keyed by
 * `(tenant, report_id, contract_version, params_hash)` with as-of semantics
 * inside params_hash — a "current" run and an as-of run never share entries.
 * Invalidation: ledger events (journal.posted / period.locked — wired via
 * the accounting ledger-events bus) drop the tenant's entries; "current"
 * runs are additionally capped at a 60 s TTL regardless of contract TTL.
 * As-of entries live until an event mutates posted history in their window
 * (a period reopen inserting into a cached as-of window is exactly such a
 * mutation — INV-020 discipline).
 *
 * PHASE-059 (W-158 — T-06, D-06; ADR-0021 §2): THE REBACK — the entries
 * now live behind THE CACHE PORT (the SECOND canon hot path): the scoped
 * port resolves per ReportCache instance — a FRESH in-process TTL-Map
 * under the no-REDIS_URL fallback (the PHASE-013 per-instance isolation
 * preserved verbatim: each RunService's cache keeps its own store, the
 * DB suite's singleFork law never leaks one spec's entries into
 * another's) or the SHARED ioredis driver when REDIS_URL is configured
 * (the cross-instance snapshot sharing — the driver's own reason to
 * exist); CACHE_KILL_SWITCH=1 installs the null port (get always
 * undefined, writes no-ops — every run recomputes, the parity-proven
 * bypass). The keys ride the port's namespace law —
 * `report:{tenantId}:{hash}` — so a posting event drops the tenant's
 * entries in ONE namespace call under either driver (the explicit
 * invalidation leg of the cache-aside discipline; the ledger-events bus
 * is the posting-engine event seam, never a second write path).
 */

export interface CacheEntry {
  readonly result: ReportResult;
  readonly storedAt: number;
  readonly ttlMs: number;
}

const MAX_CURRENT_TTL_MS = 60_000;

/** The report snapshots' namespace (the per-tenant prefix law). */
const REPORT_NAMESPACE = "report";

/** The wire entry (the port stores strings; the envelope is JSON). */
interface StoredEntry {
  readonly result: ReportResult;
  readonly storedAt: number;
  readonly ttlMs: number;
}

export class ReportCache {
  private readonly port: CachePort;
  private unsubscribe: (() => void) | undefined;

  constructor(port: CachePort = scopedCache()) {
    this.port = port;
  }

  /** Wire ledger-event invalidation (call once at module init). */
  attachLedgerEvents(
    subscribe: (
      listener: (event: { type: string; tenantId: string }) => void,
    ) => () => void,
  ): void {
    this.unsubscribe?.();
    this.unsubscribe = subscribe((event) => {
      void this.invalidateTenantEntries(event.tenantId);
    });
  }

  detach(): void {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  static cacheKey(parts: {
    tenantId: string;
    reportId: string;
    contractVersion: number;
    params: Record<string, unknown>;
  }): string {
    const canonical = ReportCache.canonicalParams(parts.params);
    return createHash("sha256")
      .update(`${parts.tenantId}|${parts.reportId}|${parts.contractVersion}|${canonical}`)
      .digest("hex");
  }

  /** Params hash for the run row (idempotency key component). */
  static paramsHash(params: Record<string, unknown>): string {
    return createHash("sha256").update(ReportCache.canonicalParams(params)).digest("hex");
  }

  private static canonicalParams(params: Record<string, unknown>): string {
    // Deterministic JSON: object keys sorted at every nesting level so two
    // param sets that differ only in key order hash identically.
    const canonicalize = (value: unknown): unknown => {
      if (Array.isArray(value)) {
        return value.map(canonicalize);
      }
      if (value !== null && typeof value === "object") {
        const sorted: Record<string, unknown> = {};
        for (const key of Object.keys(value as Record<string, unknown>).sort()) {
          sorted[key] = canonicalize((value as Record<string, unknown>)[key]);
        }
        return sorted;
      }
      return value;
    };
    return JSON.stringify(canonicalize(params));
  }

  /**
   * One entry's read (cache-aside). The driver enforces its own TTL (the
   * redis PX server-side; the in-process Date.now() checks); the entry's
   * own ttlMs + storedAt RE-CHECK applies the consumer-tighter cap (the
   * 60 s current-window law) and the defense-in-depth re-verification —
   * an expired-under-the-cap entry drops from the driver here (the lazy
   * sweep, the PHASE-013 law).
   */
  async get(
    tenantId: string,
    key: string,
    options: { semantics: "as-of" | "current" } = { semantics: "as-of" },
  ): Promise<CacheEntry | undefined> {
    const stored = await this.port.get(ReportCache.namespaced(tenantId, key));
    if (stored === undefined) {
      return undefined;
    }
    const entry = JSON.parse(stored) as StoredEntry;
    const ttl =
      options.semantics === "current"
        ? Math.min(entry.ttlMs, MAX_CURRENT_TTL_MS)
        : entry.ttlMs;
    if (Date.now() - entry.storedAt >= ttl) {
      // Expired under the consumer's own clock — drop it from the driver
      // too (the lazy sweep; never served, never left behind).
      await this.port.invalidate(ReportCache.namespaced(tenantId, key));
      return undefined;
    }
    return entry;
  }

  async setForTenant(
    tenantId: string,
    key: string,
    result: ReportResult,
    ttlMs: number,
  ): Promise<void> {
    if (ttlMs <= 0) {
      return; // cacheTtlSeconds: 0 = no caching (contract-declared)
    }
    const entry: StoredEntry = { result, storedAt: Date.now(), ttlMs };
    await this.port.set(
      ReportCache.namespaced(tenantId, key),
      JSON.stringify(entry),
      ttlMs,
    );
  }

  /**
   * Invalidate one tenant's entries (posting/lock events) — the ONE
   * namespace call (the port's own law). Returns the dropped count.
   */
  async invalidateTenantEntries(tenantId: string): Promise<number> {
    return this.port.invalidateNamespace(`${REPORT_NAMESPACE}:${tenantId}`);
  }

  /**
   * Test seam: reset everything (the in-process driver's own clear; the
   * null/redis drivers are naturally empty/shared — the dev hook's own
   * honest floor).
   */
  async clear(): Promise<void> {
    await this.port.invalidateNamespace(REPORT_NAMESPACE);
  }

  /**
   * Dev/test hook: the live entry count (the §6 unit spec's own gate).
   * The sync count is EXACT under the in-process driver (its maps are
   * live — namespaceSizeSyncOf); the shared redis driver cannot answer
   * synchronously and reports -1 (the honest "unsupported" — never a
   * fabricated count); the null port reports 0 (nothing was stored).
   */
  get size(): number {
    const own = namespaceSizeSyncOf(this.port, `${REPORT_NAMESPACE}`);
    if (own !== undefined) {
      return own;
    }
    // The unsupported floor (the shared driver): the sync hook's honest
    // answer — this getter exists for the §6 spec plane, which runs the
    // in-process fallback.
    return -1;
  }

  /** The port key law: `report:{tenantId}:{hash}` (the namespace prefix). */
  private static namespaced(tenantId: string, key: string): string {
    return withNamespace(`${REPORT_NAMESPACE}:${tenantId}`, key);
  }
}
