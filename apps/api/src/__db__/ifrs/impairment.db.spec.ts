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
import { CoaService } from "../../modules/accounting/application/coa-service";
import { AssetExtensionsService } from "../../modules/ifrs/application/asset-extensions-service";
import { CguService } from "../../modules/ifrs/application/cgu-service";
import { ImpairmentService, IMPAIRMENT_INDICATOR_CODES } from "../../modules/ifrs/application/impairment-service";
import { CategoryService } from "../../modules/fixed_assets/application/category-service";
import { AssetService } from "../../modules/fixed_assets/application/asset-service";
import { RevaluationService } from "../../modules/fixed_assets/application/revaluation-service";
import {
  CguAllocationReasonRequiredError,
  CguAllocationStateError,
  CguNotFoundError,
  CguSodRefusedError,
  ImpairmentAmountInvalidError,
  ImpairmentChecklistIncompleteError,
  ImpairmentChecklistInvalidError,
  ImpairmentEvidenceRequiredError,
  ImpairmentReversalCapExceededError,
  ImpairmentSodRefusedError,
  ImpairmentTestNotFoundError,
  ImpairmentTestStateError,
} from "../../modules/ifrs/domain/ifrs-errors";
import { HFS_CRITERION_CODES } from "../../modules/ifrs/application/asset-extensions-service";

/**
 * PHASE-066 (W-290 — T-05, CR-42, L2-13/IAS 36) ·
 * `impairment.db.spec` — THE CGU + IMPAIRMENT ROUND-TRIP on real
 * PostgreSQL 16 (the acceptance criterion §6.5's own letter: «an
 * end-to-end test — indicators checklist → CGU allocation →
 * recoverable amount (FVCTS vs VIU) → loss posting (balanced golden) →
 * capped reversal; failure packs (no checklist, unmapped accounts →
 * typed rejections, zero partial writes)» — proven end-to-end through
 * the REAL services + the REAL posting engine + the 0256 purpose
 * family):
 *
 * - L1 THE CGU REGISTER (the D-15 approval gate + the append-only
 *   allocation history): the author's own approval REFUSES typed (a
 *   different actor holding ifrs.impairment.approve activates the
 *   definition with the review pair) · the DRAFT unit never takes
 *   allocations; the rationale law; the no-op re-allocation · THE
 *   WINDOW MODEL (a reallocation CLOSES the prior window exactly once
 *   + INSERTs the successor; the identity facts never rewritten; the
 *   one-open-window law);
 * - L2 THE INDICATOR CHECKLIST + THE D-05 EVIDENCE (the failure
 *   packs): the incomplete/absent checklist refuses typed with ZERO
 *   writes · the unknown-code shape floor · the FVCTS/VIU legs without
 *   their cited source refuse typed;
 * - L3 THE RECOVERABLE AMOUNT (the worksheet): FVCTS and VIU BOTH
 *   entered — **the HIGHER of the two wins** (IAS 36.6) — the
 *   computed impairment + the PROPOSED allocation ladder (goodwill
 *   first, then pro-rata by carrying) land as the DRAFT row with NO
 *   journal (the D-05 worksheet mode);
 * - L4 **THE LOSS POSTING through the engine** (the golden G-81
 *   shape): the SoD floor (the worksheet's author never posts it) ·
 *   the fresh re-derivation · DR IMPAIRMENT_LOSS · CR
 *   ACCUMULATED_IMPAIRMENT at carrying − recoverable through the
 *   engine's own journals (the 0256 purpose pair, NEVER the category
 *   FA/ACCUM accounts) · the COMPLETED fact row on the append-only
 *   ledger · the per-asset accumulated fold + the goodwill rung's own
 *   adjustment · the double-post guard;
 * - L5 **THE BR-109 CAPPED REVERSAL** (the G-82 shape): the
 *   above-cap recovery REFUSES typed (never a silent clamp) · the
 *   in-cap recovery posts the mirror journal (DR ACCUMULATED_
 *   IMPAIRMENT · CR IMPAIRMENT_LOSS) with the capped pro-rata ladder ·
 *   the accumulated fold after · the recovery-of-a-recovery refusal;
 * - L6 **THE UNMAPPED-PURPOSE FAILURE PACK + ZERO PARTIAL WRITES**: a
 *   superseded ACCUMULATED_IMPAIRMENT mapping → the engine's own
 *   PURPOSE_NOT_MAPPED typed refusal, the worksheet STAYS DRAFT, no
 *   fact row, no journal, the goodwill adjustment ROLLED BACK (the
 *   posting + the fact + the adjustments land in ONE ambient
 *   transaction);
 * - L7 THE RLS ISOLATION PAIR (A2/A7): the neighbor tenant reads ZERO
 *   rows on every surface, and unknown and foreign ids render
 *   identically (the honest not-found);
 * - L8 THE TYPED REFUSALS: the exactly-one-target shape law · the
 *   DRAFT-worksheet reversal refusal · the honest not-found · THE HFS
 *   SEPARATION (an IFRS 5 asset never joins a CGU, never tests — the
 *   held-and-used population is the IAS 36 plane's).
 */

/** The DEDICATED tenant (the W-288/W-289 precedent — never pollute shared goldens). */
const TENANT_W290 = "29002900-0290-4290-8290-290029002900";

/** The fixture goodwill row's id (the W-291 register's own shape — the
 * sanctioned su-plane fixture seed, the register service is W-291's). */
