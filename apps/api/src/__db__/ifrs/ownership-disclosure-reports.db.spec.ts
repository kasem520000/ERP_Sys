import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ACTOR,
  APPROVER,
  ensureApprover,
  manualSpec,
  newDocId,
  setupAccountingFixture,
  su,
  withTenant,
} from "../accounting/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { CombinationService } from "../../modules/ifrs/application/combination-service";
import { CombinationPostingService } from "../../modules/ifrs/application/combination-posting-service";
import { GoodwillService } from "../../modules/ifrs/application/goodwill-service";
import { CguService } from "../../modules/ifrs/application/cgu-service";
import { NciService } from "../../modules/ifrs/application/nci-service";
import { SbpService } from "../../modules/ifrs/application/sbp-service";
import { DbPlansService } from "../../modules/ifrs/application/db-plans-service";
import { ActuarialService } from "../../modules/ifrs/application/actuarial-service";
import { XbrlService } from "../../modules/ifrs/application/xbrl-service";
import { FilesService } from "../../modules/files/application/files.service";
import { S3FilesStore } from "../../modules/files/infrastructure/s3-files.store";
import { fullContext, newRunService, ALL_KNOWN_PERMISSIONS } from "../reporting/fixtures";
import { REPORT_CONTRACTS } from "../../modules/reporting/registry";
import { validateRegistry } from "../../modules/reporting/registry/runtime";

/**
 * PHASE-067 (W-312 — T-11, D-14, CR-36) ·
 * `ownership-disclosure-reports.db.spec` — THE FIVE 067 DISCLOSURE
 * CONTRACTS' OWN ACCEPTANCE on real PostgreSQL 16 (the master plan's
 * W-312 row + the phase doc §4's five report keys, proven through the
 * REAL report engine on the ifrs module's own 0260…0264 registers):
 * the FIVE contracts — `ifrs.combination-note` · `ifrs.sbp.expense` ·
 * `ifrs.db-plan-position` · `ifrs.nci.statement` ·
 * `ifrs.xbrl.validation` — ALL tenant-plane, ALL on
 * ifrs.disclosures.read (the 0253-seeded key — NO new key; ten
 * contracts on the ONE key, the widest one-key family), the registry
 * 169 → 174 + the §13 window 70 → 75 (the FIVE 067 ifrs data-source
 * modules registering at their own consecutive slots 71…75).
 *
 * The world (built through the REAL services — the demo-of-record
 * discipline, the W-295 precedent): the W-310 acquisition fixture
 * VERBATIM (the group + the 80%-owned acquiree member + the frozen
 * W-304 worksheet [assets 4,700,000 · liabilities 1,000,000 · net
 * 3,700,000] + the PARTIAL election at NCI 20% → the G-85 posting
 * through the standing engine with goodwill 7,540,000 into the 066
 * register + the acquisition-time consolidation entry + the
 * LIABILITY-class contingent consideration at fair value 500,000) +
 * the NCI formalization (the acquiree's 20% complement, DR-006) + the
 * W-306 SBP pair (the equity-settled plan with its 4-month grant and
 * two recognized slices + the cash-settled phantom plan with its
 * unstarted grant — the honest zero-recognized arm) + the W-307/W-308
 * DB plan (the ACTIVE versioned assumptions + the first valuation run:
 * service 100,000 → the DBO 100,000 at a zero opening, the G-87 shape)
 * + the W-311 XBRL pair (the fully-mapped income statement — the
 * January entries through the standing engine + both line mappings
 * ACTIVE → the COMPLETED tagged-fact run) + the payroll EOS feed row.
 *
 * - S1 THE REGISTRATION: the FIVE contracts validate against the boot
 *   rule's known-permission catalog (registry 169 → 174; the window
 *   70 → 75 — the five 067 ifrs data-source modules register at
 *   71…75; all five tenant-plane on ifrs.disclosures.read);
 * - S2 THE COMBINATION NOTE: the posted combination's own row (the
 *   consideration breakdown + the PPA fold + the contingent carrying +
 *   the goodwill landing 7,540,000 from the 066 register's own gross +
 *   the consolidation entry's own journal entry no) + the vocabulary +
 *   fold-law assertions PASS;
 * - S3 THE SBP EXPENSE: both grants render with the schedule's own
 *   recognized/remaining split (the equity grant's two posted slices;
 *   the cash grant's honest zero-recognized arm) + the conservation +
 *   vocabulary laws PASS;
 * - S4 THE DB-PLAN POSITION: the plan's own position row (the DBO fold
 *   + the service/interest split + the ACTIVE assumptions + the
 *   read-only payroll EOS feed + the reconciliation delta) + the
 *   vocabulary + delta-law assertions PASS;
 * - S5 THE NCI STATEMENT: the ownership register's rows (the formalized
 *   20% complement + the honest NULLs) + the partial-goodwill
 *   consistency verdicts (CONSISTENT on both planes) + the honest
 *   split-absence without anchors + the 034 machinery's own typed
 *   not-found when anchored to a period with no COMPLETED run (the
 *   honest never-a-fabricated-fold law) + the complement + verdict +
 *   split-tie laws PASS;
 * - S6 THE XBRL VALIDATION: the COMPLETED run's own row (the frozen
 *   counts — zero unmapped + zero failing) + the export posture
 *   (EXPORTABLE, the latest run per statement) + the gate-law +
 *   statement-vocabulary assertions PASS;
 * - S7 THE PERMISSION FLOOR: a session without ifrs.disclosures.read
 *   is refused at the run seam (all five ride the one key);
 * - S8 THE TENANT-ISOLATION FLOOR: the empty neighbor tenant renders
 *   the honest empty registers on every one of the five contracts
 *   (RLS by construction).
 */

