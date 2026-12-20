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
import { CombinationService } from "../../modules/ifrs/application/combination-service";
import { CombinationPostingService } from "../../modules/ifrs/application/combination-posting-service";
import { ContingentConsiderationService } from "../../modules/ifrs/application/contingent-consideration-service";
import { GoodwillService } from "../../modules/ifrs/application/goodwill-service";
import { CguService } from "../../modules/ifrs/application/cgu-service";
import * as ifrsStore from "../../modules/ifrs/infrastructure/combination.store";
import {
  CombinationStatusInvalidError,
  ContingentConsiderationAbsentError,
  ContingentConsiderationEquityClassError,
  ContingentConsiderationEvidenceRequiredError,
  ContingentConsiderationNoOpError,
} from "../../modules/ifrs/domain/ifrs-errors";

/**
 * PHASE-067 (W-305 — T-04, CR-43, L2-06/IFRS 3) ·
 * `contingent-consideration.db.spec` — **THE CONTINGENT CONSIDERATION** on
 * real PostgreSQL 16 (the phase doc §2.1's own subsequent-measurement arm
 * — the initial recognition at the acquisition-date fair value + the
 * IFRS 3.32 instrument-class remeasurement law, proven end-to-end over
 * the REAL 0260 registers + the standing PostingService; the W-294 ECL
 * engine + W-304 combination-posting db-spec precedents verbatim):
 *
 * - L1 **THE INITIAL RECOGNITION** (the frozen seeded fixture — the
 *   contingent 500,000 LIABILITY at the acquisition-date fair value,
 *   evidenced): the G-85 acquisition journal's OWN contingent leg (CR
 *   CONTINGENT_CONSIDERATION 500,000) + the register surface (the board
 *   + the instrument read: the acquisition-date FV + the class + the
 *   cited evidence + the REQUIRES_VERIFICATION posture + the carrying
 *   fold == the acquisition FV before any run);
 * - L2 **THE HAPPY REMEASUREMENT** (the liability class through P&L):
 *   500,000 → 650,000 at the measurement date — ONE journal through the
 *   standing engine (the source key
 *   contingent_consideration:{id}:remeasure_1), DR the
 *   CONTINGENT_REMEASUREMENT_PNL leg 150,000 / CR the
 *   CONTINGENT_CONSIDERATION liability leg 150,000, Σ DR == Σ CR
 *   EXACTLY; the carrying fold + the runs ledger read the posted run
 *   back (the movement +150,000);
 * - L3 **THE SECOND RUN** (the remeasure_{seq} ladder — the grants
 *   release_{seq} pattern): 650,000 → 600,000 — remeasure_2, the DECREASE
 *   arm (DR the liability / CR the P&L gain), the carrying 600,000 over
 *   TWO listed runs;
 * - L4 **THE EQUITY-REFUSAL PACK — THE IFRS 3.32 LAW**: an
 *   equity-classified instrument NEVER remeasures (the posted EQUITY
 *   combination's attempt refuses typed with ZERO residue — no journal,
 *   no run, the carrying fold untouched);
 * - L5 **THE EVIDENCE-REQUIRED PACK**: a remeasurement without its cited
 *   source refuses typed, ZERO journals;
 * - L6 the floors (an unposted combination's remeasurement refuses
 *   typed — the acquisition entry posts first; the absent instrument;
 *   the zero-delta no-op — a zero journal never posts);
 * - L7 **THE RLS TEETH (A2/A7)**: the neighbor tenant reads ZERO rows
 *   on every surface; the foreign id is the honest not-found; ZERO
 *   contingent journals on the neighbor.
 */

/** The DEDICATED tenant (the W-304 engine precedent — never pollute shared goldens). */
const TENANT_W305 = "30500505-0505-4505-8505-305050505050";
const MEMBER_TENANT_1 = "30500505-0505-4505-8505-305050505101";
const MEMBER_TENANT_2 = "30500505-0505-4505-8505-305050505102";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const goodwillService = new GoodwillService(audit);
const combinations = new CombinationService(audit);
const postingEngine = new CombinationPostingService(audit, posting, goodwillService);
const contingent = new ContingentConsiderationService(audit, posting);
const cgus = new CguService(audit);

