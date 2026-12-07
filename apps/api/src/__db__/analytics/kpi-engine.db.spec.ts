import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { KpiService } from "../../modules/analytics/application/kpi-service";
import { A_ACTOR as ACTOR, buildKpiService, seedAnalyticsTenant, TENANT_A as TENANT } from "./fixtures";

/**
 * PHASE-057 (W-119 — T-04, CR-27) · the KPI-engine DB suite — the
 * definitions CRUD + the snapshot materialization + the trend series over
 * real PostgreSQL (the W-118 seeded analytics tenant's own book: January
 * 1,500 net + February 250 net):
 *
 * - THE WINDOW LAW (D-08): the period-window filter refs bind the
 *   DATASET's own date filters per the grain — the value is the dataset's
 *   own aggregation over the window (the DATA-SLOT law), never a parallel
 *   computation.
 * - THE HONEST SNAPSHOT LAW (acceptance #4): a broken measure surfaces a
 *   readable FAILED + error_detail snapshot — NEVER a silent zero; the
 *   sweep isolates per-KPI (one failure never kills the batch).
 * - THE RECOMPUTE LAW: the upsert REPLACES the period's snapshot (the uq
 *   (tenant, kpi, period_start)) — nothing accumulates.
 * - THE TREND LAW: the series reads the snapshots ascending (the tiles'
 *   spark source).
 */

void KpiService;

beforeAll(async () => {
  ensureTestDb();
  await seedAnalyticsTenant();
});

const FEB = new Date("2026-02-15T10:00:00Z");
const JAN = new Date("2026-01-15T10:00:00Z");

