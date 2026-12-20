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
import { GoodwillService } from "../../modules/ifrs/application/goodwill-service";
import { CguService } from "../../modules/ifrs/application/cgu-service";
import * as ifrsStore from "../../modules/ifrs/infrastructure/combination.store";
import * as goodwillStore from "../../modules/ifrs/infrastructure/goodwill.store";
import {
  CombinationAlreadyPostedError,
  CombinationConsolidationStateError,
  CombinationStatusInvalidError,
  PpaAllocationIncompleteError,
} from "../../modules/ifrs/domain/ifrs-errors";

/**
 * PHASE-067 (W-304 — T-03, CR-43, L2-06/IFRS 3) ·
 * `combination-posting.db.spec` — **THE COMBINATION POSTING ENGINE** on
 * real PostgreSQL 16 (the phase doc §6.2's own second half — the
 * consideration → the net identifiable assets → the goodwill into the
 * 066 register / the bargain-purchase gain + the acquisition-time
 * consolidation entry into the 034 machinery, proven end-to-end through
 * the REAL engine over the REAL 0260 registers + the standing
 * PostingService; the W-294 ECL engine db-spec precedent verbatim):
 *
 * - L1 **THE FULL ARM** (the frozen seeded fixture — assets 4,700,000 ·
 *   liabilities 1,000,000 · net identifiable assets 3,700,000 ·
 *   consideration 10,500,000): ONE journal through the standing engine —
 *   **THE G-85 LINE SHAPE** asserted on the ENGINE'S OWN journals (DR
 *   ACQUISITION_ASSETS 4,700,000 · CR ACQUISITION_LIABILITIES
 *   1,000,000 · DR GOODWILL 6,800,000 · CR CONSIDERATION_CASH
 *   8,000,000 · CR CONSIDERATION_EQUITY 2,000,000 · CR
 *   CONTINGENT_CONSIDERATION 500,000 — Σ DR == Σ CR EXACTLY) + the
 *   goodwill into the 066 register (D-07: gross 6,800,000, accumulated
 *   0, the D-15 initial allocation window to the acquiring CGU) + the
 *   acquisition-time consolidation entry into the 034 machinery's own
 *   elimination register (D-10 additive: the DRAFT INVESTMENT_EQUITY
 *   document with the CONSOLIDATION_ADJUSTMENT lines + the member pair)
 *   + the COMPLETED flip with BOTH links;
 * - L2 **THE PARTIAL ARM** (the NCI 20% PARTIAL election — the header's
 *   NCI % respected): goodwill 7,540,000 + the NCI_EQUITY leg 740,000 —
 *   the journal's Σ DR == Σ CR EXACTLY (the complement law), the
 *   elimination entry carries the NCI leg;
 * - L3 **THE BARGAIN ARM** (the negative difference — IFRS 3.34): the
 *   BARGAIN_PURCHASE_GAIN P&L line 1,200,000, NO goodwill record (a
 *   bargain purchase creates no goodwill — goodwill_record_id stays
 *   NULL), the elimination entry's gross-up shape;
 * - L4 **THE BR-114 REFUSAL PACK**: the incomplete allocation (a live
 *   line still REQUIRES_VERIFICATION — a fair value the approver never
 *   saw; the all-reversed fold) refuses typed with ZERO residue (no
 *   journal, no goodwill row, no elimination document — the combination
 *   stays APPROVED);
 * - L5 **THE IDEMPOTENCE REFUSAL**: the re-post on the COMPLETED
 *   combination refuses typed naming the standing journal link, ZERO
 *   residue;
 * - L6 **THE FAILURE PACK — ZERO PARTIAL WRITES**: a superseded purpose
 *   mapping (the engine's own fail-closed PURPOSE_NOT_MAPPED) rolls the
 *   WHOLE act back — the combination stays APPROVED, zero journals,
 *   zero goodwill rows, zero elimination documents (ONE ambient
 *   transaction);
 * - L7 the status floors (a DRAFT combination's posting refuses typed —
 *   the SoD approval floor precedes the engine);
 * - L8 **THE RLS TEETH (A2/A7)**: the neighbor tenant reads ZERO rows
 *   on every surface; the foreign id is the honest not-found.
 */

