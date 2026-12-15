import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { BudgetGridService } from "../../modules/budgeting/application/budget-grid-service";
import { BudgetVersionService } from "../../modules/budgeting/application/budget-version-service";
import { ConsumptionService } from "../../modules/budgeting/application/consumption-service";
import { ShiftService } from "../../modules/hr/application/shift-service";
import { ShiftNotFoundError } from "../../modules/hr/domain/hr-errors";
import { MrpEngineService } from "../../modules/manufacturing/application/mrp-engine-service";
import { deriveSeasonWindow } from "../../modules/localization/domain/season-packs";
import {
  SeasonBudgetWindowError,
  SeasonPackInvalidError,
  SeasonPackStateError,
  SeasonShiftPatternError,
} from "../../modules/localization/domain/localization-errors";
import { SeasonPacksService } from "../../modules/localization/application/season-packs-service";

/**
 * PHASE-063 (W-236 — T-06) `season-packs.db.spec` — THE SEEDED RAMADAN
 * ACCEPTANCE (the phase doc §6 criterion 6's own letter, proven through
 * the REAL engines on a real PostgreSQL 16 at the migrated head):
 *
 * - L1 THE REGISTER: the pack CRUD + the frozen lifecycle + the demand
 *   profiles through the REAL SeasonPacksService — with the pack's own
 *   window DERIVED from the W-231 Umm al-Qura service (the single
 *   source: hijriMonthBounds — Ramadan 1447 AH = 2026-02-18…
 *   2026-03-19; never fabricated season data, disclosed at the
 *   derivation's own payload);
 * - L2 THE 043 FEED — the acceptance's own arm: "a Ramadan profile
 *   lifts a seeded item's reorder suggestion through the 043 engine" —
 *   the REAL MrpEngineService run twice over a seeded MPS demand
 *   (no profile → 100; a 40% Ramadan uplift → 140, with the LIFTED
 *   MPS demand term snapshotted in the run's own evidence — the lift
 *   multiplies the direct terms IN PLACE, kind + lineage preserved:
 *   the committed 0076 demand_kind catalog admits no parallel kind,
 *   never a second demand row), the control item UNTOUCHED, and the
 *   three fail-closed gates (a DRAFT pack · a window that does not
 *   cover the run's as-of date · an unflagged tenant) each proven
 *   INERT;
 * - L3 THE 045 FEED: the pack's weekly shift pattern applied through
 *   the REAL ShiftService.applyRotation (the 045 roster engine's own
 *   validations, its MANUAL-cell preservation, and its typed
 *   refusals) over the pack window;
 * - L4 THE BUDGET MATERIALIZATION: the pack's budget_template becomes
 *   a REAL DRAFT budget + grid through the EXISTING budgeting
 *   services (the ACCOUNTS-scope spread over the periods overlapping
 *   the window — the template's amount TO THE CENT), with the
 *   out-of-year typed refusal;
 * - L5 THE OA-06 043-REORDER-JOIN EXPLAIN EVIDENCE (the master plan
 *   §4's own mapping — "the 043-reorder-join EXPLAIN evidence at
 *   W-236"): the demand hook's own join (profiles → active packs
 *   whose window covers the run's as-of date) rides its dedicated
 *   index on the realistic corpus.
 */

const TENANT_SP = "65656565-6565-6565-6565-656565656565";
const SP_ACTOR = "65656565-0000-4000-8000-0000000000a1";
const SP_WAREHOUSE = "65656565-1000-4000-8000-000000000001";
const SP_BRANCH = "65656565-2000-4000-8000-0000000000b1";
const SP_UOM = "65656565-3000-4000-8000-000000000001";
const SP_CATEGORY = "65656565-4000-4000-8000-0000000000c1";
const SP_ITEM_A = "65656565-5000-4000-8000-000000000011";
const SP_ITEM_B = "65656565-5000-4000-8000-000000000012";
const SP_ACCOUNT_X = "65656565-6000-4000-8000-000000000001";
const SP_ACCOUNT_Y = "65656565-6000-4000-8000-000000000002";
const SP_FY2026 = "65656565-7000-4000-8000-0000000000f1";
const SP_FY2027 = "65656565-7000-4000-8000-0000000000f2";
const SP_EMP_1 = "65656565-8000-4000-8000-0000000000e1";
const SP_SHIFT_EARLY = "65656565-9000-4000-8000-000000000001";