describe("PHASE-057 W-119 — the KPI engine", () => {
  it("(a) creates a KPI with the KPI- numbering and the window-pair law", async () => {
    const service = buildKpiService();
    const created = await withTenant(TENANT, () =>
      service.createKpi({
        key: "sales.net.monthly",
        name: "Monthly net sales",
        nameAr: "صافي المبيعات الشهري",
        datasetId: "sales",
        measureId: "net_total",
        filters: {},
        windowFromFilter: "date_from",
        windowToFilter: "date_to",
        targetValue: 1000,
        direction: "HIGHER_IS_BETTER",
        periodGrain: "MONTH",
        active: true,
        actorId: ACTOR,
      }),
    );
    expect(created.kpiNo).toMatch(/^KPI-\d{4}-\d{6}$/);
    expect(created.key).toBe("sales.net.monthly");
    expect(created.targetValue).toBe("1000.0000");

    // The window-pair law: one of the pair refuses typed.
    await expect(
      withTenant(TENANT, () =>
        service.createKpi({
          key: "broken.window",
          name: "Broken window",
          nameAr: null,
          datasetId: "sales",
          measureId: "net_total",
          filters: {},
          windowFromFilter: "date_from",
          windowToFilter: null,
          targetValue: null,
          direction: "HIGHER_IS_BETTER",
          periodGrain: "MONTH",
          active: true,
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/kpi-window-pair" });

    await withTenant(TENANT, async () => {
      await service.deleteKpi(created.id);
    });
  });

  it("(b) materializes the current-period snapshot through the dataset's own aggregation (the window law)", async () => {
    const service = buildKpiService();
    const kpi = await withTenant(TENANT, () =>
      service.createKpi({
        key: "sales.net.feb",
        name: "February net sales",
        nameAr: null,
        datasetId: "sales",
        measureId: "net_total",
        filters: {},
        windowFromFilter: "date_from",
        windowToFilter: "date_to",
        targetValue: 500,
        direction: "HIGHER_IS_BETTER",
        periodGrain: "MONTH",
        active: true,
        actorId: ACTOR,
      }),
    );
    // FEB 15: the MONTH window [2026-02-01, 2026-02-15] — the dataset's own
    // aggregation over the window (February's 250 net — the DATA-SLOT law).
    const snapshot = await withTenant(TENANT, () =>
      service.materializeKpiSnapshot(kpi, FEB),
    );
    expect(snapshot.status).toBe("OK");
    expect(snapshot.value).toBe("250.0000");
    expect(snapshot.targetValue).toBe("500.0000");
    expect(snapshot.periodStart).toBe("2026-02-01");
    expect(snapshot.periodEnd).toBe("2026-02-15");

    // THE RECOMPUTE LAW: the re-run REPLACES the period's snapshot.
    const rerun = await withTenant(TENANT, () =>
      service.materializeKpiSnapshot(kpi, FEB),
    );
    const series = await withTenant(TENANT, () => service.kpiSeries(kpi.id, 10));
    expect(series.snapshots.filter((s) => s.periodStart === "2026-02-01").length).toBe(1);
    expect(rerun.value).toBe("250.0000");
    await withTenant(TENANT, async () => {
      await service.deleteKpi(kpi.id);
    });
  });

  it("(c) THE HONEST SNAPSHOT LAW — a broken measure surfaces a readable FAILED + error_detail, NEVER a silent zero; the batch isolates per-KPI", async () => {
    const service = buildKpiService();
    const healthy = await withTenant(TENANT, () =>
      service.createKpi({
        key: "sales.count.feb",
        name: "February invoice count",
        nameAr: null,
        datasetId: "sales",
        measureId: "invoice_count",
        filters: {},
        windowFromFilter: "date_from",
        windowToFilter: "date_to",
        targetValue: null,
        direction: "HIGHER_IS_BETTER",
        periodGrain: "MONTH",
        active: true,
        actorId: ACTOR,
      }),
    );
    // The broken KPI: ar_aging REQUIRES the as_of filter; the KPI's frozen
    // filters carry none — the execution fails typed and the snapshot
    // records the readable error (never a silent zero).
    const broken = await withTenant(TENANT, () =>
      service.createKpi({
        key: "ar.outstanding.broken",
        name: "Broken outstanding AR",
        nameAr: null,
        datasetId: "ar_aging",
        measureId: "outstanding_total",
        filters: {},
        windowFromFilter: null,
        windowToFilter: null,
        targetValue: null,
        direction: "LOWER_IS_BETTER",
        periodGrain: "MONTH",
        active: true,
        actorId: ACTOR,
      }),
    );
    const outcomes = await withTenant(TENANT, () => service.materializeAllKpis(FEB));
    const brokenOutcome = outcomes.find((o) => o.kpiId === broken.id);
    const healthyOutcome = outcomes.find((o) => o.kpiId === healthy.id);
    // The batch isolates per-KPI: the healthy KPI's OK outcome stands.
    expect(healthyOutcome?.status).toBe("OK");
    // The broken KPI's snapshot: FAILED + the readable error detail.
    expect(brokenOutcome?.status).toBe("FAILED");
    const series = await withTenant(TENANT, () => service.kpiSeries(broken.id, 10));
    const failed = series.snapshots.find((s) => s.status === "FAILED");
    expect(failed).toBeDefined();
    expect(failed?.value).toBeNull(); // NEVER a silent zero
    expect(failed?.errorDetail).toContain("as_of");
    await withTenant(TENANT, async () => {
      await service.deleteKpi(healthy.id);
      await service.deleteKpi(broken.id);
    });
  });

  it("(d) the trend series reads the snapshots ascending (the tiles' spark source)", async () => {
    const service = buildKpiService();
    const kpi = await withTenant(TENANT, () =>
      service.createKpi({
        key: "sales.net.trend",
        name: "Net sales trend",
        nameAr: null,
        datasetId: "sales",
        measureId: "net_total",
        filters: {},
        windowFromFilter: "date_from",
        windowToFilter: "date_to",
        targetValue: null,
        direction: "HIGHER_IS_BETTER",
        periodGrain: "MONTH",
        active: true,
        actorId: ACTOR,
      }),
    );
    await withTenant(TENANT, () => service.materializeKpiSnapshot(kpi, JAN));
    await withTenant(TENANT, () => service.materializeKpiSnapshot(kpi, FEB));
    const series = await withTenant(TENANT, () => service.kpiSeries(kpi.id, 10));
    expect(series.snapshots.map((s) => s.periodStart)).toEqual([
      "2026-01-01",
      "2026-02-01",
    ]);
    // The honest current-period-so-far semantics: JAN 15's window
    // [2026-01-01, 2026-01-15] carries the Jan 10 invoice only (the Jan 20
    // invoice falls outside — the value is the dataset's own aggregation
    // over the window, never a lookahead).
    expect(series.snapshots.map((s) => s.value)).toEqual(["1000.0000", "250.0000"]);
    await withTenant(TENANT, async () => {
      await service.deleteKpi(kpi.id);
    });
  });
});