/** The DEDICATED tenant (the W-294 ECL engine precedent — never pollute shared goldens). */
const TENANT_W304 = "30400404-0404-4404-8404-304040404040";
const MEMBER_TENANT_1 = "30400404-0404-4404-8404-304040404101";
const MEMBER_TENANT_2 = "30400404-0404-4404-8404-304040404102";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const goodwillService = new GoodwillService(audit);
const combinations = new CombinationService(audit);
const engine = new CombinationPostingService(audit, posting, goodwillService);
const cgus = new CguService(audit);

/** THE FROZEN SEEDED FIXTURE (the W-303 db-spec golden re-seeded on the
 * engine's own tenant): assets 4,700,000 (PPE 4,200,000 + receivables
 * 500,000) · liabilities 1,000,000 · net identifiable assets 3,700,000
 * · consideration 10,500,000 (cash 8,000,000 + equity 2,000,000 +
 * other 0 + contingent 500,000). */
const ACQUISITION = {
  code: "BC-W304-01",
  acquirerEntityId: "",
  acquireeEntityId: "",
  acquisitionDate: "2026-07-01",
  description: "the W-304 fixture acquisition (the posting engine)",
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

/** The G-85 purpose set's own fixture mapping (the tenant's own mapping
 * act — every leg its own account so the line-shape assertion reads
 * the engine's own journals by account code). */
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
];

interface JournalLineRow {
  line_no: number;
  account_code: string;
  direction: string;
  amount: string;
  source_id: string;
}

/** The engine's own journals (the su-side read — the W-294
 * eclJournalLines helper precedent, re-bound to the combination
 * docType). */
async function combinationJournalLines(sourceId?: string): Promise<JournalLineRow[]> {
  const client = await su();
  const result = await client.query<JournalLineRow>(
    `SELECT l.line_no, a.code AS account_code, l.direction, l.amount::text AS amount,
            e.source_id
     FROM journal_entries e
     JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
     JOIN accounts a ON a.id = l.account_id AND a.tenant_id = l.tenant_id
     WHERE e.tenant_id = $1 AND e.source_type = 'business_combination'
       AND ($2::uuid IS NULL OR e.source_id = $2::uuid)
     ORDER BY e.entry_date, e.created_at, l.line_no`,
    [TENANT_W304, sourceId ?? null],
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

function combinationJournalCount(): Promise<number> {
  return countRows(
    `SELECT COUNT(*)::text AS count FROM journal_entries WHERE tenant_id = $1 AND source_type = 'business_combination'`,
    [TENANT_W304],
  );
}

function goodwillRowCount(): Promise<number> {
  return countRows(`SELECT COUNT(*)::text AS count FROM goodwill_records WHERE tenant_id = $1`, [
    TENANT_W304,
  ]);
}

function eliminationRowCount(): Promise<number> {
  return countRows(`SELECT COUNT(*)::text AS count FROM elimination_entries WHERE tenant_id = $1`, [
    TENANT_W304,
  ]);
}

let cguId = "";

/** The worksheet's frozen seeded lines (the three evidenced lines — the
 * same figures the W-303 fold golden proved). */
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

/** Author + allocate + approve a combination over the frozen worksheet
 * (the L1/L2/L3 fixtures share the helper). */
async function authorApprovedCombination(input: {
  code: string;
  cashConsideration: string;
  equityConsideration?: string;
  contingentConsiderationFv?: string;
  contingentClass?: string | null;
  contingentEvidence?: string | null;
  nciPercentageAtAcquisition?: string | null;
  goodwillMethod?: string | null;
}): Promise<string> {
  return withTenant(TENANT_W304, async () => {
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
        nciPercentageAtAcquisition: input.nciPercentageAtAcquisition ?? null,
        goodwillMethod: input.goodwillMethod ?? null,
      },
      ACTOR,
    );
    for (const line of WORKSHEET_LINES) {
      await combinations.addAllocation(combination.id, line, ACTOR);
    }
    await combinations.approveCombination(combination.id, APPROVER);
    return combination.id;
  });
}

