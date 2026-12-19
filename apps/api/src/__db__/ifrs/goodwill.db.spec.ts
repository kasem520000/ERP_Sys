import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ACTOR,
  APPROVER,
  ensureApprover,
  setupAccountingFixture,
  su,
  withTenant,
} from "../accounting/fixtures";
import { TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { GoodwillService } from "../../modules/ifrs/application/goodwill-service";
import { CguService } from "../../modules/ifrs/application/cgu-service";
import { ImpairmentService, IMPAIRMENT_INDICATOR_CODES } from "../../modules/ifrs/application/impairment-service";
import { CategoryService } from "../../modules/fixed_assets/application/category-service";
import { AssetService } from "../../modules/fixed_assets/application/asset-service";
import {
  GoodwillAccumulatedReadOnlyError,
  GoodwillAllocationReasonRequiredError,
  GoodwillAllocationStateError,
  GoodwillAmountInvalidError,
  GoodwillAnnualTestScheduleInvalidError,
  GoodwillAnnualTestStateError,
  GoodwillCodeConflictError,
  GoodwillCodeInvalidError,
  GoodwillNotFoundError,
  GoodwillStatusInvalidError,
} from "../../modules/ifrs/domain/ifrs-errors";

/**
 * PHASE-066 (W-291 — T-06, CR-42, L2-05/IFRS 3) ·
 * `goodwill.db.spec` — THE GOODWILL REGISTER ROUND-TRIP on real
 * PostgreSQL 16 (the acceptance's own letter — the register ships
 * EMPTY-CAPABLE per the D-07 SEQUENCING LAW: the balances populate
 * only when 067 records business combinations; the annual test runs
 * over zero goodwill with an honest no-balances result, NEVER a
 * fabricated opening balance):
 *
 * - L1 **THE EMPTY-CAPABLE SWEEP FIRST (D-07's own proof)** — the
 *   annual test over the EMPTY register COMPLETES with the explicit
 *   EMPTY result (the honest zero aggregate, audited); the pinned-CGU
 *   sweep over a unit carrying ZERO goodwill completes EMPTY the
 *   same way; the due register view reads honestly empty;
 * - L2 THE REGISTER CRUD (the tenant's own recorded row — the 067
 *   landing zone): the D-15 gate (a DRAFT unit never carries goodwill)
 *   · **THE READ-ONLY FOLD REFUSAL** (a create/edit carrying the
 *   accumulated figure refuses typed with ZERO writes — never a
 *   fabricated opening balance) · the code conflict · the DRAFT-only
 *   metadata edit · the activation ladder · the RETIRED terminal;
 * - L3 THE CGU ALLOCATION WINDOWS (the D-15 append-only ledger, the
 *   W-290 pattern verbatim): the no-op + reason + DRAFT-row floors ·
 *   the reallocation CLOSES the prior window exactly once + moves
 *   the current pointer + INSERTs the successor · the identity facts
 *   never rewritten · the movement-history walk keeps every window;
 * - L4 THE ANNUAL-TEST SCHEDULING: the tenant sets the cadence (a
 *   real calendar date, never a default) · the NOT_DUE + DUE states
 *   with the honest unscheduled NULL · the calendar floor · the
 *   ACTIVE-only floor;
 * - L5 **THE W-290 TIE** — the register's accumulated impairment
 *   moves ONLY through the W-290 impairment engine's own posting on
 *   the seeded row (the CGU test's goodwill-first ladder rung): the
 *   balanced journal on the ENGINE'S OWN journals + the register fold
 *   + the read-only reconciliation tie (register == the engine's
 *   posted fold, allTied);
 * - L6 THE RLS ISOLATION PAIR (A2/A7): the neighbor tenant reads ZERO
 *   rows on every surface, the unknown + foreign ids render
 *   identically, and the neighbor's own sweep completes EMPTY (the
 *   second empty-register proof);
 * - L7 THE TYPED REFUSALS: the code/amount/date floors · the honest
 *   not-found · the DRAFT-unit sweep refusal (the D-15 gate).
 */

/** The DEDICATED tenant (the W-288/W-289/W-290 precedent — never pollute shared goldens). */
const TENANT_W291 = "29102910-0291-4291-8291-291029102910";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const cgus = new CguService(audit);
const tests = new ImpairmentService(audit, posting);
const goodwill = new GoodwillService(audit);
const categories = new CategoryService(audit);
const assets = new AssetService(audit);

/** THE COMPLETE IAS 36.12 INDICATOR CHECKLIST (the honest all-absent
 * assessment — the annual-test discipline records every indicator
 * ABSENT: no impairment indicators firing at the fixture moment). */
const COMPLETE_CHECKLIST = {
  items: IMPAIRMENT_INDICATOR_CODES.map((code) => ({ code, present: false })),
};

const FVLCTS_EVIDENCE = "the W-291 fixture: the independent valuation report VR-2026/14";

let impairmentLossAccountId = "";
let accumulatedImpairmentAccountId = "";
let cguAId = "";
let cguBId = "";
let cguCId = "";
let assetId = "";
let gwId = "";
let gw2Id = "";

interface LineRow {
  account_id: string;
  direction: string;
  amount: string;
  base_amount: string;
  operation: string;
  entry_date: string;
}

/** The engine's own journals for one impairment source (the su-side
 * read — the W-290 impairmentJournalLines helper verbatim). */
async function impairmentJournalLines(sourceId: string): Promise<LineRow[]> {
  const client = await su();
  const result = await client.query<LineRow>(
    `SELECT l.account_id, l.direction, l.amount::text AS amount,
            l.base_amount::text AS base_amount, e.operation, e.entry_date::text AS entry_date
     FROM journal_entries e
     JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
     WHERE e.tenant_id = $1 AND e.source_type = 'impairment_test' AND e.source_id = $2
     ORDER BY e.entry_date, e.created_at, l.line_no`,
    [TENANT_W291, sourceId],
  );
  await client.end();
  return result.rows;
}

/** A su-side COUNT probe (the zero-writes plane). */
async function countRows(query: string, params: unknown[]): Promise<number> {
  const client = await su();
  const result = await client.query<{ count: string }>(query, params);
  await client.end();
  return Number.parseInt(result.rows[0]!.count, 10);
}

beforeAll(async () => {
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W291 (goodwill register)', 'مستأجر سجل الشهرة', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W291],
  );
  await su0.end();

  await withTenant(TENANT_W291, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    // THE 0256 PURPOSE PAIR maps at provisioning (the W-290 impairment
    // journal legs — L5's posted goodwill impairment resolves through
    // them).
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    const loss = await accounting.findActivePurpose("IMPAIRMENT_LOSS");
    const accumulated = await accounting.findActivePurpose("ACCUMULATED_IMPAIRMENT");
    if (loss === undefined || accumulated === undefined) {
      throw new Error("the W-291 fixture purposes are missing (the 0256 pair)");
    }
    impairmentLossAccountId = loss.accountId;
    accumulatedImpairmentAccountId = accumulated.accountId;

    // THE FISCAL YEAR (the L5 loss posts at the act's own runtime date
    // — inside FY2026's REGULAR months).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    // The branch + the fully-mapped category (BR-041 green by
    // construction — the W-290 fixtures' own shape).
    const { listBranches, insertBranch } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    const mainBranch =
      (await listBranches(null)).find((row) => row.code === "MAIN") ??
      (await insertBranch({
        code: "MAIN",
        name: "Main branch",
        nameAr: "الفرع الرئيسي",
        address: null,
      }));
    const category = await categories.create({
      code: "W291-PLT",
      name: "Plant assets (W291)",
      nameAr: "أصول المصنع (W291)",
      usefulLifeMonthsDefault: 60,
      depreciationMethodDefault: "STRAIGHT_LINE",
      assetPurposeKey: "FIXED_ASSET",
      accumDepreciationPurposeKey: "ACCUM_DEPRECIATION",
      expensePurposeKey: "DEPRECIATION_EXPENSE",
      note: null,
      noteAr: null,
      actorId: ACTOR,
    });

    // THE FIXTURE ASSET: register-carrying 10,000 (12,000 − 2,000) —
    // the CGU-A member.
    const asset01 = await assets.create({
      code: "W291-ASSET-01",
      name: "The plant press",
      nameAr: "مكبس المصنع",
      categoryId: category.id,
      branchId: mainBranch.id,
      acquisitionDate: "2025-06-01",
      cost: "12000.0000",
      openingAccumulated: "2000.0000",
      actorId: ACTOR,
    });
    assetId = asset01.id;

    // THE CGU REGISTER: CGU-A (the plant unit — the goodwill landing
    // zone, approved by a DIFFERENT actor per the D-15 gate) + CGU-B
    // (the ZERO-GOODWILL unit — D-07's own pinned-scope proof) +
    // CGU-C (left DRAFT — the D-15 refusal fixture).
    const cguA = await cgus.createCgu(
      {
        code: "W291-CGU-01",
        name: "The plant cash-generating unit",
        nameAr: "وحدة توليد النقد للمصنع",
        description: "the plant line's smallest independent income-generating unit",
      },
      ACTOR,
    );
    cguAId = cguA.id;
    const approvedA = await cgus.approveCgu(cguAId, APPROVER);
    if (approvedA.status !== "ACTIVE") throw new Error("the W-291 fixture CGU-A never activated");

    const cguB = await cgus.createCgu(
      {
        code: "W291-CGU-02",
        name: "The logistics cash-generating unit",
        nameAr: "وحدة توليد النقد للخدمات اللوجستية",
        description: "the zero-goodwill unit (D-07's own pinned-scope proof)",
      },
      ACTOR,
    );
    cguBId = cguB.id;
    const approvedB = await cgus.approveCgu(cguBId, APPROVER);
    if (approvedB.status !== "ACTIVE") throw new Error("the W-291 fixture CGU-B never activated");

    const cguC = await cgus.createCgu(
      {
        code: "W291-CGU-03",
        name: "The DRAFT probe unit",
        nameAr: "وحدة الفحص المسودة",
        description: null,
      },
      ACTOR,
    );
    cguCId = cguC.id;

    // THE ALLOCATION ACT (the W-290 plane): the plant press joins CGU-A
    // — the 10,000 member carrying.
    await cgus.allocateAsset(
      cguAId,
      { assetId, reason: "the plant study PS-2026/12 groups the press with the unit" },
      APPROVER,
    );

    // THE GOODWILL REGISTER STAYS EMPTY HERE (the D-07 law — L1's own
    // empty-register proof runs over this state: NO su-plane goodwill
    // seed exists in this spec at all, the register accepts only the
    // tenant's own recorded rows through the W-291 service).
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-066 W-291 L1 — THE EMPTY-CAPABLE SWEEP FIRST (D-07's own proof)", () => {
  it("THE ANNUAL TEST OVER THE EMPTY REGISTER COMPLETES WITH THE EXPLICIT EMPTY RESULT — the honest zero aggregate, never a fabricated balance", async () => {
    const sweep = await withTenant(TENANT_W291, () => goodwill.runAnnualSweep({}, ACTOR));
    expect(sweep.outcome).toBe("EMPTY");
    expect(sweep.scope).toBe("REGISTER");
    expect(sweep.asOf).toBe(new Date().toISOString().slice(0, 10));
    expect(sweep.inScope).toBe(0);
    expect(sweep.due).toEqual([]);
    expect(sweep.goodwillCarrying).toBe("0.0000");
    // the register board agrees: ZERO rows — the honest no-balances
    // state (the balances populate only when 067 records combinations).
    const board = await withTenant(TENANT_W291, () => goodwill.listGoodwill({}));
    expect(board).toHaveLength(0);
    const due = await withTenant(TENANT_W291, () =>
      goodwill.annualTestDue({ asOf: "2027-12-31" }),
    );
    expect(due).toEqual([]);
  });

  it("THE PINNED-CGU SWEEP over a unit carrying ZERO goodwill completes EMPTY the same way", async () => {
    for (const cguId of [cguAId, cguBId]) {
      const sweep = await withTenant(TENANT_W291, () =>
        goodwill.runAnnualSweep({ cguId, asOf: "2027-12-31" }, ACTOR),
      );
      expect(sweep.outcome).toBe("EMPTY");
      expect(sweep.scope).toBe("CGU");
      expect(sweep.cguId).toBe(cguId);
      expect(sweep.inScope).toBe(0);
      expect(sweep.due).toEqual([]);
      expect(sweep.goodwillCarrying).toBe("0.0000");
    }
  });
});

describe("PHASE-066 W-291 L2 — THE REGISTER CRUD (the tenant's own recorded row)", () => {
  it("THE D-15 GATE + THE READ-ONLY FOLD + the code conflict: the create floors refuse typed with ZERO writes", async () => {
    const before = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM goodwill_records WHERE tenant_id = $1`,
      [TENANT_W291],
    );
    // a DRAFT unit never carries goodwill (the D-15 gate).
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.createGoodwill(
          {
            code: "W291-GW-99",
            description: "the DRAFT-unit probe",
            cguId: cguCId,
            grossAmount: "1000.0000",
            reason: "the probe allocation",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(GoodwillAllocationStateError);
    // THE READ-ONLY FOLD REFUSAL — never a fabricated opening balance.
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.createGoodwill(
          {
            code: "W291-GW-99",
            description: "the accumulated probe",
            cguId: cguAId,
            grossAmount: "1000.0000",
            reason: "the probe allocation",
            accumulatedImpairment: "250.0000",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(GoodwillAccumulatedReadOnlyError);
    // the reason law rides the initial allocation verbatim.
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.createGoodwill(
          {
            code: "W291-GW-99",
            description: "the reason probe",
            cguId: cguAId,
            grossAmount: "1000.0000",
            reason: "   ",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(GoodwillAllocationReasonRequiredError);
    const after = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM goodwill_records WHERE tenant_id = $1`,
      [TENANT_W291],
    );
    expect(after).toBe(before);
  });

  it("THE AUTHORING ACT: the row lands DRAFT with its FIRST allocation window OPEN — the register accepts the tenant's own recorded figure (the 067 landing zone)", async () => {
    const row = await withTenant(TENANT_W291, () =>
      goodwill.createGoodwill(
        {
          code: "W291-GW-01",
          description: "the acquired brand synergy (the tenant's own recorded figure)",
          cguId: cguAId,
          grossAmount: "3000.0000",
          reason: "the board study BS-2026/12 allocates the brand synergy to the plant unit",
        },
        ACTOR,
      ),
    );
    gwId = row.id;
    expect(row.status).toBe("DRAFT");
    expect(row.accumulatedImpairment).toBe("0.0000");
    expect(row.carrying).toBe("3000.0000");
    expect(row.nextAnnualTestAt).toBeNull();
    expect(row.cguCode).toBe("W291-CGU-01");
    // THE FIRST WINDOW (the initial membership rides the ledger).
    const history = await withTenant(TENANT_W291, () => goodwill.listAllocationHistory(gwId));
    expect(history).toHaveLength(1);
    expect(history[0]!.cguCode).toBe("W291-CGU-01");
    expect(history[0]!.effectiveTo).toBeNull();
    expect(history[0]!.reason).toBe(
      "the board study BS-2026/12 allocates the brand synergy to the plant unit",
    );
    // the code conflict refuses typed (the honest conflict at the service).
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.createGoodwill(
          {
            code: "W291-GW-01",
            description: "the conflicting row",
            cguId: cguAId,
            grossAmount: "500.0000",
            reason: "the probe allocation",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(GoodwillCodeConflictError);
  });

  it("THE DRAFT-ONLY EDIT + THE READ-ONLY FOLD ON THE EDIT PLANE + the activation ladder", async () => {
    // the honest DRAFT metadata edit.
    const edited = await withTenant(TENANT_W291, () =>
      goodwill.updateGoodwill(gwId, { description: "the brand synergy (edited draft note)" }, ACTOR),
    );
    expect(edited.description).toBe("the brand synergy (edited draft note)");
    // THE READ-ONLY FOLD REFUSAL on the edit plane — ZERO writes.
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.updateGoodwill(
          gwId,
          { description: "the fold probe", accumulatedImpairment: "100.0000" },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(GoodwillAccumulatedReadOnlyError);
    // the activation (the DRAFT row enters the tested population).
    const activated = await withTenant(TENANT_W291, () => goodwill.activateGoodwill(gwId, ACTOR));
    expect(activated.status).toBe("ACTIVE");
    // an ACTIVE row's facts are frozen behind the tested population.
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.updateGoodwill(gwId, { description: "the active edit probe" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(GoodwillStatusInvalidError);
  });

  it("THE RETIRED TERMINAL: the throwaway row leaves the tested population and never re-enters", async () => {
    // the second row (the retire fixture) — the tenant's own recorded row.
    const row2 = await withTenant(TENANT_W291, () =>
      goodwill.createGoodwill(
        {
          code: "W291-GW-02",
          description: "the retire fixture row",
          cguId: cguAId,
          grossAmount: "1500.0000",
          reason: "the board study BS-2026/12 allocates the second synergy to the plant unit",
        },
        ACTOR,
      ),
    );
    gw2Id = row2.id;
    // THE ACTIVE-ONLY SCHEDULING FLOOR (a DRAFT row has not entered
    // the tested population).
    await expect(
      withTenant(TENANT_W291, () => goodwill.scheduleAnnualTest(gw2Id, "2027-06-30", ACTOR)),
    ).rejects.toBeInstanceOf(GoodwillAnnualTestStateError);
    const activated2 = await withTenant(TENANT_W291, () =>
      goodwill.activateGoodwill(gw2Id, ACTOR),
    );
    expect(activated2.status).toBe("ACTIVE");
    const retired = await withTenant(TENANT_W291, () => goodwill.retireGoodwill(gw2Id, APPROVER));
    expect(retired.status).toBe("RETIRED");
    // a retired row never re-enters (the D-03 register law).
    await expect(
      withTenant(TENANT_W291, () => goodwill.retireGoodwill(gw2Id, APPROVER)),
    ).rejects.toBeInstanceOf(GoodwillStatusInvalidError);
    await expect(
      withTenant(TENANT_W291, () => goodwill.activateGoodwill(gw2Id, ACTOR)),
    ).rejects.toBeInstanceOf(GoodwillStatusInvalidError);
    // the sweep counts only the ACTIVE register (in-scope 1).
    const sweep = await withTenant(TENANT_W291, () => goodwill.runAnnualSweep({}, ACTOR));
    expect(sweep.outcome).toBe("NOT_DUE");
    expect(sweep.inScope).toBe(1);
    expect(sweep.goodwillCarrying).toBe("3000.0000");
  });
});

describe("PHASE-066 W-291 L3 — THE CGU ALLOCATION WINDOWS (the D-15 append-only ledger)", () => {
  it("the honest floors: the no-op re-allocation, the reason law, the DRAFT-unit gate", async () => {
    // the no-op same-CGU re-allocation refuses typed.
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.allocateGoodwillToCgu(
          gwId,
          { cguId: cguAId, reason: "the no-op probe" },
          APPROVER,
        ),
      ),
    ).rejects.toBeInstanceOf(GoodwillAllocationStateError);
    // the reason law rides the reallocation verbatim.
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.allocateGoodwillToCgu(gwId, { cguId: cguBId, reason: "  " }, APPROVER),
      ),
    ).rejects.toBeInstanceOf(GoodwillAllocationReasonRequiredError);
    // a DRAFT unit never takes the membership (the D-15 gate).
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.allocateGoodwillToCgu(
          gwId,
          { cguId: cguCId, reason: "the DRAFT-unit probe" },
          APPROVER,
        ),
      ),
    ).rejects.toBeInstanceOf(GoodwillAllocationStateError);
    // the windows ledger is untouched by the refusals.
    const history = await withTenant(TENANT_W291, () => goodwill.listAllocationHistory(gwId));
    expect(history).toHaveLength(1);
  });

  it("THE REALLOCATION ACT: the prior window CLOSES once, the current pointer moves, the successor INSERTs — the identity facts never rewritten", async () => {
    // GW-02 (RETIRED) never moves between units — the ACTIVE-row floor.
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.allocateGoodwillToCgu(
          gw2Id,
          { cguId: cguBId, reason: "the retired-row probe" },
          APPROVER,
        ),
      ),
    ).rejects.toBeInstanceOf(GoodwillAllocationStateError);
    // GW-01 moves to the LOGISTICS unit (the zero-goodwill unit).
    const moved = await withTenant(TENANT_W291, () =>
      goodwill.allocateGoodwillToCgu(
        gwId,
        { cguId: cguBId, reason: "the 2026 reorganization moves the brand synergy to the logistics unit" },
        APPROVER,
      ),
    );
    expect(moved.cguCode).toBe("W291-CGU-02");
    expect(moved.effectiveTo).toBeNull();
    const afterMove = await withTenant(TENANT_W291, () => goodwill.getGoodwill(gwId));
    expect(afterMove.cguId).toBe(cguBId);
    expect(afterMove.cguCode).toBe("W291-CGU-02");
    // THE PRIOR WINDOW CLOSED once — the identity facts stand.
    let history = await withTenant(TENANT_W291, () => goodwill.listAllocationHistory(gwId));
    expect(history).toHaveLength(2);
    const closedInitial = history.find((row) => row.cguCode === "W291-CGU-01")!;
    expect(closedInitial.effectiveTo).not.toBeNull();
    expect(closedInitial.reason).toBe(
      "the board study BS-2026/12 allocates the brand synergy to the plant unit",
    );
    // ... and BACK to the plant unit (the L5 W-290 test rides CGU-A).
    const back = await withTenant(TENANT_W291, () =>
      goodwill.allocateGoodwillToCgu(
        gwId,
        { cguId: cguAId, reason: "the 2027 structure study returns the brand synergy to the plant unit" },
        APPROVER,
      ),
    );
    expect(back.cguCode).toBe("W291-CGU-01");
    // THE MOVEMENT-HISTORY WALK keeps every window (the D-15 audit
    // trail): THREE windows — the initial (closed by the move), the
    // logistics window (closed by the return), the current plant
    // window (open). The identity facts are never rewritten.
    history = await withTenant(TENANT_W291, () => goodwill.listAllocationHistory(gwId));
    expect(history).toHaveLength(3);
    const openWindows = history.filter((row) => row.effectiveTo === null);
    expect(openWindows).toHaveLength(1);
    expect(openWindows[0]!.cguCode).toBe("W291-CGU-01");
    const logisticsWindow = history.find((row) => row.cguCode === "W291-CGU-02")!;
    expect(logisticsWindow.effectiveTo).not.toBeNull();
    expect(logisticsWindow.reason).toBe(
      "the 2026 reorganization moves the brand synergy to the logistics unit",
    );
    // the one-open-window law: exactly ONE open window for the row.
    const openAnywhere = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM goodwill_cgu_allocations
       WHERE tenant_id = $1 AND goodwill_id = $2 AND effective_to IS NULL`,
      [TENANT_W291, gwId],
    );
    expect(openAnywhere).toBe(1);
  });
});

describe("PHASE-066 W-291 L4 — THE ANNUAL-TEST SCHEDULING (the tenant sets the cadence)", () => {
  it("the due date lands on the ACTIVE row; the NOT_DUE + DUE states read honestly; the calendar floor refuses typed", async () => {
    // THE SCHEDULING ACT — the tenant's own cadence, never a default.
    const scheduled = await withTenant(TENANT_W291, () =>
      goodwill.scheduleAnnualTest(gwId, "2027-06-30", ACTOR),
    );
    expect(scheduled.nextAnnualTestAt).toBe("2027-06-30");
    // NOT_DUE at the earlier asOf.
    const notDue = await withTenant(TENANT_W291, () =>
      goodwill.runAnnualSweep({ asOf: "2027-01-01" }, ACTOR),
    );
    expect(notDue.outcome).toBe("NOT_DUE");
    expect(notDue.inScope).toBe(1);
    expect(notDue.due).toEqual([]);
    expect(notDue.goodwillCarrying).toBe("3000.0000");
    // DUE at the later asOf — the due register view agrees.
    const dueSweep = await withTenant(TENANT_W291, () =>
      goodwill.runAnnualSweep({ asOf: "2027-12-31" }, ACTOR),
    );
    expect(dueSweep.outcome).toBe("DUE");
    expect(dueSweep.due).toHaveLength(1);
    expect(dueSweep.due[0]).toMatchObject({
      code: "W291-GW-01",
      cguCode: "W291-CGU-01",
      grossAmount: "3000.0000",
      accumulatedImpairment: "0.0000",
      carrying: "3000.0000",
      nextAnnualTestAt: "2027-06-30",
    });
    const dueView = await withTenant(TENANT_W291, () =>
      goodwill.annualTestDue({ asOf: "2027-12-31" }),
    );
    expect(dueView.map((row) => row.code)).toEqual(["W291-GW-01"]);
    // the pinned-CGU sweep over the DUE row's own unit.
    const pinned = await withTenant(TENANT_W291, () =>
      goodwill.runAnnualSweep({ asOf: "2027-12-31", cguId: cguAId }, ACTOR),
    );
    expect(pinned.outcome).toBe("DUE");
    expect(pinned.cguCode).toBe("W291-CGU-01");
    // the zero-goodwill unit stays EMPTY at the same asOf (D-07's own
    // pinned-scope proof — never a fabricated balance).
    const pinnedEmpty = await withTenant(TENANT_W291, () =>
      goodwill.runAnnualSweep({ asOf: "2027-12-31", cguId: cguBId }, ACTOR),
    );
    expect(pinnedEmpty.outcome).toBe("EMPTY");
    expect(pinnedEmpty.goodwillCarrying).toBe("0.0000");
    // THE CALENDAR FLOOR: a real calendar date only.
    await expect(
      withTenant(TENANT_W291, () => goodwill.scheduleAnnualTest(gwId, "2027-02-30", ACTOR)),
    ).rejects.toBeInstanceOf(GoodwillAnnualTestScheduleInvalidError);
    // THE RETIRED-ROW FLOOR (the throwaway row has left the population).
    await expect(
      withTenant(TENANT_W291, () => goodwill.scheduleAnnualTest(gw2Id, "2027-06-30", ACTOR)),
    ).rejects.toBeInstanceOf(GoodwillAnnualTestStateError);
  });
});

describe("PHASE-066 W-291 L5 — THE W-290 TIE (the accumulated fold moves ONLY through the engine's postings)", () => {
  it("a posted W-290 goodwill impairment moves the register's fold + the reconciliation TIES (register == the engine's posted fold)", async () => {
    // THE WORKSHEET on the plant unit: Σ members (10,000) + Σ goodwill
    // (3,000) = the 13,000 carrying; the evidenced FVCTS 8,000 → the
    // 5,000 loss whose ladder puts GOODWILL FIRST (3,000) then the
    // member asset (2,000).
    const worksheet = await withTenant(TENANT_W291, () =>
      tests.createTest(
        {
          code: "W291-CGU-T1",
          testType: "CGU",
          cguId: cguAId,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: { amount: "8000.0000", evidence: FVLCTS_EVIDENCE },
          viu: null,
        },
        ACTOR,
      ),
    );
    expect(worksheet.carryingAmount).toBe("13000.0000");
    expect(worksheet.impairmentAmount).toBe("5000.0000");
    expect(worksheet.resultRows?.allocations).toEqual([
      { kind: "IMPAIRMENT_LOSS", goodwillId: gwId, goodwillCode: "W291-GW-01", amount: "3000.0000" },
      { kind: "IMPAIRMENT_LOSS", assetId, assetCode: "W291-ASSET-01", amount: "2000.0000" },
    ]);
    // THE COMPLETION ACT (the SoD floor: a different actor posts).
    const result = await withTenant(TENANT_W291, () => tests.postTest(worksheet.id, APPROVER));
    expect(result.impairment).toBe("5000.0000");
    // THE ENGINE'S OWN JOURNALS (the balanced G-81 shape on the 0256
    // purpose pair).
    const lines = await impairmentJournalLines(worksheet.id);
    expect(lines).toHaveLength(2);
    const debit = lines.find((line) => line.direction === "DEBIT")!;
    const credit = lines.find((line) => line.direction === "CREDIT")!;
    expect(debit.account_id).toBe(impairmentLossAccountId);
    expect(credit.account_id).toBe(accumulatedImpairmentAccountId);
    expect(debit.amount).toBe("5000.0000");
    expect(credit.amount).toBe("5000.0000");
    // THE REGISTER'S FOLD moved ONLY through the W-290 posting (the
    // goodwill rung 3,000 — READ/allocated against, never re-created).
    const row = await withTenant(TENANT_W291, () => goodwill.getGoodwill(gwId));
    expect(row.accumulatedImpairment).toBe("3000.0000");
    expect(row.carrying).toBe("0.0000");
    // THE READ-ONLY RECONCILIATION: the register's fold TIES the
    // engine's posted fold on the goodwill source (allTied — the
    // retired throwaway row ties at 0 == 0 honestly).
    const reconciliation = await withTenant(TENANT_W291, () =>
      goodwill.reconcileImpairmentEngine(),
    );
    expect(reconciliation.allTied).toBe(true);
    const tied = reconciliation.rows.find((r) => r.code === "W291-GW-01")!;
    expect(tied.registerAccumulated).toBe("3000.0000");
    expect(tied.engineAccumulated).toBe("3000.0000");
    expect(tied.tied).toBe(true);
    const throwaway = reconciliation.rows.find((r) => r.code === "W291-GW-02")!;
    expect(throwaway.registerAccumulated).toBe("0.0000");
    expect(throwaway.engineAccumulated).toBe("0.0000");
    expect(throwaway.tied).toBe(true);
    // the sweep's honest aggregates after the posted impairment (the
    // carrying is now 0 — the honest number, never fabricated).
    const sweep = await withTenant(TENANT_W291, () =>
      goodwill.runAnnualSweep({ asOf: "2027-12-31" }, ACTOR),
    );
    expect(sweep.goodwillCarrying).toBe("0.0000");
    expect(sweep.due[0]!.carrying).toBe("0.0000");
  });
});

describe("PHASE-066 W-291 L6 — THE RLS ISOLATION PAIR (A2/A7)", () => {
  it("the neighbor tenant reads ZERO rows on every surface; unknown and foreign ids render identically; the neighbor sweep completes EMPTY", async () => {
    const board = await withTenant(TENANT_B, () => goodwill.listGoodwill({}));
    expect(board).toHaveLength(0);
    // THE NEIGHBOR'S OWN SWEEP completes EMPTY (the second
    // empty-register proof — D-07's law at the RLS plane).
    const neighborSweep = await withTenant(TENANT_B, () =>
      goodwill.runAnnualSweep({ asOf: "2027-12-31" }, ACTOR),
    );
    expect(neighborSweep.outcome).toBe("EMPTY");
    expect(neighborSweep.goodwillCarrying).toBe("0.0000");
    const neighborReconciliation = await withTenant(TENANT_B, () =>
      goodwill.reconcileImpairmentEngine(),
    );
    expect(neighborReconciliation.rows).toEqual([]);
    expect(neighborReconciliation.allTied).toBe(true);
    // A7 parity: an unknown uuid and the W-291 tenant's own ids render
    // the IDENTICAL honest not-found under the neighbor's RLS.
    const unknown = "00000000-0000-4000-8000-0000000000f1";
    await expect(withTenant(TENANT_B, () => goodwill.getGoodwill(unknown))).rejects.toBeInstanceOf(
      GoodwillNotFoundError,
    );
    await expect(withTenant(TENANT_B, () => goodwill.getGoodwill(gwId))).rejects.toBeInstanceOf(
      GoodwillNotFoundError,
    );
    await expect(
      withTenant(TENANT_B, () => goodwill.scheduleAnnualTest(gwId, "2027-06-30", ACTOR)),
    ).rejects.toBeInstanceOf(GoodwillNotFoundError);
    await expect(
      withTenant(TENANT_B, () =>
        goodwill.allocateGoodwillToCgu(gwId, { cguId: cguAId, reason: "the neighbor probe" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(GoodwillNotFoundError);
  });
});

describe("PHASE-066 W-291 L7 — THE TYPED REFUSALS (the honest floors)", () => {
  it("the code + amount floors and the honest not-found", async () => {
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.createGoodwill(
          {
            code: "w291-gw",
            description: "the shape probe",
            cguId: cguAId,
            grossAmount: "1000.0000",
            reason: "the probe allocation",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(GoodwillCodeInvalidError);
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.createGoodwill(
          {
            code: "W291-GW-99",
            description: "the amount probe",
            cguId: cguAId,
            grossAmount: "-100.0000",
            reason: "the probe allocation",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(GoodwillAmountInvalidError);
    const unknown = "00000000-0000-4000-8000-0000000000f2";
    await expect(withTenant(TENANT_W291, () => goodwill.getGoodwill(unknown))).rejects.toBeInstanceOf(
      GoodwillNotFoundError,
    );
    await expect(
      withTenant(TENANT_W291, () => goodwill.retireGoodwill(unknown, APPROVER)),
    ).rejects.toBeInstanceOf(GoodwillNotFoundError);
    // the listing vocabulary floor.
    await expect(
      withTenant(TENANT_W291, () => goodwill.listGoodwill({ status: "POSTED" })),
    ).rejects.toBeInstanceOf(GoodwillStatusInvalidError);
  });

  it("THE D-15 GATE AT THE SWEEP: a DRAFT unit's pinned sweep never runs (the tested population is the approved units')", async () => {
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.runAnnualSweep({ asOf: "2027-12-31", cguId: cguCId }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(GoodwillAllocationStateError);
    await expect(
      withTenant(TENANT_W291, () =>
        goodwill.annualTestDue({ asOf: "2027-12-31", cguId: cguCId }),
      ),
    ).resolves.toEqual([]);
  });
});
