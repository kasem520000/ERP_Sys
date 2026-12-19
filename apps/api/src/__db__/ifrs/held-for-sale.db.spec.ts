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
import { StatementQueries } from "../../modules/accounting/application/statement-queries";
import { AssetExtensionsService } from "../../modules/ifrs/application/asset-extensions-service";
import { CategoryService } from "../../modules/fixed_assets/application/category-service";
import { AssetService } from "../../modules/fixed_assets/application/asset-service";
import { DepreciationService } from "../../modules/fixed_assets/application/depreciation-service";
import { RevaluationService } from "../../modules/fixed_assets/application/revaluation-service";
import { incomeStatementContract } from "../../modules/reporting/registry/financial/statements";
import {
  AssetExtensionNotFoundError,
  HfsClockExpiredError,
  HfsCriteriaIncompleteError,
  HfsCriteriaInvalidError,
  HfsEvidenceRequiredError,
  HfsReversalCapExceededError,
  HfsRemeasureNoOpError,
  HfsStatusInvalidError,
  IpFairValueNotAllowedError,
  IpModelReelectionError,
} from "../../modules/ifrs/domain/ifrs-errors";
import { HFS_CRITERION_CODES } from "../../modules/ifrs/application/asset-extensions-service";

/**
 * PHASE-066 (W-289 — T-04, CR-42, L2-03/IFRS 5 + L2-04/IAS 40) ·
 * `held-for-sale.db.spec` — THE HFS + IP ROUND-TRIP on real PostgreSQL 16
 * (the acceptance criterion 4's own letter: «an asset meeting the
 * criteria (sale-active checklist complete) remeasures to
 * carrying-minus-costs-to-sell with the write-down posted; reversal is
 * capped per the BR; discontinued operations split renders in the income
 * statement over seeded data» — the phase doc §6.4, proven end-to-end
 * through the REAL services + the REAL posting engine + the REAL
 * statement machinery):
 *
 * - L1 THE CLASSIFICATION (the IFRS 5 criteria checklist gate): the
 *   incomplete checklist refuses typed with ZERO writes (a missing
 *   criterion + an unmet criterion, each surfaced in the gap) · the
 *   unknown-code shape floor · **THE D-05 EVIDENCE LAW** (no
 *   classification without its cited source) · the green classification
 *   stamps HELD_FOR_SALE + the checklist + the costs-to-sell estimate ·
 *   the re-classification refusal;
 * - L2 THE REMEASUREMENT (IFRS 5.15 — the lower-of law): the write-down
 *   posts through the engine exactly (DR HFS_WRITE_DOWN_LOSS · CR
 *   HFS_VALUATION_ADJUSTMENT at carrying − FVLCTS — the 0255-seeded
 *   purpose pair, NEVER the category FA/ACCUM accounts so the RC-10
 *   register↔GL algebra stays intact by construction) · THE BALANCE
 *   CHECK via the engine's own journals · the board's carrying fold
 *   (the register's current basis − the net write-down) · the no-op
 *   refusal · **THE WITHIN-A-YEAR CLOCK** (IFRS 5.8 — the stale-clock
 *   typed refusal, zero writes);
 * - L3 THE BR-112 CAPPED REVERSAL: the in-cap recovery posts the mirror
 *   journal (DR HFS_VALUATION_ADJUSTMENT · CR HFS_WRITE_DOWN_LOSS) ·
 *   the remaining balance updates on the engine's own journals · the
 *   above-cap recovery REFUSES typed, never a silent clamp;
 * - L4 THE DECLASSIFICATION + THE DEPRECIATION CESSION (IFRS 5.25): the
 *   criteria-failed act returns the asset to held-and-used (WITHDRAWN,
 *   the guarded terminal UPDATE never a delete) · the net write-down
 *   STAYS on the books (the W-290 impairment family owns the recovery)
 *   · the WITHDRAWN terminal never re-classifies · the standing
 *   depreciation assembly EXCLUDES the HELD_FOR_SALE asset with the
 *   typed reason;
 * - L5 THE IP FAMILY (IAS 40): the model election round-trip (the class
 *   flag + fair_value, ONCE — **THE RE-ELECTION REFUSAL**) · the
 *   fair-value update riding the EXISTING 026 REVALUATION MACHINERY
 *   (the standing service's draft + post in one act — the BR-044
 *   three-way mirror to REVALUATION_RESERVE, never a second path) ·
 *   the cost-model FV refusal · **THE DISCLOSURE PACK** (the
 *   properties + the window's additions + the transfers-in from the
 *   audit trail + the rental income from the RENTAL_INCOME purpose
 *   account's posted lines);
 * - L6 **THE DISCONTINUED-OPERATIONS SPLIT (D-08)**: over seeded data —
 *   the write-down + the reversal land in the discontinued section of
 *   the income statement (the statement machinery's own
 *   discontinuedOperationsWindow read over the HFS status, never a new
 *   source table), the continuing sections render net of them, the
 *   net-income total is UNCHANGED by the split (continuing +
 *   discontinued == net income EXACTLY), the contract renders the
 *   discontinued group + the split's totals + the IFRS 5 note, and the
 *   standing assertions (is-tb-tie + the BS current-year tie) hold;
 * - L7 THE RLS ISOLATION PAIR (A2/A7): the neighbor tenant reads ZERO
 *   rows on every surface, and unknown and foreign ids render
 *   identically (the honest not-found);
 * - L8 THE TYPED REFUSALS: the status ladder (remeasure/declassify on
 *   unclassified; classify on WITHDRAWN) + the honest not-found.
 */

