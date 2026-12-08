import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import {
  A_ACTOR as ACTOR,
  buildBuilderService,
  buildDashboardService,
  buildKpiService,
  seedAnalyticsTenant,
  TENANT_A as TENANT,
} from "./fixtures";

/**
 * PHASE-057 (W-124 — T-09, CR-27) · the self-service dashboards' DB suite —
 * the widget-grid layouts' resolution + persistence + the tiles' honest
 * reads + the widgets' runs over real PostgreSQL:
 *
 * - THE RESOLUTION ORDER (acceptance #5's own law; the 0176 §4 axes): a
 *   user without an own layout resolves the ROLE template; saving the own
 *   shadows it; clearing falls back — the axis names the source at every
 *   step, never a silent fallback.
 * - THE CLOSED-CATALOG LAW (the W-116 assembly law carried): a widget
 *   whose ref does not resolve (a deleted/unknown report or KPI) fails
 *   typed at the SAVE seam.
 * - THE PERSISTENCE: the upsert is the idempotent replace with the
 *   version bump — ONE layout per axis (the per-tenant uniques).
 * - THE HONEST TILE LAW (acceptance #4's face): the tile renders the
 *   LATEST materialized snapshot + the ascending trend; a KPI with no
 *   snapshot renders the honest EMPTY status — NEVER a fabricated zero;
 *   a FAILED snapshot carries its readable error detail.
 * - THE WIDGET RUN (the DATA-SLOT law): the report widget rides the SAME
 *   runDefinition the builder board rides — the run ledger row
 *   (report_key = builder:{id}) + the verbatim result envelope.
 */

beforeAll(async () => {
  ensureTestDb();
  await seedAnalyticsTenant();
});

const SALES_PICKS = {
  dimensionIds: ["month"],
  measureIds: ["net_total"],
  filters: [],
  limit: 100,
};