const GOODWILL_ID = "29002900-0290-4290-8290-a00000000001";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const cgus = new CguService(audit);
const tests = new ImpairmentService(audit, posting);
const coa = new CoaService(audit);
const extensions = new AssetExtensionsService(
  audit,
  posting,
  new RevaluationService(audit, posting),
);
const categories = new CategoryService(audit);
const assets = new AssetService(audit);

/** THE COMPLETE IAS 36.12 INDICATOR CHECKLIST (the honest present/
 * absent record: two external indicators firing, five recorded
 * absent). */
const COMPLETE_CHECKLIST = {
  items: IMPAIRMENT_INDICATOR_CODES.map((code) => ({
    code,
    present: code === "MARKET_VALUE_DECLINE" || code === "OBSOLESCENCE_OR_DAMAGE",
  })),
};

/** The documented VIU projections (the 053 forecasting feed's own
 * shape): 5,000 + 6,000 over two periods at the evidenced 10% rate →
 * the present value 9,504.1322. */
const VIU_LEG = {
  projections: [
    { period: 1, netCashFlow: "5000.0000" },
    { period: 2, netCashFlow: "6000.0000" },
  ],
  discountRate: "0.1",
  evidence: "the W-290 fixture: the board-approved 053 forecast FC-2026/11",
  forecastRef: "FC-2026/11",
};

const FVLCTS_EVIDENCE = "the W-290 fixture: the independent valuation report VR-2026/12";

let impairmentLossAccountId = "";
let accumulatedImpairmentAccountId = "";
let cguId = "";
let secondCguId = "";
let assetId = "";
let asset2Id = "";
let asset3Id = "";
let worksheetId = "";
let factId = "";

const created: Record<string, string> = {};

interface LineRow {
  account_id: string;
  direction: string;
  amount: string;
  base_amount: string;
  operation: string;
  entry_date: string;
}

/** The engine's own journals for one impairment source (the su-side
 * read — the acceptance's own balanced-golden plane; the hfsJournalLines
 * helper pattern verbatim, the source_type re-bound to the impairment
 * service's own docType `impairment_test`). */
async function impairmentJournalLines(sourceId: string): Promise<LineRow[]> {
  const client = await su();
  const result = await client.query<LineRow>(
    `SELECT l.account_id, l.direction, l.amount::text AS amount,
            l.base_amount::text AS base_amount, e.operation, e.entry_date::text AS entry_date
     FROM journal_entries e
     JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
     WHERE e.tenant_id = $1 AND e.source_type = 'impairment_test' AND e.source_id = $2
     ORDER BY e.entry_date, e.created_at, l.line_no`,
    [TENANT_W290, sourceId],
  );
  await client.end();
  return result.rows;
}

/** A su-side COUNT probe (the zero-partial-writes plane). */
async function countRows(query: string, params: unknown[]): Promise<number> {
  const client = await su();
  const result = await client.query<{ count: string }>(query, params);
  await client.end();
  return Number.parseInt(result.rows[0]!.count, 10);
}

/** The goodwill row's accumulated-impairment balance (the su read — the
 * register plane). */
async function goodwillAccumulated(): Promise<string> {
  const client = await su();
  const result = await client.query<{ accumulated: string }>(
    `SELECT accumulated_impairment::text AS "accumulated" FROM goodwill_records
     WHERE tenant_id = $1 AND id = $2`,
    [TENANT_W290, GOODWILL_ID],
  );
  await client.end();
  return result.rows[0]!.accumulated;
}