/** The DEDICATED tenant (the W-295…W-311 precedent — never pollute shared goldens). */
const TENANT_W312 = "31200710-0710-4710-8710-312070707070";
/** The isolation floor's own tenant — an EMPTY register by construction. */
const FOREIGN_TENANT = "31200710-0710-4710-8710-3120707070ff";
/** The acquiree member tenant (the 80%-owned consolidation member). */
const MEMBER_ACQUIREE = "31200710-0710-4710-8710-312070707101";

const WINDOW = { dateFrom: "2026-01-01", dateTo: "2026-12-31" };

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const combinations = new CombinationService(audit);
const goodwillService = new GoodwillService(audit);
const engine = new CombinationPostingService(audit, posting, goodwillService);
const cgus = new CguService(audit);
const nci = new NciService(audit);
const sbp = new SbpService(audit, posting);
const dbPlans = new DbPlansService(audit, posting);
const actuarial = new ActuarialService(audit);
const xbrl = new XbrlService(audit, new FilesService(new S3FilesStore()));

const runs = newRunService();

let groupId = "";
let acquireeEntityId = "";
let equityGrantId = "";
let cashGrantId = "";
let dbPlanId = "";
let januaryPeriodId = "";
let saleAccountId = "";
let rentAccountId = "";
let cashGlId = "";

/** The frozen W-304 acquisition fixture (the W-310 nci.db.spec golden
 * VERBATIM: assets 4,700,000 · liabilities 1,000,000 · net
 * identifiable assets 3,700,000 · consideration 10,500,000 — the
 * PARTIAL arm at NCI 20% implies goodwill 7,540,000 + the NCI_EQUITY
 * leg 740,000). */
const WORKSHEET_LINES = [
  {
    assetLiabilityType: "ASSET" as const,
    description: "the acquiree's PPE at fair value",
    carryingAmount: "3000000.0000",
    fairValue: "4200000.0000",
    sourceEvidence: "the independent appraisal report 2026-06",
  },
  {
    assetLiabilityType: "ASSET" as const,
    description: "the acquiree's trade receivables at fair value",
    carryingAmount: "480000.0000",
    fairValue: "500000.0000",
    sourceEvidence: "the aging + ECL study 2026-06",
  },
  {
    assetLiabilityType: "LIABILITY" as const,
    description: "the acquiree's bank loan at fair value",
    carryingAmount: "1000000.0000",
    fairValue: "1000000.0000",
    sourceEvidence: "the payoff statement 2026-07-01",
  },
];

/** The G-85/G-86/G-87 purpose set (the W-306/W-307/W-310 fixture
 * mappings together — every leg its own account so the three engines'
 * journals resolve). */
const PURPOSE_ACCOUNTS: ReadonlyArray<readonly [string, string]> = [
  ["ACQUISITION_ASSETS", "1140"],
  ["ACQUISITION_LIABILITIES", "2130"],
  ["GOODWILL", "1210"],
  ["BARGAIN_PURCHASE_GAIN", "4900"],
  ["CONSIDERATION_CASH", "1121"],
  ["CONSIDERATION_EQUITY", "3100"],
  ["CONSIDERATION_OTHER", "2140"],
  ["CONTINGENT_CONSIDERATION", "2120"],
  ["NCI_EQUITY", "3110"],
  ["SBP_EXPENSE", "5900"],
  ["SBP_EQUITY_RESERVE", "3100"],
  ["SBP_LIABILITY", "2130"],
  ["SBP_REMEASUREMENT_PNL", "4900"],
  ["DB_SERVICE_EXPENSE", "5900"],
  ["DB_NET_INTEREST_EXPENSE", "5240"],
  ["DB_LIABILITY", "2130"],
  ["DB_REMEASUREMENT_RESERVE", "3100"],
];

const OWNERSHIP_EVIDENCE =
  "the shareholders' agreement §7 + the share register extract 2026-06-30 (the official registrar)";

interface RunOutcome {
  readonly status: string;
  readonly result?: unknown;
}

async function runReport(
  reportKey: string,
  params: Record<string, unknown>,
): Promise<RunOutcome> {
  return withTenant(TENANT_W312, () =>
    runs.run({
      reportKey,
      params,
      ctx: fullContext(TENANT_W312, { userId: ACTOR, baseCurrency: "SAR" }),
    }),
  );
}

