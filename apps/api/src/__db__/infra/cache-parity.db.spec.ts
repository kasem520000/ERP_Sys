import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { reloadEnv } from "../../config/env";
import { resetCacheForTests, sharedCache } from "../../infra/cache/cache";
import { withNamespace } from "../../infra/cache/cache.port";
import { effectivePermissions } from "../../modules/identity/infrastructure/identity.store";
import { publishLedgerEvent } from "../../modules/accounting/application/ledger-events";
import { fullContext, newRunService } from "../reporting/fixtures";

/**
 * PHASE-059 (W-158 — T-06, CR-29/PL-14, dated 2026-12-10) ·
 * `cache-parity.db.spec` — THE CACHE LAYER'S TWO CANON HOT PATHS against
 * the real PostgreSQL projection/engine (D-06's own letter: «cache-aside
 * discipline on the session-claims read + the report snapshot read paths
 * ONLY … parity tests with the cache on and off»):
 *
 * - P1 — THE SESSION-CLAIMS CACHE-ASIDE (armed for this spec through the
 *   explicit lever — the test-env default BYPASSES the claims cache so
 *   the standing permission-flow assertions never read a masked
 *   projection): the DB truth read caches; a POISONED entry served
 *   verbatim proves the HIT; the claims-namespace invalidation proves
 *   the FALL-THROUGH back to the real projection.
 * - P2 — THE KILL-SWITCH BYPASS (the live env flip, the singleton left
 *   armed): CACHE_KILL_SWITCH=1 serves the DB truth over the poisoned
 *   armed cache — the emergency lever's own proof; the lever released,
 *   the armed cache's own state stands untouched (the bypass never
 *   mutated it).
 * - P3 — THE REPORT SNAPSHOT PARITY through the REAL RunService (the
 *   `report:{tenantId}:` namespace behind the rebacked port): the same
 *   instance's second run rides the cache (the SAME runId — the hit
 *   observable); the namespace drop + a journal.posted event (the
 *   posting-engine event seam — the explicit invalidation leg); the
 *   recomputed run carries a NEW runId with IDENTICAL content (parity);
 *   the kill-switch ON recomputes every time with IDENTICAL content —
 *   behavior parity on/off, only the cache's own observables differ.
 */

let su: Client;

const claimsKeyOf = (userId: string, tenantId: string) =>
  withNamespace("claims", `${userId}:${tenantId}`);

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
});

afterAll(async () => {
  // THE FRESH-BOOT LAW: the next spec files inherit a clean cache plane
  // (the singleFork process carries every file's module state — the
  // reset is the suite's own hygiene, never silent).
  resetCacheForTests();
  await su?.end().catch(() => undefined);
});

/** Seed a user + a tenant-scoped role carrying two catalog keys. */
async function seedClaimsFixture(): Promise<{ userId: string; tenantId: string }> {
  const userId = generateUuidV7();
  const tenantId = generateUuidV7();
  const roleId = generateUuidV7();
  const run = Date.now().toString(36);
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Cache Parity Tenant', 'مستأجر تكافؤ الذاكرة', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantId],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'Cache Parity User', 'x-cache-parity-not-a-real-hash', 'ACTIVE')`,
    [userId, `cache-parity-${run}@fixture.test`],
  );
  await su.query(
    `INSERT INTO roles (id, tenant_id, key, name) VALUES ($1, $2, 'cache_parity', 'Cache Parity')`,
    [roleId, tenantId],
  );
  await su.query(
    `INSERT INTO role_permissions (role_id, tenant_id, permission_id)
     SELECT $1, $2, p."key" FROM permissions p
      WHERE p."key" IN ('reports.financial.tb.read', 'sales.rma.read')`,
    [roleId, tenantId],
  );
  await su.query(
    `INSERT INTO memberships (id, tenant_id, user_id, role_id)
     VALUES ($1, $2, $3, $4)`,
    [generateUuidV7(), tenantId, userId, roleId],
  );
  return { userId, tenantId };
}

