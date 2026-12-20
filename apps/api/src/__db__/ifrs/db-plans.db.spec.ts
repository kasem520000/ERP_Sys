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
import { DbPlansService } from "../../modules/ifrs/application/db-plans-service";
import {
  DbPlanAssumptionsMissingError,
  DbPlanCurrencyUnsupportedError,
  DbPlanStatusInvalidError,
  DbRunCodeConflictError,
  DbRunEvidenceRequiredError,
  DbRunNoOpError,
} from "../../modules/ifrs/domain/ifrs-errors";
import * as dbPlansStore from "../../modules/ifrs/infrastructure/db-plans.store";

/**
 * PHASE-067 (W-307 — T-06, CR-43, L2-08/IAS 19) · `db-plans.db.spec` —
 * **THE DEFINED-BENEFIT PLANS** on real PostgreSQL 16 (the phase doc
 * §2.3/§6.4's own letter — the plan register [the benefit formula per
 * plan] + **THE NET-DB-LIABILITY COMPUTATION** + **THE READ-ONLY PAYROLL
 * EOS RECONCILIATION**, proven end-to-end over the REAL 0262 trio + the
 * standing PostingService; the sbp W-306 db-spec precedent verbatim):
 *
 * - L1 **THE FIRST RUN** — the plan register (the benefit formula + the
 *   presentation currency + the wind-down ladder) + the assumption
 *   consumed READ-ONLY (the W-308 seam) + the first valuation run's
 *   **G-87 SERVICE+INTEREST JOURNAL** on the engine's OWN journals (DR
 *   the service expense 5900 / CR the DB liability 2130, both legs the
 *   SAME amount) + the append-only run row (COMPLETED ⇔ journal, the
 *   frozen assumptions snapshot);
 * - L2 **THE SECOND RUN — BOTH ARMS** (the opening from the engine's OWN
 *   journal fold): the P&L journal (DR 5900 service + DR 5240 net
 *   interest / CR 2130 the total) + **THE REMEASUREMENT JOURNAL — THE
 *   EQUITY RESERVE** (DR the reserve 3100 / CR the liability — the
 *   actuarial LOSS lands in the reserve, NEVER P&L) + the liability
 *   fold == the measured closing DBO EXACTLY;
 * - L3 **THE GAIN ARM** — the closing below the P&L-explained position
 *   (DR the liability / CR the reserve) + the reserve fold nets the
 *   loss against the gain;
 * - L4 **THE POSITION VIEW + THE READ-ONLY PAYROLL EOS RECONCILIATION**
 *   (D-16 — the feed, never a duplication): the 029/046 eosb_calculations
 *   register's LATEST row per employee (the 046 computation evidence —
 *   the sanctioned fixture path) presented alongside the plan's
 *   journal-fold position + the reconciliation delta; the payroll rows
 *   UNCHANGED by the view (the read-only law);
 * - L5 **THE D-05 EVIDENCE PACK** — the run without its cited valuation
 *   report refuses typed (ZERO journals + ZERO run rows);
 * - L6 the floors (the DRAFT-plan run refusal + the missing-assumption
 *   seam + the single-currency law + the no-op + the code conflict + the
 *   wind-down ladder: an ACTIVE plan refuses RETIRED, closes, then
 *   retires; the DRAFT-only direct retire);
 * - L7 **THE RLS TEETH (A2/A7)**: the neighbor tenant reads ZERO rows
 *   on every surface; the foreign id is the honest not-found; ZERO
 *   db_plan journals on the neighbor.
 */

/** The DEDICATED tenant (the W-306 engine precedent — never pollute shared goldens). */
const TENANT_W307 = "30700606-0606-4607-8607-307060606070";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const dbPlans = new DbPlansService(audit, posting);