beforeAll(async () => {
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W312 (the ownership disclosure contracts)', 'مستأجر عقود الإفصاح عن الملكية', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'Tenant W312-foreign (empty)', 'مستأجر أجنبي فارغ', 'SAR', 'SA', 'Asia/Riyadh'),
       ($3, 'W312 acquiree member', 'العضو المُستحوذ عليه', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W312, FOREIGN_TENANT, MEMBER_ACQUIREE],
  );
  await su0.end();

  await withTenant(TENANT_W312, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertBranch } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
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
    const sales = await accounting.findAccountByCode("4100");
    const rent = await accounting.findAccountByCode("5210");
    const cash = await accounting.findAccountByCode("1111");
    if (sales === undefined || rent === undefined || cash === undefined) {
      throw new Error("the CoA template fixture accounts are missing");
    }
    saleAccountId = sales.id;
    rentAccountId = rent.id;
    cashGlId = cash.id;

    // THE FISCAL YEAR (the acquisition's open period + the XBRL run's
    // January anchor + the DB-plan valuation window).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    await insertBranch({
      code: "W312-HQ",
      name: "W312 Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });

    // (a) THE 034 MACHINERY'S OWN REGISTER — the group + the members
    // (the acquirer at 100% + the acquiree at 80%, the W-310 shape).
    const { insertGroup, insertGroupMember } = await import(
      "../../modules/consolidation/infrastructure/consolidation.store"
    );
    const group = await insertGroup({
      name: "W312 Group",
      nameAr: "مجموعة W312",
      baseCurrency: "SAR",
      fxTranslationMethod: "CLOSING_RATE",
      createdBy: null,
    });
    groupId = group.id;
    const owner = await insertGroupMember({
      groupId: group.id,
      memberTenantId: TENANT_W312,
      ownershipPercent: "100.0000",
      createdBy: null,
    });
    const acquiree = await insertGroupMember({
      groupId: group.id,
      memberTenantId: MEMBER_ACQUIREE,
      ownershipPercent: "80.0000",
      createdBy: null,
    });
    acquireeEntityId = acquiree.id;

    // (b) THE CGU (the goodwill landing's own target — the D-15
    // initial allocation window).
    const cgu = await cgus.createCgu(
      { code: "CGU-W312-01", name: "the W-312 acquiring unit", nameAr: "وحدة الاستحواذ" },
      ACTOR,
    );
    const activeCgu = await cgus.approveCgu(cgu.id, APPROVER);

    // (c) THE W-310 ACQUISITION FIXTURE VERBATIM — author + allocate +
    // approve + POST (the G-85 shape through the standing engine: the
    // goodwill 7,540,000 into the 066 register + the acquisition-time
    // consolidation entry + the COMPLETED flip with both links).
    const combination = await combinations.createCombination(
      {
        code: "W312-BUSCOM-01",
        acquirerEntityId: owner.id,
        acquireeEntityId: acquiree.id,
        acquisitionDate: "2026-07-01",
        description: "the W-312 fixture acquisition (the ownership disclosure pack)",
        cashConsideration: "8000000.0000",
        equityConsideration: "2000000.0000",
        otherConsideration: "0.0000",
        contingentConsiderationFv: "500000.0000",
        contingentClass: "LIABILITY" as const,
        contingentEvidence: "the earn-out agreement §4.2 (the SPA schedule B)",
        currencyCode: "SAR",
        nciPercentageAtAcquisition: "20",
        goodwillMethod: "PARTIAL" as const,
        sourceEvidence: "the SPA signed 2026-06-30 (the board resolution 2026-14)",
      },
      ACTOR,
    );
    for (const line of WORKSHEET_LINES) {
      await combinations.addAllocation(combination.id, line, ACTOR);
    }
    await combinations.approveCombination(combination.id, APPROVER);
    await engine.postCombination(combination.id, { cguId: activeCgu.id }, ACTOR);

    // (d) THE NCI FORMALIZATION — the acquiree's 20% complement (the
    // D-05 evidence law + the DR-006 complement law, the W-310 act).
    await nci.formalizeOwnership(
      acquiree.id,
      { nciPercentage: "20.0000", ownershipEvidence: OWNERSHIP_EVIDENCE },
      ACTOR,
    );

    // (e) THE SBP PAIR — the equity-settled plan (4 monthly slices;
    // two recognized through the G-86 engine) + the cash-settled
    // phantom plan (the unstarted grant — the honest zero arm).
    const { insertEmployee } = await import("../../modules/payroll/infrastructure/payroll.store");
    const employee = await insertEmployee({
      code: "EMP-W312-01",
      name: "the W-312 option holder",
      nameAr: "حامل الخيارات",
      hireDate: "2025-01-01",
      contractType: "FULL_TIME",
      basicSalary: "9000.0000",
      createdBy: ACTOR,
    });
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
    const activeEquityPlan = await sbp.activatePlan(equityPlan.id, ACTOR);
    const cashPlan = await sbp.createPlan(
      {
        code: "SBP-PLAN-CASH-01",
        name: "the SAR phantom-unit plan",
        nameAr: "خطة الوحدات الوهمية",
        description: "the cash-settled fixture plan",
        settlementType: "CASH_SETTLED",
        vestingMonths: 4,
        vestingConditions: [{ type: "SERVICE", description: "4 months of service" }],
      },
      ACTOR,
    );
    await sbp.activatePlan(cashPlan.id, ACTOR);
    const equityGrant = await sbp.issueGrant(
      {
        code: "SBP-GRANT-EQ-01",
        planId: activeEquityPlan.id,
        employeeId: employee.id,
        grantDate: "2026-03-01",
        units: "10000.0000",
        fairValuePerUnit: "12.500000",
        modelInputs: [
          {
            name: "share price at grant date",
            value: "12.500000",
            evidence: "the Tadawul closing quote 2026-03-01",
          },
          {
            name: "expected volatility",
            value: "0.280000",
            evidence: "the broker's historical study 2026-02",
          },
        ],
        evidence: "the board resolution 2026-07 (the grant minutes)",
      },
      ACTOR,
    );
    equityGrantId = equityGrant.id;
    const cashGrant = await sbp.issueGrant(
      {
        code: "SBP-GRANT-CASH-01",
        planId: cashPlan.id,
        employeeId: employee.id,
        grantDate: "2026-03-01",
        units: "5000.0000",
        fairValuePerUnit: "3.500000",
        modelInputs: [
          {
            name: "unit value at grant date",
            value: "3.500000",
            evidence: "the independent valuation letter 2026-03",
          },
        ],
        evidence: "the board resolution 2026-08 (the phantom units)",
      },
      ACTOR,
    );
    cashGrantId = cashGrant.id;
    await sbp.recognizeGrant(equityGrant.id, {}, ACTOR);
    await sbp.recognizeGrant(equityGrant.id, {}, ACTOR);
    // The D-06 conditions-tracking act (the [7] catch's fixture
    // completion — the S3 render's met/recorded conditions counts):
    // the PERFORMANCE condition recorded met through the real act
    // (the SERVICE condition never records — the machine's own law,
    // satisfied by the COMPLETED vesting period: 2 of 4 slices →
    // honestly unmet).
    await sbp.meetGrantCondition(
      equityGrant.id,
      { condition: "the EBITDA target of the year", metAt: "2026-05-31" },
      ACTOR,
    );

    // (f) THE PAYROLL EOS FEED ROW (the D-16 read-only feed — the
    // reconciliation delta's own right side).
    const { insertEosbCalculation } = await import(
      "../../modules/payroll/infrastructure/statutory.store"
    );
    await insertEosbCalculation({
      employeeId: employee.id,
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

    // (g) THE DB PLAN — the register + the ACTIVE versioned assumptions
    // (every rate sourced, D-05) + the first valuation run (the G-87
    // shape: service 100,000 → the DBO 100,000 at a zero opening).
    const plan = await dbPlans.createPlan(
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
    dbPlanId = (await dbPlans.activatePlan(plan.id, ACTOR)).id;
    const assumption = await actuarial.createAssumptionVersion(
      dbPlanId,
      {
        code: "DB-ASM-01",
        effectiveFrom: "2026-01-01",
        discountRate: "0.050000",
        salaryGrowthRate: "0.040000",
        mortalityTable: "the Society of Actuaries 2012 table — KSA",
        turnoverRate: "0.080000",
        sourceEvidence: "the actuarial valuation report 2026-01",
      },
      ACTOR,
    );
    await actuarial.activateAssumptionVersion(assumption.id, ACTOR);
    await dbPlans.runValuation(
      dbPlanId,
      {
        code: "DB-RUN-01",
        asOf: "2026-03-31",
        serviceCost: "100000.0000",
        closingDbO: "100000.0000",
        evidence: "the actuarial valuation report 2026-03 (the actuary's measured figures)",
      },
      ACTOR,
    );

    // (h) THE XBRL PAIR — the January historical-cost flows through the
    // standing engine + the fully-mapped income statement (the W-311
    // seed pattern: revenue 100,000 + rent expense 10,000 — and, unlike
    // the W-311 two-line tenant, a THIRD January line: the statement
    // window's own HAVING law (journal.store.statementAccountWindow —
    // every postable account with lines ANYWHERE in the ledger)
    // presents account 5900 — the account the ownership engines post
    // through later in the fiscal year (the SBP slices at April/May +
    // the DB service cost at March, both via the SBP_EXPENSE +
    // DB_SERVICE_EXPENSE purposes) — as an honest 0.0000 row inside the
    // January window: all three lines ACTIVE-mapped → the COMPLETED
    // run; the [7] first run's catch, fixed in the fixture's own
    // lines, disclosed at the gates wave).
    await posting.post(
      manualSpec({
        docId: newDocId(),
        debitAccountId: cashGlId,
        creditAccountId: saleAccountId,
        amount: "100000.0000",
        entryDate: "2026-01-15",
      }),
      { postedBy: ACTOR },
    );
    await posting.post(
      manualSpec({
        docId: newDocId(),
        debitAccountId: rentAccountId,
        creditAccountId: cashGlId,
        amount: "10000.0000",
        entryDate: "2026-01-20",
      }),
      { postedBy: ACTOR },
    );
  });

  // The January anchor is resolved AFTER the tenant UoW commits (the
  // W-310/W-311 lesson — the su() probe rides its OWN connection).
  {
    const client = await su();
    const result = await client.query<{ id: string }>(
      `SELECT id FROM fiscal_periods
       WHERE tenant_id = $1 AND kind = 'REGULAR' AND start_date = DATE '2026-01-01' LIMIT 1`,
      [TENANT_W312],
    );
    await client.end();
    if (result.rows[0] === undefined) throw new Error("the January REGULAR period is missing");
    januaryPeriodId = result.rows[0]!.id;
  }

  await withTenant(TENANT_W312, async () => {
    // (i) THE XBRL MAPPINGS + THE COMPLETED RUN — both income-statement
    // lines mapped in the same taxonomy, both ACTIVE (the one-concept-
    // per-statement-line law), then the tagged-fact generation lands
    // COMPLETED (zero unmapped + zero failing).
    const revenue = await xbrl.createMapping(
      {
        code: "XBRL-IS-4100",
        statementKey: "financial.income-statement",
        lineKey: "revenue:4100",
        taxonomy: "ifrs-full-2024",
        concept: "ifrs-full:RevenueFromContractsWithCustomers",
        label: "Sales revenue",
        labelAr: "إيرادات المبيعات",
      },
      ACTOR,
    );
    await xbrl.activateMapping(revenue.id, ACTOR);
    const rentMapping = await xbrl.createMapping(
      {
        code: "XBRL-IS-5210",
        statementKey: "financial.income-statement",
        lineKey: "expenses:5210",
        taxonomy: "ifrs-full-2024",
        concept: "ifrs-full:RentExpense",
        label: "Rent expense",
        labelAr: "مصروف الإيجار",
      },
      ACTOR,
    );
    await xbrl.activateMapping(rentMapping.id, ACTOR);
    // THE THIRD JANUARY LINE'S OWN MAPPING — expenses:5900 (the honest
    // zero row the statement window presents for the ownership
    // engines' expense account; the employee-benefits concept both the
    // IFRS 2 slices and the IAS 19 service cost post through).
    const benefitsMapping = await xbrl.createMapping(
      {
        code: "XBRL-IS-5900",
        statementKey: "financial.income-statement",
        lineKey: "expenses:5900",
        taxonomy: "ifrs-full-2024",
        concept: "ifrs-full:EmployeeBenefitsExpense",
        label: "Employee benefit expenses (SBP + DB service)",
        labelAr: "مصروفات مزايا الموظفين",
      },
      ACTOR,
    );
    await xbrl.activateMapping(benefitsMapping.id, ACTOR);
    const run = await xbrl.runTagging(
      "financial.income-statement",
      januaryPeriodId,
      { code: "XBRL-RUN-1", taxonomy: "ifrs-full-2024" },
      ACTOR,
    );
    if (run.status !== "COMPLETED") {
      throw new Error(
        `the fixture tagging run refused: ${run.unmappedCount} unmapped, ${run.failedCount} failing`,
      );
    }
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-067 W-312 — the FIVE ownership disclosure contracts: the registration", () => {
  it("S1 — the registry 169 → 174: the FIVE contracts validate against the boot rule's known-permission catalog (all tenant-plane on ifrs.disclosures.read; the window 70 → 75 — the five 067 ifrs data-source modules register at 71…75)", () => {
    const result = validateRegistry([...REPORT_CONTRACTS], {
      knownPermissions: ALL_KNOWN_PERMISSIONS,
    });
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.count).toBe(177) // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment)
    const expected: readonly [string, string][] = [
      ["ifrs.combination-note", "ifrs_combinations"],
      ["ifrs.sbp.expense", "ifrs_sbp"],
      ["ifrs.db-plan-position", "ifrs_db_plans"],
      ["ifrs.nci.statement", "ifrs_nci"],
      ["ifrs.xbrl.validation", "ifrs_xbrl"],
    ];
    for (const [id, module] of expected) {
      const contract = REPORT_CONTRACTS.find((row) => row.id === id);
      expect(contract, id).toBeDefined();
      expect(contract!.requiredPermission).toBe("ifrs.disclosures.read");
      expect(contract!.category).toBe("ifrs");
      expect(contract!.plane).toBe("tenant");
      expect(contract!.dataSources[0]!.module).toBe(module);
    }
    // The boot check's phase-readiness arm accepted the five modules
    // (MODULE_DATA_PHASE 71…75 ≤ the window 75) — the validation above
    // would have refused the contracts otherwise.
  });
});

describe("PHASE-067 W-312 — the combination-note contract", () => {
  it("S2 — the posted combination's own row: the consideration breakdown + the PPA fold + the contingent carrying + the goodwill landing 7,540,000 (the 066 register's own gross) + the consolidation entry's own journal entry no; the vocabulary + fold-law assertions PASS", async () => {
    const outcome = await runReport("ifrs.combination-note", { ...WINDOW, locale: "en" });
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      rows: { groupKey: string; values: Record<string, string | number | null> }[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string }[];
    };
    expect(result.rows).toHaveLength(1);
    const row = result.rows[0]!;
    expect(row.groupKey).toBe("COMPLETED");
    expect(row.values).toMatchObject({
      code: "W312-BUSCOM-01",
      acquisitionDate: "2026-07-01",
      status: "COMPLETED",
      acquirerName: "Tenant W312 (the ownership disclosure contracts)",
      // The [7] catch — the honest NULL for the acquiree's display name:
      // the tenants' own RLS law (migration 0001's platform variant —
      // a row is visible only to its OWN tenant or the platform-scope
      // GUC) means the cross-tenant acquiree member's name row is
      // INVISIBLE on the operating tenant's plane, so the brief
      // renders the entity id + the honest null name (the W-310
      // memberName-nullable precedent; the acquirer IS the operating
      // tenant's own row, hence resolves).
      acquireeName: null,
      currencyCode: "SAR",
      cashConsideration: "8000000.0000",
      equityConsideration: "2000000.0000",
      otherConsideration: "0.0000",
      contingentConsiderationFv: "500000.0000",
      considerationTotal: "10500000.0000",
      assetsFv: "4700000.0000",
      liabilitiesFv: "1000000.0000",
      netIdentifiableAssets: "3700000.0000",
      liveLineCount: 3,
      contingentCarrying: "500000.0000",
      contingentClass: "LIABILITY",
      contingentRemeasurementRuns: 0,
      goodwillRegisterGross: "7540000.0000",
      goodwillMethod: "PARTIAL",
      nciPercentageAtAcquisition: "20.00",
    });
    // The consolidation entry's own journal entry no renders (the
    // engine's own journal — a real entry no, never the raw uuid).
    expect(row.values.consolidationEntryNo).toBeTruthy();
    expect(result.totals.find((t) => t.id === "goodwill-grand-total")!.amount).toBe(
      "7540000.0000",
    );
    expect(result.totals.find((t) => t.id === "combinations-count")!.amount).toBe("1");
    expect(
      result.assertions.every(
        (a) => a.status === "PASS" && ["ifrs.combination-vocabulary", "ifrs.ppa-fold-law"].includes(a.id),
      ),
    ).toBe(true);
    expect(result.assertions).toHaveLength(2);
  });
});

