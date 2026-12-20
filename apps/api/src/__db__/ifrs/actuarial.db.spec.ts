import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ACTOR,
  ensureApprover,
  setupAccountingFixture,
  su,
  withTenant,
  appClient,
} from "../accounting/fixtures";
import { TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { ActuarialService } from "../../modules/ifrs/application/actuarial-service";
import { computeActuarialSensitivity } from "../../modules/ifrs/application/actuarial-service";
import { computeDbPlanRun, DbPlansService } from "../../modules/ifrs/application/db-plans-service";
import {
  ActuarialAssumptionCodeConflictError,
  ActuarialAssumptionEvidenceRequiredError,
  ActuarialAssumptionInputInvalidError,
  ActuarialAssumptionNotFoundError,
  ActuarialAssumptionVersionOrderError,
  ActuarialRunNotFoundError,
  ActuarialSensitivityEvidenceRequiredError,
  ActuarialSensitivityInputInvalidError,
  DbPlanAssumptionsMissingError,
  DbPlanNotFoundError,
} from "../../modules/ifrs/domain/ifrs-errors";
import type { ActuarialSensitivityDisclosure } from "../../modules/ifrs/application/actuarial-service";

/**
 * PHASE-067 (W-308 — T-07, CR-43, L2-09/IAS 19) · `actuarial.db.spec` —
 * **THE ACTUARIAL ASSUMPTIONS** on real PostgreSQL 16 (the master plan's
 * W-308 row — the versioned sourced register + the run-history board + the
 * ±sensitivity disclosure, proven end-to-end over the REAL 0262
 * actuarial_assumptions + actuarial_runs pair + the standing PostingService
 * through the W-307 run act; the db-plans W-307 db-spec precedent verbatim):
 *
 * - L1 **THE VERSIONED SOURCED REGISTER (D-05)** — the authoring act lands
 *   DRAFT with the four rates + the mortality citation; **THE
 *   SOURCED-RATE LAW** (an unsourced version refuses typed, zero rows) +
 *   the input floors (the 0…100 band, the code conflict, the honest
 *   not-found) + the first activation;
 * - L2 **THE ONE-ACTIVE SUPERSEDE LADDER** — the supersede act (the prior
 *   ACTIVE version RETIRES as an UPDATE, never a delete; the DRAFT
 *   activates on the same ambient transaction) + **THE SUPERSEDE ORDER
 *   LAW** (a strictly later effective_from) + **THE PARTIAL INDEX'S OWN
 *   TEETH** (a direct second-ACTIVE INSERT refuses the honest 23505);
 * - L3 **THE W-307 CONSUMPTION SEAM + THE ±SENSITIVITY WRITE** — the run
 *   act consumes the ACTIVE version read-only (the frozen snapshot) and
 *   persists the ±reasonable-shift disclosure with the run row at the
 *   fact's own birth (the full 4×2 honest table, every arm recomputed via
 *   the W-307 computation surface) + **THE REPRODUCIBILITY** (re-running
 *   the pure fold over the persisted baseline + the persisted arms'
 *   inputs re-derives the persisted disclosure EXACTLY);
 * - L4 **THE ±DISCLOSURE FLOORS** — the D-05 sensitivity-evidence
 *   refusal + the lone-direction ±pair refusal (both with ZERO residue:
 *   zero journals, zero run rows);
 * - L5 **THE APPEND-ONLY TEETH (D-03)** — a raw UPDATE and a raw DELETE on
 *   actuarial_runs as erp_app are both permission-denied (the 0262 §5
 *   grants floor — INSERT + SELECT only) + the sanctioned register
 *   contrast (the RETIRED terminal IS an UPDATE on the assumption
 *   register; the withdrawn ACTIVE version leaves the plan honestly
 *   assumption-less → the W-307 run act refuses typed, never a guessed
 *   rate);
 * - L6 **THE RUN-HISTORY BOARD** — the append-only read plane: the runs
 *   listed chronologically with their frozen snapshots + their persisted
 *   sensitivity (the first run's `[]` stays — the disclosure is written
 *   exactly once, never edited) + the single run read;
 * - L7 **THE RLS TEETH (A2/A7)** — the neighbor tenant reads ZERO rows on
 *   every surface; the foreign assumption/run ids are the honest
 *   not-founds.
 */

/** The DEDICATED tenant (the W-307 engine precedent — never pollute shared goldens). */
const TENANT_W308 = "30800808-0808-4608-8608-308080808080";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const dbPlans = new DbPlansService(audit, posting);
const actuarial = new ActuarialService(audit);

/** The G-87 purpose set's own fixture mapping (the W-307 DB-spec precedent
 * verbatim — the run act's journals post through the engine). */
const PURPOSE_ACCOUNTS: ReadonlyArray<readonly [string, string]> = [
  ["DB_SERVICE_EXPENSE", "5900"],
  ["DB_NET_INTEREST_EXPENSE", "5240"],
  ["DB_LIABILITY", "2130"],
  ["DB_REMEASUREMENT_RESERVE", "3100"],
];

/** A su-side COUNT probe. */
async function countRows(query: string, params: unknown[]): Promise<number> {
  const client = await su();
  const result = await client.query<{ count: string }>(query, params);
  await client.end();
  return Number.parseInt(result.rows[0]!.count, 10);
}

function assumptionCount(): Promise<number> {
  return countRows(
    `SELECT COUNT(*)::text AS count FROM actuarial_assumptions WHERE tenant_id = $1`,
    [TENANT_W308],
  );
}

function runCount(): Promise<number> {
  return countRows(`SELECT COUNT(*)::text AS count FROM actuarial_runs WHERE tenant_id = $1`, [
    TENANT_W308,
  ]);
}

function dbPlanJournalCount(): Promise<number> {
  return countRows(
    `SELECT COUNT(*)::text AS count FROM journal_entries WHERE tenant_id = $1 AND source_type = 'db_plan'`,
    [TENANT_W308],
  );
}

/** An expected permission denial (the append-only grants floor): returns
 * the caught SQLSTATE, or fails the arm when the statement sneaks past. */
async function deniedCode(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
  } catch (error) {
    return (error as { code?: string; message?: string }).code ?? "UNKNOWN";
  }
  throw new Error("expected the statement to be permission-denied");
}