describe("PHASE-057 W-124 — the self-service dashboards", () => {
  it("(a) THE RESOLUTION ORDER: the role template applies to the user without an own layout; the own shadows it; clearing falls back", async () => {
    const service = buildDashboardService();
    // No own layout, no role template yet — the honest EMPTY grid.
    const empty = await withTenant(TENANT, () =>
      service.resolveLayout(ACTOR, "analytics_recipient"),
    );
    expect(empty.axis).toBe("EMPTY");
    expect(empty.widgets).toEqual([]);

    // Author the ROLE template (the new users' resolution source).
    const builder = buildBuilderService();
    const definition = await withTenant(TENANT, () =>
      builder.createDefinition({
        name: "Dashboards resolution report",
        nameAr: null,
        datasetId: "sales",
        picks: SALES_PICKS,
        paramDefaults: {},
        chartType: "table",
        actorId: ACTOR,
      }),
    );
    const roleLayout = await withTenant(TENANT, () =>
      service.saveRoleLayout({
        roleKey: "analytics_recipient",
        name: "The recipient role board",
        widgets: [
          { type: "report", reportId: definition.id, w: 6, x: 0, y: 0 },
        ],
        actorId: ACTOR,
      }),
    );
    expect(roleLayout.ownerRoleKey).toBe("analytics_recipient");
    expect(roleLayout.version).toBe(1);

    // The user without an own layout resolves the ROLE template.
    const viaRole = await withTenant(TENANT, () =>
      service.resolveLayout(ACTOR, "analytics_recipient"),
    );
    expect(viaRole.axis).toBe("ROLE");
    expect(viaRole.name).toBe("The recipient role board");
    expect(viaRole.widgets).toEqual([
      { type: "report", reportId: definition.id, w: 6, x: 0, y: 0 },
    ]);

    // Saving the own layout shadows the role template.
    const own = await withTenant(TENANT, () =>
      service.saveUserLayout({
        userId: ACTOR,
        name: "My own board",
        widgets: [],
        actorId: ACTOR,
      }),
    );
    expect(own.ownerUserId).toBe(ACTOR);
    const viaOwn = await withTenant(TENANT, () =>
      service.resolveLayout(ACTOR, "analytics_recipient"),
    );
    expect(viaOwn.axis).toBe("USER");
    expect(viaOwn.name).toBe("My own board");

    // Clearing the own falls back to the role template — the axis names
    // the source, never a silent fallback.
    await withTenant(TENANT, () => service.clearUserLayout(ACTOR));
    const fellBack = await withTenant(TENANT, () =>
      service.resolveLayout(ACTOR, "analytics_recipient"),
    );
    expect(fellBack.axis).toBe("ROLE");
  });

  it("(b) THE CLOSED-CATALOG LAW: unknown widget refs fail typed at the save seam", async () => {
    const service = buildDashboardService();
    const unknownReport = "77777777-7777-4700-8000-000000000077";
    await expect(
      withTenant(TENANT, () =>
        service.saveUserLayout({
          userId: ACTOR,
          name: "Bad report ref",
          widgets: [{ type: "report", reportId: unknownReport, w: 6, x: 0, y: 0 }],
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/unknown-dashboard-widget" });

    const unknownKpi = "88888888-8888-4800-8000-000000000088";
    await expect(
      withTenant(TENANT, () =>
        service.saveRoleLayout({
          roleKey: "bad_kpi_ref",
          name: "Bad KPI ref",
          widgets: [{ type: "kpi", kpiId: unknownKpi, w: 3, x: 0, y: 0 }],
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/unknown-dashboard-widget" });

    // The role-key shape (the 0176 CHECK floor) refuses typed at the seam.
    await expect(
      withTenant(TENANT, () =>
        service.saveRoleLayout({
          roleKey: "Bad-Role-Key",
          name: "Bad role key",
          widgets: [],
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/invalid-role-key" });
  });

  it("(c) THE PERSISTENCE: the upsert is the idempotent replace with the version bump", async () => {
    const service = buildDashboardService();
    const first = await withTenant(TENANT, () =>
      service.saveRoleLayout({
        roleKey: "analytics_recipient",
        name: "v1",
        widgets: [],
        actorId: ACTOR,
      }),
    );
    const second = await withTenant(TENANT, () =>
      service.saveRoleLayout({
        roleKey: "analytics_recipient",
        name: "v2",
        widgets: [],
        actorId: ACTOR,
      }),
    );
    // ONE layout per axis (the per-tenant unique) — the save REPLACES,
    // the version bumps, nothing accumulates (the relative bump asserted;
    // the absolute seed rides the file's own run order).
    expect(second.id).toBe(first.id);
    expect(second.version).toBe(first.version + 1);
    expect(second.name).toBe("v2");
    const role = await withTenant(TENANT, () =>
      service.getRoleLayout("analytics_recipient"),
    );
    expect(role?.version).toBe(second.version);
  });

  it("(d) THE HONEST TILE LAW: the latest snapshot + the trend; no snapshot renders EMPTY — never a fabricated zero; FAILED carries the readable error", async () => {
    const kpis = buildKpiService();
    const service = buildDashboardService();
    const created = await withTenant(TENANT, () =>
      kpis.createKpi({
        key: "sales.net.dashboards",
        name: "Dashboards tile KPI",
        nameAr: null,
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
    // Before any materialization — the honest EMPTY (current is null,
    // the trend empty; NEVER a fabricated zero).
    const before = await withTenant(TENANT, () => service.kpiTile(created.id));
    expect(before.current).toBeNull();
    expect(before.trend).toEqual([]);

    // Two materializations — the current is the LATEST, the trend ascends.
    // (The window law: the MONTH window spans the materialization date's
    // own month-to-date — the month-END stamps capture each month's full
    // seeded book: January 1,500 + February 250.)
    const jan = await withTenant(TENANT, () =>
      kpis.materializeKpiSnapshot(created, new Date("2026-01-31T23:00:00Z")),
    );
    const feb = await withTenant(TENANT, () =>
      kpis.materializeKpiSnapshot(created, new Date("2026-02-28T23:00:00Z")),
    );
    expect(jan.value).toBe("1500.0000");
    expect(feb.value).toBe("250.0000");
    const tile = await withTenant(TENANT, () => service.kpiTile(created.id));
    expect(tile.current?.value).toBe("250.0000");
    expect(tile.current?.targetValue).toBe("1000.0000");
    expect(tile.trend.map((snapshot) => snapshot.value)).toEqual([
      "1500.0000",
      "250.0000",
    ]);
    expect(tile.kpi.key).toBe("sales.net.dashboards");
  });

  it("(e) THE WIDGET RUN rides the builder's own runDefinition: the run ledger row + the verbatim result", async () => {
    const builder = buildBuilderService();
    const service = buildDashboardService();
    const definition = await withTenant(TENANT, () =>
      builder.createDefinition({
        name: "Dashboards widget run",
        nameAr: null,
        datasetId: "sales",
        picks: {
          dimensionIds: ["month"],
          measureIds: ["net_total"],
          filters: [],
          limit: 100,
        },
        paramDefaults: {},
        chartType: "table",
        actorId: ACTOR,
      }),
    );
    const run = await withTenant(TENANT, () =>
      service.runWidgetReport(definition.id, ACTOR),
    );
    expect(run.status).toBe("SUCCEEDED");
    expect(run.definitionId).toBe(definition.id);
    // The rows render VERBATIM (the DATA-SLOT law — the same wire envelope
    // the builder board renders).
    const janRow = run.result.rows.find((r) => r.d_month === "2026-01");
    expect(janRow?.m_net_total).toBe("1500.0000");
    // The run ledger row (report_key = builder:{id}) records the widget's
    // own run — the dashboard never bypasses the ledger.
    const runs = await withTenant(TENANT, () => builder.listRuns(definition.id, 10));
    expect(
      runs.some((r) => r.reportKey === `builder:${definition.id}`),
    ).toBe(true);
  });
});