beforeAll(async () => {
  // The accounting fixture boots the suite db + the ACTOR/APPROVER
  // user rows (the audit trail's own FK floor — the W-287/W-294
  // precedent).
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W304 (the combination posting engine)', 'مستأجر محرك ترحيل الدمج', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'W304 member 1', 'العضو ١', 'SAR', 'SA', 'Asia/Riyadh'),
       ($3, 'W304 member 2', 'العضو ٢', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W304, MEMBER_TENANT_1, MEMBER_TENANT_2],
  );
  await su0.end();

  await withTenant(TENANT_W304, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertBranch } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    // THE G-85 PURPOSE SET maps at the tenant's own act (the tenant's
    // mapping surface — fail-closed PURPOSE_NOT_MAPPED until mapped,
    // the CHART_OF_ACCOUNTS §2 law; every leg its own account so the
    // line-shape assertion reads the engine's own journals).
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
    // The fiscal year covering the whole fixture (the OPEN REGULAR
    // period covering the acquisition date — the consolidation entry's
    // own fiscal anchor).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    await insertBranch({
      code: "W304-HQ",
      name: "W304 Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });
    // THE 034 MACHINERY'S OWN MEMBERS: the acquirer + the acquiree are
    // group entities (the composite FK's own parties).
    const { insertGroup, insertGroupMember } = await import(
      "../../modules/consolidation/infrastructure/consolidation.store"
    );
    const group = await insertGroup({
      name: "W304 Group",
      nameAr: "مجموعة W304",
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
    // The acquiring CGU (the D-07 goodwill landing's own home — the
    // D-15 approval gate: the author never approves).
    const cgu = await cgus.createCgu(
      { code: "CGU-W304-01", name: "the W-304 acquiring unit", nameAr: "وحدة الاستحواذ" },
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

describe("PHASE-067 W-304 L1 — THE FULL ARM (the frozen seeded fixture → the goodwill landing + the consolidation entry + the flip)", () => {
  let combinationId = "";
  let result: Awaited<ReturnType<CombinationPostingService["postCombination"]>> | undefined;

  it("the approved combination posts: ONE journal, the goodwill into the 066 register, the D-10 elimination document, and the COMPLETED flip with both links", async () => {
    combinationId = await authorApprovedCombination({ code: "BC-W304-01", cashConsideration: "8000000.0000", equityConsideration: "2000000.0000", contingentConsiderationFv: "500000.0000", contingentClass: "LIABILITY", contingentEvidence: "the earn-out agreement §4.2 (the SPA schedule B)" });
    const journalsBefore = await combinationJournalCount();
    expect(journalsBefore).toBe(0);
    result = await withTenant(TENANT_W304, () =>
      engine.postCombination(combinationId, { cguId }, ACTOR),
    );
    // THE COMPUTATION — the frozen seeded fixture's own numbers
    expect(result.computation.considerationTotal).toBe("10500000.0000");
    expect(result.computation.netIdentifiableAssets).toBe("3700000.0000");
    expect(result.computation.arm).toBe("FULL");
    expect(result.computation.goodwill).toBe("6800000.0000");
    expect(result.computation.bargainPurchaseGain).toBe("0.0000");
    // THE FLIP — COMPLETED with BOTH links
    expect(result.combination.status).toBe("COMPLETED");
    expect(result.combination.journalId).toBe(result.journalEntryId);
    expect(result.combination.goodwillRecordId).toBe(result.goodwillRecordId);
    expect(result.goodwillRecordId).not.toBeNull();
    // ONE journal through the standing engine
    const lines = await combinationJournalLines(combinationId);
    expect(lines).toHaveLength(6);
    expect(
      lines.map((line) => `${line.direction} ${line.account_code} ${line.amount}`),
    ).toEqual([
      "DEBIT 1140 4700000.0000",
      "CREDIT 2130 1000000.0000",
      "DEBIT 1210 6800000.0000",
      "CREDIT 1121 8000000.0000",
      "CREDIT 3100 2000000.0000",
      "CREDIT 2120 500000.0000",
    ]);
    // Σ DR == Σ CR EXACTLY (4,700,000 + 6,800,000 == 1,000,000 + 8,000,000 + 2,000,000 + 500,000)
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(11_500_000);
    expect(credits).toBe(11_500_000);
  });

  it("THE D-07 GOODWILL LANDING — the 066 register's own shape: gross 6,800,000, accumulated 0 (never a fabricated opening balance), the D-15 initial allocation window to the acquiring CGU", async () => {
    const landed = await withTenant(TENANT_W304, () =>
      goodwillStore.findGoodwillById(result!.goodwillRecordId!),
    );
    expect(landed).toBeDefined();
    expect(landed!.code).toBe("GW-BC-W304-01");
    expect(landed!.grossAmount).toBe("6800000.0000");
    expect(landed!.accumulatedImpairment).toBe("0.0000");
    expect(landed!.carrying).toBe("6800000.0000");
    expect(landed!.cguId).toBe(cguId);
    // the D-15 initial allocation window (the append-only membership
    // ledger's own trail — the combination posting is the reason)
    const window = await withTenant(TENANT_W304, () =>
      goodwillStore.findCurrentAllocationForGoodwill(result!.goodwillRecordId!),
    );
    expect(window).toBeDefined();
    expect(window!.cguId).toBe(cguId);
    expect(window!.reason).toContain("BC-W304-01");
  });

  it("THE D-10 ACQUISITION-TIME CONSOLIDATION ENTRY — the 034 machinery's own register: the DRAFT INVESTMENT_EQUITY document with the CONSOLIDATION_ADJUSTMENT lines + the member pair, balanced", async () => {
    const elimination = await withTenant(TENANT_W304, async () => {
      const { findEliminationById } = await import("../../modules/consolidation/infrastructure/consolidation.store");
      return findEliminationById(result!.eliminationId);
    });
    expect(elimination).toBeDefined();
    expect(elimination!.kind).toBe("INVESTMENT_EQUITY");
    expect(elimination!.status).toBe("DRAFT");
    expect(elimination!.memberATenantId).toBe(MEMBER_TENANT_2);
    expect(elimination!.memberBTenantId).toBe(MEMBER_TENANT_1);
    const lines = elimination!.lines as {
      purposeKey: string;
      direction: string;
      amount: string;
      memberTenantId: string | null;
    }[];
    expect(lines.map((line) => `${line.direction} ${line.purposeKey} ${line.amount}`)).toEqual([
      "DEBIT CONSOLIDATION_ADJUSTMENT 3700000.0000",
      "DEBIT CONSOLIDATION_ADJUSTMENT 6800000.0000",
      "CREDIT CONSOLIDATION_ADJUSTMENT 10500000.0000",
    ]);
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(10_500_000);
    expect(credits).toBe(10_500_000);
    // the parent's investment leg sits on the acquirer's member books
    expect(lines[2]!.memberTenantId).toBe(MEMBER_TENANT_1);
    // the machinery's own register count (additive-only — this engine
    // added exactly ONE document)
    expect(await eliminationRowCount()).toBe(1);
  });

  it("the worksheet is FROZEN at COMPLETED (posted facts — the W-303 floor over the engine's own flip)", async () => {
    await expect(
      withTenant(TENANT_W304, () =>
        combinations.addAllocation(
          combinationId,
          {
            assetLiabilityType: "ASSET",
            description: "the late line",
            carryingAmount: "1.0000",
            fairValue: "1.0000",
            sourceEvidence: "the late citation",
          },
          ACTOR,
        ),
      ),
    ).rejects.toMatchObject({ code: "PPA_ALLOCATION_STATUS_INVALID" });
  });
});

describe("PHASE-067 W-304 L2 — THE PARTIAL ARM (the NCI % on the header respected)", () => {
  it("the PARTIAL election posts goodwill 7,540,000 + the NCI_EQUITY leg 740,000 — the complement law holds EXACTLY", async () => {
    const combinationId = await authorApprovedCombination({
      code: "BC-W304-02",
      cashConsideration: "8000000.0000",
      equityConsideration: "2000000.0000",
      contingentConsiderationFv: "500000.0000",
      contingentClass: "LIABILITY",
      contingentEvidence: "the earn-out agreement §7.1",
      nciPercentageAtAcquisition: "20.00",
      goodwillMethod: "PARTIAL",
    });
    const result = await withTenant(TENANT_W304, () =>
      engine.postCombination(combinationId, { cguId }, ACTOR),
    );
    expect(result.computation.arm).toBe("PARTIAL");
    expect(result.computation.acquirerShareOfNetAssets).toBe("2960000.0000");
    expect(result.computation.nciShare).toBe("740000.0000");
    expect(result.computation.goodwill).toBe("7540000.0000");
    // the journal's G-85 shape with the NCI leg
    const lines = await combinationJournalLines(combinationId);
    expect(
      lines.map((line) => `${line.direction} ${line.account_code} ${line.amount}`),
    ).toEqual([
      "DEBIT 1140 4700000.0000",
      "CREDIT 2130 1000000.0000",
      "DEBIT 1210 7540000.0000",
      "CREDIT 1121 8000000.0000",
      "CREDIT 3100 2000000.0000",
      "CREDIT 2120 500000.0000",
      "CREDIT 3110 740000.0000",
    ]);
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(12_240_000);
    expect(credits).toBe(12_240_000);
    // the elimination entry carries the NCI leg on the acquiree side
    const elimination = await withTenant(TENANT_W304, async () => {
      const { findEliminationById } = await import("../../modules/consolidation/infrastructure/consolidation.store");
      return findEliminationById(result.eliminationId);
    });
    const lines2 = elimination!.lines as { direction: string; amount: string; memberTenantId: string | null }[];
    expect(lines2.map((line) => `${line.direction} ${line.amount}`)).toEqual([
      "DEBIT 3700000.0000",
      "DEBIT 7540000.0000",
      "CREDIT 10500000.0000",
      "CREDIT 740000.0000",
    ]);
    expect(lines2[3]!.memberTenantId).toBe(MEMBER_TENANT_2);
  });
});

describe("PHASE-067 W-304 L3 — THE BARGAIN ARM (the negative difference — IFRS 3.34)", () => {
  it("a consideration below the net assets posts the BARGAIN_PURCHASE_GAIN P&L line with NO goodwill record", async () => {
    const goodwillBefore = await goodwillRowCount();
    const combinationId = await authorApprovedCombination({
      code: "BC-W304-03",
      cashConsideration: "2500000.0000",
    });
    const result = await withTenant(TENANT_W304, () =>
      engine.postCombination(combinationId, {}, ACTOR),
    );
    expect(result.computation.goodwill).toBe("0.0000");
    expect(result.computation.bargainPurchaseGain).toBe("1200000.0000");
    // a bargain purchase creates NO goodwill — the link stays NULL
    expect(result.goodwillRecordId).toBeNull();
    expect(result.combination.goodwillRecordId).toBeNull();
    // a bargain purchase creates NO goodwill — the register count is
    // UNCHANGED (the landed rows are the L1/L2 goodwill only)
    expect(await goodwillRowCount()).toBe(goodwillBefore);
    const lines = await combinationJournalLines(combinationId);
    expect(
      lines.map((line) => `${line.direction} ${line.account_code} ${line.amount}`),
    ).toEqual([
      "DEBIT 1140 4700000.0000",
      "CREDIT 2130 1000000.0000",
      "CREDIT 4900 1200000.0000",
      "CREDIT 1121 2500000.0000",
    ]);
    // the elimination entry's gross-up shape: DR the net assets / CR
    // the consideration + CR the gain
    const elimination = await withTenant(TENANT_W304, async () => {
      const { findEliminationById } = await import("../../modules/consolidation/infrastructure/consolidation.store");
      return findEliminationById(result.eliminationId);
    });
    const lines2 = elimination!.lines as { direction: string; amount: string }[];
    expect(lines2.map((line) => `${line.direction} ${line.amount}`)).toEqual([
      "DEBIT 3700000.0000",
      "CREDIT 1200000.0000",
      "CREDIT 2500000.0000",
    ]);
  });
});

describe("PHASE-067 W-304 L4 — THE BR-114 REFUSAL PACK (the incomplete allocation → the typed refusal, ZERO residue)", () => {
  it("a live line still REQUIRES_VERIFICATION (a fair value the approver never saw) refuses typed — the measurement period completes first", async () => {
    // the acts in SEPARATE transactions (the per-line flag derives
    // from the ledger's own created_at vs the approval's approved_at —
    // the W-303 posture law: a line appended AFTER the approval
    // re-flags)
    const combination = await withTenant(TENANT_W304, () =>
      combinations.createCombination(
        { ...ACQUISITION, code: "BC-W304-04", cashConsideration: "10000000.0000", contingentConsiderationFv: "0.0000", contingentClass: null, contingentEvidence: null },
        ACTOR,
      ),
    );
    await withTenant(TENANT_W304, () =>
      combinations.addAllocation(combination.id, WORKSHEET_LINES[0]!, ACTOR),
    );
    await withTenant(TENANT_W304, () => combinations.approveCombination(combination.id, APPROVER));
    // the post-approval line re-flags — the approver never saw it
    await withTenant(TENANT_W304, () =>
      combinations.addAllocation(combination.id, WORKSHEET_LINES[2]!, ACTOR),
    );
    const combinationId = combination.id;
    const worksheet = await withTenant(TENANT_W304, () => combinations.worksheet(combinationId));
    expect(worksheet.requiresVerification).toBe(true);
    const journalsBefore = await combinationJournalCount();
    const goodwillBefore = await goodwillRowCount();
    const eliminationsBefore = await eliminationRowCount();
    await expect(
      withTenant(TENANT_W304, () => engine.postCombination(combinationId, { cguId }, ACTOR)),
    ).rejects.toBeInstanceOf(PpaAllocationIncompleteError);
    // ZERO residue
    expect(await combinationJournalCount()).toBe(journalsBefore);
    expect(await goodwillRowCount()).toBe(goodwillBefore);
    expect(await eliminationRowCount()).toBe(eliminationsBefore);
    const row = await withTenant(TENANT_W304, () => ifrsStore.findCombinationById(combinationId));
    expect(row?.status).toBe("APPROVED");
    expect(row?.journalId).toBeNull();
  });

  it("the all-reversed worksheet refuses typed (every ORIGINAL negated — the fold sums an empty allocation)", async () => {
    const combinationId = await withTenant(TENANT_W304, async () => {
      const combination = await combinations.createCombination(
        { ...ACQUISITION, code: "BC-W304-05", cashConsideration: "10000000.0000", contingentConsiderationFv: "0.0000", contingentClass: null, contingentEvidence: null },
        ACTOR,
      );
      const line = await combinations.addAllocation(combination.id, WORKSHEET_LINES[0]!, ACTOR);
      await combinations.approveCombination(combination.id, APPROVER);
      await combinations.reverseAllocation(
        combination.id,
        line.id,
        { evidence: "the withdrawn appraisal 2026-08" },
        ACTOR,
      );
      return combination.id;
    });
    await expect(
      withTenant(TENANT_W304, () => engine.postCombination(combinationId, { cguId }, ACTOR)),
    ).rejects.toBeInstanceOf(PpaAllocationIncompleteError);
    const row = await withTenant(TENANT_W304, () => ifrsStore.findCombinationById(combinationId));
    expect(row?.status).toBe("APPROVED");
  });
});

describe("PHASE-067 W-304 L5 — THE IDEMPOTENCE REFUSAL (a COMPLETED combination never re-posts)", () => {
  it("the re-post attempt refuses typed naming the standing journal link, ZERO residue", async () => {
    const row = await withTenant(TENANT_W304, () => ifrsStore.findCombinationByCode("BC-W304-01"));
    const journalsBefore = await combinationJournalCount();
    await expect(
      withTenant(TENANT_W304, () => engine.postCombination(row!.id, { cguId }, ACTOR)),
    ).rejects.toBeInstanceOf(CombinationAlreadyPostedError);
    expect(await combinationJournalCount()).toBe(journalsBefore);
  });
});

describe("PHASE-067 W-304 L6 — THE FAILURE PACK: ZERO PARTIAL WRITES (ONE ambient transaction)", () => {
  it("a superseded purpose mapping (the engine's own fail-closed PURPOSE_NOT_MAPPED) rolls the WHOLE act back", async () => {
    const combinationId = await authorApprovedCombination({ code: "BC-W304-06", cashConsideration: "9000000.0000" });
    const journalsBefore = await combinationJournalCount();
    const goodwillBefore = await goodwillRowCount();
    const eliminationsBefore = await eliminationRowCount();
    // supersede the GOODWILL purpose mapping — the engine fails closed
    await withTenant(TENANT_W304, async () => {
      const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
      const mapping = await accounting.findActivePurpose("GOODWILL");
      expect(mapping).toBeDefined();
      await accounting.supersedePurpose(mapping!.id, "2026-01-01");
    });
    await expect(
      withTenant(TENANT_W304, () => engine.postCombination(combinationId, { cguId }, ACTOR)),
    ).rejects.toMatchObject({ code: "PURPOSE_NOT_MAPPED" });
    // ZERO residue — the failed posting rolled the journal + the
    // goodwill landing + the elimination back with it
    expect(await combinationJournalCount()).toBe(journalsBefore);
    expect(await goodwillRowCount()).toBe(goodwillBefore);
    expect(await eliminationRowCount()).toBe(eliminationsBefore);
    const row = await withTenant(TENANT_W304, () => ifrsStore.findCombinationById(combinationId));
    expect(row?.status).toBe("APPROVED");
    expect(row?.journalId).toBeNull();
    expect(row?.goodwillRecordId).toBeNull();
    // restore the mapping for the suites that follow
    await withTenant(TENANT_W304, async () => {
      const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
      const account = await accounting.findAccountByCode("1210");
      await accounting.mapPurpose({
        purposeKey: "GOODWILL",
        accountId: account!.id,
        activeFrom: "2026-01-02",
      });
    });
  });
});

describe("PHASE-067 W-304 L7 — the status floors (the SoD approval floor precedes the engine)", () => {
  it("a DRAFT combination's posting refuses typed", async () => {
    const combinationId = await withTenant(TENANT_W304, async () => {
      const combination = await combinations.createCombination(
        { ...ACQUISITION, code: "BC-W304-07", cashConsideration: "1000000.0000", contingentConsiderationFv: "0.0000", contingentClass: null, contingentEvidence: null },
        ACTOR,
      );
      await combinations.addAllocation(combination.id, WORKSHEET_LINES[0]!, ACTOR);
      return combination.id;
    });
    await expect(
      withTenant(TENANT_W304, () => engine.postCombination(combinationId, { cguId }, ACTOR)),
    ).rejects.toBeInstanceOf(CombinationStatusInvalidError);
  });

  it("the consolidation preconditions refuse typed (the parties must share ONE group + an OPEN period) — proven live on the planted no-period arm", async () => {
    // a combination whose acquisition date sits OUTSIDE every OPEN
    // period of the tenant (FY2026 covers 2026 only)
    const combinationId = await withTenant(TENANT_W304, async () => {
      const combination = await combinations.createCombination(
        {
          ...ACQUISITION,
          code: "BC-W304-08",
          acquisitionDate: "2027-07-01",
          cashConsideration: "1000000.0000",
          contingentConsiderationFv: "0.0000",
          contingentClass: null,
          contingentEvidence: null,
        },
        ACTOR,
      );
      await combinations.addAllocation(combination.id, WORKSHEET_LINES[0]!, ACTOR);
      await combinations.approveCombination(combination.id, APPROVER);
      return combination.id;
    });
    await expect(
      withTenant(TENANT_W304, () => engine.postCombination(combinationId, { cguId }, ACTOR)),
    ).rejects.toBeInstanceOf(CombinationConsolidationStateError);
    const row = await withTenant(TENANT_W304, () => ifrsStore.findCombinationById(combinationId));
    expect(row?.status).toBe("APPROVED");
  });
});

describe("PHASE-067 W-304 L8 — THE RLS TEETH (A2/A7)", () => {
  it("the neighbor tenant's plane reads ZERO rows on every surface; the foreign id is the honest not-found", async () => {
    // the combination plane
    const board = await withTenant(TENANT_B, () => combinations.listCombinations({}));
    expect(board).toHaveLength(0);
    const own = await withTenant(TENANT_W304, () => ifrsStore.findCombinationByCode("BC-W304-01"));
    expect(own).toBeDefined();
    await expect(
      withTenant(TENANT_B, () => engine.postCombination(own!.id, { cguId }, ACTOR)),
    ).rejects.toMatchObject({ code: "COMBINATION_NOT_FOUND" });
    // the engine's own journals: ZERO combination journals on the
    // neighbor (the su-side probe, tenant B)
    const neighborJournals = await countRows(
      `SELECT COUNT(*)::text AS count FROM journal_entries WHERE tenant_id = $1 AND source_type = 'business_combination'`,
      [TENANT_B],
    );
    expect(neighborJournals).toBe(0);
    // the goodwill register's landed rows stay tenant-scoped
    const neighborGoodwill = await countRows(
      `SELECT COUNT(*)::text AS count FROM goodwill_records WHERE tenant_id = $1`,
      [TENANT_B],
    );
    expect(neighborGoodwill).toBe(0);
  });
});