/** THE FROZEN SEEDED FIXTURE (the W-304 db-spec golden re-seeded on this
 * wave's own tenant): assets 4,700,000 · liabilities 1,000,000 · net
 * identifiable assets 3,700,000 · consideration 10,500,000 (cash
 * 8,000,000 + equity 2,000,000 + other 0 + the CONTINGENT 500,000 —
 * the IFRS 3.32 arm this wave owns). */
const ACQUISITION = {
  code: "BC-W305-01",
  acquirerEntityId: "",
  acquireeEntityId: "",
  acquisitionDate: "2026-07-01",
  description: "the W-305 fixture acquisition (the contingent consideration)",
  cashConsideration: "8000000.0000",
  equityConsideration: "2000000.0000",
  otherConsideration: "0.0000",
  contingentConsiderationFv: "500000.0000",
  contingentClass: "LIABILITY" as const,
  contingentEvidence: "the earn-out agreement §4.2 (the SPA schedule B)",
  currencyCode: "SAR",
  nciPercentageAtAcquisition: null as string | null,
  goodwillMethod: null as string | null,
  sourceEvidence: "the SPA signed 2026-06-30 (the board resolution 2026-14)",
};

/** The G-85 purpose set + the W-305 P&L purpose's own fixture mapping (the
 * tenant's own mapping act — every leg its own account so the line-shape
 * assertion reads the engine's own journals by account code; the P&L
 * remeasurement leg on the house chart's other-expenses account). */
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
  ["CONTINGENT_REMEASUREMENT_PNL", "5900"],
];

interface JournalLineRow {
  line_no: number;
  account_code: string;
  direction: string;
  amount: string;
  source_type: string;
}

/** The engine's own contingent-consideration journals (the su-side read —
 * the W-304 combinationJournalLines helper precedent, re-bound to this
 * wave's source type). */