beforeAll(async () => {
  await setupAccountingFixture();
  await ensureApprover();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W290 (CGU + impairment)', 'مستأجر وحدات توليد النقد والإضمحلال', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W290],
  );
  await su0.end();

  await withTenant(TENANT_W290, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    // THE 0256 PURPOSE PAIR maps at provisioning (the template markers
    // 5930 IMPAIRMENT_LOSS · 1225 ACCUMULATED_IMPAIRMENT — the IAS 36
    // journal legs' own resolution).
    const accounting = await import("../../modules/accounting/infrastructure/accounting.store");
    const loss = await accounting.findActivePurpose("IMPAIRMENT_LOSS");
    const accumulated = await accounting.findActivePurpose("ACCUMULATED_IMPAIRMENT");
    if (loss === undefined || accumulated === undefined) {
      throw new Error("the W-290 fixture purposes are missing (the 0256 pair)");
    }
    impairmentLossAccountId = loss.accountId;
    accumulatedImpairmentAccountId = accumulated.accountId;

    // THE FISCAL YEAR (the loss posts at the act's own runtime date —
    // inside FY2026's REGULAR months; the reversal dated 2026-12-20).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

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
      code: "W290-PLT",
      name: "Plant assets (W290)",
      nameAr: "أصول المصنع (W290)",
      usefulLifeMonthsDefault: 60,
      depreciationMethodDefault: "STRAIGHT_LINE",
      assetPurposeKey: "FIXED_ASSET",
      accumDepreciationPurposeKey: "ACCUM_DEPRECIATION",
      expensePurposeKey: "DEPRECIATION_EXPENSE",
      note: null,
      noteAr: null,
      actorId: ACTOR,
    });

    // THE FIXTURE ASSETS: asset01 register-carrying 10,000 (12,000 −
    // 2,000) · asset02 register-carrying 7,000 (8,000 − 1,000) ·
    // asset03 the reallocation-history fixture (5,000).
    const asset01 = await assets.create({
      code: "W290-ASSET-01",
      name: "The plant press",
      nameAr: "مكبس المصنع",
      categoryId: category.id,
      branchId: mainBranch.id,
      acquisitionDate: "2025-06-01",
      cost: "12000.0000",
      openingAccumulated: "2000.0000",
      actorId: ACTOR,
    });
    const asset02 = await assets.create({
      code: "W290-ASSET-02",
      name: "The packaging line",
      nameAr: "خط التغليف",
      categoryId: category.id,
      branchId: mainBranch.id,
      acquisitionDate: "2025-06-01",
      cost: "8000.0000",
      openingAccumulated: "1000.0000",
      actorId: ACTOR,
    });
    const asset03 = await assets.create({
      code: "W290-ASSET-03",
      name: "The reallocation-history fixture",
      nameAr: "أصل سجل إعادة التخصيص",
      categoryId: category.id,
      branchId: mainBranch.id,
      acquisitionDate: "2025-06-01",
      cost: "5000.0000",
      openingAccumulated: "0.0000",
      actorId: ACTOR,
    });
    assetId = asset01.id;
    asset2Id = asset02.id;
    asset3Id = asset03.id;

    // THE CGU REGISTER: the authoring act (ACTOR) + THE D-15 APPROVAL
    // GATE (a DIFFERENT actor — APPROVER — activates the definition).
    const cgu = await cgus.createCgu(
      {
        code: "W290-CGU-01",
        name: "The plant cash-generating unit",
        nameAr: "وحدة توليد النقد للمصنع",
        description: "the plant line's smallest independent income-generating unit",
      },
      ACTOR,
    );
    cguId = cgu.id;
    const approved = await cgus.approveCgu(cguId, APPROVER);
    if (approved.status !== "ACTIVE") throw new Error("the W-290 fixture CGU never activated");

    // THE ALLOCATION ACTS (the approve authority + the documented
    // rationale): asset01 + asset02 join the unit — the 20,000 test
    // carrying (10,000 + 7,000 members + 3,000 goodwill).
    await cgus.allocateAsset(
      cguId,
      { assetId, reason: "the plant study PS-2026/11 groups the press with the unit" },
      APPROVER,
    );
    await cgus.allocateAsset(
      cguId,
      { assetId: asset2Id, reason: "the plant study PS-2026/11 groups the packaging line with the unit" },
      APPROVER,
    );
  });

  // THE GOODWILL ROW (the W-291 register's own shape — the D-07
  // empty-capable register seeded through the sanctioned su plane at
  // the 3,000 gross; the impairment family only READS/allocates
  // against it, the work order's own letter). The insert rides the su
  // plane AFTER the CGU's own transaction committed (the composite FK
  // cannot see an uncommitted register row from another connection).
  const suGw = await su();
  await suGw.query(
    `INSERT INTO goodwill_records (id, tenant_id, created_by, code, cgu_id, description,
        gross_amount, accumulated_impairment, status)
     VALUES ($1, $2, $3, 'W290-GW-01', $4,
        'the fixture goodwill row (the 067 combination placeholder)', 3000.0000, 0.0000, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [GOODWILL_ID, TENANT_W290, ACTOR, cguId],
  );
  await suGw.end();
}, 180_000);

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-066 W-290 L1 — THE CGU REGISTER (the D-15 approval gate + the append-only allocation history)", () => {
  it("THE D-15 GATE: the author's own approval REFUSES typed with zero residue; a different actor activates the definition", async () => {
    const draft = await withTenant(TENANT_W290, () =>
      cgus.createCgu(
        {
          code: "W290-CGU-02",
          name: "The logistics cash-generating unit",
          nameAr: "وحدة توليد النقد للخدمات اللوجستية",
          description: null,
        },
        ACTOR,
      ),
    );
    expect(draft.status).toBe("DRAFT");
    expect(draft.createdBy).toBe(ACTOR);
    // THE SoD FLOOR: the author never approves what they authored —
    // zero residue (the row stays DRAFT).
    await expect(
      withTenant(TENANT_W290, () => cgus.approveCgu(draft.id, ACTOR)),
    ).rejects.toBeInstanceOf(CguSodRefusedError);
    const still = await withTenant(TENANT_W290, () => cgus.getCgu(draft.id));
    expect(still.cgu.status).toBe("DRAFT");
    expect(still.cgu.approvedBy).toBeNull();
    // A DIFFERENT actor holding ifrs.impairment.approve activates the
    // definition (the review pair stamps the act).
    const active = await withTenant(TENANT_W290, () => cgus.approveCgu(draft.id, APPROVER));
    expect(active.status).toBe("ACTIVE");
    expect(active.approvedBy).toBe(APPROVER);
    expect(active.approvedAt).not.toBeNull();
    secondCguId = active.id;

    // THE ALLOCATION FLOORS: a DRAFT unit never takes allocations; the
    // documented rationale is required; the no-op re-allocation to the
    // same unit refuses typed.
    const draftUnit = await withTenant(TENANT_W290, () =>
      cgus.createCgu({ code: "W290-CGU-03", name: "The DRAFT probe unit", nameAr: "وحدة الفحص" }, ACTOR),
    );
    await expect(
      withTenant(TENANT_W290, () =>
        cgus.allocateAsset(draftUnit.id, { assetId: asset3Id, reason: "a probe" }, APPROVER),
      ),
    ).rejects.toBeInstanceOf(CguAllocationStateError);
    await expect(
      withTenant(TENANT_W290, () =>
        cgus.allocateAsset(cguId, { assetId: asset3Id, reason: "   " }, APPROVER),
      ),
    ).rejects.toBeInstanceOf(CguAllocationReasonRequiredError);
    await expect(
      withTenant(TENANT_W290, () =>
        cgus.allocateAsset(cguId, { assetId, reason: "the no-op re-allocation probe" }, APPROVER),
      ),
    ).rejects.toBeInstanceOf(CguAllocationStateError);
  });

  it("THE APPEND-ONLY ALLOCATION HISTORY: the window model (close ONCE + INSERT the successor; the identity facts never rewritten)", async () => {
    // asset03 joins the PLANT unit, then the 2026 reorganization moves
    // it to the LOGISTICS unit, then it leaves entirely.
    const first = await withTenant(TENANT_W290, () =>
      cgus.allocateAsset(
        cguId,
        { assetId: asset3Id, reason: "the shared-services study groups the loader with the plant unit" },
        APPROVER,
      ),
    );
    expect(first.effectiveTo).toBeNull();
    const second = await withTenant(TENANT_W290, () =>
      cgus.allocateAsset(
        secondCguId,
        { assetId: asset3Id, reason: "the 2026 reorganization moves the loader to the logistics unit" },
        APPROVER,
      ),
    );
    expect(second.cguId).toBe(secondCguId);
    expect(second.effectiveTo).toBeNull();
    // THE PRIOR WINDOW CLOSED exactly once (the identity facts stand —
    // the reason + the effective_from never rewritten).
    const plantHistory = await withTenant(TENANT_W290, () => cgus.listAllocations(cguId));
    const closed = plantHistory.find((row) => row.assetId === asset3Id)!;
    expect(closed).toBeDefined();
    expect(closed.effectiveTo).not.toBeNull();
    expect(closed.reason).toBe("the shared-services study groups the loader with the plant unit");
    // THE DEALLOCATION closes the successor window; a second close on
    // the WRONG unit refuses typed (there is no window to close).
    const left = await withTenant(TENANT_W290, () =>
      cgus.deallocateAsset(
        secondCguId,
        { assetId: asset3Id, reason: "the reorganization completed — the loader left the unit" },
        APPROVER,
      ),
    );
    expect(left?.effectiveTo).not.toBeNull();
    await expect(
      withTenant(TENANT_W290, () =>
        cgus.deallocateAsset(cguId, { assetId: asset3Id, reason: "the wrong-unit probe" }, APPROVER),
      ),
    ).rejects.toBeInstanceOf(CguAllocationStateError);
    // THE ONE-OPEN-WINDOW LAW: no open membership anywhere for asset03.
    const openAnywhere = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM cgu_asset_allocations
       WHERE tenant_id = $1 AND asset_id = $2 AND effective_to IS NULL`,
      [TENANT_W290, asset3Id],
    );
    expect(openAnywhere).toBe(0);
    // THE MOVEMENT-HISTORY WALK keeps every window (the D-15 audit
    // trail): TWO rows for asset03 — the CGU-01 window (closed by the
    // reallocation) + the CGU-02 window (closed by the deallocation —
    // the close is an UPDATE, never a third row).
    const windows = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM cgu_asset_allocations
       WHERE tenant_id = $1 AND asset_id = $2`,
      [TENANT_W290, asset3Id],
    );
    expect(windows).toBe(2);
    // the fixture's main membership is untouched by the walk.
    const detail = await withTenant(TENANT_W290, () => cgus.getCgu(cguId));
    expect(detail.members.map((row) => row.assetCode)).toEqual(["W290-ASSET-01", "W290-ASSET-02"]);
    expect(detail.membersCarrying).toBe("17000.0000");
  });
});

describe("PHASE-066 W-290 L2 — THE INDICATOR CHECKLIST + THE D-05 EVIDENCE (the failure packs)", () => {
  it("THE «NO CHECKLIST» FAILURE PACK: an incomplete or absent checklist refuses typed with ZERO writes", async () => {
    const before = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM impairment_tests WHERE tenant_id = $1`,
      [TENANT_W290],
    );
    await expect(
      withTenant(TENANT_W290, () =>
        tests.createTest(
          {
            code: "W290-CGU-F1",
            testType: "CGU",
            cguId,
            checklist: {
              items: IMPAIRMENT_INDICATOR_CODES.filter((code) => code !== "WORSE_THAN_EXPECTED_PERFORMANCE").map(
                (code) => ({ code, present: true }),
              ),
            },
            fvlcts: { amount: "12500.0000", evidence: FVLCTS_EVIDENCE },
            viu: null,
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ImpairmentChecklistIncompleteError);
    await expect(
      withTenant(TENANT_W290, () =>
        tests.createTest(
          {
            code: "W290-CGU-F1",
            testType: "CGU",
            cguId,
            checklist: { items: [] },
            fvlcts: { amount: "12500.0000", evidence: FVLCTS_EVIDENCE },
            viu: null,
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ImpairmentChecklistIncompleteError);
    const after = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM impairment_tests WHERE tenant_id = $1`,
      [TENANT_W290],
    );
    expect(after).toBe(before);
  });

  it("the unknown-code shape floor refuses typed (never a best-effort parse)", async () => {
    await expect(
      withTenant(TENANT_W290, () =>
        tests.createTest(
          {
            code: "W290-CGU-F2",
            testType: "CGU",
            cguId,
            checklist: { items: [{ code: "ON_A_WHIM", present: true }] },
            fvlcts: { amount: "12500.0000", evidence: FVLCTS_EVIDENCE },
            viu: null,
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ImpairmentChecklistInvalidError);
  });

  it("THE D-05 EVIDENCE LAW: a leg without its cited source refuses typed — zero writes", async () => {
    await expect(
      withTenant(TENANT_W290, () =>
        tests.createTest(
          {
            code: "W290-CGU-F3",
            testType: "CGU",
            cguId,
            checklist: COMPLETE_CHECKLIST,
            fvlcts: { amount: "12500.0000", evidence: "   " },
            viu: null,
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ImpairmentEvidenceRequiredError);
    await expect(
      withTenant(TENANT_W290, () =>
        tests.createTest(
          {
            code: "W290-CGU-F3",
            testType: "CGU",
            cguId,
            checklist: COMPLETE_CHECKLIST,
            fvlcts: null,
            viu: { ...VIU_LEG, evidence: "" },
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ImpairmentEvidenceRequiredError);
    const rows = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM impairment_tests WHERE tenant_id = $1 AND code LIKE 'W290-CGU-F%'`,
      [TENANT_W290],
    );
    expect(rows).toBe(0);
  });
});

describe("PHASE-066 W-290 L3 — THE RECOVERABLE AMOUNT (FVCTS vs VIU — the higher wins)", () => {
  it("THE WORKSHEET: both legs entered, the FVCTS leg standing higher; the DRAFT row carries the computed impairment + the proposed ladder, NO journal", async () => {
    const row = await withTenant(TENANT_W290, () =>
      tests.createTest(
        {
          code: "W290-CGU-T1",
          testType: "CGU",
          cguId,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: { amount: "12500.0000", evidence: FVLCTS_EVIDENCE },
          viu: VIU_LEG,
        },
        ACTOR,
      ),
    );
    worksheetId = row.id;
    expect(row.status).toBe("DRAFT");
    // THE CARRYING FOLD: Σ members (10,000 + 7,000) + Σ goodwill
    // (3,000) = 20,000 — the D-07 register read honestly.
    expect(row.carryingAmount).toBe("20000.0000");
    // BOTH LEGS ENTERED: FVCTS 12,500 vs VIU 9,504.1322 — the higher
    // (FVCTS) wins (IAS 36.6's own definition).
    expect(row.fvlctsAmount).toBe("12500.0000");
    expect(row.viuAmount).toBe("9504.1322");
    expect(row.recoverableAmount).toBe("12500.0000");
    expect(row.impairmentAmount).toBe("7500.0000");
    // THE PROPOSED ALLOCATION LADDER (IAS 36.104): goodwill FIRST
    // (3,000), then the assets pro-rata by carrying (2,647.0588 +
    // 1,852.9412 — Σ = the loss EXACTLY).
    expect(row.resultRows?.allocations).toEqual([
      { kind: "IMPAIRMENT_LOSS", goodwillId: GOODWILL_ID, goodwillCode: "W290-GW-01", amount: "3000.0000" },
      { kind: "IMPAIRMENT_LOSS", assetId, assetCode: "W290-ASSET-01", amount: "2647.0588" },
      { kind: "IMPAIRMENT_LOSS", assetId: asset2Id, assetCode: "W290-ASSET-02", amount: "1852.9412" },
    ]);
    // THE D-05 WORKSHEET MODE: NO journal at the authoring act (the
    // completion is the approver's own act).
    expect(await impairmentJournalLines(worksheetId)).toHaveLength(0);
  });

  it("THE VIU LEG WINS when it stands higher (the same projection set, the FVCTS leg below it)", async () => {
    const row = await withTenant(TENANT_W290, () =>
      tests.createTest(
        {
          code: "W290-CGU-T2",
          testType: "CGU",
          cguId,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: { amount: "9000.0000", evidence: "the W-290 fixture: a conservative market letter" },
          viu: VIU_LEG,
        },
        ACTOR,
      ),
    );
    created.draftWorksheetId = row.id;
    expect(row.fvlctsAmount).toBe("9000.0000");
    expect(row.viuAmount).toBe("9504.1322");
    // the higher-of picks the VIU leg: 20,000 − 9,504.1322.
    expect(row.recoverableAmount).toBe("9504.1322");
    expect(row.impairmentAmount).toBe("10495.8678");
    expect(row.status).toBe("DRAFT");
    expect(await impairmentJournalLines(row.id)).toHaveLength(0);
  });
});

describe("PHASE-066 W-290 L4 — THE LOSS POSTING through the engine (the balanced golden G-81)", () => {
  it("THE SoD FLOOR: the worksheet's own author never posts it — zero residue", async () => {
    await expect(
      withTenant(TENANT_W290, () => tests.postTest(worksheetId, ACTOR)),
    ).rejects.toBeInstanceOf(ImpairmentSodRefusedError);
    const facts = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM impairment_tests
       WHERE tenant_id = $1 AND result_rows ->> 'sourceTestId' = $2`,
      [TENANT_W290, worksheetId],
    );
    expect(facts).toBe(0);
    expect(await impairmentJournalLines(worksheetId)).toHaveLength(0);
  });

  it("THE POSTING ACT: DR IMPAIRMENT_LOSS · CR ACCUMULATED_IMPAIRMENT at the loss, balanced on the engine's own journals + the accumulated fold", async () => {
    const result = await withTenant(TENANT_W290, () => tests.postTest(worksheetId, APPROVER));
    expect(result.impairment).toBe("7500.0000");
    expect(result.entryNo ?? "").toMatch(/^JE-/);
    factId = result.fact.id;
    created.factId = factId;

    // THE ENGINE'S OWN JOURNALS (the balanced golden G-81 shape): the
    // 0256 purpose pair — NEVER the category FA/ACCUM accounts, so
    // the RC-10 register↔GL algebra stays intact by construction.
    const lines = await impairmentJournalLines(worksheetId);
    expect(lines).toHaveLength(2);
    const debit = lines.find((line) => line.direction === "DEBIT")!;
    const credit = lines.find((line) => line.direction === "CREDIT")!;
    expect(debit.account_id).toBe(impairmentLossAccountId);
    expect(credit.account_id).toBe(accumulatedImpairmentAccountId);
    expect(debit.amount).toBe("7500.0000");
    expect(credit.amount).toBe("7500.0000");
    expect(debit.base_amount).toBe("7500.0000");
    expect(credit.base_amount).toBe("7500.0000");
    expect(debit.operation).toBe("post");
    expect(debit.entry_date).toBe(new Date().toISOString().slice(0, 10));

    // THE COMPLETED FACT ROW on the append-only ledger: the code -P1,
    // the allocation ladder, the journal link.
    const fact = await withTenant(TENANT_W290, () => tests.getTest(factId));
    expect(fact.code).toBe("W290-CGU-T1-P1");
    expect(fact.status).toBe("COMPLETED");
    expect(fact.impairmentAmount).toBe("7500.0000");
    expect(fact.resultRows?.journalEntryId).toBe(result.journalEntryId);
    expect(fact.resultRows?.allocations).toEqual([
      { kind: "IMPAIRMENT_LOSS", goodwillId: GOODWILL_ID, goodwillCode: "W290-GW-01", amount: "3000.0000" },
      { kind: "IMPAIRMENT_LOSS", assetId, assetCode: "W290-ASSET-01", amount: "2647.0588" },
      { kind: "IMPAIRMENT_LOSS", assetId: asset2Id, assetCode: "W290-ASSET-02", amount: "1852.9412" },
    ]);

    // THE PER-ASSET ACCUMULATED FOLD (the membership view's own
    // production read): the loss is ON THE ASSETS, never on the CGU of
    // the moment.
    const detail = await withTenant(TENANT_W290, () => cgus.getCgu(cguId));
    const member01 = detail.members.find((row) => row.assetCode === "W290-ASSET-01")!;
    const member02 = detail.members.find((row) => row.assetCode === "W290-ASSET-02")!;
    expect(member01.registerCarrying).toBe("10000.0000");
    expect(member01.accumulatedImpairment).toBe("2647.0588");
    expect(member01.carrying).toBe("7352.9412");
    expect(member02.accumulatedImpairment).toBe("1852.9412");
    expect(member02.carrying).toBe("5147.0588");
    // THE GOODWILL RUNG'S OWN ADJUSTMENT (the register row — READ/
    // allocated against, never re-created): accumulated 3,000 = the
    // full goodwill rung, carrying 0.
    expect(await goodwillAccumulated()).toBe("3000.0000");

    // THE DOUBLE-POST GUARD: a worksheet posts exactly once.
    await expect(
      withTenant(TENANT_W290, () => tests.postTest(worksheetId, APPROVER)),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
    expect(await impairmentJournalLines(worksheetId)).toHaveLength(2);
  });
});

describe("PHASE-066 W-290 L5 — THE BR-109 CAPPED REVERSAL (the G-82 mirror journal)", () => {
  it("the above-cap recovery REFUSES typed — never a silent clamp (zero residue)", async () => {
    // carrying after the loss: 12,500 (7,352.9412 + 5,147.0588 + 0
    // goodwill); the cap: Σ accumulated = 7,500. A 22,000 recoverable
    // asks 9,500 back — ABOVE the cap.
    await expect(
      withTenant(TENANT_W290, () =>
        tests.reverseTest(
          factId,
          { fvlcts: { amount: "22000.0000", evidence: FVLCTS_EVIDENCE }, viu: null },
          APPROVER,
        ),
      ),
    ).rejects.toBeInstanceOf(ImpairmentReversalCapExceededError);
    expect(await impairmentJournalLines(factId)).toHaveLength(0);
    const reversals = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM impairment_tests
       WHERE tenant_id = $1 AND code LIKE 'W290-CGU-T1-P1-REV%'`,
      [TENANT_W290],
    );
    expect(reversals).toBe(0);
  });

  it("the in-cap recovery posts the mirror journal (DR ACCUMULATED_IMPAIRMENT · CR IMPAIRMENT_LOSS) with the capped pro-rata ladder", async () => {
    // the 15,000 recoverable vs the 12,500 carrying → a 2,500
    // recovery, WITHIN the 7,500 accumulated-impairment cap.
    const result = await withTenant(TENANT_W290, () =>
      tests.reverseTest(
        factId,
        {
          actDate: "2026-12-20",
          fvlcts: { amount: "15000.0000", evidence: "the W-290 fixture: the recovery valuation VR-2026/13" },
          viu: null,
        },
        APPROVER,
      ),
    );
    expect(result.reversal).toBe("2500.0000");
    expect(result.cap).toBe("7500.0000");

    const lines = await impairmentJournalLines(factId);
    expect(lines).toHaveLength(2);
    const debit = lines.find((line) => line.direction === "DEBIT")!;
    const credit = lines.find((line) => line.direction === "CREDIT")!;
    expect(debit.account_id).toBe(accumulatedImpairmentAccountId);
    expect(credit.account_id).toBe(impairmentLossAccountId);
    expect(debit.amount).toBe("2500.0000");
    expect(credit.amount).toBe("2500.0000");
    expect(debit.operation).toBe("reverse");
    expect(debit.entry_date).toBe("2026-12-20");

    // THE REVERSAL FACT ROW: a NEW row on the append-only ledger.
    const fact = await withTenant(TENANT_W290, () => tests.getTest(result.fact.id));
    expect(fact.code).toBe("W290-CGU-T1-P1-REV1");
    expect(fact.status).toBe("COMPLETED");
    expect(fact.reversalAmount).toBe("2500.0000");
    expect(fact.impairmentAmount).toBe("0.0000");
    // THE CAPPED PRO-RATA LADDER (each member never above its own
    // accumulated balance): goodwill 1,000 · asset01 882.3529 ·
    // asset02 617.6471 — Σ = the recovery EXACTLY.
    expect(fact.resultRows?.allocations).toEqual([
      { kind: "REVERSAL", goodwillId: GOODWILL_ID, goodwillCode: "W290-GW-01", amount: "1000.0000" },
      { kind: "REVERSAL", assetId, assetCode: "W290-ASSET-01", amount: "882.3529" },
      { kind: "REVERSAL", assetId: asset2Id, assetCode: "W290-ASSET-02", amount: "617.6471" },
    ]);

    // THE ACCUMULATED FOLD AFTER: 7,500 − 2,500 = 5,000 standing.
    const detail = await withTenant(TENANT_W290, () => cgus.getCgu(cguId));
    const member01 = detail.members.find((row) => row.assetCode === "W290-ASSET-01")!;
    const member02 = detail.members.find((row) => row.assetCode === "W290-ASSET-02")!;
    expect(member01.accumulatedImpairment).toBe("1764.7059");
    expect(member01.carrying).toBe("8235.2941");
    expect(member02.accumulatedImpairment).toBe("1235.2941");
    expect(member02.carrying).toBe("5764.7059");
    expect(await goodwillAccumulated()).toBe("2000.0000");

    // THE RECOVERY-OF-A-RECOVERY REFUSAL: a reversal fact never
    // reverses (the next period's own re-test is the fresh worksheet).
    await expect(
      withTenant(TENANT_W290, () =>
        tests.reverseTest(
          result.fact.id,
          { fvlcts: { amount: "18000.0000", evidence: FVLCTS_EVIDENCE }, viu: null },
          APPROVER,
        ),
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
  });
});

describe("PHASE-066 W-290 L6 — THE UNMAPPED-PURPOSE FAILURE PACK (zero partial writes)", () => {
  it("a superseded ACCUMULATED_IMPAIRMENT mapping → the engine's own PURPOSE_NOT_MAPPED typed refusal; the worksheet STAYS DRAFT, the goodwill adjustment ROLLED BACK", async () => {
    // supersede the CR leg's purpose mapping (the golden failure-pack
    // precedent) — the engine then fails closed.
    const today = new Date().toISOString().slice(0, 10);
    await withTenant(TENANT_W290, () =>
      coa.supersedePurpose(ACTOR, "ACCUMULATED_IMPAIRMENT", today),
    );
    // A FRESH WORKSHEET with a real loss: the carrying after the loss
    // + the reversal is 15,000; the 10,000 recoverable → a 5,000 loss
    // whose goodwill rung (1,000) would adjust the register row BEFORE
    // the posting — the exact partial-write hazard the ambient
    // transaction must roll back.
    const worksheet = await withTenant(TENANT_W290, () =>
      tests.createTest(
        {
          code: "W290-CGU-T3",
          testType: "CGU",
          cguId,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: { amount: "10000.0000", evidence: FVLCTS_EVIDENCE },
          viu: null,
        },
        ACTOR,
      ),
    );
    expect(worksheet.impairmentAmount).toBe("5000.0000");
    await expect(
      withTenant(TENANT_W290, () => tests.postTest(worksheet.id, APPROVER)),
    ).rejects.toMatchObject({ code: "PURPOSE_NOT_MAPPED" });

    // ZERO PARTIAL WRITES (the posting + the fact + the goodwill
    // adjustments ride ONE ambient transaction): the worksheet stays
    // DRAFT, no fact row, no journal, the goodwill adjustment ROLLED
    // BACK.
    const rows = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM impairment_tests
       WHERE tenant_id = $1 AND result_rows ->> 'sourceTestId' = $2`,
      [TENANT_W290, worksheet.id],
    );
    expect(rows).toBe(0);
    expect(await impairmentJournalLines(worksheet.id)).toHaveLength(0);
    const stale = await withTenant(TENANT_W290, () => tests.getTest(worksheet.id));
    expect(stale.status).toBe("DRAFT");
    expect(await goodwillAccumulated()).toBe("2000.0000");
    const detail = await withTenant(TENANT_W290, () => cgus.getCgu(cguId));
    expect(detail.members.find((row) => row.assetCode === "W290-ASSET-01")!.accumulatedImpairment).toBe(
      "1764.7059",
    );

    // restore the mapping for the standing registers (the superseded
    // window stays in the purpose history — the V1 shape).
    await withTenant(TENANT_W290, () =>
      coa.mapPurpose(ACTOR, {
        purposeKey: "ACCUMULATED_IMPAIRMENT",
        accountId: accumulatedImpairmentAccountId,
        activeFrom: today,
      }),
    );
    const restored = await countRows(
      `SELECT COUNT(*)::text AS "count" FROM journal_entries
       WHERE tenant_id = $1 AND source_type = 'impairment_test' AND source_id = $2`,
      [TENANT_W290, worksheet.id],
    );
    expect(restored).toBe(0);
  });
});

describe("PHASE-066 W-290 L7 — THE RLS ISOLATION PAIR (A2/A7)", () => {
  it("the neighbor tenant reads ZERO rows on every surface; unknown and foreign ids render identically", async () => {
    const board = await withTenant(TENANT_B, () => cgus.listCgus({}));
    expect(board).toHaveLength(0);
    const testBoard = await withTenant(TENANT_B, () => tests.listTests({}));
    expect(testBoard).toHaveLength(0);

    // A7 parity: an unknown uuid and the W-290 tenant's own ids render
    // the IDENTICAL honest not-found under the neighbor's RLS.
    const unknown = "00000000-0000-4000-8000-0000000000ff";
    await expect(withTenant(TENANT_B, () => cgus.getCgu(unknown))).rejects.toBeInstanceOf(
      CguNotFoundError,
    );
    await expect(withTenant(TENANT_B, () => cgus.getCgu(cguId))).rejects.toBeInstanceOf(
      CguNotFoundError,
    );
    await expect(withTenant(TENANT_B, () => tests.getTest(unknown))).rejects.toBeInstanceOf(
      ImpairmentTestNotFoundError,
    );
    await expect(withTenant(TENANT_B, () => tests.getTest(factId))).rejects.toBeInstanceOf(
      ImpairmentTestNotFoundError,
    );
    await expect(
      withTenant(TENANT_B, () =>
        cgus.allocateAsset(cguId, { assetId, reason: "the neighbor probe" }, ACTOR),
      ),
    ).rejects.toBeInstanceOf(CguNotFoundError);
  });
});

describe("PHASE-066 W-290 L8 — THE TYPED REFUSALS (the shape law + the honest floors)", () => {
  it("THE EXACTLY-ONE-TARGET SHAPE LAW + the honest not-found", async () => {
    await expect(
      withTenant(TENANT_W290, () =>
        tests.createTest(
          {
            code: "W290-CGU-F4",
            testType: "ASSET",
            assetId,
            cguId,
            checklist: COMPLETE_CHECKLIST,
            fvlcts: { amount: "9000.0000", evidence: FVLCTS_EVIDENCE },
            viu: null,
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
    await expect(
      withTenant(TENANT_W290, () =>
        tests.createTest(
          {
            code: "W290-CGU-F4",
            testType: "CGU",
            cguId: null,
            checklist: COMPLETE_CHECKLIST,
            fvlcts: { amount: "9000.0000", evidence: FVLCTS_EVIDENCE },
            viu: null,
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
    // neither leg → the recoverable amount has no leg to stand on.
    await expect(
      withTenant(TENANT_W290, () =>
        tests.createTest(
          {
            code: "W290-CGU-F4",
            testType: "CGU",
            cguId,
            checklist: COMPLETE_CHECKLIST,
            fvlcts: null,
            viu: null,
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ImpairmentAmountInvalidError);
    // only a posted fact reverses (the DRAFT worksheet from L3).
    await expect(
      withTenant(TENANT_W290, () =>
        tests.reverseTest(
          created.draftWorksheetId!,
          { fvlcts: { amount: "22000.0000", evidence: FVLCTS_EVIDENCE }, viu: null },
          APPROVER,
        ),
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
    // the honest not-found (A7 parity).
    const unknown = "00000000-0000-4000-8000-0000000000fe";
    await expect(withTenant(TENANT_W290, () => tests.getTest(unknown))).rejects.toBeInstanceOf(
      ImpairmentTestNotFoundError,
    );
    await expect(
      withTenant(TENANT_W290, () => tests.postTest(unknown, APPROVER)),
    ).rejects.toBeInstanceOf(ImpairmentTestNotFoundError);
  });

  it("THE HFS SEPARATION: an IFRS 5 asset never joins a CGU and never tests on the IAS 36 plane", async () => {
    // classify asset03 held-for-sale through the standing W-289 plane
    // (the register act — no journal).
    await withTenant(TENANT_W290, () =>
      extensions.classifyHeldForSale(
        asset3Id,
        {
          criteria: { items: HFS_CRITERION_CODES.map((code) => ({ code, met: true })) },
          costsToSell: "100.0000",
          evidence: "the W-290 fixture: the board's sale resolution 2026/12",
        },
        ACTOR,
      ),
    );
    await expect(
      withTenant(TENANT_W290, () =>
        cgus.allocateAsset(cguId, { assetId: asset3Id, reason: "the HFS probe" }, APPROVER),
      ),
    ).rejects.toBeInstanceOf(CguAllocationStateError);
    await expect(
      withTenant(TENANT_W290, () =>
        tests.createTest(
          {
            code: "W290-ASSET-F1",
            testType: "ASSET",
            assetId: asset3Id,
            checklist: COMPLETE_CHECKLIST,
            fvlcts: { amount: "4000.0000", evidence: FVLCTS_EVIDENCE },
            viu: null,
          },
          ACTOR,
        ),
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
  });
});
