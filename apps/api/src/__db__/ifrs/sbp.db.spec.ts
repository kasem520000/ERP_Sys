import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ACTOR,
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
import { SbpService } from "../../modules/ifrs/application/sbp-service";
import {
  SbpConditionUnknownError,
  SbpEquitySettledRemeasureError,
  SbpForfeitureFlipsRecognitionError,
  SbpGrantStatusInvalidError,
  SbpModelInputInvalidError,
  SbpPlanRetiresInFlightError,
  SbpPlanStatusInvalidError,
  SbpRemeasurementEvidenceRequiredError,
  SbpRemeasurementNoOpError,
  SbpScheduleCompleteError,
  SbpVestingIncompleteError,
} from "../../modules/ifrs/domain/ifrs-errors";
import * as sbpStore from "../../modules/ifrs/infrastructure/sbp.store";

/**
 * PHASE-067 (W-306 — T-05, CR-43, L2-07/IFRS 2) · `sbp.db.spec` —
 * **THE SHARE-BASED PAYMENTS** on real PostgreSQL 16 (the phase doc
 * §2.2's own letter — the plans/grants + the vesting-condition tracking
 * + the expense recognition over the vesting schedule + the forfeiture
 * reversal + the cash-settled remeasurement, proven end-to-end over the
 * REAL 0261 registers + the standing PostingService; the W-288 grants +
 * W-305 contingent-consideration db-spec precedents verbatim):
 *
 * - L1 **THE EQUITY-SETTLED FAMILY** (the D-05 grant issuance + the
 *   manual recognition ladder): the plan register (the settlement class
 *   + the vesting terms) + the grant at the grant-date fair value from
 *   SOURCED MODEL INPUTS (10,000 units × 12.500000 = 125,000) + the
 *   first vesting slices through the engine — **THE G-86 LINE SHAPE**
 *   (DR the SBP expense 5900 / CR the SBP equity reserve 3100, both legs
 *   the SAME slice amount 31,250) + the schedule view (the posted/
 *   pending rows + the conditions tracking) + the DRAFT → ACTIVE flip
 *   on the first slice;
 * - L2 **THE VESTED FLIP** (the vesting state machine's positive
 *   terminal): the performance condition recorded + the remaining
 *   slices posted + the VESTED terminal (the schedule complete, the
 *   recognized total == the grant's fair value EXACTLY);
 * - L3 **THE FORFEITURE LAW** (the reversal of the remaining schedule):
 *   slice 1 posted AT its vesting date (VESTED — its journal NEVER
 *   reverses) + slice 2 posted EARLY before its vesting date (the
 *   unvested posted arm) → ONE reversal journal through the engine (DR
 *   the equity reserve / CR the expense at the unvested slice's amount)
 *   with ZERO residue on the vested slice + the remaining unposted rows
 *   closed (further recognize calls refuse typed);
 * - L4 **THE CASH-SETTLED FAMILY** (the liability discipline): the
 *   vesting slice CRs the SBP LIABILITY (2130) + the remeasurement
 *   ladder (10,000 → 12,000: the INCREASE arm through P&L; 12,000 →
 *   9,000: the DECREASE arm) + the liability fold over the engine's
 *   OWN journals;
 * - L5 **THE IFRS 2.13 EQUITY-REFUSAL PACK** — an equity-settled grant
 *   is NEVER remeasured after the grant date (the typed refusal with
 *   ZERO residue);
 * - L6 **THE D-05 EVIDENCE PACKS** — an un-evidenced model input
 *   refuses the issuance typed (ZERO rows) + the remeasurement without
 *   its cited source refuses typed (ZERO journals);
 * - L7 the floors (the DRAFT-plan issuance + the schedule-complete +
 *   the vest-before-complete + the unknown condition + the
 *   retire-with-in-flight-grants + the DRAFT forfeiture + the no-op);
 * - L8 **THE RLS TEETH (A2/A7)**: the neighbor tenant reads ZERO rows
 *   on every surface; the foreign id is the honest not-found; ZERO sbp
 *   journals on the neighbor.
 */

/** The DEDICATED tenant (the W-305 engine precedent — never pollute shared goldens). */
const TENANT_W306 = "30600606-0606-4606-8606-306060606060";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const sbp = new SbpService(audit, posting);

/** The G-86 purpose set's own fixture mapping (the tenant's own mapping
 * act — every leg its own account so the line-shape assertion reads the
 * engine's own journals by account code; the SBP expense on the house
 * chart's other-expenses account, the equity reserve on the capital
 * account, the cash-settled liability on the accrued-expenses account,
 * the remeasurement P&L leg on the other-income account). */