/** The run's as-of date — INSIDE the derived Ramadan 1447 window. */
const AS_OF = "2026-03-01";

const audit = new AuditService(new DrizzleAuditStore());
const mrpEngine = new MrpEngineService(audit);
const budgetVersions = new BudgetVersionService(audit);
const budgetGrid = new BudgetGridService(audit, new ConsumptionService());
const shifts = new ShiftService(audit);
const seasons = new SeasonPacksService(audit, budgetVersions, budgetGrid, shifts);

/** The pack ids materialized by the L1 tests (the later arms ride them). */
let packRamadanId = "";
let packOffWindowId = "";
let packDraftId = "";

async function seedPeriods(
  su: Client,
  fiscalYearId: string,
  year: number,
): Promise<void> {
  for (let month = 1; month <= 12; month += 1) {
    const start = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    await su.query(
      `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
       VALUES ($1, $2, $3, $4, 'REGULAR', $5, $6, 'OPEN')`,
      [generateUuidV7(), TENANT_SP, fiscalYearId, `${year}-${String(month).padStart(2, "0")}`, start, end],
    );
  }
}

async function runMrpFor(itemId: string): Promise<{ runId: string; suggestions: { itemId: string; qty: string; suggestionType: string; dueDate: string; status: string }[] }> {
  const result = await mrpEngine.run({
    warehouseId: SP_WAREHOUSE,
    bucketSize: "DAY",
    horizonBuckets: 30,
    runMode: "NET_CHANGE",
    scopeItemIds: [itemId],
    asOfDate: AS_OF,
    actorId: SP_ACTOR,
  });
  return {
    runId: result.run.id,
    suggestions: result.suggestions.map((row) => ({
      itemId: row.itemId,
      qty: row.qty,
      suggestionType: row.suggestionType,
      dueDate: row.dueDate,
      status: row.status,
    })),
  };
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su as never);
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant SP (season packs)', 'المستأجر م-م', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_SP],
  );
  // The family flag (W-230's closed catalog — CONSUMED at the hook).
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES ($1, $2, 'localization.seasons', 'PLAN')
     ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
    [generateUuidV7(), TENANT_SP],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'sp-actor@fixture.test', 'SP Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [SP_ACTOR],
  );
  await su.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar) VALUES
       ($1, $2, 'SP-MAIN', 'SP Main branch', 'الفرع الرئيسي') ON CONFLICT (id) DO NOTHING`,
    [SP_BRANCH, TENANT_SP],
  );
  await su.query(
    `INSERT INTO warehouses (id, tenant_id, branch_id, code, name, name_ar) VALUES
       ($1, $2, $3, 'SP-WH', 'SP Warehouse', 'مخزن المواسم') ON CONFLICT (id) DO NOTHING`,
    [SP_WAREHOUSE, TENANT_SP, SP_BRANCH],
  );
  await su.query(
    `INSERT INTO uoms (id, tenant_id, code, name, name_ar, is_system) VALUES
       ($1, $2, 'SP-PCS', 'Pieces', 'حبة', true) ON CONFLICT (id) DO NOTHING`,
    [SP_UOM, TENANT_SP],
  );
  await su.query(
    `INSERT INTO item_categories (id, tenant_id, code, name, name_ar) VALUES
       ($1, $2, 'SP-CAT', 'SP Category', 'فئة المواسم') ON CONFLICT (id) DO NOTHING`,
    [SP_CATEGORY, TENANT_SP],
  );
  await su.query(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, category_id)
     VALUES ($1, $2, 'SP-DATES-01', 'Premium dates (seasonal)', 'تمر فاخر (موسمي)', 'STOCK', $3, $4),
            ($5, $2, 'SP-WATER-01', 'Bottled water (control)', 'مياه معبأة (المرجع)', 'STOCK', $3, $4)
     ON CONFLICT (id) DO NOTHING`,
    [SP_ITEM_A, TENANT_SP, SP_UOM, SP_CATEGORY, SP_ITEM_B],
  );
  // The seeded MPS demand — 100 units of each item at 2026-03-05 (inside
  // the Ramadan window, inside the 30-day horizon from 2026-03-01).
  await withTenant(TENANT_SP, async () => {
    for (const itemId of [SP_ITEM_A, SP_ITEM_B]) {
      const { upsertMpsEntry } = await import(
        "../../modules/manufacturing/infrastructure/planning.store"
      );
      await upsertMpsEntry({
        warehouseId: SP_WAREHOUSE,
        itemId,
        bucketStart: "2026-03-05",
        qty: "100",
        uomId: SP_UOM,
        status: "PLANNED",
        lastEditReason: "Season packs acceptance fixture (W-236)",
        note: "The seeded Ramadan acceptance's demand",
        noteAr: null,
        actorId: SP_ACTOR,
      });
    }
  });
  // The budget-template accounts (postable, per the grid's own floor).
  await su.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable) VALUES
       ($1, $2, '5310', 'Seasonal marketing', 'تسويق موسمي', 'EXPENSE', true),
       ($3, $2, '5320', 'Seasonal staffing', 'توظيف موسمي', 'EXPENSE', true)
     ON CONFLICT (id) DO NOTHING`,
    [SP_ACCOUNT_X, TENANT_SP, SP_ACCOUNT_Y],
  );
  // The fiscal years + REGULAR periods (the materialization targets).
  await su.query(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date) VALUES
       ($1, $2, 'SP-FY2026', '2026-01-01', '2026-12-31'),
       ($3, $2, 'SP-FY2027', '2027-01-01', '2027-12-31')
     ON CONFLICT (id) DO NOTHING`,
    [SP_FY2026, TENANT_SP, SP_FY2027],
  );
  await seedPeriods(su, SP_FY2026, 2026);
  await seedPeriods(su, SP_FY2027, 2027);
  // The roster axis: one employee + one active shift template.
  await su.query(
    `INSERT INTO employees (id, tenant_id, code, name, name_ar, hire_date, contract_type, basic_salary)
     VALUES ($1, $2, 'SP-EMP-01', 'Seasonal barista', 'باريستا موسمي', '2025-01-01', 'FULL_TIME', 5000)
     ON CONFLICT (id) DO NOTHING`,
    [SP_EMP_1, TENANT_SP],
  );
  await su.query(
    `INSERT INTO shifts (id, tenant_id, code, name, name_ar, start_time, end_time, is_night, active)
     VALUES ($1, $2, 'SP-EARLY', 'Iftar early shift', 'وردية الإفطار المبكرة', '14:00', '23:00', false, true)
     ON CONFLICT (id) DO NOTHING`,
    [SP_SHIFT_EARLY, TENANT_SP],
  );
  await su.end();
});