/** The DEDICATED tenant (the W-288 grants precedent — never pollute shared goldens). */
const TENANT_W289 = "28928989-0289-4289-8289-289289289289";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const extensions = new AssetExtensionsService(
  audit,
  posting,
  new RevaluationService(audit, posting),
);
const categories = new CategoryService(audit);
const assets = new AssetService(audit);
const depreciation = new DepreciationService();
const statements = new StatementQueries();

const COMPLETE_CHECKLIST = {
  items: HFS_CRITERION_CODES.map((code) => ({ code, met: true })),
};
const EVIDENCE = "the W-289 fixture: the board's sale resolution 2026/07 and the broker's letters";

let hfsLossAccountId = "";
let hfsAdjustmentAccountId = "";
let fixedAssetAccountId = "";
let accumAccountId = "";
let reserveAccountId = "";
let januaryPeriodId = "";

const created: Record<string, string> = {};

interface LineRow {
  account_id: string;
  direction: string;
  amount: string;
  base_amount: string;
  operation: string;
  entry_date: string;
}

/** The engine's own journals for one asset's HFS acts (the su-side
 * read — the acceptance's own balance-check plane). */
async function hfsJournalLines(assetId: string): Promise<LineRow[]> {
  const client = await su();
  const result = await client.query<LineRow>(
    `SELECT l.account_id, l.direction, l.amount::text AS amount,
            l.base_amount::text AS base_amount, e.operation, e.entry_date::text AS entry_date
     FROM journal_entries e
     JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
     WHERE e.tenant_id = $1 AND e.source_type = 'asset_hfs' AND e.source_id = $2
     ORDER BY e.entry_date, e.created_at, l.line_no`,
    [TENANT_W289, assetId],
  );
  await client.end();
  return result.rows;
}