async function contingentJournalLines(): Promise<JournalLineRow[]> {
  const client = await su();
  const result = await client.query<JournalLineRow>(
    `SELECT l.line_no, a.code AS account_code, l.direction, l.amount::text AS amount,
            e.source_type
     FROM journal_entries e
     JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
     JOIN accounts a ON a.id = l.account_id AND a.tenant_id = l.tenant_id
     WHERE e.tenant_id = $1 AND e.source_type = 'contingent_consideration'
     ORDER BY e.entry_date, e.created_at, l.line_no`,
    [TENANT_W305],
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

function contingentJournalCount(tenant: string = TENANT_W305): Promise<number> {
  return countRows(
    `SELECT COUNT(*)::text AS count FROM journal_entries WHERE tenant_id = $1 AND source_type = 'contingent_consideration'`,
    [tenant],
  );
}

let cguId = "";

/** The worksheet's frozen seeded lines (the three evidenced lines — the
 * same figures the W-303/W-304 fold goldens proved). */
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

/** Author + allocate + approve + POST a combination over the frozen
 * worksheet (the L1/L4 fixtures share the helper — the remeasurement
 * plane adjusts a POSTED acquisition entry's contingent leg). */
async function postedCombination(input: {
  code: string;
  cashConsideration: string;
  equityConsideration?: string;
  contingentConsiderationFv?: string;
  contingentClass?: string | null;
  contingentEvidence?: string | null;
}): Promise<string> {
  return withTenant(TENANT_W305, async () => {
    const combination = await combinations.createCombination(
      {
        ...ACQUISITION,
        code: input.code,
        cashConsideration: input.cashConsideration,
        equityConsideration: input.equityConsideration ?? "0.0000",
        otherConsideration: "0.0000",
        contingentConsiderationFv: input.contingentConsiderationFv ?? "0.0000",
        contingentClass: input.contingentClass ?? null,
        contingentEvidence: input.contingentEvidence ?? null,
      },
      ACTOR,
    );
    for (const line of WORKSHEET_LINES) {
      await combinations.addAllocation(combination.id, line, ACTOR);
    }
    await combinations.approveCombination(combination.id, APPROVER);
    const posted = await postingEngine.postCombination(combination.id, { cguId }, ACTOR);
    expect(posted.combination.status).toBe("COMPLETED");
    return combination.id;
  });
}

beforeAll(async () => {
  // The accounting fixture boots the suite db + the ACTOR/APPROVER user
  // rows (the audit trail's own FK floor — the W-287/W-304 precedent).
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W305 (the contingent consideration)', 'مستأجر البدل المشروط', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'W305 member 1', 'العضو ١', 'SAR', 'SA', 'Asia/Riyadh'),
       ($3, 'W305 member 2', 'العضو ٢', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W305, MEMBER_TENANT_1, MEMBER_TENANT_2],
  );
  await su0.end();

  await withTenant(TENANT_W305, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertBranch } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    // THE G-85 PURPOSE SET + THE W-305 P&L PURPOSE map at the tenant's
    // own act (the tenant's own mapping surface — fail-closed
    // PURPOSE_NOT_MAPPED until mapped, the CHART_OF_ACCOUNTS §2 law).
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
    // The fiscal year covering the whole fixture (the acquisition date +
    // both remeasurement dates sit in OPEN REGULAR periods).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    await insertBranch({
      code: "W305-HQ",
      name: "W305 Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });
    // THE 034 MACHINERY'S OWN MEMBERS: the acquirer + the acquiree are
    // group entities (the composite FK's own parties).
    const { insertGroup, insertGroupMember } = await import(
      "../../modules/consolidation/infrastructure/consolidation.store"
    );
    const group = await insertGroup({
      name: "W305 Group",
      nameAr: "مجموعة W305",
      baseCurrency: "SAR",
      fxTranslationMethod: "CLOSING_RATE",
      createdBy: null,
    });
    const acquirer = await insertGroupMember({
      groupId: group.id,
      memberTenantId: MEMBER_TENANT_1,
      ownershipPercent: "100.0000",
      createdBy: null,
    });
    const acquiree = await insertGroupMember({
      groupId: group.id,
      memberTenantId: MEMBER_TENANT_2,
      ownershipPercent: "80.0000",
      createdBy: null,
    });
    ACQUISITION.acquirerEntityId = acquirer.id;
    ACQUISITION.acquireeEntityId = acquiree.id;
    // The acquiring CGU (the D-07 goodwill landing's own home — the D-15
    // approval gate: the author never approves).
    const cgu = await cgus.createCgu(
      { code: "CGU-W305-01", name: "the W-305 acquiring unit", nameAr: "وحدة الاستحواذ" },
      ACTOR,
    );
    const active = await cgus.approveCgu(cgu.id, APPROVER);
    cguId = active.id;
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-067 W-305 L1 — THE INITIAL RECOGNITION (the acquisition-date fair value on the posted G-85 entry + the surface)", () => {
  let combinationId = "";

  it("the seeded liability-class contingent 500,000 posts with the acquisition entry (the G-85 contingent leg) and lands on the register surface evidenced + unfloating", async () => {
    combinationId = await postedCombination({
      code: "BC-W305-01",
      cashConsideration: "8000000.0000",
      equityConsideration: "2000000.0000",
      contingentConsiderationFv: "500000.0000",
      contingentClass: "LIABILITY",
      contingentEvidence: "the earn-out agreement §4.2 (the SPA schedule B)",
    });
    // THE G-85 ACQUISITION JOURNAL'S OWN CONTINGENT LEG — the initial
    // recognition at the acquisition-date fair value (the su-side probe
    // over the engine's own business_combination journal).
    const client = await su();
    const initial = await client.query<{
      account_code: string;
      direction: string;
      amount: string;
    }>(
      `SELECT a.code AS account_code, l.direction, l.amount::text AS amount
       FROM journal_entries e
       JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
       JOIN accounts a ON a.id = l.account_id AND a.tenant_id = l.tenant_id
       WHERE e.tenant_id = $1 AND e.source_type = 'business_combination'
         AND e.source_id = $2::uuid AND a.code = '2120'`,
      [TENANT_W305, combinationId],
    );
    await client.end();
    expect(initial.rows).toHaveLength(1);
    expect(initial.rows[0]).toMatchObject({
      account_code: "2120",
      direction: "CREDIT",
      amount: "500000.0000",
    });
    // THE REGISTER SURFACE — the instrument read: the acquisition-date
    // FV + the IFRS 3.32 class + the cited evidence + the carrying fold
    // (== the acquisition FV before any run) + the D-05 posture (an
    // approved + posted combination does NOT float).
    const instrument = await withTenant(TENANT_W305, () =>
      contingent.contingentConsideration(combinationId),
    );
    expect(instrument).toMatchObject({
      combinationId,
      code: "BC-W305-01",
      status: "COMPLETED",
      contingentClass: "LIABILITY",
      currencyCode: "SAR",
      acquisitionDateFv: "500000.0000",
      contingentEvidence: "the earn-out agreement §4.2 (the SPA schedule B)",
      currentCarrying: "500000.0000",
      runCount: 0,
      requiresVerification: false,
    });
    expect(instrument.runs).toHaveLength(0);
    // THE BOARD — the tenant's own register listing carries the row
    const board = await withTenant(TENANT_W305, () => contingent.listContingentConsiderations());
    const row = board.find((entry) => entry.code === "BC-W305-01");
    expect(row).toMatchObject({
      contingentClass: "LIABILITY",
      acquisitionDateFv: "500000.0000",
      currentCarrying: "500000.0000",
      runCount: 0,
      requiresVerification: false,
    });
    // zero remeasurement journals before the first run
    expect(await contingentJournalCount()).toBe(0);
  });
});

describe("PHASE-067 W-305 L2 — THE HAPPY REMEASUREMENT (the liability class through P&L)", () => {
  it("500,000 → 650,000: ONE balanced journal (remeasure_1) — DR the P&L leg / CR the liability leg; the fold + the runs read the posted run back", async () => {
    const combinationId = await withTenant(TENANT_W305, async () => {
      const row = await ifrsStore.findCombinationByCode("BC-W305-01");
      return row!.id;
    });
    const result = await withTenant(TENANT_W305, () =>
      contingent.remeasure(
        combinationId,
        {
          measurementDate: "2026-09-30",
          newFairValue: "650000.0000",
          evidence: "the earn-out revaluation study 2026-09 (the §4.2 schedule)",
        },
        ACTOR,
      ),
    );
    // the computation's own numbers (the frozen instrument: 500,000 → 650,000)
    expect(result.seq).toBe(1);
    expect(result.computation.previousCarrying).toBe("500000.0000");
    expect(result.computation.newFairValue).toBe("650000.0000");
    expect(result.computation.delta).toBe("150000.0000");
    expect(result.computation.pnlEffect).toBe("LOSS");
    expect(result.computation.currentCarrying).toBe("650000.0000");
    // ONE journal through the standing engine — the remeasurement line
    // shape asserted on the ENGINE'S OWN journal (by account code)
    expect(await contingentJournalCount()).toBe(1);
    const lines = await contingentJournalLines();
    expect(lines).toHaveLength(2);
    expect(
      lines.map((line) => `${line.direction} ${line.account_code} ${line.amount}`),
    ).toEqual([
      "DEBIT 5900 150000.0000",
      "CREDIT 2120 150000.0000",
    ]);
    // Σ DR == Σ CR EXACTLY
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(150_000);
    expect(credits).toBe(150_000);
    // THE CARRYING FOLD + THE RUNS LEDGER read the posted run back
    const instrument = await withTenant(TENANT_W305, () =>
      contingent.contingentConsideration(combinationId),
    );
    expect(instrument.currentCarrying).toBe("650000.0000");
    expect(instrument.runCount).toBe(1);
    expect(instrument.runs).toHaveLength(1);
    expect(instrument.runs[0]).toMatchObject({
      operation: "remeasure_1",
      entryDate: "2026-09-30",
      movement: "150000.0000",
    });
    expect(instrument.runs[0]!.entryNo).not.toBeNull();
  });
});

describe("PHASE-067 W-305 L3 — THE SECOND RUN (the remeasure_{seq} ladder)", () => {
  it("650,000 → 600,000: the DECREASE arm posts remeasure_2 (DR the liability / CR the P&L gain); the carrying nets over TWO listed runs", async () => {
    const combinationId = await withTenant(TENANT_W305, async () => {
      const row = await ifrsStore.findCombinationByCode("BC-W305-01");
      return row!.id;
    });
    const result = await withTenant(TENANT_W305, () =>
      contingent.remeasure(
        combinationId,
        {
          measurementDate: "2026-12-31",
          newFairValue: "600000.0000",
          evidence: "the earn-out year-end study 2026-12 (the §4.2 schedule)",
        },
        ACTOR,
      ),
    );
    expect(result.seq).toBe(2);
    expect(result.computation.delta).toBe("-50000.0000");
    expect(result.computation.pnlEffect).toBe("GAIN");
    // the runs ledger + the line shape of the second journal
    const lines = await contingentJournalLines();
    expect(lines).toHaveLength(4);
    expect(
      lines.slice(2).map((line) => `${line.direction} ${line.account_code} ${line.amount}`),
    ).toEqual([
      "DEBIT 2120 50000.0000",
      "CREDIT 5900 50000.0000",
    ]);
    const instrument = await withTenant(TENANT_W305, () =>
      contingent.contingentConsideration(combinationId),
    );
    expect(instrument.currentCarrying).toBe("600000.0000");
    expect(instrument.runCount).toBe(2);
    expect(instrument.runs.map((run) => `${run.operation} ${run.movement}`)).toEqual([
      "remeasure_1 150000.0000",
      "remeasure_2 -50000.0000",
    ]);
  });
});

describe("PHASE-067 W-305 L4 — THE EQUITY-REFUSAL PACK (the IFRS 3.32 law)", () => {
  it("an equity-classified instrument NEVER remeasures — the typed refusal with ZERO residue (no journal, no run, the carrying fold untouched)", async () => {
    // a SECOND posted combination carrying an EQUITY-class contingent
    // (the G-85 journal recognizes it at the acquisition-date fair value
    // all the same — the class governs only the SUBSEQUENT measurement)
    const equityId = await postedCombination({
      code: "BC-W305-02",
      cashConsideration: "8000000.0000",
      equityConsideration: "2200000.0000",
      contingentConsiderationFv: "300000.0000",
      contingentClass: "EQUITY",
      contingentEvidence: "the share-price earn-out agreement §9 (fixed at acquisition)",
    });
    const journalsBefore = await contingentJournalCount();
    const instrumentBefore = await withTenant(TENANT_W305, () =>
      contingent.contingentConsideration(equityId),
    );
    expect(instrumentBefore.contingentClass).toBe("EQUITY");
    expect(instrumentBefore.currentCarrying).toBe("300000.0000");
    expect(instrumentBefore.runCount).toBe(0);
    // THE ATTEMPTED REMEASUREMENT — the IFRS 3.32 law refuses typed
    await expect(
      withTenant(TENANT_W305, () =>
        contingent.remeasure(
          equityId,
          {
            measurementDate: "2026-09-30",
            newFairValue: "450000.0000",
            evidence: "the attempted study 2026-09",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ContingentConsiderationEquityClassError);
    // ZERO residue — no journal, no run, the carrying fold untouched
    expect(await contingentJournalCount()).toBe(journalsBefore);
    const instrumentAfter = await withTenant(TENANT_W305, () =>
      contingent.contingentConsideration(equityId),
    );
    expect(instrumentAfter.currentCarrying).toBe("300000.0000");
    expect(instrumentAfter.runCount).toBe(0);
    expect(instrumentAfter.runs).toHaveLength(0);
  });
});

describe("PHASE-067 W-305 L5 — THE EVIDENCE-REQUIRED PACK (the D-05 law at the remeasurement plane)", () => {
  it("a remeasurement without its cited source refuses typed, ZERO journals", async () => {
    const combinationId = await withTenant(TENANT_W305, async () => {
      const row = await ifrsStore.findCombinationByCode("BC-W305-01");
      return row!.id;
    });
    const journalsBefore = await contingentJournalCount();
    await expect(
      withTenant(TENANT_W305, () =>
        contingent.remeasure(
          combinationId,
          { measurementDate: "2026-12-31", newFairValue: "610000.0000", evidence: "   " },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ContingentConsiderationEvidenceRequiredError);
    expect(await contingentJournalCount()).toBe(journalsBefore);
  });
});

describe("PHASE-067 W-305 L6 — the floors (the COMPLETED precondition + the absent instrument + the no-op)", () => {
  it("an unposted combination's remeasurement refuses typed (the acquisition entry posts first)", async () => {
    const draftId = await withTenant(TENANT_W305, async () => {
      const combination = await combinations.createCombination(
        {
          ...ACQUISITION,
          code: "BC-W305-03",
          cashConsideration: "1000000.0000",
          contingentConsiderationFv: "200000.0000",
          contingentClass: "LIABILITY",
          contingentEvidence: "the draft earn-out schedule §1",
        },
        ACTOR,
      );
      await combinations.addAllocation(combination.id, WORKSHEET_LINES[0]!, ACTOR);
      return combination.id;
    });
    await expect(
      withTenant(TENANT_W305, () =>
        contingent.remeasure(
          draftId,
          {
            measurementDate: "2026-12-31",
            newFairValue: "250000.0000",
            evidence: "the premature study 2026-12",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(CombinationStatusInvalidError);
  });

  it("the unapproved combination's contingent consideration FLOATS on the surface (the D-05 REQUIRES_VERIFICATION posture — the PPA pattern)", async () => {
    const board = await withTenant(TENANT_W305, () => contingent.listContingentConsiderations());
    const floating = board.find((entry) => entry.code === "BC-W305-03");
    expect(floating).toMatchObject({
      contingentClass: "LIABILITY",
      status: "DRAFT",
      acquisitionDateFv: "200000.0000",
      currentCarrying: "200000.0000",
      requiresVerification: true,
    });
  });

  it("a combination without a contingent consideration is the honest absent-instrument refusal (a posted bargain arm carries none)", async () => {
    const absentId = await postedCombination({
      code: "BC-W305-04",
      cashConsideration: "2500000.0000",
    });
    await expect(
      withTenant(TENANT_W305, () => contingent.contingentConsideration(absentId)),
    ).rejects.toBeInstanceOf(ContingentConsiderationAbsentError);
    await expect(
      withTenant(TENANT_W305, () =>
        contingent.remeasure(
          absentId,
          {
            measurementDate: "2026-12-31",
            newFairValue: "100000.0000",
            evidence: "the study on nothing 2026-12",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ContingentConsiderationAbsentError);
    // the absent instrument never lists on the board
    const board = await withTenant(TENANT_W305, () => contingent.listContingentConsiderations());
    expect(board.find((entry) => entry.code === "BC-W305-04")).toBeUndefined();
  });

  it("the zero-delta no-op refuses typed — a zero journal never posts", async () => {
    const combinationId = await withTenant(TENANT_W305, async () => {
      const row = await ifrsStore.findCombinationByCode("BC-W305-01");
      return row!.id;
    });
    const journalsBefore = await contingentJournalCount();
    await expect(
      withTenant(TENANT_W305, () =>
        contingent.remeasure(
          combinationId,
          {
            measurementDate: "2026-12-31",
            newFairValue: "600000.0000",
            evidence: "the unchanged study 2026-12",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ContingentConsiderationNoOpError);
    expect(await contingentJournalCount()).toBe(journalsBefore);
  });
});

describe("PHASE-067 W-305 L7 — THE RLS TEETH (A2/A7)", () => {
  it("the neighbor tenant's plane reads ZERO rows on every surface; the foreign id is the honest not-found; ZERO contingent journals on the neighbor", async () => {
    // the board + the instrument read
    const board = await withTenant(TENANT_B, () => contingent.listContingentConsiderations());
    expect(board).toHaveLength(0);
    const own = await withTenant(TENANT_W305, async () => {
      const row = await ifrsStore.findCombinationByCode("BC-W305-01");
      return row!;
    });
    await expect(
      withTenant(TENANT_B, () => contingent.contingentConsideration(own.id)),
    ).rejects.toMatchObject({ code: "COMBINATION_NOT_FOUND" });
    await expect(
      withTenant(TENANT_B, () =>
        contingent.remeasure(
          own.id,
          {
            measurementDate: "2026-12-31",
            newFairValue: "700000.0000",
            evidence: "the neighbor's attempt 2026-12",
          },
          ACTOR,
        ),
      ),
    ).rejects.toMatchObject({ code: "COMBINATION_NOT_FOUND" });
    // the engine's own journals: ZERO contingent journals on the neighbor
    expect(await contingentJournalCount(TENANT_B)).toBe(0);
  });
});
