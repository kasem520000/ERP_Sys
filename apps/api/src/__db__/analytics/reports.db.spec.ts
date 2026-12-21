import { beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";

import { ensureTestDb } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { PermissionDeniedError } from "../../modules/reporting/application/scope";
import { registrySnapshot } from "../../modules/reporting/registry/runtime";
import { REPORT_CONTRACTS } from "../../modules/reporting/registry";
import { newRunService } from "../reporting/fixtures";
import type { RunContext } from "../../modules/reporting/application/contract";
import {
  A_ACTOR as ACTOR,
  A_RECIPIENT as RECIPIENT,
  buildKpiService,
  buildScheduleService,
  seedAnalyticsTenant,
  TENANT_A as TENANT,
} from "./fixtures";

/**
 * PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08) · the two analytics
 * report contracts over the real registers (the trade-reports pattern,
 * the api-platform proof-pack precedent): every arm runs the contract
 * through the REAL RunService on the analytics tenant's own worlds and
 * pins THE ENGINE-VERBATIM LAW (zero parallel computation — every
 * rendered figure re-checked against the registers' own rows), the F-7
 * delivery evidence's own face (the artifact axes + the per-recipient
 * dispatch counts the fire path itself wrote), the KPI trend export's
 * honest status ladder (the FAILED row's readable error, never a silent
 * zero), the deny paths (one per contract), the tenant-isolation floor,
 * and the registry's own two rows.
 *
 * The worlds: the W-120 fire path's own schedule + sweep (the SC-
 * register + the run's delivery ledger, built through the REAL services
 * — the F-7 closure's demo-of-record discipline) + the W-119 engine's
 * own KPI materializations (the healthy MONTH series over the seeded
 * book's January 1,500 + February 250 + the honest FAILED row of the
 * broken ar_aging measure).
 */

function runContext(permissions: ReadonlySet<string>): RunContext {
  return {
    tenantId: TENANT,
    userId: ACTOR,
    effectiveBranchIds: null,
    baseCurrency: "SAR",
    permissions,
  };
}

async function runReport(reportKey: string, params: Record<string, unknown>) {
  const outcome = await withTenant(TENANT, () =>
    newRunService().run({
      reportKey,
      params,
      ctx: runContext(new Set(["analytics.schedules", "analytics.kpi_engine"])),
    }),
  );
  expect(outcome.status).toBe("SUCCEEDED");
  return outcome.result!;
}

let definitionId = "";
let scheduleId = "";
let runId = "";

const JAN_END = new Date("2026-01-31T10:00:00Z");
const FEB = new Date("2026-02-15T10:00:00Z");
/** The isolation floor's own tenant — an EMPTY foreign register by
 * construction (never the victim's data). */
const FOREIGN_TENANT = "59595959-5959-5959-5959-595959595959";

beforeAll(async () => {
  ensureTestDb();
  await seedAnalyticsTenant();

  // WORLD 1 — the F-7 fire path's own evidence: a definition + a due
  // schedule fired through the REAL sweep (the run's delivery ledger is
  // the fire path's own record, never a hand-written jsonb).
  const { builder, schedules } = buildScheduleService();
  const definition = await withTenant(TENANT, () =>
    builder.createDefinition({
      name: "W-128 delivery audit source",
      nameAr: "مصدر سجل تسليم W-128",
      datasetId: "sales",
      picks: {
        dimensionIds: ["month"],
        measureIds: ["net_total", "invoice_count"],
        filters: [],
        limit: 100,
      },
      paramDefaults: {},
      chartType: "table",
      actorId: ACTOR,
    }),
  );
  definitionId = definition.id;
  const created = await withTenant(TENANT, () =>
    schedules.createSchedule({
      name: "W-128 audit demo",
      nameAr: "إثبات تدقيق W-128",
      definitionId,
      cronExpr: "* * * * *",
      timezone: "UTC",
      channels: ["EMAIL", "WHATSAPP"],
      emailBodyUrl: true,
      whatsappBodyUrl: true,
      recipients: [RECIPIENT],
      paramSnapshot: {},
      format: "csv",
      locale: "ar",
      active: true,
      actorId: ACTOR,
    }),
  );
  scheduleId = created.id;
  // The cron fired: the due axis reads in the past (the W-120 discipline).
  await withTenant(TENANT, (tx) =>
    tx.execute(
      sql`UPDATE report_schedules SET next_run_at = now() - interval '1 minute' WHERE id = ${scheduleId}`,
    ),
  );
  const outcomes = await withTenant(TENANT, () => schedules.runDueSchedules(TENANT));
  expect(outcomes).toHaveLength(1);
  expect(outcomes[0]!.status).toBe("SUCCEEDED");
  // The fired run's id — read through the acceptance's own linkage (the
  // run row's schedule_id), the W-120 demo-of-record's own lookup.
  {
    const { superuserClient } = await import("../test-db");
    const su = await superuserClient();
    const rows = await su.query<{ id: string }>(
      `SELECT id FROM report_runs WHERE schedule_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [scheduleId],
    );
    await su.end();
    runId = rows.rows[0]!.id;
  }

  // WORLD 2 — the KPI engine's own materializations: the healthy MONTH
  // series over the seeded book (January 1,500 + February 250) + the
  // honest FAILED row of the broken ar_aging measure (the required
  // as_of filter absent from the frozen filters — the W-119 (c) world).
  const kpis = buildKpiService();
  const healthy = await withTenant(TENANT, () =>
    kpis.createKpi({
      key: "sales.net.w128",
      name: "W-128 net sales",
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
  await withTenant(TENANT, () => kpis.materializeKpiSnapshot(healthy, JAN_END));
  await withTenant(TENANT, () => kpis.materializeKpiSnapshot(healthy, FEB));
  const broken = await withTenant(TENANT, () =>
    kpis.createKpi({
      key: "ar.outstanding.w128",
      name: "W-128 broken outstanding AR",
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
  await withTenant(TENANT, () => kpis.materializeKpiSnapshot(broken, FEB));
  // A minimal foreign tenant for the isolation floor (the analytics suite's
  // own shape — the RunService writes its run row under the caller's
  // tenant, so the tenant must exist; the registers stay empty by
  // construction).
  {
    const { superuserClient } = await import("../test-db");
    const su = await superuserClient();
    await su.query(
      `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
       VALUES ($1, 'W-128 Foreign Tenant', 'مستأجر أجنبي W-128', 'SAR', 'SA', 'Asia/Riyadh')
       ON CONFLICT (id) DO NOTHING`,
      [FOREIGN_TENANT],
    );
    await su.end();
  }
}, 180_000);

describe("PHASE-057 W-128 — the two analytics report contracts (registry 146 → 148 — D-15)", () => {
  it("(a) the registry carries the 150 contracts; the two analytics rows validate with their own permission keys", () => {
    expect(REPORT_CONTRACTS).toHaveLength(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-065 (W-282, dated 2026-12-18): re-anchored 160 → 164 — the four growth report contracts (W-274/W-275), the W-189 all-pin-sites law honored at the gates wave // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — the season-over-season analytics over the season_packs history; ALL PIN SITES TOGETHER at the wave, the W-157 law; this reader's copy extended in the SAME increment); // PHASE-061 (W-195 — T-03, dated 2026-12-13): 154 → 155 (+1 pos: pos.loyalty-activity — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class) PHASE-060 (W-179 — T-06, dated 2026-12-12): 152 → 153 (+1 sales rebates: sales.rebate-accruals — this reader's copy extended in the SAME increment, the W-134 mirror class); // // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): 150 → 152 (+2 platform-ops: quota-usage, backup-history) — THIS reader's copy lagged the W-157 extension (the W-134 mirror class), caught by the W-170 full-sweep (chunk-a2), fixed at the claim site with the dated note; // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): 148 → 150 (+2 governance: dsr-register, fraud-case-summary); // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): 146 → 148 (+2 analytics: schedule-deliveries, kpi-snapshot-history) // PHASE-061 (W-197 — T-05, dated 2026-12-13): 155 → 156 (+1 pos retail: pos.gift-card-liability — the gift-card liability roll with the G-78 GL-vs-register tie; ALL PIN SITES TOGETHER at the wave, the W-185 law; this reader's copy extended in the SAME increment);
    const snapshot = registrySnapshot(REPORT_CONTRACTS);
    const deliveries = snapshot.find((row) => row.id === "analytics.schedule-deliveries");
    expect(deliveries).toBeDefined();
    expect(deliveries!.requiredPermission).toBe("analytics.schedules");
    const history = snapshot.find((row) => row.id === "analytics.kpi-snapshot-history");
    expect(history).toBeDefined();
    expect(history!.requiredPermission).toBe("analytics.kpi_engine");
  });

  it("(b) schedule-deliveries renders the fire path's own delivery evidence (the DATA-SLOT law)", async () => {
    const result = await runReport("analytics.schedule-deliveries", {
      dateFrom: "2026-01-01",
      dateTo: "2026-12-31",
      locale: "en",
    });
    const row = result.rows.find((entry) => entry.key === runId);
    expect(row).toBeDefined();
    expect(row!.values.scheduleNo).toMatch(/^SC-\d{4}-\d{6}$/);
    expect(row!.values.reportKey).toBe(`builder:${definitionId}`);
    expect(row!.values.format).toBe("csv");
    expect(row!.values.runStatus).toBe("SUCCEEDED");
    // THE ARTIFACT AXES — the delivery record's own (format · the sha256's
    // leading hex), never a recomputation.
    expect(String(row!.values.artifact)).toContain("csv");
    expect(String(row!.values.artifactBytes)).toMatch(/^\d+$/);
    // THE PER-RECIPIENT COUNTS — folded inside the SQL from the delivery
    // jsonb's own recipients array: the demo fired on BOTH channels for
    // ONE recipient (EMAIL + WHATSAPP queued through the 041 ports).
    expect(row!.values.recipientCount).toBe("2");
    expect(row!.values.queuedCount).toBe("2");
    expect(row!.values.skippedCount).toBe("0");
    expect(row!.values.failedCount).toBe("0");
    // THE COUNTS-TIE ASSERTION — the block-on-fail vocabulary check rides
    // every run (queued + skipped + failed = the recipients total).
    const assertion = result.assertions.find((entry) => entry.id === "delivery-status-vocabulary");
    expect(assertion).toBeDefined();
    expect(assertion!.status).toBe("PASS");
  });

  it("(c) the status filter narrows (the run's own lifecycle ladder)", async () => {
    const result = await runReport("analytics.schedule-deliveries", {
      dateFrom: "2026-01-01",
      dateTo: "2026-12-31",
      status: "FAILED",
      locale: "en",
    });
    // No FAILED scheduled run exists in this tenant's register — the
    // filter narrows to zero rows (never a recomputation).
    expect(result.rows.length).toBe(0);
  });

  it("(d) kpi-snapshot-history renders the materialized snapshots ascending with the frozen targets + the honest FAILED row", async () => {
    const result = await runReport("analytics.kpi-snapshot-history", {
      dateFrom: "2026-01-01",
      dateTo: "2026-12-31",
      locale: "en",
    });
    // The healthy KPI's two MONTH snapshots — the seeded book's own
    // figures (January 1,500 · February 250), the frozen target 1000,
    // read ascending (the tiles' own spark source).
    const healthy = result.rows.filter((row) => row.values.kpiKey === "sales.net.w128");
    expect(healthy).toHaveLength(2);
    expect(healthy[0]!.values.periodStart).toBe("2026-01-01");
    expect(healthy[0]!.values.value).toBe("1500.0000");
    expect(healthy[0]!.values.targetValue).toBe("1000.0000");
    expect(healthy[1]!.values.periodStart).toBe("2026-02-01");
    expect(healthy[1]!.values.value).toBe("250.0000");
    expect(healthy[0]!.values.status).toBe("OK");
    // THE HONEST FAILED ROW — the broken measure's readable error rides
    // its own column, the value stays absent (never a silent zero).
    const failed = result.rows.find((row) => row.values.kpiKey === "ar.outstanding.w128");
    expect(failed).toBeDefined();
    expect(failed!.values.status).toBe("FAILED");
    expect(failed!.values.value).toBe("—");
    expect(String(failed!.values.errorDetail)).toContain("as_of");
    // THE HONEST-STATUS ASSERTION — the block-on-fail vocabulary check
    // rides every run.
    const assertion = result.assertions.find((entry) => entry.id === "snapshot-status-vocabulary");
    expect(assertion).toBeDefined();
    expect(assertion!.status).toBe("PASS");
    // The FAILED filter narrows to the honest failure alone.
    const failedOnly = await runReport("analytics.kpi-snapshot-history", {
      dateFrom: "2026-01-01",
      dateTo: "2026-12-31",
      status: "FAILED",
      locale: "en",
    });
    expect(failedOnly.rows).toHaveLength(1);
    expect(failedOnly.rows[0]!.values.kpiKey).toBe("ar.outstanding.w128");
  });

  it("(e) the §12 module-register convention: sessions without the module keys are denied (one per contract)", async () => {
    const deniedDeliveries = await withTenant(TENANT, () =>
      newRunService()
        .run({
          reportKey: "analytics.schedule-deliveries",
          params: { dateFrom: "2026-01-01", dateTo: "2026-12-31", locale: "en" },
          ctx: runContext(new Set(["analytics.kpi_engine"])),
        })
        .then(() => undefined)
        .catch((error: Error) => error.constructor.name),
    );
    expect(deniedDeliveries).toBe("PermissionDeniedError");

    const deniedHistory = await withTenant(TENANT, () =>
      newRunService()
        .run({
          reportKey: "analytics.kpi-snapshot-history",
          params: { dateFrom: "2026-01-01", dateTo: "2026-12-31", locale: "en" },
          ctx: runContext(new Set(["analytics.schedules"])),
        })
        .then(() => undefined)
        .catch((error: Error) => error.constructor.name),
    );
    expect(deniedHistory).toBe("PermissionDeniedError");
    void PermissionDeniedError;
  });

  it("(f) the tenant-isolation floor: a foreign tenant's register reads empty (the RLS law)", async () => {
    // The reporting suite's own tenant (TENANT_R) carries no analytics
    // registers — its delivery audit + snapshot history read ZERO rows
    // (the RLS floor; the registers of another tenant are invisible by
    // construction, never filtered by parameter).
    const foreign = {
      tenantId: FOREIGN_TENANT,
      userId: ACTOR,
      effectiveBranchIds: null,
      baseCurrency: "SAR",
      permissions: new Set(["analytics.schedules", "analytics.kpi_engine"]),
    };
    const deliveries = await withTenant(foreign.tenantId, () =>
      newRunService().run({
        reportKey: "analytics.schedule-deliveries",
        params: { dateFrom: "2026-01-01", dateTo: "2026-12-31", locale: "en" },
        ctx: foreign,
      }),
    );
    expect(deliveries.status).toBe("SUCCEEDED");
    expect(deliveries.result!.rows.length).toBe(0);

    const history = await withTenant(foreign.tenantId, () =>
      newRunService().run({
        reportKey: "analytics.kpi-snapshot-history",
        params: { dateFrom: "2026-01-01", dateTo: "2026-12-31", locale: "en" },
        ctx: foreign,
      }),
    );
    expect(history.status).toBe("SUCCEEDED");
    expect(history.result!.rows.length).toBe(0);
  });
});