describe("PHASE-067 W-312 — the SBP expense contract", () => {
  it("S3 — both grants render with the schedule's own recognized/remaining split (the equity grant's two posted slices + the cash grant's honest zero arm) + the conservation + vocabulary laws PASS", async () => {
    const outcome = await runReport("ifrs.sbp.expense", { ...WINDOW, locale: "en" });
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      rows: { key: string; groupKey: string; values: Record<string, string | number | null> }[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string }[];
    };
    expect(result.rows).toHaveLength(2);
    const equity = result.rows.find((row) => row.key === equityGrantId)!;
    expect(equity.groupKey).toBe("EQUITY_SETTLED");
    expect(equity.values).toMatchObject({
      planCode: "SBP-PLAN-EQ-01",
      settlementType: "EQUITY_SETTLED",
      grantStatus: "ACTIVE",
      grantDate: "2026-03-01",
      units: "10000.0000",
      fairValuePerUnit: "12.500000",
      grantFairValue: "125000.0000",
      recognizedTotal: "62500.0000",
      remainingTotal: "62500.0000",
      // (no `complete` column — the contract's authored column set is
      // the render law; the postedSlices 2 / scheduleRows 4 pair IS the
      // progress render, the derived boolean never duplicated — the
      // [7] catch's second re-anchor.)
      postedSlices: 2,
      scheduleRows: 4,
      conditionsMet: 1,
      conditionsTotal: 2,
      liabilityCarrying: null,
      remeasurementRunCount: 0,
    });
    const cash = result.rows.find((row) => row.key === cashGrantId)!;
    expect(cash.groupKey).toBe("CASH_SETTLED");
    expect(cash.values).toMatchObject({
      settlementType: "CASH_SETTLED",
      grantStatus: "DRAFT",
      grantFairValue: "17500.0000",
      recognizedTotal: "0.0000",
      remainingTotal: "17500.0000",
      // The cash class's own liability fold (the honest zero before
      // any remeasurement — the store's own COALESCE fold, the same
      // zero shape as S4's arms: foldSbpLiability's COALESCE(SUM(…), 0)
      // ::text renders the bare "0" when no legs ever posted — the
      // W-306 shipped store's own law, rendered VERBATIM).
      liabilityCarrying: "0",
    });
    expect(result.totals.find((t) => t.id === "grants-count")!.amount).toBe("2");
    expect(result.totals.find((t) => t.id === "recognized-grand-total")!.amount).toBe("62500.0000");
    expect(result.totals.find((t) => t.id === "remaining-grand-total")!.amount).toBe("80000.0000");
    expect(
      result.assertions.every((a) => a.status === "PASS"),
    ).toBe(true);
    expect(result.assertions.map((a) => a.id)).toEqual([
      "ifrs.sbp-vocabulary",
      "ifrs.sbp-slice-tie",
    ]);
  });
});