let mainPlanId = "";
let withdrawPlanId = "";
let v1Id = "";
let v2Id = "";
let secondRunId = "";

beforeAll(async () => {
  // The accounting fixture boots the suite db + the ACTOR/APPROVER user
  // rows (the audit trail's own FK floor — the W-306/W-307 precedent).
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W308 (the actuarial assumptions)', 'مستأجر الافتراضات الاكتوارية', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W308],
  );
  await su0.end();

  await withTenant(TENANT_W308, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    // THE G-87 PURPOSE SET maps at the tenant's own act (the W-307
    // DB-spec fixture verbatim — the run act's journals ride it).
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
    // THE MAIN PLAN — the W-307 register's own act (the fixture the
    // versioned assumption register + the run history ride).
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
    // THE WITHDRAW PLAN — the ACTIVE-version-withdrawal fixture (L5: the
    // RETIRED terminal on the register vs the append-only ledger).
    const withdrawPlan = await dbPlans.createPlan(
      {
        code: "DB-PLAN-WD",
        name: "the assumption-withdrawal plan",
        nameAr: null,
        description: "the ACTIVE-version withdrawal fixture",
        benefitFormula: "one month of final salary per year of service",
        currencyCode: "SAR",
      },
      ACTOR,
    );
    withdrawPlanId = (await dbPlans.activatePlan(withdrawPlan.id, ACTOR)).id;
    // THE FIRST VERSION (v1) — authored DRAFT + activated (the authoring
    // act's honest ladder, exercised end-to-end through THIS wave's
    // service — never the store's plain row-writer).
    const v1 = await actuarial.createAssumptionVersion(
      mainPlanId,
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
    v1Id = v1.id;
    // THE SUPERSEDING VERSION (v2) — authored DRAFT (activated in L2, the
    // one-active supersede act's own fixture).
    const v2 = await actuarial.createAssumptionVersion(
      mainPlanId,
      {
        code: "DB-ASM-02",
        effectiveFrom: "2026-07-01",
        discountRate: "0.055000",
        salaryGrowthRate: "0.042000",
        mortalityTable: "the Society of Actuaries 2012 table — KSA (the 2026 update)",
        turnoverRate: "0.075000",
        sourceEvidence: "the actuarial valuation report 2026-06",
      },
      ACTOR,
    );
    v2Id = v2.id;
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-067 W-308 L1 — THE VERSIONED SOURCED REGISTER (D-05)", () => {
  it("the authoring act lands DRAFT with the four rates + the citation, every rate SOURCED", async () => {
    // the fixture authored v1 DRAFT in beforeAll — the honest ladder state
    const board = await withTenant(TENANT_W308, () => actuarial.assumptionBoard(mainPlanId));
    const v1 = board.find((row) => row.id === v1Id);
    expect(v1).toMatchObject({
      code: "DB-ASM-01",
      status: "DRAFT",
      discountRate: "0.050000",
      salaryGrowthRate: "0.040000",
      mortalityTable: "the Society of Actuaries 2012 table — KSA",
      turnoverRate: "0.080000",
      sourceEvidence: "the actuarial valuation report 2026-01",
    });
    const v2 = board.find((row) => row.id === v2Id);
    expect(v2).toMatchObject({ code: "DB-ASM-02", status: "DRAFT" });
  });

  it("**THE SOURCED-RATE LAW** — an unsourced version refuses typed, ZERO rows", async () => {
    const before = await assumptionCount();
    await expect(
      withTenant(TENANT_W308, () =>
        actuarial.createAssumptionVersion(
          mainPlanId,
          {
            code: "DB-ASM-UNSOURCED",
            effectiveFrom: "2026-08-01",
            discountRate: "0.050000",
            salaryGrowthRate: "0.040000",
            mortalityTable: "the Society of Actuaries 2012 table — KSA",
            turnoverRate: "0.080000",
            sourceEvidence: "   ",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ActuarialAssumptionEvidenceRequiredError);
    expect(await assumptionCount()).toBe(before);
  });

  it("the input floors — the 0…100 band + the code conflict + the honest not-found", async () => {
    const before = await assumptionCount();
    await expect(
      withTenant(TENANT_W308, () =>
        actuarial.createAssumptionVersion(
          mainPlanId,
          {
            code: "DB-ASM-BAND",
            effectiveFrom: "2026-08-01",
            discountRate: "150.000000",
            salaryGrowthRate: "0.040000",
            mortalityTable: "the Society of Actuaries 2012 table — KSA",
            turnoverRate: "0.080000",
            sourceEvidence: "the band fixture",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ActuarialAssumptionInputInvalidError);
    // the code conflict (versions are NEW rows under a new code)
    await expect(
      withTenant(TENANT_W308, () =>
        actuarial.createAssumptionVersion(
          mainPlanId,
          {
            code: "DB-ASM-01",
            effectiveFrom: "2026-08-01",
            discountRate: "0.050000",
            salaryGrowthRate: "0.040000",
            mortalityTable: "the Society of Actuaries 2012 table — KSA",
            turnoverRate: "0.080000",
            sourceEvidence: "the conflicting fixture",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ActuarialAssumptionCodeConflictError);
    // the honest not-found on the plan plane
    await expect(
      withTenant(TENANT_W308, () =>
        actuarial.createAssumptionVersion(
          "40800808-0808-4608-8608-408080808080",
          {
            code: "DB-ASM-NOPLAN",
            effectiveFrom: "2026-08-01",
            discountRate: "0.050000",
            salaryGrowthRate: "0.040000",
            mortalityTable: "the Society of Actuaries 2012 table — KSA",
            turnoverRate: "0.080000",
            sourceEvidence: "the no-plan fixture",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(DbPlanNotFoundError);
    expect(await assumptionCount()).toBe(before);
  });

  it("the first activation — no prior ACTIVE version (the plan's first assumption set)", async () => {
    const activated = await withTenant(TENANT_W308, () =>
      actuarial.activateAssumptionVersion(v1Id, ACTOR),
    );
    expect(activated).toMatchObject({ code: "DB-ASM-01", status: "ACTIVE" });
    const active = await withTenant(TENANT_W308, () => actuarial.activeAssumption(mainPlanId));
    expect(active).toMatchObject({ code: "DB-ASM-01", status: "ACTIVE" });
  });
});

describe("PHASE-067 W-308 L2 — THE ONE-ACTIVE SUPERSEDE LADDER", () => {
  it("**THE PARTIAL INDEX'S OWN TEETH** — a direct second-ACTIVE row refuses the honest 23505 (the schema floor)", async () => {
    const app = await appClient();
    await app.query("BEGIN");
    await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_W308]);
    let code = "";
    try {
      await app.query(
        `INSERT INTO actuarial_assumptions (id, tenant_id, code, plan_id, effective_from,
           discount_rate, salary_growth_rate, mortality_table, turnover_rate,
           source_evidence, status)
         VALUES (gen_random_uuid(), $1, 'DB-ASM-RAW', $2, '2026-09-01',
           0.06, 0.04, 'the raw fixture table', 0.08, 'the raw fixture evidence', 'ACTIVE')`,
        [TENANT_W308, mainPlanId],
      );
    } catch (error) {
      code = (error as { code?: string }).code ?? "UNKNOWN";
    }
    await app.query("ROLLBACK");
    await app.end();
    expect(code).toBe("23505");
  });

  it("**THE SUPERSEDE ORDER LAW** — a superseding version carries a strictly later effective_from", async () => {
    // author an EARLIER-effective_from draft (2026-01-01 == v1's own) and
    // attempt the supersede — the typed refusal, zero mutations
    const stale = await withTenant(TENANT_W308, () =>
      actuarial.createAssumptionVersion(
        mainPlanId,
        {
          code: "DB-ASM-STALE",
          effectiveFrom: "2026-01-01",
          discountRate: "0.055000",
          salaryGrowthRate: "0.042000",
          mortalityTable: "the Society of Actuaries 2012 table — KSA (the 2026 update)",
          turnoverRate: "0.075000",
          sourceEvidence: "the stale-order fixture",
        },
        ACTOR,
      ),
    );
    await expect(
      withTenant(TENANT_W308, () => actuarial.activateAssumptionVersion(stale.id, ACTOR)),
    ).rejects.toBeInstanceOf(ActuarialAssumptionVersionOrderError);
    // the ACTIVE version is unchanged (the refusal carries zero residue)
    const active = await withTenant(TENANT_W308, () => actuarial.activeAssumption(mainPlanId));
    expect(active).toMatchObject({ code: "DB-ASM-01", status: "ACTIVE" });
    // the stale DRAFT retires (the honest close-out, an UPDATE never a delete)
    const retired = await withTenant(TENANT_W308, () =>
      actuarial.retireAssumptionVersion(stale.id, ACTOR),
    );
    expect(retired.status).toBe("RETIRED");
  });

  it("the supersede act — the prior ACTIVE version RETIRES (an UPDATE, never a delete) and the DRAFT activates", async () => {
    const activated = await withTenant(TENANT_W308, () =>
      actuarial.activateAssumptionVersion(v2Id, ACTOR),
    );
    expect(activated).toMatchObject({ code: "DB-ASM-02", status: "ACTIVE" });
    // the version walk: v1 RETIRED (still visible — never deleted), v2 ACTIVE
    const board = await withTenant(TENANT_W308, () => actuarial.assumptionBoard(mainPlanId));
    expect(board.map((row) => `${row.code}:${row.status}`)).toEqual([
      "DB-ASM-01:RETIRED",
      "DB-ASM-STALE:RETIRED",
      "DB-ASM-02:ACTIVE",
    ]);
    // ONE active version per plan (the partial unique index's own law)
    const activeRows = await countRows(
      `SELECT COUNT(*)::text AS count FROM actuarial_assumptions
       WHERE tenant_id = $1 AND plan_id = $2 AND status = 'ACTIVE'`,
      [TENANT_W308, mainPlanId],
    );
    expect(activeRows).toBe(1);
  });
});

describe("PHASE-067 W-308 L3 — THE W-307 CONSUMPTION SEAM + THE ±SENSITIVITY WRITE", () => {
  it("the first run consumes the plan's ACTIVE version read-only (the frozen snapshot) + the ±sensitivity stays the honest [] without the block", async () => {
    const first = await withTenant(TENANT_W308, () =>
      dbPlans.runValuation(
        mainPlanId,
        {
          code: "DB-RUN-01",
          asOf: "2026-03-31",
          serviceCost: "100000.0000",
          closingDbO: "100000.0000",
          evidence: "the actuarial valuation report 2026-03",
        },
        ACTOR,
      ),
    );
    expect(first.run).toMatchObject({ code: "DB-RUN-01", status: "COMPLETED" });
    expect(first.run.sensitivityResults).toEqual([]);
    // the frozen snapshot carries the ACTIVE version at run time (the
    // superseding v2 — L2's own act; the opening zero keeps the first
    // run's figures rate-independent: the service-only two-line shape)
    expect(first.run.assumptionsSnapshot).toMatchObject({
      assumptionsCode: "DB-ASM-02",
      discountRate: "0.055000",
    });
  });

  it("**THE ±SENSITIVITY WRITE** — the run with the actuary's ±table persists the full disclosure with the run row (reproducible EXACTLY)", async () => {
    // The second run consumes the SUPERSEDING version (v2 — the read-only
    // seam from the W-308 side): opening 100,000 from the engine's OWN
    // journals, the discount rate 5.5% → the net interest 5,500; the
    // remeasurement 250,000 − 100,000 − 120,000 − 5,500 = 24,500 (a LOSS).
    const second = await withTenant(TENANT_W308, () =>
      dbPlans.runValuation(
        mainPlanId,
        {
          code: "DB-RUN-02",
          asOf: "2026-06-30",
          serviceCost: "120000.0000",
          closingDbO: "250000.0000",
          evidence: "the actuarial valuation report 2026-06",
          sensitivity: {
            basis: "±1 percentage point on every rate assumption; the next-generation mortality table",
            evidence: "the actuarial valuation report 2026-06 — the sensitivity table",
            arms: [
              { kind: "DISCOUNT_RATE", direction: "UP", shiftedValue: "0.065000", measuredDbO: "240000.0000" },
              { kind: "DISCOUNT_RATE", direction: "DOWN", shiftedValue: "0.045000", measuredDbO: "262000.0000" },
              { kind: "SALARY_GROWTH", direction: "UP", shiftedValue: "0.052000", measuredDbO: "254000.0000" },
              { kind: "SALARY_GROWTH", direction: "DOWN", shiftedValue: "0.032000", measuredDbO: "246000.0000" },
              { kind: "MORTALITY", direction: "UP", shiftedValue: "the next-generation table — lighter mortality", measuredDbO: "256000.0000" },
              { kind: "MORTALITY", direction: "DOWN", shiftedValue: "the prior-generation table — heavier mortality", measuredDbO: "243000.0000" },
              { kind: "TURNOVER", direction: "UP", shiftedValue: "0.085000", measuredDbO: "248000.0000" },
              { kind: "TURNOVER", direction: "DOWN", shiftedValue: "0.065000", measuredDbO: "253000.0000" },
            ],
          },
        },
        ACTOR,
      ),
    );
    secondRunId = second.run.id;
    // the second run's snapshot — the same ACTIVE version (v2)
    expect(second.run.assumptionsSnapshot).toMatchObject({
      assumptionsCode: "DB-ASM-02",
      discountRate: "0.055000",
    });
    // the persisted disclosure — self-contained + reproducible
    const persisted = second.run.sensitivityResults as ActuarialSensitivityDisclosure;
    expect(persisted.baseline).toMatchObject({
      discountRate: "0.055000",
      openingDbLiability: "100000.0000",
      serviceCost: "120000.0000",
      netInterest: "5500.0000",
      remeasurement: "24500.0000",
      closingDbO: "250000.0000",
    });
    expect(persisted.arms).toHaveLength(8);
    // the DISCOUNT_RATE UP arm — the shifted rate 6.5% × the opening
    // 100,000 = 6,500; the residual 240,000 − 100,000 − 120,000 − 6,500
    // = 13,500 (the deltas +1,000 / −11,000)
    expect(persisted.arms[0]).toMatchObject({
      kind: "DISCOUNT_RATE",
      direction: "UP",
      netInterest: "6500.0000",
      remeasurement: "13500.0000",
      remeasurementDirection: "LOSS",
      closingPosition: "240000.0000",
      deltaNetInterest: "1000.0000",
      deltaRemeasurement: "-11000.0000",
    });
    // the MORTALITY DOWN arm — the engine's rate unchanged, the shift
    // flows through the measured DBO (17,500; delta −7,000)
    expect(persisted.arms[5]).toMatchObject({
      kind: "MORTALITY",
      direction: "DOWN",
      netInterest: "5500.0000",
      remeasurement: "17500.0000",
      deltaNetInterest: "0.0000",
      deltaRemeasurement: "-7000.0000",
    });
    // **THE REPRODUCIBILITY** — re-running the pure fold over the
    // persisted baseline + the persisted arms' own inputs re-derives the
    // persisted disclosure EXACTLY (every figure, never a copy-forward)
    const rederived = computeActuarialSensitivity({
      planId: mainPlanId,
      baseline: persisted.baseline,
      sensitivity: {
        basis: persisted.basis,
        evidence: persisted.evidence,
        arms: persisted.arms.map((arm) => ({
          kind: arm.kind,
          direction: arm.direction,
          shiftedValue: arm.assumptionValue,
          measuredDbO: arm.measuredDbO,
        })),
      },
      recompute: computeDbPlanRun,
    });
    expect(rederived).toEqual(persisted);
    // the run's own G-87 journals posted (the P&L arm + the LOSS
    // remeasurement arm — the W-307 machinery, untouched by this wave)
    expect(second.pnlJournalEntryId).not.toBeNull();
    expect(second.remeasureJournalEntryId).not.toBeNull();
    expect(await dbPlanJournalCount()).toBe(3);
  });
});

describe("PHASE-067 W-308 L4 — THE ±DISCLOSURE FLOORS (the honest refusals with ZERO residue)", () => {
  it("THE D-05 EVIDENCE LAW at the sensitivity plane + the lone-direction ±pair refusal — zero journals, zero run rows", async () => {
    const journalsBefore = await dbPlanJournalCount();
    const runsBefore = await runCount();
    await expect(
      withTenant(TENANT_W308, () =>
        dbPlans.runValuation(
          mainPlanId,
          {
            code: "DB-RUN-NOEVID",
            asOf: "2026-09-30",
            serviceCost: "1000.0000",
            closingDbO: "251000.0000",
            evidence: "the actuarial valuation report 2026-09",
            sensitivity: {
              basis: "±1 percentage point on the discount rate",
              evidence: "   ",
              arms: [
                { kind: "DISCOUNT_RATE", direction: "UP", shiftedValue: "0.065000", measuredDbO: "240000.0000" },
                { kind: "DISCOUNT_RATE", direction: "DOWN", shiftedValue: "0.045000", measuredDbO: "262000.0000" },
              ],
            },
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ActuarialSensitivityEvidenceRequiredError);
    await expect(
      withTenant(TENANT_W308, () =>
        dbPlans.runValuation(
          mainPlanId,
          {
            code: "DB-RUN-LONE",
            asOf: "2026-09-30",
            serviceCost: "1000.0000",
            closingDbO: "251000.0000",
            evidence: "the actuarial valuation report 2026-09",
            sensitivity: {
              basis: "±1 percentage point on the discount rate",
              evidence: "the actuarial valuation report 2026-09 — the sensitivity table",
              arms: [
                { kind: "DISCOUNT_RATE", direction: "UP", shiftedValue: "0.065000", measuredDbO: "240000.0000" },
              ],
            },
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ActuarialSensitivityInputInvalidError);
    expect(await dbPlanJournalCount()).toBe(journalsBefore);
    expect(await runCount()).toBe(runsBefore);
  });
});

describe("PHASE-067 W-308 L5 — THE APPEND-ONLY TEETH (D-03) + the register contrast", () => {
  it("a raw UPDATE and a raw DELETE on actuarial_runs as erp_app are both permission-denied (the 0262 §5 grants floor)", async () => {
    const runsBefore = await runCount();
    // each attempt on its OWN transaction (the first denial aborts the
    // tx — a second statement on the aborted tx would read the dishonest
    // 25P02 instead of the denial itself)
    const app = await appClient();
    let updateCode = "";
    let deleteCode = "";
    await app.query("BEGIN");
    await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_W308]);
    updateCode = await deniedCode(() =>
      app.query(`UPDATE actuarial_runs SET service_cost = 0 WHERE tenant_id = $1`, [TENANT_W308]),
    );
    await app.query("ROLLBACK");
    await app.query("BEGIN");
    await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_W308]);
    deleteCode = await deniedCode(() =>
      app.query(`DELETE FROM actuarial_runs WHERE tenant_id = $1`, [TENANT_W308]),
    );
    await app.query("ROLLBACK");
    await app.end();
    expect(updateCode).toBe("42501");
    expect(deleteCode).toBe("42501");
    // the ledger rows are UNTOUCHED (the denial itself is the proof)
    expect(await runCount()).toBe(runsBefore);
  });

  it("the register contrast — the RETIRED terminal IS an UPDATE (the D-03 register law); the withdrawn ACTIVE version leaves the plan honestly assumption-less → the W-307 run act refuses typed", async () => {
    // the withdraw plan's own version: author + activate + withdraw
    const version = await withTenant(TENANT_W308, () =>
      actuarial.createAssumptionVersion(
        withdrawPlanId,
        {
          code: "DB-ASM-WD",
          effectiveFrom: "2026-01-01",
          discountRate: "0.050000",
          salaryGrowthRate: "0.040000",
          mortalityTable: "the Society of Actuaries 2012 table — KSA",
          turnoverRate: "0.080000",
          sourceEvidence: "the withdrawal fixture's valuation report",
        },
        ACTOR,
      ),
    );
    const activated = await withTenant(TENANT_W308, () =>
      actuarial.activateAssumptionVersion(version.id, ACTOR),
    );
    expect(activated.status).toBe("ACTIVE");
    const withdrawn = await withTenant(TENANT_W308, () =>
      actuarial.retireAssumptionVersion(version.id, ACTOR),
    );
    // the terminal is an UPDATE — the row still exists, never deleted
    expect(withdrawn).toMatchObject({ code: "DB-ASM-WD", status: "RETIRED" });
    const stillThere = await countRows(
      `SELECT COUNT(*)::text AS count FROM actuarial_assumptions
       WHERE tenant_id = $1 AND code = 'DB-ASM-WD'`,
      [TENANT_W308],
    );
    expect(stillThere).toBe(1);
    // the plan is left honestly assumption-less — the W-307 run act
    // refuses typed (never a guessed rate; the seam from the W-308 side)
    const active = await withTenant(TENANT_W308, () =>
      actuarial.activeAssumption(withdrawPlanId),
    );
    expect(active).toBeNull();
    await expect(
      withTenant(TENANT_W308, () =>
        dbPlans.runValuation(
          withdrawPlanId,
          {
            code: "DB-RUN-WD",
            asOf: "2026-06-30",
            serviceCost: "1000.0000",
            closingDbO: "1000.0000",
            evidence: "the withdrawal-plan run",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(DbPlanAssumptionsMissingError);
  });
});

describe("PHASE-067 W-308 L6 — THE RUN-HISTORY BOARD (the append-only read plane)", () => {
  it("the runs listed chronologically with their frozen snapshots + their persisted ±sensitivity (the first run's [] stays — never edited)", async () => {
    const runsBefore = await runCount();
    const board = await withTenant(TENANT_W308, () => actuarial.runBoard(mainPlanId));
    expect(runsBefore).toBe(2);
    expect(board.map((row) => row.code)).toEqual(["DB-RUN-01", "DB-RUN-02"]);
    // the first run's [] STAYS (the disclosure is written exactly once,
    // at the fact's own birth — never edited afterwards)
    expect(board[0]!.sensitivityResults).toEqual([]);
    expect(board[1]!.sensitivityResults).toMatchObject({
      basis: "±1 percentage point on every rate assumption; the next-generation mortality table",
    } as never);
    expect((board[1]!.sensitivityResults as ActuarialSensitivityDisclosure).arms).toHaveLength(8);
    // the frozen snapshots ride every row (the ACTIVE version consumed at
    // each run's own time — v2 on both runs here, L2's own supersede)
    expect(board[0]!.assumptionsSnapshot).toMatchObject({ assumptionsCode: "DB-ASM-02" });
    expect(board[1]!.assumptionsSnapshot).toMatchObject({ assumptionsCode: "DB-ASM-02" });
    // the single run read — the persisted disclosure's own source
    const single = await withTenant(TENANT_W308, () => actuarial.run(secondRunId));
    expect(single.code).toBe("DB-RUN-02");
    expect((single.sensitivityResults as ActuarialSensitivityDisclosure).arms).toHaveLength(8);
    // the honest not-found on the run plane
    await expect(
      withTenant(TENANT_W308, () => actuarial.run("40800808-0808-4608-8608-408080808080")),
    ).rejects.toBeInstanceOf(ActuarialRunNotFoundError);
    // the board NEVER writes (the row count + the ledger rows unchanged)
    expect(await runCount()).toBe(runsBefore);
  });
});

describe("PHASE-067 W-308 L7 — THE RLS TEETH (A2/A7)", () => {
  it("the neighbor tenant reads ZERO rows on every surface; the foreign ids are the honest not-founds", async () => {
    // the boards on the FOREIGN plan id — the honest not-found (A7:
    // unknown and foreign render identically under RLS)
    await expect(
      withTenant(TENANT_B, () => actuarial.assumptionBoard(mainPlanId)),
    ).rejects.toMatchObject({ code: "DB_PLAN_NOT_FOUND" });
    await expect(
      withTenant(TENANT_B, () => actuarial.activeAssumption(mainPlanId)),
    ).rejects.toMatchObject({ code: "DB_PLAN_NOT_FOUND" });
    await expect(
      withTenant(TENANT_B, () => actuarial.runBoard(mainPlanId)),
    ).rejects.toMatchObject({ code: "DB_PLAN_NOT_FOUND" });
    // the foreign assumption + run ids — the honest not-founds
    await expect(
      withTenant(TENANT_B, () => actuarial.activateAssumptionVersion(v2Id, ACTOR)),
    ).rejects.toMatchObject({ code: "ACTUARIAL_ASSUMPTION_NOT_FOUND" });
    await expect(
      withTenant(TENANT_B, () => actuarial.retireAssumptionVersion(v2Id, ACTOR)),
    ).rejects.toMatchObject({ code: "ACTUARIAL_ASSUMPTION_NOT_FOUND" });
    await expect(
      withTenant(TENANT_B, () => actuarial.run(secondRunId)),
    ).rejects.toMatchObject({ code: "ACTUARIAL_RUN_NOT_FOUND" });
    // ZERO assumption/run rows visible to the neighbor (RLS by construction)
    const neighborAssumptions = await countRows(
      `SELECT COUNT(*)::text AS count FROM actuarial_assumptions WHERE tenant_id = $1`,
      [TENANT_B],
    );
    const neighborRuns = await countRows(
      `SELECT COUNT(*)::text AS count FROM actuarial_runs WHERE tenant_id = $1`,
      [TENANT_B],
    );
    expect(neighborAssumptions).toBe(0);
    expect(neighborRuns).toBe(0);
    // the honest not-found on the assumption plane reads the same
    await expect(
      withTenant(TENANT_W308, () =>
        actuarial.activateAssumptionVersion("40800808-0808-4608-8608-408080808080", ACTOR),
      ),
    ).rejects.toBeInstanceOf(ActuarialAssumptionNotFoundError);
  });
});