describe("PHASE-063 W-236 L1 — the register through the REAL service (the Umm al-Qura-derived window)", () => {
  it("create + activate: the Ramadan 1447 pack with the DERIVED window (hijriMonthBounds — the single source)", async () => {
    await withTenant(TENANT_SP, async () => {
      // THE DERIVATION, disclosed: the window is not typed by hand —
      // the W-231 service computes it (Ramadan = the whole month 9).
      const derived = deriveSeasonWindow({ kind: "ramadan", ah: 1447 });
      expect(derived.startIso).toBe("2026-02-18");
      expect(derived.endIso).toBe("2026-03-19");
      const pack = await seasons.create(
        {
          name: "Ramadan 1447",
          nameAr: "رمضان ١٤٤٧",
          kind: "ramadan",
          windowStart: derived.startIso,
          windowEnd: derived.endIso,
          budgetTemplate: {
            lines: [
              { accountId: SP_ACCOUNT_X, amount: "30000.0000" },
              { accountId: SP_ACCOUNT_Y, amount: "10000.0000" },
            ],
          },
          note: "The seeded Ramadan acceptance pack (window derived from Umm al-Qura)",
          noteAr: null,
        },
        SP_ACTOR,
      );
      expect(pack.status).toBe("draft");
      packRamadanId = pack.id;
      const activated = await seasons.activate(pack.id, SP_ACTOR);
      expect(activated.status).toBe("active");
      // The derivation read (the picker's own surface).
      const suggestion = await seasons.windowSuggestion("ramadan", 1447);
      expect(suggestion.startIso).toBe("2026-02-18");
      expect(suggestion.requiresVerification).toBe(true);
    });
  });

  it("the frozen lifecycle: an active pack's window edits refuse; archived never re-activates", async () => {
    await withTenant(TENANT_SP, async () => {
      await expect(
        seasons.update(packRamadanId, { note: "late edit" }, SP_ACTOR),
      ).rejects.toThrow(SeasonPackStateError);
      // The legal archive then the frozen floor.
      await seasons.archive(packRamadanId, SP_ACTOR);
      await expect(seasons.activate(packRamadanId, SP_ACTOR)).rejects.toThrow(SeasonPackStateError);
      // Re-activate through a fresh pack for the L2/L3 arms.
      const derived = deriveSeasonWindow({ kind: "ramadan", ah: 1447 });
      const pack = await seasons.create(
        {
          name: "Ramadan 1447 (live)",
          nameAr: "رمضان ١٤٤٧ (الفعلي)",
          kind: "ramadan",
          windowStart: derived.startIso,
          windowEnd: derived.endIso,
          budgetTemplate: {
            lines: [
              { accountId: SP_ACCOUNT_X, amount: "30000.0000" },
              { accountId: SP_ACCOUNT_Y, amount: "10000.0000" },
            ],
          },
          note: null,
          noteAr: null,
        },
        SP_ACTOR,
      );
      packRamadanId = pack.id;
      await seasons.activate(packRamadanId, SP_ACTOR);
    });
  });

  it("the demand profiles: the upsert on (pack, item) + the typed refusals", async () => {
    await withTenant(TENANT_SP, async () => {
      const profile = await seasons.upsertProfile(
        packRamadanId,
        { itemId: SP_ITEM_A, upliftPct: "40", demandFactor: null, note: "Ramadan dates uplift", noteAr: null },
        SP_ACTOR,
      );
      expect(profile.upliftPct).toBe("40.0000");
      // The upsert is idempotent on the natural key.
      const again = await seasons.upsertProfile(
        packRamadanId,
        { itemId: SP_ITEM_A, upliftPct: "50", demandFactor: null, note: null, noteAr: null },
        SP_ACTOR,
      );
      expect(again.upliftPct).toBe("50.0000");
      // The validation floor: an unknown item + a negative uplift.
      await expect(
        seasons.upsertProfile(packRamadanId, { itemId: generateUuidV7(), upliftPct: "10" }, SP_ACTOR),
      ).rejects.toThrow(SeasonPackInvalidError);
      await expect(
        seasons.upsertProfile(packRamadanId, { itemId: SP_ITEM_A, upliftPct: "-5" }, SP_ACTOR),
      ).rejects.toThrow(SeasonPackInvalidError);
      // Back to the acceptance's own 40%.
      await seasons.upsertProfile(
        packRamadanId,
        { itemId: SP_ITEM_A, upliftPct: "40", demandFactor: null, note: null, noteAr: null },
        SP_ACTOR,
      );
      const listed = await seasons.listProfiles(packRamadanId);
      expect(listed).toHaveLength(1);
      expect(listed[0]!.itemSku).toBe("SP-DATES-01");
    });
  });
});