describe("PHASE-067 W-312 — the DB-plan position contract", () => {
  it("S4 — the plan's own position row (the DBO fold + the service/interest split + the ACTIVE assumptions + the read-only payroll EOS feed + the reconciliation delta) + the vocabulary + delta-law assertions PASS", async () => {
    const outcome = await runReport("ifrs.db-plan-position", { ...WINDOW, locale: "en" });
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      rows: { values: Record<string, string | number | null> }[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string }[];
    };
    expect(result.rows).toHaveLength(1);
    const row = result.rows[0]!;
    expect(row.values).toMatchObject({
      planCode: "DB-PLAN-01",
      status: "ACTIVE",
      benefitFormula: "one month of final salary per year of service",
      currencyCode: "SAR",
      netDbLiability: "100000.0000",
      serviceRecognized: "100000.0000",
      // The [7] catch's third re-anchor — the store's own zero shape:
      // foldDbPlanPosition's COALESCE(SUM(…), 0)::text renders the
      // bare "0" when no legs ever posted on the leg's purpose (the
      // W-308 shipped fold, pinned by the standing db-plans.db.spec's
      // NONZERO arms "5000.0000"…; the contract renders the module's
      // own fold VERBATIM — the DATA-SLOT law, never a parallel
      // re-format) — the honest "0", not "0.0000".
      interestRecognized: "0",
      remeasurementReserve: "0",
      runCount: 1,
      latestRunCode: "DB-RUN-01",
      latestRunAsOf: "2026-03-31",
      latestRunServiceCost: "100000.0000",
      latestRunNetInterest: "0.0000",
      latestRunRemeasurement: "0.0000",
      assumptionCode: "DB-ASM-01",
      assumptionEffectiveFrom: "2026-01-01",
      discountRate: "0.050000",
      salaryGrowthRate: "0.040000",
      mortalityTable: "the Society of Actuaries 2012 table — KSA",
      turnoverRate: "0.080000",
      payrollEmployeeCount: 1,
      payrollEntitlementTotal: "40500.0000",
      payrollProvisionTotal: "30000.0000",
      // 100,000 − 40,500 (the honest two-sided delta).
      reconciliationDelta: "59500.0000",
    });
    expect(result.totals.find((t) => t.id === "net-db-liability-grand-total")!.amount).toBe(
      "100000.0000",
    );
    expect(
      result.assertions.every((a) => a.status === "PASS"),
    ).toBe(true);
    expect(result.assertions.map((a) => a.id)).toEqual([
      "ifrs.db-plan-status-vocabulary",
      "ifrs.db-reconciliation-delta-law",
    ]);
  });
});