/** The G-87 purpose set's own fixture mapping (the tenant's own mapping
 * act — every leg its own account so the line-shape assertion reads the
 * engine's own journals by account code; the service cost on the
 * other-expenses leaf [the sbp-expense precedent], the net interest on
 * the standing chart's financing-cost leaf [bank charges], the DB
 * liability on the accrued-expenses leaf [the sbp-liability precedent],
 * the OCI-style remeasurement reserve on the capital leaf [the equity
 * reserve — the G-86 equity-reserve precedent]). */
const PURPOSE_ACCOUNTS: ReadonlyArray<readonly [string, string]> = [
  ["DB_SERVICE_EXPENSE", "5900"],
  ["DB_NET_INTEREST_EXPENSE", "5240"],
  ["DB_LIABILITY", "2130"],
  ["DB_REMEASUREMENT_RESERVE", "3100"],
];

interface JournalLineRow {
  line_no: number;
  account_code: string;
  direction: string;
  amount: string;
  operation: string;
}

/** The engine's own DB-plan journals (the su-side read — the sbp
 * combinationJournalLines helper precedent, re-bound to this wave's
 * source type). */
async function dbPlanJournalLines(planId?: string): Promise<JournalLineRow[]> {
  const client = await su();
  const result = await client.query<JournalLineRow>(
    `SELECT l.line_no, a.code AS account_code, l.direction, l.amount::text AS amount,
            e.operation
     FROM journal_entries e
     JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
     JOIN accounts a ON a.id = l.account_id AND a.tenant_id = e.tenant_id
     WHERE e.tenant_id = $1 AND e.source_type = 'db_plan'
       AND ($2::uuid IS NULL OR e.source_id = $2::uuid)
     ORDER BY e.entry_date, e.created_at, e.id, l.line_no`,
    [TENANT_W307, planId ?? null],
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

function dbPlanJournalCount(tenant: string = TENANT_W307): Promise<number> {
  return countRows(
    `SELECT COUNT(*)::text AS count FROM journal_entries WHERE tenant_id = $1 AND source_type = 'db_plan'`,
    [tenant],
  );
}

let mainPlanId = "";
let usdPlanId = "";
let noAsmPlanId = "";
let noOpPlanId = "";
let draftPlanId = "";

beforeAll(async () => {
  // The accounting fixture boots the suite db + the ACTOR/APPROVER user
  // rows (the audit trail's own FK floor — the W-306 precedent).
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W307 (the defined-benefit plans)', 'مستأجر خطط المزايا المحددة', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W307],
  );
  await su0.end();

  await withTenant(TENANT_W307, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    // THE G-87 PURPOSE SET maps at the tenant's own act (the tenant's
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
    // The fiscal year covering the whole fixture (every as-of date sits
    // in OPEN REGULAR periods).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    // THE PAYROLL EOS FIXTURES (the 029/046 registers' OWN rows — the
    // sanctioned insert paths; the D-16 feed's own data, seeded exactly
    // once and NEVER written by this family): two employees, the first
    // carrying TWO calculation rows (the LATEST per employee is the
    // feed's own arm — the DISTINCT ON fold), the second one.
    const { insertEmployee } = await import("../../modules/payroll/infrastructure/payroll.store");
    const employeeA = await insertEmployee({
      code: "EMP-W307-A",
      name: "the W-307 plan member A",
      nameAr: "عضو الخطة أ",
      hireDate: "2019-07-01",
      contractType: "FULL_TIME",
      basicSalary: "9000.0000",
      createdBy: ACTOR,
    });
    const employeeB = await insertEmployee({
      code: "EMP-W307-B",
      name: "the W-307 plan member B",
      nameAr: "عضو الخطة ب",
      hireDate: "2020-02-01",
      contractType: "FULL_TIME",
      basicSalary: "6000.0000",
      createdBy: ACTOR,
    });
    const { insertEosbCalculation } = await import(
      "../../modules/payroll/infrastructure/statutory.store"
    );
    await insertEosbCalculation({
      employeeId: employeeA.id,
      kind: "TERMINATION",
      serviceYears: "7.00",
      tierBreakdown: [{ from: 0, to: 5, days: 15 }, { from: 5, to: null, days: 30 }],
      wageBaseSnapshot: { eosBase: "9000.0000" },
      entitlementAmount: "135000.0000",
      provisionBalance: "100000.0000",
      delta: "35000.0000",
      entryDate: "2026-06-30",
      createdBy: ACTOR,
    });
    await insertEosbCalculation({
      employeeId: employeeA.id,
      kind: "PERIOD_TRUE_UP",
      serviceYears: "7.50",
      tierBreakdown: [{ from: 0, to: 5, days: 15 }, { from: 5, to: null, days: 30 }],
      wageBaseSnapshot: { eosBase: "10000.0000" },
      entitlementAmount: "150000.0000",
      provisionBalance: "120000.0000",
      delta: "30000.0000",
      entryDate: "2026-09-30",
      createdBy: ACTOR,
    });
    await insertEosbCalculation({
      employeeId: employeeB.id,
      kind: "PERIOD_TRUE_UP",
      serviceYears: "6.50",
      tierBreakdown: [{ from: 0, to: 5, days: 15 }, { from: 5, to: null, days: 30 }],
      wageBaseSnapshot: { eosBase: "6230.7692" },
      entitlementAmount: "40500.0000",
      provisionBalance: "30000.0000",
      delta: "10500.0000",
      entryDate: "2026-09-30",
      createdBy: ACTOR,
    });
    // THE MAIN PLAN — the benefit formula per plan (the register
    // computes, it never advises) + the presentation currency.
    const mainPlan = await dbPlans.createPlan(
      {
        code: "DB-PLAN-01",
        name: "the end-of-service defined-benefit plan",
        nameAr: "خطة نهاية الخدمة ذات المنافع المحددة",
        description: "the fixture plan over the payroll EOS benefit base",
        benefitFormula: "one month of final salary per year of service",
        currencyCode: "SAR",
      },
      ACTOR,
    );
    mainPlanId = (await dbPlans.activatePlan(mainPlan.id, ACTOR)).id;
    // THE CONSUMED ASSUMPTION (the ACTIVE version — the versioned
    // register's authoring act lands at W-308; the plain row-writer is
    // the store's own door, the spec fixture's sanctioned path).
    await dbPlansStore.insertActuarialAssumption({
      code: "DB-ASM-01",
      planId: mainPlanId,
      effectiveFrom: "2026-01-01",
      discountRate: "0.050000",
      salaryGrowthRate: "0.040000",
      mortalityTable: "the Society of Actuaries 2012 table — KSA",
      turnoverRate: "0.080000",
      sourceEvidence: "the actuarial valuation report 2026-01",
      createdBy: ACTOR,
    });
    // THE FLOOR FIXTURE PLANS — the USD plan (the single-currency law),
    // the no-assumption plan (the W-308 seam), the no-op plan (carrying
    // its own assumption), the DRAFT plan (the never-activated arm).
    const usdPlan = await dbPlans.createPlan(
      {
        code: "DB-PLAN-USD",
        name: "the dollar-presented plan",
        nameAr: null,
        description: "the single-currency law's own fixture",
        benefitFormula: "two weeks of final salary per year of service",
        currencyCode: "USD",
      },
      ACTOR,
    );
    usdPlanId = (await dbPlans.activatePlan(usdPlan.id, ACTOR)).id;
    const noAsmPlan = await dbPlans.createPlan(
      {
        code: "DB-PLAN-NOASM",
        name: "the assumption-less plan",
        nameAr: null,
        description: "the W-308 seam's own fixture",
        benefitFormula: "one month of final salary per year of service",
        currencyCode: "SAR",
      },
      ACTOR,
    );
    noAsmPlanId = (await dbPlans.activatePlan(noAsmPlan.id, ACTOR)).id;
    const noOpPlan = await dbPlans.createPlan(
      {
        code: "DB-PLAN-NOOP",
        name: "the zero-movement plan",
        nameAr: null,
        description: "the no-op refusal's own fixture",
        benefitFormula: "one month of final salary per year of service",
        currencyCode: "SAR",
      },
      ACTOR,
    );
    noOpPlanId = (await dbPlans.activatePlan(noOpPlan.id, ACTOR)).id;
    await dbPlansStore.insertActuarialAssumption({
      code: "DB-ASM-NOOP",
      planId: noOpPlanId,
      effectiveFrom: "2026-01-01",
      discountRate: "0.050000",
      salaryGrowthRate: "0.040000",
      mortalityTable: "the Society of Actuaries 2012 table — KSA",
      turnoverRate: "0.080000",
      sourceEvidence: "the actuarial valuation report 2026-01 (the no-op fixture)",
      createdBy: ACTOR,
    });
    const draftPlan = await dbPlans.createPlan(
      {
        code: "DB-PLAN-DRAFT",
        name: "the never-activated plan",
        nameAr: null,
        description: "the DRAFT-plan floor's own fixture",
        benefitFormula: "one month of final salary per year of service",
        currencyCode: "SAR",
      },
      ACTOR,
    );
    draftPlanId = draftPlan.id;
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-067 W-307 L1 — THE FIRST RUN (the register + the G-87 service+interest journal)", () => {
  it("the plan register lands DRAFT → ACTIVE with the benefit formula + the first run posts THE G-87 SERVICE+INTEREST JOURNAL through the standing engine", async () => {
    // THE FIRST RUN — the opening zero (the plan's first valuation):
    // the actuary's sourced service cost 100,000 + the measured closing
    // DBO 100,000 (the D-05 evidence law — the cited valuation report).
    const first = await withTenant(TENANT_W307, () =>
      dbPlans.runValuation(
        mainPlanId,
        {
          code: "DB-RUN-01",
          asOf: "2026-03-31",
          serviceCost: "100000.0000",
          closingDbO: "100000.0000",
          evidence: "the actuarial valuation report 2026-03 (the actuary's measured figures)",
        },
        ACTOR,
      ),
    );
    // the net interest on a zero opening is zero — the P&L journal
    // carries the service leg alone (the two-line shape)
    expect(first.computation).toMatchObject({
      openingDbLiability: "0.0000",
      serviceCost: "100000.0000",
      netInterest: "0.0000",
      remeasurement: "0.0000",
      remeasurementDirection: "NONE",
      closingDbO: "100000.0000",
    });
    expect(first.pnlJournalEntryId).not.toBeNull();
    expect(first.remeasureJournalEntryId).toBeNull();
    // THE APPEND-ONLY RUN ROW — COMPLETED ⇔ the engine journal present +
    // the frozen assumptions snapshot (the consumed ACTIVE version)
    expect(first.run).toMatchObject({
      code: "DB-RUN-01",
      status: "COMPLETED",
      serviceCost: "100000.0000",
      netInterest: "0.0000",
      remeasurement: "0.0000",
    });
    expect(first.run.journalId).toBe(first.pnlJournalEntryId);
    expect(first.run.assumptionsSnapshot).toMatchObject({
      assumptionsCode: "DB-ASM-01",
      discountRate: "0.050000",
      mortalityTable: "the Society of Actuaries 2012 table — KSA",
      sourceEvidence: "the actuarial valuation report 2026-01",
    });
    // THE G-87 SERVICE+INTEREST JOURNAL — asserted on the ENGINE'S OWN
    // journals (by account code): DR the service expense / CR the DB
    // liability, both legs the SAME amount, Σ DR == Σ CR EXACTLY
    expect(await dbPlanJournalCount()).toBe(1);
    const lines = await dbPlanJournalLines(mainPlanId);
    expect(
      lines.map((line) => `${line.direction} ${line.account_code} ${line.amount}`),
    ).toEqual(["DEBIT 5900 100000.0000", "CREDIT 2130 100000.0000"]);
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(100_000);
    expect(credits).toBe(100_000);
    // THE PLANS BOARD — the register listing with the run counts
    const board = await withTenant(TENANT_W307, () => dbPlans.listPlans());
    const own = board.find((row) => row.id === mainPlanId);
    expect(own).toMatchObject({
      code: "DB-PLAN-01",
      status: "ACTIVE",
      benefitFormula: "one month of final salary per year of service",
      runCount: 1,
    });
  });
});

describe("PHASE-067 W-307 L2 — THE SECOND RUN (both G-87 arms + the opening fold)", () => {
  it("the opening from the ENGINE'S OWN JOURNALS + the P&L journal (service + interest) + THE REMEASUREMENT JOURNAL INTO THE EQUITY RESERVE (never P&L)", async () => {
    const second = await withTenant(TENANT_W307, () =>
      dbPlans.runValuation(
        mainPlanId,
        {
          code: "DB-RUN-02",
          asOf: "2026-06-30",
          serviceCost: "120000.0000",
          closingDbO: "250000.0000",
          evidence: "the actuarial valuation report 2026-06",
        },
        ACTOR,
      ),
    );
    // the net interest 100,000 × 5% = 5,000; the remeasurement residual
    // 250,000 − 100,000 − 120,000 − 5,000 = 25,000 (a LOSS)
    expect(second.computation).toMatchObject({
      openingDbLiability: "100000.0000",
      netInterest: "5000.0000",
      remeasurement: "25000.0000",
      remeasurementDirection: "LOSS",
    });
    // BOTH G-87 journals — the P&L arm (run_2) + the equity-reserve arm
    // (remeasure_1)
    expect(second.pnlJournalEntryId).not.toBeNull();
    expect(second.remeasureJournalEntryId).not.toBeNull();
    expect(await dbPlanJournalCount()).toBe(3);
    const lines = await dbPlanJournalLines(mainPlanId);
    expect(
      lines.map((line) => `${line.direction} ${line.account_code} ${line.amount}`),
    ).toEqual([
      "DEBIT 5900 100000.0000",
      "CREDIT 2130 100000.0000",
      "DEBIT 5900 120000.0000",
      "DEBIT 5240 5000.0000",
      "CREDIT 2130 125000.0000",
      "DEBIT 3100 25000.0000",
      "CREDIT 2130 25000.0000",
    ]);
    // Σ DR == Σ CR EXACTLY across the plan's own journals (100,000 +
    // 125,000 + 25,000)
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(250_000);
    expect(credits).toBe(250_000);
    // THE LIABILITY FOLD — the engine's OWN journals carry the position
    // to the measured closing DBO EXACTLY (100,000 + 125,000 + 25,000)
    const fold = await withTenant(TENANT_W307, () =>
      dbPlansStore.foldDbPlanPosition(mainPlanId),
    );
    expect(fold.liabilityCarrying).toBe("250000.0000");
    expect(fold.serviceRecognized).toBe("220000.0000");
    expect(fold.interestRecognized).toBe("5000.0000");
    // the reserve carries the equity convention (CR − DR): the LOSS arm
    // debits it — the honest DEBIT balance (the accumulated
    // remeasurement loss in the reserve)
    expect(fold.reserveCarrying).toBe("-25000.0000");
    expect(fold.runCount).toBe(2);
    expect(fold.remeasureCount).toBe(1);
  });
});

describe("PHASE-067 W-307 L3 — THE GAIN ARM (the remeasurement reserve nets the loss against the gain)", () => {
  it("the closing below the P&L-explained position — DR the liability / CR THE EQUITY RESERVE", async () => {
    const third = await withTenant(TENANT_W307, () =>
      dbPlans.runValuation(
        mainPlanId,
        {
          code: "DB-RUN-03",
          asOf: "2026-09-30",
          serviceCost: "60000.0000",
          closingDbO: "300000.0000",
          evidence: "the actuarial valuation report 2026-09",
        },
        ACTOR,
      ),
    );
    // the interest 250,000 × 5% = 12,500; the residual
    // 300,000 − 250,000 − 60,000 − 12,500 = −22,500 (a GAIN)
    expect(third.computation).toMatchObject({
      netInterest: "12500.0000",
      remeasurement: "-22500.0000",
      remeasurementDirection: "GAIN",
    });
    const lines = await dbPlanJournalLines(mainPlanId);
    expect(
      lines.map((line) => `${line.direction} ${line.account_code} ${line.amount}`),
    ).toEqual([
      "DEBIT 5900 100000.0000",
      "CREDIT 2130 100000.0000",
      "DEBIT 5900 120000.0000",
      "DEBIT 5240 5000.0000",
      "CREDIT 2130 125000.0000",
      "DEBIT 3100 25000.0000",
      "CREDIT 2130 25000.0000",
      "DEBIT 5900 60000.0000",
      "DEBIT 5240 12500.0000",
      "CREDIT 2130 72500.0000",
      "DEBIT 2130 22500.0000",
      "CREDIT 3100 22500.0000",
    ]);
    // THE RESERVE FOLD — the equity convention (CR − DR): the loss net
    // of the gain (−25,000 + 22,500) carries as the honest DEBIT balance
    const fold = await withTenant(TENANT_W307, () =>
      dbPlansStore.foldDbPlanPosition(mainPlanId),
    );
    expect(fold.liabilityCarrying).toBe("300000.0000");
    expect(fold.reserveCarrying).toBe("-2500.0000");
    expect(fold.runCount).toBe(3);
    expect(fold.remeasureCount).toBe(2);
    // the append-only ledger's own head — the latest run by as-of
    const latest = await withTenant(TENANT_W307, () =>
      dbPlansStore.findLatestActuarialRun(mainPlanId),
    );
    expect(latest).toMatchObject({ code: "DB-RUN-03", asOf: "2026-09-30" });
  });
});

describe("PHASE-067 W-307 L4 — THE POSITION VIEW + THE READ-ONLY PAYROLL EOS RECONCILIATION (D-16)", () => {
  it("the journal-fold position + the 029/046 register's OWN feed (the LATEST row per employee) + the reconciliation delta — the payroll rows UNCHANGED", async () => {
    const eosbBefore = await countRows(
      `SELECT COUNT(*)::text AS count FROM eosb_calculations WHERE tenant_id = $1`,
      [TENANT_W307],
    );
    const entitlementBefore = await countRows(
      `SELECT COALESCE(SUM(entitlement_amount), 0)::text AS count FROM (
         SELECT DISTINCT ON (employee_id) employee_id, entitlement_amount
         FROM eosb_calculations WHERE tenant_id = $1
         ORDER BY employee_id, created_at DESC, id DESC
       ) latest`,
      [TENANT_W307],
    );
    // THE POSITION VIEW — the folds over the engine's OWN journals + the
    // read-only payroll EOS feed
    const view = await withTenant(TENANT_W307, () => dbPlans.planPosition(mainPlanId));
    expect(view).toMatchObject({
      planCode: "DB-PLAN-01",
      benefitFormula: "one month of final salary per year of service",
      currencyCode: "SAR",
      status: "ACTIVE",
      netDbLiability: "300000.0000",
      serviceRecognized: "280000.0000",
      interestRecognized: "17500.0000",
      remeasurementReserve: "-2500.0000",
      runCount: 3,
      latestRun: {
        code: "DB-RUN-03",
        asOf: "2026-09-30",
        serviceCost: "60000.0000",
        netInterest: "12500.0000",
        remeasurement: "-22500.0000",
        journalId: view.latestRun!.journalId,
      },
      // **THE READ-ONLY PAYROLL EOS FEED** — the LATEST row per employee
      // (member A's PERIOD_TRUE_UP 150,000 supersedes its TERMINATION
      // 135,000; member B's 40,500)
      payrollEosFeed: {
        employeeCount: 2,
        entitlementTotal: "190500.0000",
        provisionTotal: "150000.0000",
      },
      // the honest two-sided delta the auditor explains (never a forced
      // equality): 300,000 − 190,500
      reconciliationDelta: "109500.0000",
    });
    expect(Number(entitlementBefore)).toBe(190_500);
    // THE READ-ONLY LAW — the payroll rows are UNCHANGED by the view
    // (the feed, never a duplication: no payroll write, ever)
    const eosbAfter = await countRows(
      `SELECT COUNT(*)::text AS count FROM eosb_calculations WHERE tenant_id = $1`,
      [TENANT_W307],
    );
    expect(eosbAfter).toBe(eosbBefore);
    // the position view reads on every register state (the board + the
    // plan read)
    const plan = await withTenant(TENANT_W307, () => dbPlans.plan(mainPlanId));
    expect(plan.runCount).toBe(3);
  });
});

describe("PHASE-067 W-307 L5 — THE D-05 EVIDENCE PACK (no run without its cited valuation report)", () => {
  it("the run without its cited source refuses typed — ZERO journals, ZERO run rows", async () => {
    const journalsBefore = await dbPlanJournalCount();
    const runsBefore = await countRows(
      `SELECT COUNT(*)::text AS count FROM actuarial_runs WHERE tenant_id = $1`,
      [TENANT_W307],
    );
    await expect(
      withTenant(TENANT_W307, () =>
        dbPlans.runValuation(
          mainPlanId,
          {
            code: "DB-RUN-04",
            asOf: "2026-12-31",
            serviceCost: "50000.0000",
            closingDbO: "360000.0000",
            evidence: "   ",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(DbRunEvidenceRequiredError);
    expect(await dbPlanJournalCount()).toBe(journalsBefore);
    expect(
      await countRows(`SELECT COUNT(*)::text AS count FROM actuarial_runs WHERE tenant_id = $1`, [
        TENANT_W307,
      ]),
    ).toBe(runsBefore);
  });
});

describe("PHASE-067 W-307 L6 — the floors (the honest refusals with ZERO residue)", () => {
  it("the DRAFT-plan run refusal + the missing-assumption seam + the single-currency law + the no-op + the code conflict", async () => {
    const journalsBefore = await dbPlanJournalCount();
    // THE DRAFT PLAN — the valuation runs compute only on the ACTIVE
    // register
    await expect(
      withTenant(TENANT_W307, () =>
        dbPlans.runValuation(
          draftPlanId,
          {
            code: "DB-RUN-DRAFT",
            asOf: "2026-06-30",
            serviceCost: "1000.0000",
            closingDbO: "1000.0000",
            evidence: "the never-active run",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(DbPlanStatusInvalidError);
    // THE W-308 SEAM — a plan with no ACTIVE assumption version refuses
    // typed (never a guessed rate)
    await expect(
      withTenant(TENANT_W307, () =>
        dbPlans.runValuation(
          noAsmPlanId,
          {
            code: "DB-RUN-NOASM",
            asOf: "2026-06-30",
            serviceCost: "1000.0000",
            closingDbO: "1000.0000",
            evidence: "the assumption-less run",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(DbPlanAssumptionsMissingError);
    // THE SINGLE-CURRENCY LAW — the USD-presented plan refuses (the
    // G-87 journals post at base, never a guessed rate)
    await expect(
      withTenant(TENANT_W307, () =>
        dbPlans.runValuation(
          usdPlanId,
          {
            code: "DB-RUN-USD",
            asOf: "2026-06-30",
            serviceCost: "1000.0000",
            closingDbO: "1000.0000",
            evidence: "the dollar run",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(DbPlanCurrencyUnsupportedError);
    // THE NO-OP REFUSAL — a zero-movement run never posts
    await expect(
      withTenant(TENANT_W307, () =>
        dbPlans.runValuation(
          noOpPlanId,
          {
            code: "DB-RUN-NOOP",
            asOf: "2026-06-30",
            serviceCost: "0.0000",
            closingDbO: "0.0000",
            evidence: "the zero-movement run",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(DbRunNoOpError);
    // THE CODE CONFLICT — the append-only ledger's own uq floor
    await expect(
      withTenant(TENANT_W307, () =>
        dbPlans.runValuation(
          mainPlanId,
          {
            code: "DB-RUN-01",
            asOf: "2026-12-31",
            serviceCost: "1.0000",
            closingDbO: "1.0000",
            evidence: "the conflicting-code run",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(DbRunCodeConflictError);
    expect(await dbPlanJournalCount()).toBe(journalsBefore);
  });

  it("THE WIND-DOWN LADDER — an ACTIVE plan refuses RETIRED, closes, then retires; the DRAFT-only direct retire", async () => {
    // the main plan carries its posted runs — an ACTIVE plan never
    // retires directly (close first)
    await expect(
      withTenant(TENANT_W307, () => dbPlans.retirePlan(mainPlanId, ACTOR)),
    ).rejects.toBeInstanceOf(DbPlanStatusInvalidError);
    const closed = await withTenant(TENANT_W307, () => dbPlans.closePlan(mainPlanId, ACTOR));
    expect(closed.status).toBe("CLOSED");
    // a CLOSED plan accepts no new runs
    await expect(
      withTenant(TENANT_W307, () =>
        dbPlans.runValuation(
          mainPlanId,
          {
            code: "DB-RUN-CLOSED",
            asOf: "2026-12-31",
            serviceCost: "1.0000",
            closingDbO: "300001.0000",
            evidence: "the closed-register run",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(DbPlanStatusInvalidError);
    const retired = await withTenant(TENANT_W307, () => dbPlans.retirePlan(mainPlanId, ACTOR));
    expect(retired.status).toBe("RETIRED");
    // the position view still reads on the RETIRED register (the
    // journals are the facts)
    const view = await withTenant(TENANT_W307, () => dbPlans.planPosition(mainPlanId));
    expect(view.status).toBe("RETIRED");
    expect(view.netDbLiability).toBe("300000.0000");
    // the never-activated DRAFT retires directly (the honest close-out)
    const draftRetired = await withTenant(TENANT_W307, () =>
      dbPlans.retirePlan(draftPlanId, ACTOR),
    );
    expect(draftRetired.status).toBe("RETIRED");
  });
});

describe("PHASE-067 W-307 L7 — THE RLS TEETH (A2/A7)", () => {
  it("the neighbor tenant's plane reads ZERO rows on every surface; the foreign id is the honest not-found; ZERO db_plan journals on the neighbor", async () => {
    // the boards
    const plans = await withTenant(TENANT_B, () => dbPlans.listPlans());
    expect(plans).toHaveLength(0);
    // the foreign id — the honest not-found on every act surface (A7:
    // unknown and foreign render identically under RLS)
    await expect(
      withTenant(TENANT_B, () => dbPlans.plan(mainPlanId)),
    ).rejects.toMatchObject({ code: "DB_PLAN_NOT_FOUND" });
    await expect(
      withTenant(TENANT_B, () => dbPlans.planPosition(mainPlanId)),
    ).rejects.toMatchObject({ code: "DB_PLAN_NOT_FOUND" });
    await expect(
      withTenant(TENANT_B, () =>
        dbPlans.runValuation(
          mainPlanId,
          {
            code: "DB-RUN-NEIGHBOR",
            asOf: "2026-06-30",
            serviceCost: "1000.0000",
            closingDbO: "1000.0000",
            evidence: "the neighbor's attempt",
          },
          ACTOR,
        ),
      ),
    ).rejects.toMatchObject({ code: "DB_PLAN_NOT_FOUND" });
    await expect(
      withTenant(TENANT_B, () => dbPlans.closePlan(mainPlanId, ACTOR)),
    ).rejects.toMatchObject({ code: "DB_PLAN_NOT_FOUND" });
    // ZERO db_plan journals on the neighbor
    expect(await dbPlanJournalCount(TENANT_B)).toBe(0);
    // the neighbor's own payroll EOS feed is its own (zero rows — the
    // read-only probe is RLS-scoped by construction)
    const feed = await withTenant(TENANT_B, () => dbPlansStore.foldPayrollEosFeed());
    expect(feed.employeeCount).toBe(0);
    expect(feed.entitlementTotal).toBe("0");
  });
});