describe("PHASE-063 W-236 L2 — THE SEEDED RAMADAN ACCEPTANCE (a profile lifts a seeded item's reorder suggestion through the REAL 043 engine)", () => {
  it("the control run: the unprofiled item's suggestion is exactly the seeded MPS demand (100)", async () => {
    await withTenant(TENANT_SP, async () => {
      const run = await runMrpFor(SP_ITEM_B);
      expect(run.suggestions).toHaveLength(1);
      expect(run.suggestions[0]!.suggestionType).toBe("PURCHASE_ORDER");
      expect(Number(run.suggestions[0]!.qty)).toBe(100);
      expect(run.suggestions[0]!.dueDate).toBe("2026-03-05");
    });
  });

  it("THE LIFT: a 40% Ramadan profile lifts the seeded item's reorder suggestion to exactly 140 (the lifted MPS demand term snapshotted as the run's own evidence)", async () => {
    let runId = "";
    let suggestions: { itemId: string; qty: string; suggestionType: string; dueDate: string; status: string }[] = [];
    await withTenant(TENANT_SP, async () => {
      const run = await runMrpFor(SP_ITEM_A);
      runId = run.runId;
      suggestions = run.suggestions;
    });
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]!.suggestionType).toBe("PURCHASE_ORDER");
    expect(Number(suggestions[0]!.qty)).toBe(140);
    // The explanation-first law (the in-place lift — the committed 0076
    // demand_kind catalog admits no parallel kind, so the lift is a
    // multiplier on the direct terms, never a second demand row): the
    // run's own snapshot carries the LIFTED MPS line itself — kind MPS,
    // qty 140, the mps_entry lineage preserved — the lift the kernel
    // netted, visible in the drill-down data. (The su read runs after
    // withTenant closed — the ambient UoW committed; the house pattern.)
    const su = await superuserClient();
    const lifted = await su.query<{ qty: string; demand_kind: string }>(
      `SELECT qty::text, demand_kind FROM mrp_demand_lines
          WHERE run_id = $1 AND item_id = $2`,
      [runId, SP_ITEM_A],
    );
    await su.end();
    expect(lifted.rows).toHaveLength(1);
    expect(lifted.rows[0]!.demand_kind).toBe("MPS");
    expect(Number(lifted.rows[0]!.qty)).toBe(140);
  });

  it("THE WINDOW GATE + THE LIFECYCLE GATE: a profile under a pack whose window does NOT cover the as-of date (or under a DRAFT pack) never lifts", async () => {
    let runId = "";
    let suggestions: { qty: string }[] = [];
    await withTenant(TENANT_SP, async () => {
      // An active pack whose window sits in 2027 (never covers 2026-03-01).
      const offWindow = await seasons.create(
        {
          name: "Custom season 2027",
          nameAr: null,
          kind: "custom",
          windowStart: "2027-06-01",
          windowEnd: "2027-06-30",
          note: null,
          noteAr: null,
        },
        SP_ACTOR,
      );
      packOffWindowId = offWindow.id;
      await seasons.activate(packOffWindowId, SP_ACTOR);
      await seasons.upsertProfile(
        packOffWindowId,
        { itemId: SP_ITEM_B, upliftPct: "50", demandFactor: null, note: null, noteAr: null },
        SP_ACTOR,
      );
      // A DRAFT pack whose window DOES cover the as-of date.
      const draft = await seasons.create(
        {
          name: "Draft Ramadan (not yet live)",
          nameAr: null,
          kind: "custom",
          windowStart: "2026-02-01",
          windowEnd: "2026-04-01",
          note: null,
          noteAr: null,
        },
        SP_ACTOR,
      );
      packDraftId = draft.id;
      await seasons.upsertProfile(
        packDraftId,
        { itemId: SP_ITEM_B, upliftPct: "25", demandFactor: null, note: null, noteAr: null },
        SP_ACTOR,
      );
      const run = await runMrpFor(SP_ITEM_B);
      runId = run.runId;
      suggestions = run.suggestions;
    });
    expect(suggestions).toHaveLength(1);
    expect(Number(suggestions[0]!.qty)).toBe(100);
    // The inert proof in the run's own evidence (the su read runs after
    // withTenant closed — the ambient UoW committed; the house pattern):
    // the item's MPS demand line stays EXACTLY the seeded 100 — no lift
    // under an out-of-window ACTIVE pack, no lift under a DRAFT pack.
    const su = await superuserClient();
    const direct = await su.query<{ qty: string; demand_kind: string }>(
      `SELECT qty::text, demand_kind FROM mrp_demand_lines
          WHERE run_id = $1 AND item_id = $2`,
      [runId, SP_ITEM_B],
    );
    await su.end();
    expect(direct.rows).toHaveLength(1);
    expect(direct.rows[0]!.demand_kind).toBe("MPS");
    expect(Number(direct.rows[0]!.qty)).toBe(100);
  });

  it("THE FLAG GATE: an unflagged tenant plans with NO seasonal lift (the fail-closed inert floor)", async () => {
    await withTenant(TENANT_SP, async () => {
      const su = await superuserClient();
      await su.query(
        `DELETE FROM entitlements WHERE tenant_id = $1 AND feature_key = 'localization.seasons'`,
        [TENANT_SP],
      );
      await su.end();
      const run = await runMrpFor(SP_ITEM_A);
      expect(Number(run.suggestions[0]!.qty)).toBe(100);
      // Restore the flag for the later arms.
      const su2 = await superuserClient();
      await su2.query(
        `INSERT INTO entitlements (id, tenant_id, feature_key, source)
         VALUES ($1, $2, 'localization.seasons', 'PLAN')
         ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
        [generateUuidV7(), TENANT_SP],
      );
      await su2.end();
      const restored = await runMrpFor(SP_ITEM_A);
      expect(Number(restored.suggestions[0]!.qty)).toBe(140);
    });
  });

  it("the profile remove stops the feed (the register's own delete arm)", async () => {
    await withTenant(TENANT_SP, async () => {
      await seasons.removeProfile(packRamadanId, SP_ITEM_A, SP_ACTOR);
      const run = await runMrpFor(SP_ITEM_A);
      expect(Number(run.suggestions[0]!.qty)).toBe(100);
      // Restore the 40% profile for the L5 corpus arms below.
      await seasons.upsertProfile(
        packRamadanId,
        { itemId: SP_ITEM_A, upliftPct: "40", demandFactor: null, note: null, noteAr: null },
        SP_ACTOR,
      );
    });
  });
});

describe("PHASE-063 W-236 L3 — the seasonal shift pattern through the REAL 045 roster engine", () => {
  it("the apply writes the window's cells through the engine — MANUAL preserved, the weekday mapping exact", async () => {
    let result: { cellsWritten: number; manualPreserved: number; days: number } | undefined;
    await withTenant(TENANT_SP, async () => {
      // Ramadan's window 2026-02-18…2026-03-19 = 30 days. The pattern:
      // the early shift Mon–Fri, a rostered day off Sat/Sun.
      await seasons.update(
        packRamadanId,
        { shiftPattern: [SP_SHIFT_EARLY, SP_SHIFT_EARLY, SP_SHIFT_EARLY, SP_SHIFT_EARLY, SP_SHIFT_EARLY, null, null] },
        SP_ACTOR,
      );
      // A MANUAL cell inside the window — the human's edit beats the pattern
      // (the su write commits immediately — visible to the ambient UoW).
      const su = await superuserClient();
      await su.query(
        `INSERT INTO shift_rotations (id, tenant_id, employee_id, work_date, shift_id, source, created_by)
         VALUES ($1, $2, $3, '2026-03-02', NULL, 'MANUAL', $4)`,
        [generateUuidV7(), TENANT_SP, SP_EMP_1, SP_ACTOR],
      );
      await su.end();
      result = await seasons.applyShiftPattern(packRamadanId, {
        employeeIds: [SP_EMP_1],
        actorId: SP_ACTOR,
      });
    });
    expect(result!.days).toBe(30);
    expect(result!.cellsWritten).toBe(29);
    expect(result!.manualPreserved).toBe(1);
    // The cells themselves: the 2026-03-05 (Thursday) cell carries the
    // early shift; the 2026-03-07 (Saturday) cell is the rostered day
    // off; the MANUAL cell is untouched. (The su read runs after
    // withTenant closed — the ambient UoW committed; the house pattern.)
    const su2 = await superuserClient();
    const cells = await su2.query<{ work_date: string; shift_id: string | null; source: string }>(
      `SELECT work_date::text, shift_id::text, source FROM shift_rotations
          WHERE tenant_id = $1 AND employee_id = $2
            AND work_date BETWEEN '2026-03-02' AND '2026-03-08'
          ORDER BY work_date`,
      [TENANT_SP, SP_EMP_1],
    );
    await su2.end();
    const byDate = new Map(cells.rows.map((row) => [row.work_date, row]));
    expect(byDate.get("2026-03-05")).toMatchObject({ shift_id: SP_SHIFT_EARLY, source: "ROTATION" });
    expect(byDate.get("2026-03-06")).toMatchObject({ shift_id: SP_SHIFT_EARLY, source: "ROTATION" });
    expect(byDate.get("2026-03-07")).toMatchObject({ shift_id: null, source: "ROTATION" });
    expect(byDate.get("2026-03-08")).toMatchObject({ shift_id: null, source: "ROTATION" });
    expect(byDate.get("2026-03-02")).toMatchObject({ source: "MANUAL" });
  });

  it("the typed refusals: a malformed pattern (the seam's floor) · an unknown shift id (the ENGINE's own refusal) · no employees", async () => {
    await withTenant(TENANT_SP, async () => {
      await expect(
        seasons.applyShiftPattern(packOffWindowId, { employeeIds: [SP_EMP_1], actorId: SP_ACTOR }),
      ).rejects.toThrow(SeasonShiftPatternError);
      await expect(
        seasons.applyShiftPattern(packRamadanId, { employeeIds: [], actorId: SP_ACTOR }),
      ).rejects.toThrow(SeasonShiftPatternError);
      // The 045 engine's own validation through the season seam: an
      // unknown shift template id in the pattern is the ENGINE's own
      // typed refusal — ShiftNotFoundError (the shift does not exist in
      // this tenant; the engine validates independently of the seam).
      const badShiftId = generateUuidV7();
      await seasons.update(
        packDraftId,
        { shiftPattern: [badShiftId, null, null, null, null, null, null] },
        SP_ACTOR,
      );
      await expect(
        seasons.applyShiftPattern(packDraftId, { employeeIds: [SP_EMP_1], actorId: SP_ACTOR }),
      ).rejects.toThrow(ShiftNotFoundError);
    });
  });
});

describe("PHASE-063 W-236 L4 — the budget materialization through the EXISTING budgeting planes", () => {
  it("the pack's template becomes a REAL DRAFT budget + grid — the spread is the template's amount TO THE CENT", async () => {
    let result: { budgetId: string; code: string; lineCount: number; yearTotal: string } | undefined;
    await withTenant(TENANT_SP, async () => {
      result = await seasons.materializeBudget(
        packRamadanId,
        { fiscalYearId: SP_FY2026, note: "The Ramadan seasonal budget (W-236 acceptance)" },
        SP_ACTOR,
      );
    });
    expect(result!.lineCount).toBe(4);
    expect(Number(result!.yearTotal)).toBe(40000);
    // The committed budget itself (the su read runs after withTenant
    // closed — the ambient UoW committed; the house pattern).
    const su = await superuserClient();
    const budget = await su.query<{ status: string; scope: string; name: string }>(
      `SELECT status, scope, name FROM budgets WHERE id = $1`,
      [result!.budgetId],
    );
    expect(budget.rows[0]!.status).toBe("DRAFT");
    expect(budget.rows[0]!.scope).toBe("ACCOUNTS");
    // The spread: Ramadan 1447 (Feb 18…Mar 19) overlaps February by 11
    // days and March by 19 (30 days total) — 30000 → 11000/19000 exact;
    // 10000 → 3666.6667 + 6333.3333 (the remainder on the last period).
    const lines = await su.query<{ name: string; amount: string }>(
      `SELECT p.name, l.amount::text AS amount
           FROM budget_lines l JOIN fiscal_periods p ON p.id = l.fiscal_period_id
          WHERE l.budget_id = $1 ORDER BY p.start_date, l.account_id`,
      [result!.budgetId],
    );
    await su.end();
    const amounts = lines.rows.map((row) => row.amount);
    expect(amounts).toEqual(["11000.0000", "3666.6667", "19000.0000", "6333.3333"]);
    expect(Number(amounts[0]) + Number(amounts[2])).toBe(30000);
    expect(Number(amounts[1]) + Number(amounts[3])).toBe(10000);
  });

  it("the out-of-year window is the typed refusal — never a silently empty budget", async () => {
    await withTenant(TENANT_SP, async () => {
      await expect(
        seasons.materializeBudget(packRamadanId, { fiscalYearId: SP_FY2027 }, SP_ACTOR),
      ).rejects.toThrow(SeasonBudgetWindowError);
    });
  });
});

describe("PHASE-063 W-236 L5 — THE OA-06 043-REORDER-JOIN EXPLAIN EVIDENCE (the master plan §4 mapping)", () => {
  /** The corpus law (the W-230 L8 precedent): a realistic load with
   * SELECTIVITY on the probed axis — 400 packs (a handful active, a
   * real tenant's live seasons) + 400 profiles, ANALYZE before the
   * probe. */
  beforeAll(async () => {
    const su = await superuserClient();
    await su.query(
      `INSERT INTO season_packs (id, tenant_id, name, kind, window_start, window_end, status)
       SELECT ('65656666-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1, 'W236 corpus pack ' || g,
              CASE WHEN g % 4 = 0 THEN 'ramadan' WHEN g % 4 = 1 THEN 'hajj'
                   WHEN g % 4 = 2 THEN 'eid' ELSE 'custom' END,
              ('2026-01-01'::date + ((g % 100) * 7 || ' days')::interval)::date,
              ('2026-01-07'::date + ((g % 100) * 7 || ' days')::interval)::date,
              CASE WHEN g % 100 = 1 THEN 'active' ELSE 'draft' END
         FROM generate_series(1, 400) g`,
      [TENANT_SP],
    );
    await su.query(
      `INSERT INTO season_demand_profiles (id, tenant_id, pack_id, item_id, uplift_pct)
       SELECT ('65657777-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1,
              -- One profile per corpus pack (pack g itself — the (pack,
              -- item) pairs DISTINCT by construction: the 0229 unique
              -- key caps any one pack at one profile per item, so the
              -- corpus spreads ONE profile per pack over ALL 400 packs,
              -- the item alternating on g's parity — the authored
              -- 400-profiles-on-the-probed-items corpus, repair of the
              -- first run's 40-pack-only axis that died at the unique
              -- key).
              ('65656666-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              -- The item axis rides the seeded ids, cast to uuid (the
              -- CASE over two text params would bind item_id as text —
              -- the column is uuid).
              (CASE WHEN g % 2 = 0 THEN $2 ELSE $3 END)::uuid,
              (g % 100)::numeric
         FROM generate_series(1, 400) g`,
      [TENANT_SP, SP_ITEM_A, SP_ITEM_B],
    );
    await su.query("ANALYZE season_packs");
    await su.query("ANALYZE season_demand_profiles");
    await su.end();
  });

  it("the 043 demand hook's own join rides its dedicated index on the realistic corpus", async () => {
    // The hook's own read shape (listActiveSeasonProfiles verbatim):
    // profiles joined to ACTIVE packs whose window covers the as-of
    // date, for the run's scope items — the join the 043 engine runs.
    const su = await superuserClient();
    const rows = await su.query<{ "QUERY PLAN": { Plan: unknown }[] }>(`
      EXPLAIN (FORMAT JSON)
      SELECT DISTINCT ON (d.item_id) d.item_id, d.uplift_pct::text, d.demand_factor::text, d.pack_id
      FROM season_demand_profiles d
      JOIN season_packs p ON p.id = d.pack_id AND p.tenant_id = d.tenant_id
      WHERE p.tenant_id = '${TENANT_SP}' AND p.status = 'active'
        AND p.window_start <= '2026-03-01'::date AND p.window_end >= '2026-03-01'::date
        AND d.item_id IN ('${SP_ITEM_A}', '${SP_ITEM_B}')
      ORDER BY d.item_id, p.window_start DESC, p.id DESC
    `);
    await su.end();
    const names: string[] = [];
    const walk = (node: { "Index Name"?: string; Plans?: unknown[] } | undefined): void => {
      if (node === undefined) return;
      if (node["Index Name"] !== undefined) names.push(node["Index Name"]);
      for (const child of (node.Plans ?? []) as { "Index Name"?: string; Plans?: unknown[] }[]) {
        walk(child);
      }
    };
    walk(rows.rows[0]?.["QUERY PLAN"]?.[0]?.Plan as { "Index Name"?: string; Plans?: unknown[] });
    // The join rides the season family's dedicated indexes — the
    // profiles' (tenant, pack, item) unique or the packs' kind/window
    // index (the planner picks its driving side; both are the 0229
    // slots' own dedicated indexes).
    expect(
      names.some(
        (name) =>
          name.includes("season_demand_profiles") || name.includes("season_packs"),
      ),
    ).toBe(true);
  });
});