describe("PHASE-067 W-312 — the NCI statement contract", () => {
  it("S5 — the ownership register's rows (the formalized 20% complement + the honest NULLs) + the consistency verdicts CONSISTENT on both planes + the honest split-absence + the 034 machinery's own typed not-found when anchored; the complement + verdict + split-tie laws PASS", async () => {
    const outcome = await runReport("ifrs.nci.statement", { ...WINDOW, locale: "en" });
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      rows: { key: string; groupKey: string; values: Record<string, string | number | null> }[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string }[];
    };
    // (a) the ownership walk — both members (the owner at 100% with
    // the honest NULL + the acquiree at 80% with its formalized 20%
    // complement).
    const ownershipRows = result.rows.filter((row) => row.groupKey.startsWith("ownership:"));
    expect(ownershipRows).toHaveLength(2);
    const acquireeRow = ownershipRows.find((row) => row.key === acquireeEntityId)!;
    expect(acquireeRow.values).toMatchObject({
      groupName: "W312 Group",
      ownershipPercent: "80.0000",
      nciPercentage: "20.0000",
      ownershipEvidence: OWNERSHIP_EVIDENCE,
    });
    expect(acquireeRow.values.ownershipFormalizedAt).toBeTruthy();
    const ownerRow = ownershipRows.find(
      (row) => row.values.memberName === "Tenant W312 (the ownership disclosure contracts)",
    )!;
    expect(ownerRow.values.nciPercentage).toBeNull();
    // (b) the consistency board — the posted PARTIAL combination's own
    // verdicts (the W-304 fold's recomputed goodwill == the 066
    // register's own gross).
    const consistencyRows = result.rows.filter((row) => row.groupKey === "consistency");
    expect(consistencyRows).toHaveLength(1);
    expect(consistencyRows[0]!.values).toMatchObject({
      armCode: "W312-BUSCOM-01",
      arm: "PARTIAL",
      computedGoodwill: "7540000.0000",
      registerGoodwill: "7540000.0000",
      goodwillVerdict: "CONSISTENT",
      ownershipVerdict: "CONSISTENT",
    });
    // (c) the split's honest absence — no anchors, no split totals.
    expect(result.totals.find((t) => t.id === "split-nci-profit")).toBeUndefined();
    expect(result.totals.find((t) => t.id === "members-count")!.amount).toBe("2");
    expect(result.totals.find((t) => t.id === "formalized-count")!.amount).toBe("1");
    expect(
      result.assertions.every((a) => a.status === "PASS"),
    ).toBe(true);
    expect(result.assertions.map((a) => a.id)).toEqual([
      "ifrs.nci-ownership-complement-law",
      "ifrs.nci-verdict-vocabulary",
      "ifrs.nci-split-inv026-tie",
    ]);
    // (d) THE HONEST NOT-FOUND — anchored to a period with no COMPLETED
    // consolidation run, the 034 machinery's own typed verdict refuses
    // (never a fabricated fold; the W-310 L4 precedent verbatim).
    await expect(
      runReport("ifrs.nci.statement", {
        ...WINDOW,
        groupId,
        fiscalPeriodId: januaryPeriodId,
        locale: "en",
      }),
    ).rejects.toThrow(/no COMPLETED/i);
  });
});

