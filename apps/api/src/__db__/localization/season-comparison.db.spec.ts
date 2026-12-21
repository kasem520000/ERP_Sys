import { beforeAll, describe, expect, it } from "vitest";

import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { BudgetGridService } from "../../modules/budgeting/application/budget-grid-service";
import { BudgetVersionService } from "../../modules/budgeting/application/budget-version-service";
import { ConsumptionService } from "../../modules/budgeting/application/consumption-service";
import { ShiftService } from "../../modules/hr/application/shift-service";
import { deriveSeasonWindow } from "../../modules/localization/domain/season-packs";
import { SeasonPacksService } from "../../modules/localization/application/season-packs-service";
import { newRunService } from "../reporting/fixtures";
import type { RunContext } from "../../modules/reporting/application/contract";
import { REPORT_CONTRACTS } from "../../modules/reporting/registry";
import { validateRegistry } from "../../modules/reporting/registry/runtime";
import { ALL_KNOWN_PERMISSIONS } from "../reporting/fixtures";

/**
 * PHASE-063 (W-237 — T-07) `season-comparison.db.spec` — THE SEASON-OVER-
 * SEASON ACCEPTANCE (the phase doc §6 criterion 6's own letter, proven
 * through the REAL report engine on a real PostgreSQL 16 at the migrated
 * head): "`localization.season-comparison` renders season-over-season for
 * two seeded seasons (DF-02)".
 *
 * - S1 THE REGISTRATION: the contract validates against the boot rule's
 *   known-permission catalog (registry 156 → 157; the §13 window 61 → 62
 *   — the localization data-source module registers per the master
 *   plan §0b's own letter);
 * - S2 THE TWO-SEEDED-SEASONS ACCEPTANCE: two Ramadan packs (1446 +
 *   1447, windows DERIVED from the W-231 Umm al-Qura service — the single
 *   source, never fabricated season data) + one Eid pack seeded through
 *   the REAL SeasonPacksService, then the report run through the REAL
 *   RunService — the same-kind LAG comparison (Ramadan over Ramadan,
 *   never over Eid), the budget/uplift/window deltas at the SQL's own
 *   decimal folds, the kind groups, the run's own row in the register;
 * - S3 THE WINDOW FILTER: a 2026-only range renders only the packs whose
 *   windows overlap it — and the comparison re-derives over the FILTERED
 *   set (the surviving Ramadan carries no previous season: the honest
 *   dash, never the filtered-out 1446 baseline);
 * - S4 THE PERMISSION FLOOR: a session without the family key is refused
 *   (the contract's own requiredPermission — localization.seasons.manage);
 * - S5 THE HONEST EMPTY BOARD + THE ISOLATION FLOOR: a flagged tenant
 *   with NO packs renders the empty board (assertions PASS — nothing
 *   rendered violates the law), and the first tenant's seasons never
 *   surface in the second tenant's run (RLS).
 */

const TENANT_SC = "67676767-6767-6767-6767-676767676767";
const TENANT_SC_B = "67676767-6767-6767-6767-6767676767b7";
const SC_ACTOR = "67676767-0000-4000-8000-0000000000a1";
const SC_ITEM_A = "67676767-5000-4000-8000-000000000011";
const SC_ACCOUNT_X = "67676767-6000-4000-8000-000000000001";
const SC_ACCOUNT_Y = "67676767-6000-4000-8000-000000000002";

const audit = new AuditService(new DrizzleAuditStore());
const seasons = new SeasonPacksService(
  audit,
  new BudgetVersionService(audit),
  new BudgetGridService(audit, new ConsumptionService()),
  new ShiftService(audit),
);
const runs = newRunService();

/** The derived windows — the W-231 service is the SINGLE SOURCE (never typed by hand). */
const RAMADAN_1446 = deriveSeasonWindow({ kind: "ramadan", ah: 1446 });
const RAMADAN_1447 = deriveSeasonWindow({ kind: "ramadan", ah: 1447 });
const EID_1447 = deriveSeasonWindow({ kind: "eid", ah: 1447 });