describe("PHASE-059 W-158 — THE CACHE LAYER (D-06: the two canon hot paths, parity on/off)", () => {
  it("P1 — THE SESSION-CLAIMS CACHE-ASIDE: the DB truth caches, the poison proves the hit, the namespace invalidation proves the fall-through", async () => {
    // ARM the claims path (the test-env default bypasses it — the
    // evidentiary-value law; this spec arms it explicitly).
    resetCacheForTests({ claims: true });
    const { userId, tenantId } = await seedClaimsFixture();

    // The first read: the REAL projection (the projection's own truth).
    const truth = await effectivePermissions(userId, tenantId);
    expect(truth.has("reports.financial.tb.read")).toBe(true);
    expect(truth.has("sales.rma.read")).toBe(true);
    expect(truth.has("inventory.bins.view")).toBe(false);

    // THE HIT PROOF: poison the shared cache's entry directly — the next
    // read serves the POISONED set verbatim (the cache-aside hit; the
    // entry the first read cached is now this one).
    const poison = ["poison.key.read"];
    await sharedCache().set(claimsKeyOf(userId, tenantId), JSON.stringify(poison), 60_000);
    const served = await effectivePermissions(userId, tenantId);
    expect([...served].sort()).toEqual(poison);

    // THE FALL-THROUGH PROOF: the claims namespace drops → the next read
    // re-resolves the REAL projection (never a stale fabricated default).
    const dropped = await sharedCache().invalidateNamespace("claims");
    expect(dropped).toBeGreaterThanOrEqual(1);
    const after = await effectivePermissions(userId, tenantId);
    expect([...after].sort()).toEqual([...truth].sort());
  });

  it("P2 — THE KILL-SWITCH BYPASS (the live env flip): CACHE_KILL_SWITCH=1 serves the DB truth over the ARMED cache's own poison", async () => {
    resetCacheForTests({ claims: true });
    const { userId, tenantId } = await seedClaimsFixture();
    const truth = await effectivePermissions(userId, tenantId);

    // The armed cache now holds the POISON (the hit path proven in P1).
    const poison = ["poison.killed.read"];
    await sharedCache().set(claimsKeyOf(userId, tenantId), JSON.stringify(poison), 60_000);
    expect([...(await effectivePermissions(userId, tenantId))].sort()).toEqual(poison);

    // THE LIVE FLIP: the env lever (the singleton NOT reset — the armed
    // cache still holds the poison; only the LEVER moves).
    process.env.CACHE_KILL_SWITCH = "1";
    reloadEnv();
    try {
      const bypassed = await effectivePermissions(userId, tenantId);
      // THE BYPASS LAW: the DB truth serves — never the armed cache's
      // poison (get always undefined under the null port).
      expect([...bypassed].sort()).toEqual([...truth].sort());

      // The lever released: the armed singleton's own state stands
      // untouched (the bypass never mutated the store — the poison still
      // serves, proving the bypass was a READ path only).
      delete process.env.CACHE_KILL_SWITCH;
      reloadEnv();
      expect([...(await effectivePermissions(userId, tenantId))].sort()).toEqual(poison);
    } finally {
      delete process.env.CACHE_KILL_SWITCH;
      reloadEnv();
    }
  });

  it("P3 — THE REPORT SNAPSHOT PARITY through the REAL RunService: the cached second run, the posting-event drop, the recomputed parity, the kill-switch parity", async () => {
    resetCacheForTests();
    const tenantId = generateUuidV7();
    await su.query(
      `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
       VALUES ($1, 'Cache Parity Report Tenant', 'مستأجر تقارير التكافؤ', 'SAR', 'SA', 'Asia/Riyadh')`,
      [tenantId],
    );
    const runs = newRunService();
    const runTB = () =>
      withTenant(tenantId, async () => {
        const outcome = await runs.run({
          reportKey: "financial.trial-balance",
          params: { dateFrom: "2026-01-01", dateTo: "2026-01-31", locale: "en" },
          ctx: fullContext(tenantId),
        });
        expect(outcome.status).toBe("SUCCEEDED");
        return outcome;
      });

    // THE CACHE-HIT OBSERVABLE: the same instance's second run rides the
    // cached snapshot — the SAME runId, the SAME envelope (byte-identical:
    // the cached envelope is returned verbatim).
    const first = await runTB();
    const second = await runTB();
    expect(second.runId).toBe(first.runId);
    expect(JSON.stringify(second.result)).toBe(JSON.stringify(first.result));

    // THE POSTING-EVENT DROP (the explicit invalidation leg — the
    // posting-engine event seam, never a second write path): the
    // journal.posted listener drops the tenant's report namespace.
    publishLedgerEvent({ type: "journal.posted", tenantId });
    // The drop landed (the memory driver's async body is synchronous —
    // the listener's fire-and-forget completes before the next read).
    expect(runs.cache.size).toBe(0);

    // THE RECOMPUTE PARITY: a NEW runId with IDENTICAL content (the fresh
    // tenant's empty book recomputes to the same deterministic content;
    // the volatile axes — the runId + the computedAt stamp — are the
    // cache's own observables, excluded from the CONTENT parity per the
    // as-of spec's own comparison law).
    const third = await runTB();
    expect(third.runId).not.toBe(first.runId);
    expect(JSON.stringify(third.result!.rows)).toBe(JSON.stringify(first.result!.rows));
    expect(JSON.stringify(third.result!.totals)).toBe(JSON.stringify(first.result!.totals));
    expect(JSON.stringify(third.result!.assertions)).toBe(
      JSON.stringify(first.result!.assertions),
    );

    // THE KILL-SWITCH PARITY (the live env flip over a FRESH instance):
    // every run recomputes (two runs, two DIFFERENT runIds) with
    // IDENTICAL content — behavior parity on/off (D-06's own letter).
    process.env.CACHE_KILL_SWITCH = "1";
    reloadEnv();
    try {
      const killed = newRunService();
      const runKilled = () =>
        withTenant(tenantId, async () => {
          const outcome = await killed.run({
            reportKey: "financial.trial-balance",
            params: { dateFrom: "2026-01-01", dateTo: "2026-01-31", locale: "en" },
            ctx: fullContext(tenantId),
          });
          expect(outcome.status).toBe("SUCCEEDED");
          return outcome;
        });
      const k1 = await runKilled();
      const k2 = await runKilled();
      expect(k2.runId).not.toBe(k1.runId);
      // CONTENT parity on/off (the volatile axes excluded — the as-of
      // comparison law).
      expect(JSON.stringify(k1.result!.rows)).toBe(JSON.stringify(first.result!.rows));
      expect(JSON.stringify(k1.result!.totals)).toBe(JSON.stringify(first.result!.totals));
      expect(JSON.stringify(k1.result!.assertions)).toBe(
        JSON.stringify(first.result!.assertions),
      );
      expect(JSON.stringify(k2.result!.rows)).toBe(JSON.stringify(first.result!.rows));
      expect(JSON.stringify(k2.result!.totals)).toBe(JSON.stringify(first.result!.totals));
      expect(JSON.stringify(k2.result!.assertions)).toBe(
        JSON.stringify(first.result!.assertions),
      );
    } finally {
      delete process.env.CACHE_KILL_SWITCH;
      reloadEnv();
    }
  });
});