describe("PHASE-067 W-312 — the XBRL validation contract", () => {
  it("S6 — the COMPLETED run's own row (the frozen counts — zero unmapped + zero failing) + the export posture EXPORTABLE + the gate-law + statement-vocabulary assertions PASS", async () => {
    const outcome = await runReport("ifrs.xbrl.validation", { ...WINDOW, locale: "en" });
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result as unknown as {
      rows: { groupKey: string; values: Record<string, string | number | null> }[];
      totals: { id: string; amount: string }[];
      assertions: { id: string; status: string }[];
    };
    const runRows = result.rows.filter((row) => row.values.rowKind === "tagging_run");
    expect(runRows).toHaveLength(1);
    expect(runRows[0]!.values).toMatchObject({
      code: "XBRL-RUN-1",
      statementKey: "financial.income-statement",
      taxonomy: "ifrs-full-2024",
      status: "COMPLETED",
      // The three presented January lines (revenue:4100 + expenses:5210
      // + the honest zero row expenses:5900 — the ownership engines'
      // expense account, see the fixture's own [7] catch note), all
      // three ACTIVE-mapped: 3 facts / 3 tagged / 0 unmapped / 0 failing.
      factCount: 3,
      taggedCount: 3,
      unmappedCount: 0,
      failedCount: 0,
    });
    const postures = result.rows.filter((row) => row.values.rowKind === "export_posture");
    expect(postures).toHaveLength(1);
    expect(postures[0]!.values).toMatchObject({
      statementKey: "financial.income-statement",
      status: "COMPLETED",
      postureStatus: "EXPORTABLE",
      unmappedCount: 0,
      failedCount: 0,
    });
    expect(result.totals.find((t) => t.id === "runs-count")!.amount).toBe("1");
    expect(result.totals.find((t) => t.id === "exportable-statements-count")!.amount).toBe("1");
    expect(
      result.assertions.every((a) => a.status === "PASS"),
    ).toBe(true);
    expect(result.assertions.map((a) => a.id)).toEqual([
      "ifrs.xbrl-export-gate-law",
      "ifrs.xbrl-statement-vocabulary",
    ]);
  });
});