function scContext(tenantId: string, permissions: ReadonlySet<string>): RunContext {
  return {
    tenantId,
    userId: SC_ACTOR,
    effectiveBranchIds: null,
    baseCurrency: "SAR",
    permissions,
  };
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su as never);
  for (const tenantId of [TENANT_SC, TENANT_SC_B]) {
    await su.query(
      `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
         ($1, 'Tenant SC (season comparison)', 'المستأجر س-س', 'SAR', 'SA', 'Asia/Riyadh')
       ON CONFLICT (id) DO NOTHING`,
      [tenantId],
    );
    // The family flag (W-230's closed catalog — the register's own writer gate).
    await su.query(
      `INSERT INTO entitlements (id, tenant_id, feature_key, source)
       VALUES ($1, $2, 'localization.seasons', 'PLAN')
       ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
      [generateUuidV7(), tenantId],
    );
  }
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'sc-actor@fixture.test', 'SC Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [SC_ACTOR],
  );
  await su.query(
    `INSERT INTO uoms (id, tenant_id, code, name, name_ar, is_system) VALUES
       ($1, $2, 'SC-PCS', 'Pieces', 'حبة', true) ON CONFLICT (id) DO NOTHING`,
    [generateUuidV7(), TENANT_SC],
  );
  await su.query(
    `INSERT INTO item_categories (id, tenant_id, code, name, name_ar) VALUES
       ($1, $2, 'SC-CAT', 'SC Category', 'فئة المقارنة') ON CONFLICT (id) DO NOTHING`,
    [generateUuidV7(), TENANT_SC],
  );
  await su.query(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, category_id)
     SELECT $1, $2, 'SC-DATES-01', 'Premium dates (seasonal)', 'تمر فاخر (موسمي)', 'STOCK',
       (SELECT id FROM uoms WHERE tenant_id = $2 LIMIT 1),
       (SELECT id FROM item_categories WHERE tenant_id = $2 LIMIT 1)
     ON CONFLICT (id) DO NOTHING`,
    [SC_ITEM_A, TENANT_SC],
  );
  await su.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable) VALUES
       ($1, $2, '5410', 'Seasonal marketing', 'تسويق موسمي', 'EXPENSE', true),
       ($3, $2, '5420', 'Seasonal staffing', 'توظيف موسمي', 'EXPENSE', true)
     ON CONFLICT (id) DO NOTHING`,
    [SC_ACCOUNT_X, TENANT_SC, SC_ACCOUNT_Y],
  );
  await su.end();

  // THE TWO SEEDED SEASONS + the kind-partition proof pack — through the
  // REAL service, windows DERIVED from the Umm al-Qura single source.
  await withTenant(TENANT_SC, async () => {
    const pack1446 = await seasons.create(
      {
        name: "Ramadan 1446",
        nameAr: "رمضان ١٤٤٦",
        kind: "ramadan",
        windowStart: RAMADAN_1446.startIso,
        windowEnd: RAMADAN_1446.endIso,
        budgetTemplate: {
          lines: [
            { accountId: SC_ACCOUNT_X, amount: "20000.0000" },
            { accountId: SC_ACCOUNT_Y, amount: "5000.0000" },
          ],
        },
        note: "The comparison baseline season (window derived from Umm al-Qura)",
        noteAr: null,
      },
      SC_ACTOR,
    );
    await seasons.upsertProfile(
      pack1446.id,
      { itemId: SC_ITEM_A, upliftPct: "25", demandFactor: null, note: null, noteAr: null },
      SC_ACTOR,
    );
    await seasons.activate(pack1446.id, SC_ACTOR);

    const pack1447 = await seasons.create(
      {
        name: "Ramadan 1447",
        nameAr: "رمضان ١٤٤٧",
        kind: "ramadan",
        windowStart: RAMADAN_1447.startIso,
        windowEnd: RAMADAN_1447.endIso,
        budgetTemplate: {
          lines: [
            { accountId: SC_ACCOUNT_X, amount: "30000.0000" },
            { accountId: SC_ACCOUNT_Y, amount: "10000.0000" },
          ],
        },
        note: "The comparison's current season (window derived from Umm al-Qura)",
        noteAr: null,
      },
      SC_ACTOR,
    );
    await seasons.upsertProfile(
      pack1447.id,
      { itemId: SC_ITEM_A, upliftPct: "40", demandFactor: null, note: null, noteAr: null },
      SC_ACTOR,
    );
    await seasons.activate(pack1447.id, SC_ACTOR);

    // The kind-partition proof: an Eid pack whose window sits BESIDE the
    // Ramadan windows — its comparison row must reference NEITHER Ramadan
    // pack (Ramadan over Ramadan, never Ramadan over Eid).
    const packEid = await seasons.create(
      {
        name: "Eid al-Fitr 1447",
        nameAr: "عيد الفطر ١٤٤٧",
        kind: "eid",
        windowStart: EID_1447.startIso,
        windowEnd: EID_1447.endIso,
        budgetTemplate: { lines: [] },
        note: null,
        noteAr: null,
      },
      SC_ACTOR,
    );
    await seasons.activate(packEid.id, SC_ACTOR);
  });
});

describe("PHASE-063 W-237 — the season-comparison report registration + acceptance", () => {
  it("S1 — the registry 156 → 157: the contract validates against the boot rule's known-permission catalog (localization.seasons.manage present, the window 61 → 62)", () => {
    const result = validateRegistry([...REPORT_CONTRACTS], {
      knownPermissions: ALL_KNOWN_PERMISSIONS,
    });
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.count).toBe(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment); // PHASE-065 (W-282, dated 2026-12-18): re-anchored 160 → 164 — the four growth report contracts (W-274/W-275), the W-189 all-pin-sites law honored at the gates wave // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — ALL PIN SITES TOGETHER at the wave; the localization data-source module registers, the §13 window 61 → 62 declared in the same increment per the master plan §0b's own letter);
    const contract = REPORT_CONTRACTS.find((row) => row.id === "localization.season-comparison");
    expect(contract).toBeDefined();
    expect(contract!.requiredPermission).toBe("localization.seasons.manage");
    expect(contract!.dataSources[0]!.module).toBe("localization");
  });

  it("S2 — THE TWO-SEEDED-SEASONS ACCEPTANCE: the report renders season-over-season for the two seeded Ramadans through the REAL RunService (the same-kind LAG fold, the SQL's own decimals)", async () => {
    const outcome = await withTenant(TENANT_SC, () =>
      runs.run({
        reportKey: "localization.season-comparison",
        params: { dateFrom: "2025-01-01", dateTo: "2026-12-31", locale: "en" },
        ctx: scContext(TENANT_SC, new Set(["localization.seasons.manage"])),
      }),
    );
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      groups: { key: string; label: { en: string } }[];
      rows: {
        key: string;
        groupKey: string;
        values: Record<string, string | number | null>;
        drillLinks?: { route: string }[];
      }[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string }[];
    };
    // Three packs, grouped by the register's own kind axis.
    expect(result.rows).toHaveLength(3);
    expect(result.groups.map((group) => group.key)).toEqual(["eid", "ramadan"]);
    // THE BASELINE SEASON: Ramadan 1446 — the FIRST of its kind carries the
    // honest dash on every comparison column (no fabricated baseline).
    const baseline = result.rows.find((row) => row.values.name === "Ramadan 1446")!;
    expect(baseline.groupKey).toBe("ramadan");
    expect(baseline.values.prevName).toBe("—");
    expect(baseline.values.budgetDelta).toBe("—");
    expect(baseline.values.daysDelta).toBe("—");
    expect(baseline.values.budgetTotal).toBe("25000.0000");
    expect(baseline.values.avgUpliftPct).toBe("25.00");
    expect(baseline.values.windowDays).toBe(30);
    // THE CURRENT SEASON: Ramadan 1447 compared with 1446 — the same-kind
    // LAG fold (every delta the SQL's own numeric text).
    const current = result.rows.find((row) => row.values.name === "Ramadan 1447")!;
    expect(current.values.prevName).toBe("Ramadan 1446");
    expect(current.values.budgetTotal).toBe("40000.0000");
    expect(current.values.budgetDelta).toBe("15000.0000");
    expect(current.values.avgUpliftPct).toBe("40.00");
    expect(current.values.upliftDelta).toBe("15.00");
    expect(current.values.daysDelta).toBe(0);
    // The year-over-year gap: 2026-02-18 − 2025-03-30 = 325 days (the SQL's
    // own date arithmetic — asserted against the same day-math here).
    const gapDays =
      (Date.parse(`${RAMADAN_1447.startIso}T00:00:00Z`) -
        Date.parse(`${RAMADAN_1446.endIso}T00:00:00Z`)) /
      86_400_000;
    expect(current.values.gapDays).toBe(gapDays);
    // THE KIND PARTITION: the Eid pack references NEITHER Ramadan pack —
    // its comparison column is the honest first-of-kind dash.
    const eid = result.rows.find((row) => row.groupKey === "eid")!;
    expect(eid.values.prevName).toBe("—");
    expect(eid.values.budgetTotal).toBe("0.0000");
    expect(eid.values.avgUpliftPct).toBe("—");
    // The drill to the W-236 pack card rides the family key.
    expect(current.drillLinks?.[0]?.route).toBe(`/en/accounting/season-packs/${current.key}`);
    // The window-law assertion PASSes over the rendered set + the totals
    // (3 seasons, Σ budget 65000.0000, 2 profiles).
    expect(result.assertions.every((a) => a.status === "PASS")).toBe(true);
    expect(result.totals.find((t) => t.id === "packs-rendered")!.amount).toBe("3");
    expect(result.totals.find((t) => t.id === "budget-total")!.amount).toBe("65000.0000");
    expect(result.totals.find((t) => t.id === "profiles-total")!.amount).toBe("2");
  });

  it("S3 — the window filter: a 2026-only range renders only the overlapping packs, and the comparison re-derives over the FILTERED set (the honest dash, never the filtered-out baseline)", async () => {
    const outcome = await withTenant(TENANT_SC, () =>
      runs.run({
        reportKey: "localization.season-comparison",
        params: { dateFrom: "2026-01-01", dateTo: "2026-12-31", locale: "en" },
        ctx: scContext(TENANT_SC, new Set(["localization.seasons.manage"])),
      }),
    );
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      rows: { values: Record<string, string | number | null> }[];
      assertions: { id: string; status: string }[];
    };
    // The Ramadan 1446 window (2025) is outside the range — only the 1447
    // Ramadan + the Eid pack survive.
    expect(result.rows).toHaveLength(2);
    const current = result.rows.find((row) => row.values.name === "Ramadan 1447")!;
    // The comparison is derived over the FILTERED set: no 1446 in range →
    // the honest dash, never the filtered-out baseline's figures.
    expect(current.values.prevName).toBe("—");
    expect(current.values.budgetDelta).toBe("—");
    expect(result.assertions.every((a) => a.status === "PASS")).toBe(true);
  });

  it("S4 — the permission floor: a session without the family key is refused at the run seam (the contract's own requiredPermission)", async () => {
    await expect(
      withTenant(TENANT_SC, () =>
        runs.run({
          reportKey: "localization.season-comparison",
          params: { dateFrom: "2025-01-01", dateTo: "2026-12-31", locale: "en" },
          ctx: scContext(TENANT_SC, new Set(["reporting.reports.run"])),
        }),
      ),
    ).rejects.toThrow(/localization.seasons.manage/);
  });

  it("S5 — the honest empty board + the isolation floor: a flagged tenant with NO packs renders the empty board, and the first tenant's seasons never surface (RLS)", async () => {
    const outcome = await withTenant(TENANT_SC_B, () =>
      runs.run({
        reportKey: "localization.season-comparison",
        params: { dateFrom: "2025-01-01", dateTo: "2026-12-31", locale: "ar" },
        ctx: scContext(TENANT_SC_B, new Set(["localization.seasons.manage"])),
      }),
    );
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      rows: unknown[];
      groups: unknown[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string }[];
    };
    expect(result.rows).toHaveLength(0);
    expect(result.groups).toHaveLength(0);
    expect(result.totals.find((t) => t.id === "packs-rendered")!.amount).toBe("0");
    expect(result.totals.find((t) => t.id === "budget-total")!.amount).toBe("0.0000");
    // Nothing rendered violates the window law — the empty board is the
    // evidence (the quota-band precedent's absent arm).
    expect(result.assertions.every((a) => a.status === "PASS")).toBe(true);

    // The run rows land in each tenant's OWN register (RLS) — the S2 runs
    // for the first tenant, this arm's run for the second, never crossed.
    const su = await superuserClient();
    const first = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM report_runs
         WHERE tenant_id = $1 AND report_key = 'localization.season-comparison'`,
      [TENANT_SC],
    );
    const second = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM report_runs
         WHERE tenant_id = $1 AND report_key = 'localization.season-comparison'`,
      [TENANT_SC_B],
    );
    await su.end();
    expect(first.rows[0]!.n).toBe(2);
    expect(second.rows[0]!.n).toBe(1);
  });
});