beforeAll(async () => {
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W289 (HFS + investment property)', 'مستأجر الأصول المحتفظ للبيع', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W289],
  );
  await su0.end();

  await withTenant(TENANT_W289, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    // The 0255 purpose trio maps at provisioning (the template markers);
    // the 0037 fixed-assets markers ride the same provisioning.
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    const loss = await accounting.findActivePurpose("HFS_WRITE_DOWN_LOSS");
    const adjustment = await accounting.findActivePurpose("HFS_VALUATION_ADJUSTMENT");
    const fixedAsset = await accounting.findActivePurpose("FIXED_ASSET");
    const accum = await accounting.findActivePurpose("ACCUM_DEPRECIATION");
    const reserve = await accounting.findActivePurpose("REVALUATION_RESERVE");
    if (
      loss === undefined ||
      adjustment === undefined ||
      fixedAsset === undefined ||
      accum === undefined ||
      reserve === undefined
    ) {
      throw new Error("the W-289 fixture purposes are missing");
    }
    hfsLossAccountId = loss.accountId;
    hfsAdjustmentAccountId = adjustment.accountId;
    fixedAssetAccountId = fixedAsset.accountId;
    accumAccountId = accum.accountId;
    reserveAccountId = reserve.accountId;

    // Belt-and-braces purpose mapping (the fixed-assets fixtures'
    // precedent — the CASH purpose carries no template marker, so the
    // seed journals' cash legs resolve through the explicit mapping).
    const { findAccountByCode, insertAccountPurpose } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    const cashAccount = await findAccountByCode("1111");
    if (cashAccount === undefined) {
      throw new Error("the W-289 fixture cash account is missing");
    }
    if ((await accounting.findActivePurpose("CASH")) === undefined) {
      await insertAccountPurpose({
        purposeKey: "CASH",
        accountId: cashAccount.id,
        activeFrom: "2025-12-01",
      });
    }

    // THE FISCAL YEAR (the entries' own periods — the write-down, the
    // reversal, the rental income, the continuing revenue seed, and the
    // IP fair-value update all fall inside FY2026's REGULAR months).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    const year = await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    const { listPeriods } = await import("../../modules/accounting/infrastructure/accounting.store");
    for (const period of await listPeriods(year.id)) {
      if (period.name === "2026-01") {
        januaryPeriodId = period.id;
      }
    }

    // The branch + the fully-mapped category (BR-041 green by
    // construction — the fixed-assets fixtures' own shape).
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
      code: "W289-VEH",
      name: "Vehicles (W289)",
      nameAr: "مركبات (W289)",
      usefulLifeMonthsDefault: 60,
      depreciationMethodDefault: "STRAIGHT_LINE",
      assetPurposeKey: "FIXED_ASSET",
      accumDepreciationPurposeKey: "ACCUM_DEPRECIATION",
      expensePurposeKey: "DEPRECIATION_EXPENSE",
      note: null,
      noteAr: null,
      actorId: ACTOR,
    });

    // THE HFS ASSET (carrying 10,000: cost 12,000 − opening 2,000) + the
    // declassification fixture + the clock fixture + the IP property.
    const hfsAsset = await assets.create({
      code: "W289-ASSET-01",
      name: "The held-for-sale warehouse vehicle",
      nameAr: "مركبة المستودع المحتفظ للبيع",
      categoryId: category.id,
      branchId: mainBranch.id,
      acquisitionDate: "2025-06-01",
      cost: "12000.0000",
      openingAccumulated: "2000.0000",
      actorId: ACTOR,
    });
    const secondAsset = await assets.create({
      code: "W289-ASSET-02",
      name: "The declassification fixture asset",
      nameAr: "أصل سحب التصنيف",
      categoryId: category.id,
      branchId: mainBranch.id,
      acquisitionDate: "2025-06-01",
      cost: "8000.0000",
      openingAccumulated: "1000.0000",
      actorId: ACTOR,
    });
    const clockAsset = await assets.create({
      code: "W289-ASSET-03",
      name: "The within-a-year clock fixture",
      nameAr: "أصل اختبار السنة",
      categoryId: category.id,
      branchId: mainBranch.id,
      acquisitionDate: "2025-06-01",
      cost: "6000.0000",
      openingAccumulated: "500.0000",
      actorId: ACTOR,
    });
    const ipAsset = await assets.create({
      code: "W289-IP-01",
      name: "The investment property",
      nameAr: "العقار الاستثماري",
      categoryId: category.id,
      branchId: mainBranch.id,
      acquisitionDate: "2026-01-05",
      cost: "150000.0000",
      actorId: ACTOR,
    });
    const costIpAsset = await assets.create({
      code: "W289-IP-02",
      name: "The cost-model property",
      nameAr: "عقار نموذج التكلفة",
      categoryId: category.id,
      branchId: mainBranch.id,
      acquisitionDate: "2025-01-10",
      cost: "90000.0000",
      actorId: ACTOR,
    });
    created.hfsAsset = hfsAsset.id;
    created.secondAsset = secondAsset.id;
    created.clockAsset = clockAsset.id;
    created.ipAsset = ipAsset.id;
    created.costIpAsset = costIpAsset.id;

    // THE CONTINUING REVENUE SEED (the split's own contrast line: DR
    // CASH 5,000 · CR SALES_REVENUE 5,000 through the engine — a
    // continuing operation the discontinued section must never touch).
    await posting.post(
      {
        source: { docType: "journal_entry", docId: null, operation: "seed_revenue" },
        entryDate: "2026-02-05",
        description: { en: "The W-289 continuing revenue seed", ar: "بذرة إيراد مستمر" },
        currency: "SAR",
        lines: [
          { purpose: "CASH", direction: "DEBIT", amount: "5000.0000" },
          { purpose: "SALES_REVENUE", direction: "CREDIT", amount: "5000.0000" },
        ],
      },
      { postedBy: ACTOR },
    );

    // THE RENTAL INCOME SEED (the IAS 40 pack's own source: the posted
    // lines on the RENTAL_INCOME purpose account).
    await posting.post(
      {
        source: { docType: "journal_entry", docId: null, operation: "seed_rental" },
        entryDate: "2026-02-10",
        description: { en: "The W-289 rental income seed", ar: "بذرة إيراد الإيجار" },
        currency: "SAR",
        lines: [
          { purpose: "CASH", direction: "DEBIT", amount: "1200.0000" },
          { purpose: "RENTAL_INCOME", direction: "CREDIT", amount: "1200.0000" },
        ],
      },
      { postedBy: ACTOR },
    );
  });
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-066 W-289 L1 — THE CLASSIFICATION (the IFRS 5 criteria checklist gate)", () => {
  it("THE CHECKLIST GATE: an incomplete checklist refuses typed with ZERO writes (missing + unmet surfaced)", async () => {
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.classifyHeldForSale(
          created.hfsAsset!,
          {
            criteria: {
              items: HFS_CRITERION_CODES.filter((code) => code !== "EXPECTED_WITHIN_ONE_YEAR").map(
                (code) => ({ code, met: true }),
              ),
            },
            costsToSell: "500.0000",
            evidence: EVIDENCE,
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(HfsCriteriaIncompleteError);
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.classifyHeldForSale(
          created.hfsAsset!,
          {
            criteria: {
              items: HFS_CRITERION_CODES.map((code) => ({
                code,
                met: code !== "MARKETED_REASONABLY",
              })),
            },
            costsToSell: "500.0000",
            evidence: EVIDENCE,
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(HfsCriteriaIncompleteError);
    const board = await withTenant(TENANT_W289, () => extensions.listHeldForSale());
    expect(board).toHaveLength(0);
  });

  it("the unknown-code shape floor + THE D-05 EVIDENCE LAW refuse typed, zero writes", async () => {
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.classifyHeldForSale(
          created.hfsAsset!,
          {
            criteria: { items: [{ code: "ON_A_WHIM", met: true }] },
            costsToSell: "500.0000",
            evidence: EVIDENCE,
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(HfsCriteriaInvalidError);
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.classifyHeldForSale(
          created.hfsAsset!,
          {
            criteria: COMPLETE_CHECKLIST,
            costsToSell: "500.0000",
            evidence: "   ",
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(HfsEvidenceRequiredError);
    const board = await withTenant(TENANT_W289, () => extensions.listHeldForSale());
    expect(board).toHaveLength(0);
  });

  it("THE GREEN CLASSIFICATION stamps HELD_FOR_SALE with the checklist + the costs-to-sell estimate", async () => {
    const row = await withTenant(TENANT_W289, () =>
      extensions.classifyHeldForSale(
        created.hfsAsset!,
        {
          criteria: COMPLETE_CHECKLIST,
          costsToSell: "500.0000",
          evidence: EVIDENCE,
        },
        ACTOR,
      ),
    );
    expect(row.hfsStatus).toBe("HELD_FOR_SALE");
    expect(row.hfsCostsToSell).toBe("500.0000");
    expect(row.hfsCriteria?.items).toHaveLength(6);
    expect(row.hfsClassifiedAt).not.toBeNull();
    // the re-classification refusal (the ladder — an already-classified
    // asset never re-classifies)
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.classifyHeldForSale(
          created.hfsAsset!,
          { criteria: COMPLETE_CHECKLIST, costsToSell: "1", evidence: EVIDENCE },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(HfsStatusInvalidError);
  });

  it("the classification of the declassification + clock fixtures (the same green path)", async () => {
    const second = await withTenant(TENANT_W289, () =>
      extensions.classifyHeldForSale(
        created.secondAsset!,
        {
          criteria: COMPLETE_CHECKLIST,
          costsToSell: "300.0000",
          evidence: EVIDENCE,
        },
        ACTOR,
      ),
    );
    expect(second.hfsStatus).toBe("HELD_FOR_SALE");
    const clock = await withTenant(TENANT_W289, () =>
      extensions.classifyHeldForSale(
        created.clockAsset!,
        {
          criteria: COMPLETE_CHECKLIST,
          costsToSell: "100.0000",
          evidence: EVIDENCE,
        },
        ACTOR,
      ),
    );
    expect(clock.hfsStatus).toBe("HELD_FOR_SALE");
  });
});

describe("PHASE-066 W-289 L2 — THE REMEASUREMENT (the write-down through the engine)", () => {
  it("THE WRITE-DOWN posts through the engine exactly + THE BALANCE CHECK via the engine's own journals", async () => {
    // carrying 10,000; FVLCTS = 9,000 − 500 = 8,500 → the 1,500 write-down.
    const result = await withTenant(TENANT_W289, () =>
      extensions.remeasureHeldForSale(
        created.hfsAsset!,
        {
          fairValue: "9000.0000",
          costsToSell: "500.0000",
          actDate: "2026-02-01",
          evidence: EVIDENCE,
        },
        APPROVER,
      ),
    );
    expect(result.writeDown).toBe("1500.0000");
    expect(result.entryNo).toMatch(/^JE-/);

    const lines = await hfsJournalLines(created.hfsAsset!);
    expect(lines).toHaveLength(2);
    const debit = lines.find((line) => line.direction === "DEBIT")!;
    const credit = lines.find((line) => line.direction === "CREDIT")!;
    expect(debit.account_id).toBe(hfsLossAccountId);
    expect(credit.account_id).toBe(hfsAdjustmentAccountId);
    expect(debit.amount).toBe("1500.0000");
    expect(credit.amount).toBe("1500.0000");
    expect(debit.base_amount).toBe("1500.0000");
    expect(debit.operation).toBe("remeasure_1");
    expect(debit.entry_date).toBe("2026-02-01");

    // the board's carrying fold: register 10,000 − net write-down 1,500.
    const board = await withTenant(TENANT_W289, () => extensions.listHeldForSale());
    const row = board.find((entry) => entry.assetId === created.hfsAsset!)!;
    expect(row.registerCarrying).toBe("10000.0000");
    expect(row.netWriteDown).toBe("1500.0000");
    expect(row.carrying).toBe("8500.0000");
  });

  it("the no-op refusal (FVLCTS at or above the carrying posts nothing)", async () => {
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.remeasureHeldForSale(
          created.hfsAsset!,
          {
            fairValue: "11000.0000",
            costsToSell: "500.0000",
            actDate: "2026-02-15",
            evidence: EVIDENCE,
          },
          APPROVER,
        ),
      ),
    ).rejects.toBeInstanceOf(HfsRemeasureNoOpError);
    const lines = await hfsJournalLines(created.hfsAsset!);
    expect(lines).toHaveLength(2);
  });

  it("THE WITHIN-A-YEAR CLOCK: the stale classification refuses typed, zero writes (IFRS 5.8)", async () => {
    // W-289 REPAIR (the fixture's own clock setup — the authoring
    // session's catch): the register stamps hfs_classified_at at the
    // act's own runtime moment, and a fresh stamp is never stale — the
    // original fixture dated the remeasure 2027-02-01 against a
    // runtime stamp of 2026-12-19, inside the one-year window, so the
    // engine's period lookup failed FIRST (PostingError: no fiscal
    // period covers 2027-02-01) instead of the clock's typed refusal.
    // The unit battery pins the law against a FIXED stamp
    // (asset-extensions.spec (iv): classified 2026-01-15, act
    // 2027-02-01 → HfsClockExpiredError, boundary day passes); this DB
    // fixture ages the SAME clock through the sanctioned su plane
    // (the sandbox-expiry backdate precedent — fixture state, never a
    // production write path): the classification is stamped
    // 2025-12-01, so the act dated 2027-02-01 is past the one-year
    // window (IFRS 5.8's own expectation).
    {
      const aged = await su();
      await aged.query(
        `UPDATE assets SET hfs_classified_at = TIMESTAMPTZ '2025-12-01 10:00:00+00'
         WHERE tenant_id = $1 AND id = $2`,
        [TENANT_W289, created.clockAsset!],
      );
      await aged.end();
    }
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.remeasureHeldForSale(
          created.clockAsset!,
          {
            fairValue: "3000.0000",
            costsToSell: "100.0000",
            actDate: "2027-02-01",
            evidence: EVIDENCE,
          },
          APPROVER,
        ),
      ),
    ).rejects.toBeInstanceOf(HfsClockExpiredError);
    const lines = await hfsJournalLines(created.clockAsset!);
    expect(lines).toHaveLength(0);
  });
});

describe("PHASE-066 W-289 L3 — THE BR-112 CAPPED REVERSAL (limited to the prior write-down)", () => {
  it("the in-cap recovery posts the mirror journal; the remaining balance updates", async () => {
    // carrying 8,500; FVLCTS = 9,700 − 500 = 9,200 → the 700 recovery,
    // within the 1,500 prior write-down.
    const result = await withTenant(TENANT_W289, () =>
      extensions.reverseHeldForSale(
        created.hfsAsset!,
        {
          fairValue: "9700.0000",
          costsToSell: "500.0000",
          actDate: "2026-03-01",
          evidence: EVIDENCE,
        },
        APPROVER,
      ),
    );
    expect(result.reversal).toBe("700.0000");

    const lines = await hfsJournalLines(created.hfsAsset!);
    expect(lines).toHaveLength(4);
    const reversalDebit = lines.find(
      (line) => line.direction === "DEBIT" && line.operation === "reverse_2",
    )!;
    const reversalCredit = lines.find(
      (line) => line.direction === "CREDIT" && line.operation === "reverse_2",
    )!;
    expect(reversalDebit.account_id).toBe(hfsAdjustmentAccountId);
    expect(reversalCredit.account_id).toBe(hfsLossAccountId);
    expect(reversalDebit.amount).toBe("700.0000");

    // the remaining balance: 1,500 − 700 = 800 (the engine's own journals).
    const board = await withTenant(TENANT_W289, () => extensions.listHeldForSale());
    const row = board.find((entry) => entry.assetId === created.hfsAsset!)!;
    expect(row.netWriteDown).toBe("800.0000");
    expect(row.carrying).toBe("9200.0000");
  });

  it("the above-cap recovery REFUSES typed — never a silent clamp (zero residue)", async () => {
    // carrying 9,200; FVLCTS = 12,300 − 500 = 11,800 → the 2,600
    // recovery, ABOVE the 800 remaining prior write-down.
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.reverseHeldForSale(
          created.hfsAsset!,
          {
            fairValue: "12300.0000",
            costsToSell: "500.0000",
            actDate: "2026-04-01",
            evidence: EVIDENCE,
          },
          APPROVER,
        ),
      ),
    ).rejects.toBeInstanceOf(HfsReversalCapExceededError);
    const lines = await hfsJournalLines(created.hfsAsset!);
    expect(lines).toHaveLength(4);
  });
});

describe("PHASE-066 W-289 L4 — THE DECLASSIFICATION + THE DEPRECIATION CESSION (IFRS 5.25)", () => {
  it("the criteria-failed act returns the asset to held-and-used; the net write-down STAYS", async () => {
    // a write-down first (carrying 7,000; FVLCTS 5,600 → 1,400).
    await withTenant(TENANT_W289, () =>
      extensions.remeasureHeldForSale(
        created.secondAsset!,
        {
          fairValue: "5900.0000",
          costsToSell: "300.0000",
          actDate: "2026-02-10",
          evidence: EVIDENCE,
        },
        APPROVER,
      ),
    );
    const withdrawn = await withTenant(TENANT_W289, () =>
      extensions.declassifyHeldForSale(
        created.secondAsset!,
        { reason: "the buyer withdrew — the criteria failed" },
        APPROVER,
      ),
    );
    expect(withdrawn.hfsStatus).toBe("WITHDRAWN");

    // THE NET WRITE-DOWN STAYS (the engine's own journals — the
    // declassified asset's recovery is the W-290 impairment family's own
    // act, never fabricated here).
    const lines = await hfsJournalLines(created.secondAsset!);
    expect(lines).toHaveLength(2);
    const board = await withTenant(TENANT_W289, () => extensions.listHeldForSale());
    const row = board.find((entry) => entry.assetId === created.secondAsset!)!;
    expect(row.hfsStatus).toBe("WITHDRAWN");
    expect(row.netWriteDown).toBe("1400.0000");

    // THE WITHDRAWN TERMINAL never re-classifies.
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.classifyHeldForSale(
          created.secondAsset!,
          { criteria: COMPLETE_CHECKLIST, costsToSell: "1", evidence: EVIDENCE },
          APPROVER,
        ),
      ),
    ).rejects.toBeInstanceOf(HfsStatusInvalidError);
  });

  it("THE DEPRECIATION CESSION (IFRS 5.25): the standing assembly EXCLUDES the HELD_FOR_SALE asset", async () => {
    const outcome = await withTenant(TENANT_W289, () =>
      depreciation.eligibleAssetsForPeriod({
        id: januaryPeriodId,
        name: "2026-01",
        kind: "REGULAR",
        startDate: "2026-01-01",
        endDate: "2026-01-31",
        status: "OPEN",
      }),
    );
    const hfsExcluded = outcome.excluded.find(
      (row) => row.assetId === created.hfsAsset && row.reason === "HELD_FOR_SALE",
    );
    expect(hfsExcluded).toBeDefined();
    expect(hfsExcluded!.code).toBe("W289-ASSET-01");
    // W-289 REPAIR (the authoring session's catch): the original loop
    // also swept the CLOCK fixture into the never-excluded set under
    // the comment "the unclassified + withdrawn assets" — but the clock
    // fixture is STILL HELD_FOR_SALE at this point (its stale-clock
    // remeasure refused with ZERO writes above; the re-affirmation or
    // declassification is the tenant's own next act, never a silent
    // side effect of a typed refusal). IFRS 5.25's cession keys on the
    // register's OWN current status — depreciation ceases for EVERY
    // HELD_FOR_SALE-classified asset, so the clock fixture MUST hit the
    // same typed exclusion as the primary one; only the WITHDRAWN
    // (declassified) asset returns to held-and-used and never hits it.
    const clockExcluded = outcome.excluded.find(
      (row) => row.assetId === created.clockAsset && row.reason === "HELD_FOR_SALE",
    );
    expect(clockExcluded).toBeDefined();
    expect(clockExcluded!.code).toBe("W289-ASSET-03");
    // the WITHDRAWN (declassified) asset never hits the HFS exclusion
    // (it participates in the run's own math as before — the zero-
    // behavior change law for every non-HFS asset).
    for (const assetId of [created.secondAsset!, created.ipAsset!, created.costIpAsset!]) {
      const row = outcome.excluded.find(
        (entry) => entry.assetId === assetId && entry.reason === "HELD_FOR_SALE",
      );
      expect(row).toBeUndefined();
    }
  });
});