describe("PHASE-067 W-312 — the permission + isolation floors", () => {
  it("S7 — the permission floor: a session without ifrs.disclosures.read is refused at the run seam (the contract's own requiredPermission — all five ride the one key)", async () => {
    for (const reportKey of [
      "ifrs.combination-note",
      "ifrs.sbp.expense",
      "ifrs.db-plan-position",
      "ifrs.nci.statement",
      "ifrs.xbrl.validation",
    ] as const) {
      await expect(
        withTenant(TENANT_W312, () =>
          runs.run({
            reportKey,
            params: { ...WINDOW, locale: "en" },
            ctx: fullContext(TENANT_W312, {
              userId: ACTOR,
              baseCurrency: "SAR",
              permissions: new Set(["reporting.reports.run"]),
            }),
          }),
        ),
      ).rejects.toThrow(/ifrs\.disclosures\.read/);
    }
  });

  it("S8 — the tenant-isolation floor: the empty neighbor tenant renders the honest empty registers on every one of the five contracts (RLS by construction)", async () => {
    for (const reportKey of [
      "ifrs.combination-note",
      "ifrs.sbp.expense",
      "ifrs.db-plan-position",
      "ifrs.nci.statement",
      "ifrs.xbrl.validation",
    ] as const) {
      const outcome = await withTenant(FOREIGN_TENANT, () =>
        runs.run({
          reportKey,
          params: { ...WINDOW, locale: "en" },
          ctx: fullContext(FOREIGN_TENANT, { userId: ACTOR, baseCurrency: "SAR" }),
        }),
      );
      expect(outcome.status).toBe("SUCCEEDED");
      const result = outcome.result as unknown as { rows: unknown[] };
      expect(result.rows, reportKey).toHaveLength(0);
    }
  });
});