const PURPOSE_ACCOUNTS: ReadonlyArray<readonly [string, string]> = [
  ["SBP_EXPENSE", "5900"],
  ["SBP_EQUITY_RESERVE", "3100"],
  ["SBP_LIABILITY", "2130"],
  ["SBP_REMEASUREMENT_PNL", "4900"],
];

interface JournalLineRow {
  line_no: number;
  account_code: string;
  direction: string;
  amount: string;
  operation: string;
}

/** The engine's own SBP journals (the su-side read — the W-305
 * combinationJournalLines helper precedent, re-bound to this wave's
 * source type). */
async function sbpJournalLines(grantId?: string): Promise<JournalLineRow[]> {
  const client = await su();
  const result = await client.query<JournalLineRow>(
    `SELECT l.line_no, a.code AS account_code, l.direction, l.amount::text AS amount,
            e.operation
     FROM journal_entries e
     JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
     JOIN accounts a ON a.id = l.account_id AND a.tenant_id = e.tenant_id
     WHERE e.tenant_id = $1 AND e.source_type = 'sbp_grant'
       AND ($2::uuid IS NULL OR e.source_id = $2::uuid)
     ORDER BY e.entry_date, e.created_at, l.line_no`,
    [TENANT_W306, grantId ?? null],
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

function sbpJournalCount(tenant: string = TENANT_W306): Promise<number> {
  return countRows(
    `SELECT COUNT(*)::text AS count FROM journal_entries WHERE tenant_id = $1 AND source_type = 'sbp_grant'`,
    [tenant],
  );
}

let employeeId = "";
let equityPlanId = "";
let cashPlanId = "";

/** The frozen model inputs (the D-05 sourced worksheet — every valuation
 * input carries its cited evidence). */
const MODEL_INPUTS = [
  {
    name: "share price at grant date",
    value: "12.500000",
    evidence: "the Tadawul closing quote 2026-03-01",
  },
  {
    name: "expected volatility",
    value: "0.280000",
    evidence: "the 3-year historical volatility study 2026-02",
  },
];

/** The cash plan's own model inputs (the SAR-phantom-unit cash plan). */
const CASH_MODEL_INPUTS = [
  {
    name: "the SAR unit fair value at grant date",
    value: "8.000000",
    evidence: "the Monte-Carlo valuation report 2026-02",
  },
];

beforeAll(async () => {
  // The accounting fixture boots the suite db + the ACTOR/APPROVER user
  // rows (the audit trail's own FK floor — the W-305 precedent).
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W306 (the share-based payments)', 'مستأجر المدفوعات على أساس الأسهم', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W306],
  );
  await su0.end();

  await withTenant(TENANT_W306, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    // THE G-86 PURPOSE SET maps at the tenant's own act (the tenant's
    // own mapping surface — fail-closed PURPOSE_NOT_MAPPED until
    // mapped, the CHART_OF_ACCOUNTS §2 law).
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    for (const [purposeKey, accountCode] of PURPOSE_ACCOUNTS) {
      if ((await accounting.findActivePurpose(purposeKey)) !== undefined) continue;
      const account = await accounting.findAccountByCode(accountCode);
      if (account === undefined) throw new Error(`fixture account ${accountCode} missing`);
      await accounting.mapPurpose({
        purposeKey,
        accountId: account.id,
        activeFrom: "2026-01-01",
      });
    }
    // The fiscal year covering the whole fixture (the grant dates + the
    // vesting dates + both remeasurement dates sit in OPEN REGULAR
    // periods).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    // THE EMPLOYEE LINK — the 029/046 payroll register's OWN row (the
    // composite FK's own party; the read-only probe's own fixture, the
    // register's own insert path).
    const { insertEmployee } = await import("../../modules/payroll/infrastructure/payroll.store");
    const employee = await insertEmployee({
      code: "EMP-W306-01",
      name: "the W-306 option holder",
      nameAr: "حامل الخيارات",
      hireDate: "2025-01-01",
      contractType: "FULL_TIME",
      basicSalary: "9000.0000",
      createdBy: ACTOR,
    });
    employeeId = employee.id;
    // THE PLAN REGISTER — the equity-settled plan (4 monthly slices; the
    // conditions ladder: the SERVICE condition rides the vesting period,
    // the PERFORMANCE condition rides the grant's tracking).
    const equityPlan = await sbp.createPlan(
      {
        code: "SBP-PLAN-EQ-01",
        name: "the employee share option plan",
        nameAr: "خطة خيارات الأسهم للموظفين",
        description: "the equity-settled fixture plan over a 4-month vesting period",
        settlementType: "EQUITY_SETTLED",
        vestingMonths: 4,
        vestingConditions: [
          { type: "SERVICE", description: "4 months of continuous service" },
          { type: "PERFORMANCE", description: "the EBITDA target of the year" },
        ],
      },
      ACTOR,
    );
    equityPlanId = (await sbp.activatePlan(equityPlan.id, ACTOR)).id;
    // THE CASH-SETTLED PLAN (the SAR phantom units — the class that
    // remeasures through the engine each period).
    const cashPlan = await sbp.createPlan(
      {
        code: "SBP-PLAN-CASH-01",
        name: "the SAR phantom-unit plan",
        nameAr: "خطة الوحدات الوهمية",
        description: "the cash-settled fixture plan over a 4-month vesting period",
        settlementType: "CASH_SETTLED",
        vestingMonths: 4,
        vestingConditions: [{ type: "SERVICE", description: "4 months of continuous service" }],
      },
      ACTOR,
    );
    cashPlanId = (await sbp.activatePlan(cashPlan.id, ACTOR)).id;
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-067 W-306 L1 — THE EQUITY-SETTLED FAMILY (the D-05 issuance + the G-86 recognition ladder)", () => {
  let grantId = "";

  it("the grant issues at the grant-date fair value from SOURCED model inputs + the first slices post THE G-86 LINE SHAPE through the standing engine", async () => {
    // THE ISSUANCE — the D-05 sourced worksheet + the vesting window
    grantId = (
      await withTenant(TENANT_W306, () =>
        sbp.issueGrant(
          {
            code: "SBP-GRANT-EQ-01",
            planId: equityPlanId,
            employeeId,
            grantDate: "2026-03-01",
            units: "10000.0000",
            fairValuePerUnit: "12.500000",
            modelInputs: MODEL_INPUTS,
            evidence: "the board resolution 2026-07 (the grant minutes)",
          },
          ACTOR,
        ),
      )
    ).id;
    const grant = await withTenant(TENANT_W306, () => sbpStore.findSbpGrantById(grantId));
    expect(grant).toMatchObject({
      code: "SBP-GRANT-EQ-01",
      status: "DRAFT",
      units: "10000.0000",
      fairValuePerUnit: "12.500000",
      vestingStartDate: "2026-03-01",
      vestingEndDate: "2026-07-01",
    });
    expect(grant!.modelInputs).toHaveLength(2);
    // THE FIRST SLICE — the DRAFT → ACTIVE flip rides the SAME ambient
    // transaction (the G-86 line shape: DR 5900 / CR 3100 at 31,250)
    const first = await withTenant(TENANT_W306, () => sbp.recognizeGrant(grantId, {}, ACTOR));
    expect(first.grant.status).toBe("ACTIVE");
    expect(first.row).toMatchObject({ seq: 1, vestingDate: "2026-04-01", amount: "31250.0000" });
    const second = await withTenant(TENANT_W306, () => sbp.recognizeGrant(grantId, {}, ACTOR));
    expect(second.row).toMatchObject({ seq: 2, vestingDate: "2026-05-01", amount: "31250.0000" });
    // THE G-86 LINE SHAPE — asserted on the ENGINE'S OWN journals (by
    // account code): DR the SBP expense / CR the SBP equity reserve
    expect(await sbpJournalCount()).toBe(2);
    const lines = await sbpJournalLines(grantId);
    expect(lines).toHaveLength(4);
    expect(
      lines.map((line) => `${line.direction} ${line.account_code} ${line.amount}`),
    ).toEqual([
      "DEBIT 5900 31250.0000",
      "CREDIT 3100 31250.0000",
      "DEBIT 5900 31250.0000",
      "CREDIT 3100 31250.0000",
    ]);
    // Σ DR == Σ CR EXACTLY
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(62_500);
    expect(credits).toBe(62_500);
    // THE SCHEDULE VIEW — the posted/pending rows + the conditions
    // tracking (the SERVICE condition rides the vesting period; the
    // PERFORMANCE condition is an unmet recorded fact)
    const view = await withTenant(TENANT_W306, () => sbp.grantSchedule(grantId));
    expect(view).toMatchObject({
      grantCode: "SBP-GRANT-EQ-01",
      settlementType: "EQUITY_SETTLED",
      grantFairValue: "125000.0000",
      recognizedTotal: "62500.0000",
      remainingTotal: "62500.0000",
      complete: false,
      status: "ACTIVE",
    });
    expect(view.rows.map((row) => `${row.posted ? "P" : "-"}/${row.amount}`)).toEqual([
      "P/31250.0000",
      "P/31250.0000",
      "-/31250.0000",
      "-/31250.0000",
    ]);
    expect(view.conditions).toEqual([
      {
        type: "SERVICE",
        description: "4 months of continuous service",
        met: false,
        metAt: null,
      },
      {
        type: "PERFORMANCE",
        description: "the EBITDA target of the year",
        met: false,
        metAt: null,
      },
    ]);
    // the equity-settled surface carries NO liability fold
    expect(view.liabilityCarrying).toBeNull();
    // THE GRANTS BOARD carries the posted-slice progress fold
    const board = await withTenant(TENANT_W306, () => sbp.listGrants());
    const row = board.find((entry) => entry.code === "SBP-GRANT-EQ-01");
    expect(row).toMatchObject({
      settlementType: "EQUITY_SETTLED",
      status: "ACTIVE",
      postedSlices: 2,
      scheduleRows: 4,
    });
  });
});

describe("PHASE-067 W-306 L2 — THE VESTED FLIP (the vesting state machine's positive terminal)", () => {
  it("the recorded condition + the completed schedule flip the grant VESTED (no journal — the expense rode the schedule's own journals)", async () => {
    const grantId = await withTenant(TENANT_W306, async () => {
      const row = await sbpStore.findSbpGrantByCode("SBP-GRANT-EQ-01");
      return row!.id;
    });
    // THE VESTING-CONDITION TRACKING — the recorded performance fact
    const tracked = await withTenant(TENANT_W306, () =>
      sbp.meetGrantCondition(
        grantId,
        { condition: "the EBITDA target of the year", metAt: "2026-06-30" },
        ACTOR,
      ),
    );
    expect(tracked.conditionsMet).toEqual([
      { condition: "the EBITDA target of the year", metAt: "2026-06-30" },
    ]);
    // THE REMAINING SLICES — the ladder completes
    const journalsBefore = await sbpJournalCount();
    await withTenant(TENANT_W306, () => sbp.recognizeGrant(grantId, {}, ACTOR));
    await withTenant(TENANT_W306, () => sbp.recognizeGrant(grantId, {}, ACTOR));
    // THE VESTING ACT — the complete schedule + every condition met
    const vested = await withTenant(TENANT_W306, () => sbp.vestGrant(grantId, {}, ACTOR));
    expect(vested.status).toBe("VESTED");
    // NO journal at the vesting act (a fact, not a posting)
    expect(await sbpJournalCount()).toBe(journalsBefore + 2);
    // THE SCHEDULE VIEW — complete + the SERVICE condition satisfied by
    // the completed vesting period + the recognized total EXACTLY the
    // grant's fair value
    const view = await withTenant(TENANT_W306, () => sbp.grantSchedule(grantId));
    expect(view.complete).toBe(true);
    expect(view.status).toBe("VESTED");
    expect(view.recognizedTotal).toBe("125000.0000");
    expect(view.remainingTotal).toBe("0.0000");
    expect(view.conditions).toEqual([
      {
        type: "SERVICE",
        description: "4 months of continuous service",
        met: true,
        metAt: null,
      },
      {
        type: "PERFORMANCE",
        description: "the EBITDA target of the year",
        met: true,
        metAt: "2026-06-30",
      },
    ]);
  });
});

describe("PHASE-067 W-306 L3 — THE FORFEITURE LAW (the reversal of the remaining schedule)", () => {
  it("the unvested posted slice reverses through the engine; the VESTED slice NEVER reverses (zero residue); the unposted rows close", async () => {
    // THE SECOND EQUITY GRANT — the forfeiture fixture
    const grantId = (
      await withTenant(TENANT_W306, () =>
        sbp.issueGrant(
          {
            code: "SBP-GRANT-EQ-02",
            planId: equityPlanId,
            employeeId,
            grantDate: "2026-03-01",
            units: "10000.0000",
            fairValuePerUnit: "12.500000",
            modelInputs: MODEL_INPUTS,
            evidence: "the board resolution 2026-08 (the second grant)",
          },
          ACTOR,
        ),
      )
    ).id;
    // slice 1 posted AT its vesting date 2026-04-01 (VESTED at the
    // forfeit date); slice 2 posted EARLY at 2026-04-15 (its vesting
    // date 2026-05-01 is still in the future — the unvested arm)
    await withTenant(TENANT_W306, () => sbp.recognizeGrant(grantId, {}, ACTOR));
    await withTenant(TENANT_W306, () =>
      sbp.recognizeGrant(grantId, { seq: 2, date: "2026-04-15" }, ACTOR),
    );
    const journalsBefore = await sbpJournalCount();
    // THE FORFEITURE ACT at 2026-04-15
    const result = await withTenant(TENANT_W306, () =>
      sbp.forfeitGrant(grantId, { forfeitDate: "2026-04-15" }, ACTOR),
    );
    expect(result.grant.status).toBe("FORFEITED");
    expect(result.reversalTotal).toBe("31250.0000");
    expect(result.vestedSlicesKept).toBe(1);
    expect(result.unpostedRowsClosed).toBe(2);
    // ONE reversal journal — DR the equity reserve / CR the expense at
    // the UNVESTED slice's amount (the engine's OWN journal)
    expect(await sbpJournalCount()).toBe(journalsBefore + 1);
    const lines = await sbpJournalLines(grantId);
    expect(lines).toHaveLength(6);
    // slice 1's journal INTACT (the vested slice NEVER reverses — zero
    // residue) + slice 2's journal + the forfeiture reversal
    expect(
      lines.map((line) => `${line.direction} ${line.account_code} ${line.amount}`),
    ).toEqual([
      "DEBIT 5900 31250.0000",
      "CREDIT 3100 31250.0000",
      "DEBIT 5900 31250.0000",
      "CREDIT 3100 31250.0000",
      "DEBIT 3100 31250.0000",
      "CREDIT 5900 31250.0000",
    ]);
    // Σ over the grant's own journals: the expense NETS to the vested
    // slice's amount alone (62,500 − 31,250 = 31,250) — the remaining
    // schedule's posted arm reversed EXACTLY
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(93_750);
    expect(credits).toBe(93_750);
    // the net SBP expense over the grant = the vested slice only
    const netExpense = lines
      .filter((line) => line.account_code === "5900")
      .reduce(
        (sum, line) => sum + (line.direction === "DEBIT" ? Number(line.amount) : -Number(line.amount)),
        0,
      );
    expect(netExpense).toBe(31_250);
    // THE REMAINING UNPOSTED ROWS CLOSED — further recognize calls
    // refuse typed with ZERO residue
    await expect(
      withTenant(TENANT_W306, () => sbp.recognizeGrant(grantId, {}, ACTOR)),
    ).rejects.toBeInstanceOf(SbpGrantStatusInvalidError);
    expect(await sbpJournalCount()).toBe(journalsBefore + 1);
    // THE SCHEDULE VIEW — the forfeited terminal over the two posted
    // rows (the posted flags frozen; the forfeiture closed the ladder)
    const view = await withTenant(TENANT_W306, () => sbp.grantSchedule(grantId));
    expect(view.status).toBe("FORFEITED");
    expect(view.rows.filter((row) => row.posted)).toHaveLength(2);
  });
});

describe("PHASE-067 W-306 L4 — THE CASH-SETTLED FAMILY (the liability discipline)", () => {
  let grantId = "";

  it("the vesting slice CRs the SBP liability + the remeasurement ladder moves the liability through P&L (the engine's OWN journals)", async () => {
    grantId = (
      await withTenant(TENANT_W306, () =>
        sbp.issueGrant(
          {
            code: "SBP-GRANT-CASH-01",
            planId: cashPlanId,
            employeeId,
            grantDate: "2026-03-01",
            units: "5000.0000",
            fairValuePerUnit: "8.000000",
            modelInputs: CASH_MODEL_INPUTS,
            evidence: "the compensation committee resolution 2026-09",
          },
          ACTOR,
        ),
      )
    ).id;
    // THE CASH-SETTLED VESTING SLICE — DR the expense / CR the liability
    const first = await withTenant(TENANT_W306, () => sbp.recognizeGrant(grantId, {}, ACTOR));
    expect(first.row.amount).toBe("10000.0000");
    const sliceLines = await sbpJournalLines(grantId);
    expect(
      sliceLines.map((line) => `${line.direction} ${line.account_code} ${line.amount}`),
    ).toEqual(["DEBIT 5900 10000.0000", "CREDIT 2130 10000.0000"]);
    // THE FIRST REMEASUREMENT — 10,000 → 12,000 (the INCREASE arm: the
    // loss charged through P&L)
    const run1 = await withTenant(TENANT_W306, () =>
      sbp.remeasureGrant(
        grantId,
        {
          measurementDate: "2026-04-30",
          newFairValue: "12000.0000",
          evidence: "the cash-settled liability revaluation study 2026-04",
        },
        ACTOR,
      ),
    );
    expect(run1.seq).toBe(1);
    expect(run1.computation).toMatchObject({
      previousCarrying: "10000.0000",
      newFairValue: "12000.0000",
      delta: "2000.0000",
      direction: "INCREASE",
      pnlEffect: "LOSS",
      currentCarrying: "12000.0000",
    });
    // THE SECOND RUN — the remeasure_2 ladder (12,000 → 9,000: the
    // DECREASE arm — the gain credited through P&L)
    const run2 = await withTenant(TENANT_W306, () =>
      sbp.remeasureGrant(
        grantId,
        {
          measurementDate: "2026-06-30",
          newFairValue: "9000.0000",
          evidence: "the half-year revaluation study 2026-06",
        },
        ACTOR,
      ),
    );
    expect(run2.seq).toBe(2);
    expect(run2.computation).toMatchObject({
      previousCarrying: "12000.0000",
      delta: "-3000.0000",
      direction: "DECREASE",
      pnlEffect: "GAIN",
    });
    // THE LINE SHAPES — asserted on the engine's OWN journals (by
    // account code): the remeasurement legs on the liability + the P&L
    const lines = await sbpJournalLines(grantId);
    expect(lines).toHaveLength(6);
    expect(
      lines.map((line) => `${line.direction} ${line.account_code} ${line.amount}`),
    ).toEqual([
      "DEBIT 5900 10000.0000",
      "CREDIT 2130 10000.0000",
      "DEBIT 4900 2000.0000",
      "CREDIT 2130 2000.0000",
      "DEBIT 2130 3000.0000",
      "CREDIT 4900 3000.0000",
    ]);
    // Σ DR == Σ CR EXACTLY (per journal and overall)
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(15_000);
    expect(credits).toBe(15_000);
    // THE LIABILITY FOLD over the engine's OWN journals — 9,000 (10,000
    // + 2,000 − 3,000) + the runs count 2
    const view = await withTenant(TENANT_W306, () => sbp.grantSchedule(grantId));
    expect(view.liabilityCarrying).toBe("9000.0000");
    expect(view.remeasurementRunCount).toBe(2);
  });
});

describe("PHASE-067 W-306 L5 — THE IFRS 2.13 EQUITY-REFUSAL PACK (the equity class NEVER remeasured)", () => {
  it("an ACTIVE equity-settled grant's remeasurement refuses typed on the LAW with ZERO residue (no journal, no run)", async () => {
    const journalsBefore = await sbpJournalCount();
    // A FRESH ACTIVE EQUITY GRANT — the law fires on the live arm (the
    // status floor precedes the law, the W-305 ordering precedent)
    const lawGrantId = (
      await withTenant(TENANT_W306, () =>
        sbp.issueGrant(
          {
            code: "SBP-GRANT-EQ-LAW",
            planId: equityPlanId,
            employeeId,
            grantDate: "2026-03-01",
            units: "1000.0000",
            fairValuePerUnit: "12.500000",
            modelInputs: MODEL_INPUTS,
            evidence: "the board resolution 2026-12 (the law fixture)",
          },
          ACTOR,
        ),
      )
    ).id;
    await withTenant(TENANT_W306, () => sbp.recognizeGrant(lawGrantId, {}, ACTOR));
    const journalsAfterSlice = await sbpJournalCount();
    expect(journalsAfterSlice).toBe(journalsBefore + 1);
    // THE ATTEMPTED REMEASUREMENT — the IFRS 2.13 law refuses typed
    await expect(
      withTenant(TENANT_W306, () =>
        sbp.remeasureGrant(
          lawGrantId,
          {
            measurementDate: "2026-06-30",
            newFairValue: "99999.0000",
            evidence: "the attempted study 2026-06",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(SbpEquitySettledRemeasureError);
    // ZERO residue — no journal, no run
    expect(await sbpJournalCount()).toBe(journalsAfterSlice);
    const view = await withTenant(TENANT_W306, () => sbp.grantSchedule(lawGrantId));
    expect(view.liabilityCarrying).toBeNull();
    expect(view.remeasurementRunCount).toBe(0);
  });

  it("the terminal grants refuse on the state machine (FORFEITED never re-enters)", async () => {
    const grantId = await withTenant(TENANT_W306, async () => {
      const row = await sbpStore.findSbpGrantByCode("SBP-GRANT-EQ-02");
      return row!.id;
    });
    const journalsBefore = await sbpJournalCount();
    await expect(
      withTenant(TENANT_W306, () =>
        sbp.remeasureGrant(
          grantId,
          {
            measurementDate: "2026-06-30",
            newFairValue: "500.0000",
            evidence: "the attempted study on the forfeited grant",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(SbpGrantStatusInvalidError);
    expect(await sbpJournalCount()).toBe(journalsBefore);
  });
});

describe("PHASE-067 W-306 L6 — THE D-05 EVIDENCE PACKS (the worksheet law at the grant + remeasurement planes)", () => {
  it("an un-evidenced model input refuses the issuance typed — ZERO rows on the register", async () => {
    const grantsBefore = await countRows(
      `SELECT COUNT(*)::text AS count FROM sbp_grants WHERE tenant_id = $1`,
      [TENANT_W306],
    );
    await expect(
      withTenant(TENANT_W306, () =>
        sbp.issueGrant(
          {
            code: "SBP-GRANT-NOEV-01",
            planId: equityPlanId,
            employeeId,
            grantDate: "2026-03-01",
            units: "1000.0000",
            fairValuePerUnit: "10.000000",
            modelInputs: [
              { name: "share price at grant date", value: "10.000000", evidence: "   " },
            ],
            evidence: "the board resolution 2026-10",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(SbpModelInputInvalidError);
    expect(
      await countRows(`SELECT COUNT(*)::text AS count FROM sbp_grants WHERE tenant_id = $1`, [
        TENANT_W306,
      ]),
    ).toBe(grantsBefore);
  });

  it("a remeasurement without its cited source refuses typed — ZERO journals", async () => {
    const cashGrantId = await withTenant(TENANT_W306, async () => {
      const row = await sbpStore.findSbpGrantByCode("SBP-GRANT-CASH-01");
      return row!.id;
    });
    const journalsBefore = await sbpJournalCount();
    await expect(
      withTenant(TENANT_W306, () =>
        sbp.remeasureGrant(
          cashGrantId,
          { measurementDate: "2026-07-31", newFairValue: "9500.0000", evidence: "  " },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(SbpRemeasurementEvidenceRequiredError);
    expect(await sbpJournalCount()).toBe(journalsBefore);
  });
});

describe("PHASE-067 W-306 L7 — the floors (the honest refusals with ZERO residue)", () => {
  it("a grant on a DRAFT plan refuses typed (the plan's grants issue only on the ACTIVE register)", async () => {
    const draftPlanId = await withTenant(TENANT_W306, async () => {
      const plan = await sbp.createPlan(
        {
          code: "SBP-PLAN-DRAFT-01",
          name: "the never-activated plan",
          nameAr: null,
          description: "the DRAFT-plan fixture",
          settlementType: "EQUITY_SETTLED",
          vestingMonths: 4,
          vestingConditions: [{ type: "SERVICE", description: "4 months of service" }],
        },
        ACTOR,
      );
      return plan.id;
    });
    await expect(
      withTenant(TENANT_W306, () =>
        sbp.issueGrant(
          {
            code: "SBP-GRANT-DRAFT-PLAN-01",
            planId: draftPlanId,
            employeeId,
            grantDate: "2026-03-01",
            units: "1000.0000",
            fairValuePerUnit: "10.000000",
            modelInputs: MODEL_INPUTS,
            evidence: "the never-effective grant",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(SbpPlanStatusInvalidError);
  });

  it("the completed ladder refuses the next step (the schedule-complete refusal)", async () => {
    // the ACTIVE EQ-LAW grant (1/4 posted at L5) — post its remaining
    // rows, then the next step refuses on the completed schedule
    const grantId = await withTenant(TENANT_W306, async () => {
      const row = await sbpStore.findSbpGrantByCode("SBP-GRANT-EQ-LAW");
      return row!.id;
    });
    await withTenant(TENANT_W306, () => sbp.recognizeGrant(grantId, {}, ACTOR));
    await withTenant(TENANT_W306, () => sbp.recognizeGrant(grantId, {}, ACTOR));
    await withTenant(TENANT_W306, () => sbp.recognizeGrant(grantId, {}, ACTOR));
    const journalsBefore = await sbpJournalCount();
    await expect(
      withTenant(TENANT_W306, () => sbp.recognizeGrant(grantId, {}, ACTOR)),
    ).rejects.toBeInstanceOf(SbpScheduleCompleteError);
    expect(await sbpJournalCount()).toBe(journalsBefore);
  });

  it("the vest-before-complete refusal names the unposted rows + the unmet conditions; the unknown condition refuses typed", async () => {
    const grantId = (
      await withTenant(TENANT_W306, () =>
        sbp.issueGrant(
          {
            code: "SBP-GRANT-EQ-03",
            planId: equityPlanId,
            employeeId,
            grantDate: "2026-03-01",
            units: "10000.0000",
            fairValuePerUnit: "12.500000",
            modelInputs: MODEL_INPUTS,
            evidence: "the board resolution 2026-11",
          },
          ACTOR,
        ),
      )
    ).id;
    await withTenant(TENANT_W306, () => sbp.recognizeGrant(grantId, {}, ACTOR));
    // THE VEST-BEFORE-COMPLETE — 1/4 posted + the performance condition
    // unmet (the SERVICE condition rides the vesting period)
    await expect(
      withTenant(TENANT_W306, () => sbp.vestGrant(grantId, {}, ACTOR)),
    ).rejects.toBeInstanceOf(SbpVestingIncompleteError);
    // THE UNKNOWN CONDITION — never a free-text condition
    await expect(
      withTenant(TENANT_W306, () =>
        sbp.meetGrantCondition(grantId, { condition: "a made-up condition" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(SbpConditionUnknownError);
    // THE DRAFT FORFEITURE — nothing posted to reverse (the close-out is
    // the retire act): the never-recognized grant refuses typed
    const draftGrantId = (
      await withTenant(TENANT_W306, () =>
        sbp.issueGrant(
          {
            code: "SBP-GRANT-EQ-04",
            planId: equityPlanId,
            employeeId,
            grantDate: "2026-03-01",
            units: "1000.0000",
            fairValuePerUnit: "12.500000",
            modelInputs: MODEL_INPUTS,
            evidence: "the never-recognized grant",
          },
          ACTOR,
        ),
      )
    ).id;
    await expect(
      withTenant(TENANT_W306, () => sbp.forfeitGrant(draftGrantId, {}, ACTOR)),
    ).rejects.toBeInstanceOf(SbpForfeitureFlipsRecognitionError);
    // the DRAFT-only retire terminal leaves ZERO journals behind
    const journalsBefore = await sbpJournalCount();
    const retired = await withTenant(TENANT_W306, () => sbp.retireGrant(draftGrantId, ACTOR));
    expect(retired.status).toBe("RETIRED");
    expect(await sbpJournalCount()).toBe(journalsBefore);
  });

  it("the retire-with-in-flight-grants refusal + the no-op remeasurement refusal", async () => {
    // the equity plan carries in-flight grants (EQ-03 ACTIVE + the DRAFT
    // plans' none) — the retire refuses typed
    await expect(
      withTenant(TENANT_W306, () => sbp.retirePlan(equityPlanId, ACTOR)),
    ).rejects.toBeInstanceOf(SbpPlanRetiresInFlightError);
    // the no-op remeasurement — a zero journal never posts
    const cashGrantId = await withTenant(TENANT_W306, async () => {
      const row = await sbpStore.findSbpGrantByCode("SBP-GRANT-CASH-01");
      return row!.id;
    });
    await expect(
      withTenant(TENANT_W306, () =>
        sbp.remeasureGrant(
          cashGrantId,
          {
            measurementDate: "2026-07-31",
            newFairValue: "9000.0000",
            evidence: "the unchanged study 2026-07",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(SbpRemeasurementNoOpError);
  });
});

describe("PHASE-067 W-306 L8 — THE RLS TEETH (A2/A7)", () => {
  it("the neighbor tenant's plane reads ZERO rows on every surface; the foreign id is the honest not-found; ZERO sbp journals on the neighbor", async () => {
    // the boards + the schedule view
    const plans = await withTenant(TENANT_B, () => sbp.listPlans());
    expect(plans).toHaveLength(0);
    const grants = await withTenant(TENANT_B, () => sbp.listGrants());
    expect(grants).toHaveLength(0);
    const own = await withTenant(TENANT_W306, async () => {
      const row = await sbpStore.findSbpGrantByCode("SBP-GRANT-EQ-01");
      return row!;
    });
    await expect(
      withTenant(TENANT_B, () => sbp.grantSchedule(own.id)),
    ).rejects.toMatchObject({ code: "SBP_GRANT_NOT_FOUND" });
    await expect(
      withTenant(TENANT_B, () => sbp.recognizeGrant(own.id, {}, ACTOR)),
    ).rejects.toMatchObject({ code: "SBP_GRANT_NOT_FOUND" });
    await expect(
      withTenant(TENANT_B, () => sbp.forfeitGrant(own.id, {}, ACTOR)),
    ).rejects.toMatchObject({ code: "SBP_GRANT_NOT_FOUND" });
    await expect(
      withTenant(TENANT_B, () =>
        sbp.remeasureGrant(
          own.id,
          { measurementDate: "2026-07-31", newFairValue: "100.0000", evidence: "the neighbor's attempt" },
          ACTOR,
        ),
      ),
    ).rejects.toMatchObject({ code: "SBP_GRANT_NOT_FOUND" });
    // the engine's own journals: ZERO sbp journals on the neighbor
    expect(await sbpJournalCount(TENANT_B)).toBe(0);
  });
});