describe("PHASE-066 W-289 L5 — THE IP FAMILY (the election + the 026 machinery + the pack)", () => {
  it("THE MODEL ELECTION lands the class flag + fair_value ONCE; the RE-ELECTION refuses typed", async () => {
    const elected = await withTenant(TENANT_W289, () =>
      extensions.electInvestmentProperty(
        created.ipAsset!,
        { model: "fair_value", evidence: "the lease register: the property is rented out" },
        ACTOR,
      ),
    );
    expect(elected.isInvestmentProperty).toBe(true);
    expect(elected.ipModel).toBe("fair_value");
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.electInvestmentProperty(created.ipAsset!, { model: "cost" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(IpModelReelectionError);

    const costElected = await withTenant(TENANT_W289, () =>
      extensions.electInvestmentProperty(created.costIpAsset!, { model: "cost" }, ACTOR),
    );
    expect(costElected.ipModel).toBe("cost");
  });

  it("THE FV UPDATE rides the EXISTING 026 REVALUATION MACHINERY (draft + post in one act)", async () => {
    const result = await withTenant(TENANT_W289, () =>
      extensions.updateInvestmentPropertyFairValue(
        created.ipAsset!,
        {
          revaluationDate: "2026-02-15",
          newGrossValue: "160000.0000",
          newAccumulated: "6000.0000",
          reason: "the annual fair-value update (IAS 40 — the W-289 fixture valuation)",
        },
        APPROVER,
      ),
    );
    expect(result.revaluation.status).toBe("POSTED");
    expect(result.journalEntryId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    // THE 026 MACHINERY'S OWN JOURNAL (the BR-044 three-way mirror:
    // g = 10,000 · r = 6,000 · delta = 4,000 — DR FA · CR ACCUM · CR
    // RESERVE, never a second revaluation path).
    const client = await su();
    const lines = await client.query<LineRow>(
      `SELECT l.account_id, l.direction, l.amount::text AS amount
       FROM journal_entries e
       JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
       JOIN asset_revaluations rv ON rv.journal_entry_id = e.id
       WHERE e.tenant_id = $1 AND rv.asset_id = $2
       ORDER BY l.line_no`,
      [TENANT_W289, created.ipAsset!],
    );
    await client.end();
    expect(lines.rows).toHaveLength(3);
    expect(
      lines.rows.find(
        (line) => line.account_id === fixedAssetAccountId && line.direction === "DEBIT",
      )!.amount,
    ).toBe("10000.0000");
    expect(
      lines.rows.find((line) => line.account_id === accumAccountId && line.direction === "CREDIT")!
        .amount,
    ).toBe("6000.0000");
    expect(
      lines.rows.find((line) => line.account_id === reserveAccountId && line.direction === "CREDIT")!
        .amount,
    ).toBe("4000.0000");
  });

  it("THE FV-MODEL LAW: a cost-model property's fair-value update refuses typed", async () => {
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.updateInvestmentPropertyFairValue(
          created.costIpAsset!,
          {
            revaluationDate: "2026-02-15",
            newGrossValue: "95000.0000",
            newAccumulated: "1000.0000",
            reason: "an update the cost model never rides",
          },
          APPROVER,
        ),
      ),
    ).rejects.toBeInstanceOf(IpFairValueNotAllowedError);
  });

  it("THE DISCLOSURE PACK (the additions/transfers/rental-income data shape the W-295 contract renders)", async () => {
    const pack = await withTenant(TENANT_W289, () =>
      extensions.ipDisclosurePack({ fromDate: "2026-01-01", toDate: "2026-12-31" }),
    );
    expect(pack.properties.map((row) => row.code)).toEqual(["W289-IP-01", "W289-IP-02"]);
    const fv = pack.properties.find((row) => row.code === "W289-IP-01")!;
    expect(fv.model).toBe("fair_value");
    expect(fv.lastFairValueBasis).toBe("154000.0000"); // 160,000 − 6,000 (the posted revaluation)
    // the additions: the window's acquired properties (W289-IP-01
    // acquired 2026-01-05; W289-IP-02 acquired 2025-01-10 — outside).
    expect(pack.additions.map((row) => row.code)).toEqual(["W289-IP-01"]);
    expect(pack.additionsTotal).toBe("150000.0000");
    // the transfers-in: the audit trail's own election events.
    expect(pack.transfersIn).toHaveLength(2);
    expect(pack.transfersIn.map((row) => row.assetCode)).toEqual(["W289-IP-01", "W289-IP-02"]);
    // the rental income: the RENTAL_INCOME account's posted lines.
    expect(pack.rentalIncome).toEqual({ mapped: true, total: "1200.0000" });
  });
});

describe("PHASE-066 W-289 L6 — THE DISCONTINUED-OPERATIONS SPLIT (D-08 — over seeded data)", () => {
  it("the statement machinery splits the HFS results into the discontinued section; the net-income total is UNCHANGED", async () => {
    const is = await withTenant(TENANT_W289, () =>
      statements.incomeStatement({
        fromDate: "2026-01-01",
        toDate: "2026-12-31",
        asOf: null,
        fiscalYearStart: "2026-01-01",
      }),
    );
    // THE DISCONTINUED SECTION: the 5920 account's net movement over
    // the CURRENTLY-HELD-FOR-SALE asset's IFRS 5 journals (the 1,500
    // write-down − the 700 reversal = 800 presented).
    expect(is.discontinued).toHaveLength(1);
    expect(is.discontinued[0]!.accountId).toBe(hfsLossAccountId);
    expect(is.discontinued[0]!.presented).toBe("800.0000");
    // THE CONTINUING SECTIONS render net of the discontinued lines: the
    // revenue 5,000 + the rental 1,200; the remaining 5920 movement —
    // the WITHDRAWN (declassified) fixture's in-window 1,400 write-down
    // — STAYS in continuing expenses. W-289 REPAIR (the authoring
    // session's arithmetic catch): the original expectations here were
    // 0/6,200/5,400 — they omitted the declassified fixture's posted
    // write-down from the window's ledger entirely, which no
    // presentation split may do: the write-down is POSTED (L4's own
    // balance check pins its 1,400 net on the engine's journals), and
    // per IFRS 5.32(a) a single asset that ceased to be
    // held-for-sale-classified is NOT a discontinued operation — its
    // recognized write-down remains a CONTINUING expense (the D-08
    // split is a presentation extension over the HFS STATUS, and the
    // status at presentation time is WITHDRAWN). The full-window net
    // income is therefore 6,200 − 1,400 − 800 = 4,000 — UNCHANGED by
    // the split, exactly as this test's own title demands — and it is
    // the only figure the is-tb-tie below (6,200 revenue / 2,200
    // expense movements off the trial balance) can PASS with.
    expect(is.totals.netRevenue).toBe("6200.0000");
    expect(is.totals.expenseTotal).toBe("1400.0000");
    // THE SPLIT'S OWN INVARIANT: continuing + discontinued == the
    // full-window net income EXACTLY (6,200 − 1,400 − 800 = 4,000).
    expect(is.totals.continuingNetIncome).toBe("4800.0000");
    expect(is.totals.discontinuedTotal).toBe("-800.0000");
    expect(is.totals.netIncome).toBe("4000.0000");
    expect(is.totals.netIncome).toBe(
      (
        Number.parseFloat(is.totals.continuingNetIncome) +
        Number.parseFloat(is.totals.discontinuedTotal)
      ).toFixed(4),
    );
  });

  it("the contract renders the discontinued group + the split's totals + the IFRS 5 note; the assertions hold", async () => {
    const content = await withTenant(TENANT_W289, () =>
      incomeStatementContract.run(
        {
          tenantId: TENANT_W289,
          userId: ACTOR,
          effectiveBranchIds: null,
          baseCurrency: "SAR",
          permissions: new Set(["reports.financial.is.read"]),
        },
        { dateFrom: "2026-01-01", dateTo: "2026-12-31", locale: "en" },
      ),
    );
    expect(content.groups.map((group) => group.key)).toContain("discontinued");
    const discontinuedRows = content.rows.filter((row) => row.groupKey === "discontinued");
    expect(discontinuedRows).toHaveLength(1);
    expect(discontinuedRows[0]!.values.accountCode).toBe("5920");
    expect(discontinuedRows[0]!.values.amount).toBe("800.0000");
    const totalIds = content.totals.map((total) => total.id);
    expect(totalIds).toContain("continuingNetIncome");
    expect(totalIds).toContain("discontinuedOperations");
    // W-289 REPAIR (same arithmetic catch as the L6 machinery test
    // above): the full-window net income is 6,200 − 1,400 − 800 =
    // 4,000 — the declassified fixture's in-window write-down is a
    // continuing expense (IFRS 5.32(a)), and 4,000 is the only figure
    // the standing is-tb-tie + BS-current-year assertions (both
    // asserted below) can PASS with.
    expect(content.totals.find((total) => total.id === "netIncome")!.amount).toBe("4000.0000");
    expect((content.notes ?? []).length).toBeGreaterThan(0);
    // THE STANDING ASSERTIONS still hold over the SAME numbers (the
    // split never re-measures: the tie's sides include the
    // discontinued amounts exactly).
    expect(content.assertionResults.every((result) => result.status === "PASS")).toBe(true);
  });
});

describe("PHASE-066 W-289 L7 — THE RLS ISOLATION PAIR (A2/A7)", () => {
  it("the neighbor tenant reads ZERO rows on every surface; unknown and foreign ids render identically", async () => {
    const board = await withTenant(TENANT_B, () => extensions.listHeldForSale());
    expect(board).toHaveLength(0);
    const ipBoard = await withTenant(TENANT_B, () => extensions.listInvestmentProperty());
    expect(ipBoard).toHaveLength(0);
    const pack = await withTenant(TENANT_B, () =>
      extensions.ipDisclosurePack({ fromDate: "2026-01-01", toDate: "2026-12-31" }),
    );
    expect(pack.properties).toHaveLength(0);
    expect(pack.rentalIncome).toEqual({ mapped: false, total: "0.0000" });

    // A7 parity: an unknown uuid and the W-289 tenant's own asset id
    // render the IDENTICAL honest not-found under the neighbor's RLS.
    const unknown = "00000000-0000-4000-8000-0000000000ff";
    await expect(
      withTenant(TENANT_B, () =>
        extensions.declassifyHeldForSale(unknown, { reason: "probe" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(AssetExtensionNotFoundError);
    await expect(
      withTenant(TENANT_B, () =>
        extensions.declassifyHeldForSale(created.hfsAsset!, { reason: "probe" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(AssetExtensionNotFoundError);
  });
});

describe("PHASE-066 W-289 L8 — THE TYPED REFUSALS (the ladder + the not-found)", () => {
  it("an unclassified asset never remeasures/declassifies; the honest not-found", async () => {
    // a fresh unclassified asset (never classified — the clock fixture is
    // classified; create the probe through the register service)
    const { listBranches } = await import("../../modules/tenancy/infrastructure/tenancy.store");
    const mainBranch = (
      await withTenant(TENANT_W289, () => listBranches(null))
    ).find((row) => row.code === "MAIN");
    const categoryId = (
      await withTenant(TENANT_W289, () => categories.list({}))
    )[0]!.id;
    const fresh = await withTenant(TENANT_W289, () =>
      assets.create({
        code: "W289-ASSET-04",
        name: "The unclassified probe",
        nameAr: "أصل غير مصنف",
        categoryId,
        branchId: mainBranch!.id,
        acquisitionDate: "2025-06-01",
        cost: "1000.0000",
        actorId: ACTOR,
      }),
    );
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.remeasureHeldForSale(
          fresh.id,
          { fairValue: "900.0000", costsToSell: "0", actDate: "2026-02-01", evidence: EVIDENCE },
          APPROVER,
        ),
      ),
    ).rejects.toBeInstanceOf(HfsStatusInvalidError);
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.declassifyHeldForSale(fresh.id, { reason: "probe" }, APPROVER),
      ),
    ).rejects.toBeInstanceOf(HfsStatusInvalidError);
    const unknown = "00000000-0000-4000-8000-0000000000fe";
    await expect(
      withTenant(TENANT_W289, () =>
        extensions.classifyHeldForSale(
          unknown,
          { criteria: COMPLETE_CHECKLIST, costsToSell: "0", evidence: EVIDENCE },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(AssetExtensionNotFoundError);
  });
});
