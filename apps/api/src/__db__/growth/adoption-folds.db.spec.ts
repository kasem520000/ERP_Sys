import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * PHASE-065 (W-275 — T-08) — THE ADOPTION FOLD'S LAWS over the REAL
 * usage_events telemetry register (the D-04 definer law + the W-272
 * telemetry seed shapes; the revenue-folds spec's own pattern):
 *
 * - THE FOLD'S EXACT ROWS: 2 tenants × 3 modules over a day window —
 *   the per-(module, event key) event counts, the distinct active
 *   tenants, and the dominant plan dim at occurrence (the dominant
 *   pick + the tie-to-lowest-code + the all-NULL honest absent);
 * - THE WINDOW'S EDGES: an event BEFORE the window and an event AT
 *   exactly the exclusive upper bound NEVER count (the half-open
 *   [from, to+1) reading disclosed at the fold's own COMMENT);
 * - THE PLATFORM GUARD: the fold REFUSES outside a platform-scope
 *   transaction (the in-body RAISE — the 0241/0243 pattern);
 * - THE CONTRACT REGISTRATION: BOTH adoption contracts carry the
 *   plane marker "platform" + the growth category + the
 *   growth.analytics.view key + the growth data-source module.
 */
import { ensureTestDb, seedTenants, superuserClient, TENANT_A, TENANT_B } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { GrowthAdoptionQueriesService } from "../../modules/reporting/registry/growth/growth-adoption-queries";
import { REPORT_CONTRACTS } from "../../modules/reporting/registry";

/** The W-275 adoption-fold probe id block (the 66330000 series —
 * disjoint from the foundation 66010000 probes and the W-274
 * revenue-folds 66320000 probes). */
const P = (slot: string, serial: string): string =>
  `66330000-${slot}-4000-8000-${serial.padStart(12, "0")}`;

/** The fold's day window (ISO dates — the service binds the half-open
 * [from, to+1) UTC window; 2027-02 disjoint from every standing spec's
 * telemetry corpus — the foundation L8 corpus rides 2027-01, the
 * telemetry/health specs ride the real clock). */
const FROM = "2027-02-01";
const TO = "2027-02-28";

async function seedUsageEvent(
  su: Awaited<ReturnType<typeof superuserClient>>,
  id: string,
  tenantId: string,
  module: string,
  eventKey: string,
  planKey: string | null,
  occurredAt: string,
): Promise<void> {
  await su.query(
    `INSERT INTO usage_events (id, tenant_id, event_key, module, plan_key, occurred_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO NOTHING`,
    // The column order binds event_key FIRST — the helper's params
    // follow the SQL's own order (the swapped-binding catch repaired in
    // the same increment: the module dim landed in event_key and the
    // vocabulary CHECK refused it).
    [id, tenantId, eventKey, module, planKey, occurredAt],
  );
}

describe("PHASE-065 W-275 — the adoption fold (D-04)", () => {
  let queries: GrowthAdoptionQueriesService;

  beforeAll(async () => {
    await reloadEnvAndBoot();
    const su = await superuserClient();
    await seedTenants(su);

    // THE ADOPTION CORPUS — 2 tenants × 3 modules over the window
    // (the W-272 telemetry seed shapes: the closed event vocabulary +
    // dimension columns only):
    // - (billing, module.activity): tenant A ×3 + tenant B ×2 → 5
    //   events, 2 distinct tenants; the plan dims business×3,
    //   enterprise×1, NULL×1 → the dominant pick 'business';
    // - (reporting, report.run): tenant A ×2, all-NULL plan dims →
    //   the honest NULL absent;
    // - (inventory, entity.created): tenant B ×2 (enterprise + NULL)
    //   → the dominant pick 'enterprise';
    // - (inventory, feature.adopted): tenant A 'business' + tenant B
    //   'enterprise' → the 1-1 tie resolves to the LOWEST code
    //   'business' (the 0241 stable-pick class).
    await seedUsageEvent(su, P("0301", "1"), TENANT_A, "billing", "module.activity", "business", "2027-02-03T10:00:00Z");
    await seedUsageEvent(su, P("0301", "2"), TENANT_A, "billing", "module.activity", "business", "2027-02-10T10:00:00Z");
    await seedUsageEvent(su, P("0301", "3"), TENANT_A, "billing", "module.activity", "enterprise", "2027-02-17T10:00:00Z");
    await seedUsageEvent(su, P("0301", "4"), TENANT_A, "reporting", "report.run", null, "2027-02-05T09:00:00Z");
    await seedUsageEvent(su, P("0301", "5"), TENANT_A, "reporting", "report.run", null, "2027-02-20T09:00:00Z");
    await seedUsageEvent(su, P("0301", "6"), TENANT_A, "inventory", "feature.adopted", "business", "2027-02-12T12:00:00Z");
    await seedUsageEvent(su, P("0301", "7"), TENANT_B, "billing", "module.activity", "business", "2027-02-08T11:00:00Z");
    await seedUsageEvent(su, P("0301", "8"), TENANT_B, "billing", "module.activity", null, "2027-02-22T11:00:00Z");
    await seedUsageEvent(su, P("0301", "9"), TENANT_B, "inventory", "entity.created", "enterprise", "2027-02-06T08:00:00Z");
    await seedUsageEvent(su, P("0301", "10"), TENANT_B, "inventory", "entity.created", null, "2027-02-19T08:00:00Z");
    await seedUsageEvent(su, P("0301", "11"), TENANT_B, "inventory", "feature.adopted", "enterprise", "2027-02-14T13:00:00Z");
    // THE WINDOW'S EDGES — both must NEVER count:
    // - BEFORE the window (2027-01-15): excluded;
    // - AT exactly the exclusive upper bound (2027-03-01T00:00:00Z):
    //   excluded (the strict <).
    await seedUsageEvent(su, P("0301", "12"), TENANT_A, "billing", "module.activity", "business", "2027-01-15T10:00:00Z");
    await seedUsageEvent(su, P("0301", "13"), TENANT_B, "billing", "module.activity", "business", "2027-03-01T00:00:00Z");
    await su.end();
    queries = new GrowthAdoptionQueriesService();
  });

  it("the fold's EXACT rows: the counts, the distinct tenants, and the dominant plan dim (dominant + tie-to-lowest + the honest NULL absent)", async () => {
    const rows = await queries.featureAdoptionRead(FROM, TO);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({
      module: "billing",
      eventKey: "module.activity",
      events: 5,
      activeTenants: 2,
      planKey: "business",
    });
    expect(rows[1]).toMatchObject({
      module: "inventory",
      eventKey: "entity.created",
      events: 2,
      activeTenants: 1,
      planKey: "enterprise",
    });
    expect(rows[2]).toMatchObject({
      module: "inventory",
      eventKey: "feature.adopted",
      events: 2,
      activeTenants: 2,
      // The 1-1 tie resolves to the LOWEST code (the 0241 stable pick).
      planKey: "business",
    });
    expect(rows[3]).toMatchObject({
      module: "reporting",
      eventKey: "report.run",
      events: 2,
      activeTenants: 1,
      // The all-NULL group renders the honest NULL absent (the live
      // emit arms omit planKey — the W-272 disclosure).
      planKey: null,
    });
  });

  it("THE PLATFORM GUARD: the fold REFUSES outside a platform-scope transaction (the in-body RAISE)", async () => {
    await expect(queries.featureAdoptionRead(FROM, TO)).resolves.toBeDefined();
    // The direct definer call without the platform GUC — the app-role
    // pool (no GUC) refuses with the typed in-body guard.
    const { getPool } = await import("../../infra/db/client");
    await expect(
      getPool().query(
        "SELECT * FROM erp.growth_feature_adoption_fold($1::timestamptz, $2::timestamptz)",
        [`${FROM}T00:00:00Z`, "2027-03-01T00:00:00Z"],
      ),
    ).rejects.toThrow();
  });

  it("THE CONTRACT REGISTRATION: both adoption contracts carry the plane marker + the growth module + the key", () => {
    const adoption = REPORT_CONTRACTS.find((c) => c.id === "growth.feature-adoption");
    const health = REPORT_CONTRACTS.find((c) => c.id === "growth.customer-health");
    expect(adoption?.plane).toBe("platform");
    expect(health?.plane).toBe("platform");
    expect(adoption?.category).toBe("growth");
    expect(health?.category).toBe("growth");
    expect(adoption?.requiredPermission).toBe("growth.analytics.view");
    expect(health?.requiredPermission).toBe("growth.analytics.view");
    // The declared source of truth: the 0244 fold over usage_events
    // for the adoption board; the W-273 advisory register for the
    // health board.
    expect(adoption?.dataSources[0]?.module).toBe("growth");
    expect(adoption?.dataSources[0]?.tables).toEqual(["usage_events"]);
    expect(health?.dataSources[0]?.module).toBe("growth");
    expect(health?.dataSources[0]?.tables).toEqual(["customer_health_scores"]);
  });

  afterAll(async () => {
    await closeDb();
  });
});

/** The shared boot (the revenue-folds spec's reloadEnv+AppModule shape). */
async function reloadEnvAndBoot(): Promise<void> {
  const { reloadEnv } = await import("../../config/env");
  reloadEnv();
  await ensureTestDb();
}
