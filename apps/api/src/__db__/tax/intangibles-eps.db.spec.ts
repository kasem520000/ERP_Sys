import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ACTOR, newDocId, setupAccountingFixture, su, withTenant } from "../accounting/fixtures";
import * as accounting from "../../modules/accounting/infrastructure/accounting.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PeriodService } from "../../modules/accounting/application/period-service";
import { StatementQueries } from "../../modules/accounting/application/statement-queries";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { CategoryService } from "../../modules/fixed_assets/application/category-service";
import { AssetService } from "../../modules/fixed_assets/application/asset-service";
import { DepreciationService } from "../../modules/fixed_assets/application/depreciation-service";
import { RunService } from "../../modules/fixed_assets/application/run-service";
import { ImpairmentService } from "../../modules/fixed_assets/application/impairment-service";
import {
  fixedAssetTaxExtract,
  type FixedAssetTaxExtract,
} from "../../modules/fixed_assets/application/fixed-asset-tax-extract";
import { TaxProvisionService } from "../../modules/tax/application/tax-provision-service";
import { EpsService } from "../../modules/tax/application/eps-service";
import { provisionCoaTemplate } from "../../modules/tenancy/infrastructure/tenancy.store";
import { fullContext, newRunService } from "../reporting/fixtures";

/**
 * PHASE-054 (W-74) — THE INTANGIBLES + THE EPS DB SPEC (the L1-22/R-05
 * acceptance arms over real PostgreSQL 16 through the REAL services):
 *
 * - THE CLASS FAMILY FLOORS (L1-22): the INTANGIBLE class lands on the
 *   category surface (assetClass + the indefinite-life flag); the
 *   indefinite flag on a TANGIBLE category refuses typed (the service's
 *   floor) AND at the DB CHECK (the 0151
 *   ck_asset_categories_indefinite_class backstop);
 *
 * - THE INDEFINITE-LIFE SKIP + THE AMORTIZATION RE-LABELING: the June
 *   run's eligibility EXCLUDES the indefinite-life member with the typed
 *   reason INDEFINITE_LIFE (impairment-tested only — the 0151 law); the
 *   finite INTANGIBLE member rides the SAME runs machinery (the
 *   amortization-replaces-depreciation law) and the run line view
 *   carries the class family for the label;
 *
 * - THE IMPAIRMENT INTERFACE STUB (L1-22 — the PHASE-066 L2-13 landing's
 *   write path): the DRAFT evidence row (carrying 5000 / recoverable
 *   4000 → the loss exactly 1000) + the one-live-test floor + the
 *   no-loss refusal (a recoverable at or above the carrying amount is
 *   not an impairment row);
 *
 * - THE TAX EXTRACT + THE PROVISION FEED (the F-10 consumed-from law):
 *   the class-aware per-category fold of the period's POSTED run lines
 *   (TANGIBLE → DEPRECIATION 500.0000 · INTANGIBLE → AMORTIZATION
 *   50.0000) + the indefinite member listed impairment-tested + the
 *   provision run's GET view carrying the extract verbatim;
 *
 * - THE EPS GOLDEN (R-05/IAS 33): the register (1000 shares before the
 *   window + 300 issued on 2026-06-16) → the time-weighted average
 *   (1000×15 + 1300×15)/30 = 1150.0000 over the June window; the net
 *   income 3450.0000 (4000 revenue − 550 depreciation/amortization
 *   expense — the G-22 journal of the same run) → the basic EPS EXACTLY
 *   3.0000; the diluted layer CLEANLY OMITTED (the PHASE-067 instruments
 *   interface); the EMPTY register CLEANLY OMITTED (computed: false — the
 *   dedicated sibling tenant) + the income statement's EPS lines (the
 *   basicEps total + the IAS 33 disclosure note on the register's tenant;
 *   NO EPS trace on the empty-register tenant).
 */

/** The DEDICATED tenants (the W-54 precedent — never pollute shared goldens). */
const TENANT_W74 = "75757575-7575-4575-8575-757575757575";
const TENANT_W74B = "76767676-7676-4676-8676-767676767676";

let categories: CategoryService;
let assets: AssetService;
let depreciation: DepreciationService;
let runs: RunService;
let impairments: ImpairmentService;
let posting: PostingService;
let eps: EpsService;
let taxProvisions: TaxProvisionService;

const audit = new AuditService(new DrizzleAuditStore());
const statements = new StatementQueries();

let yearId = "";
let junePeriodId = "";
let branchId = "";
let vehCategoryId = "";
let softCategoryId = "";
let brandCategoryId = "";
let truckAssetId = "";
let tmAssetId = "";

/** The June window's fiscal-period shape for the eligibility arm. */
let junePeriod: {
  id: string;
  name: string;
  kind: string;
  startDate: string;
  endDate: string;
  status: string;
};

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W74 (intangibles + EPS)', 'المستأجر أصول غير ملموسة وربحية السهم', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'Tenant W74B (empty share register)', 'المستأجر سجل أسهم فارغ', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W74, TENANT_W74B],
  );
  await su0.end();

  categories = new CategoryService(audit);
  assets = new AssetService(audit);
  depreciation = new DepreciationService();
  posting = new PostingService(audit, new PartnerSubledgerService());
  runs = new RunService(audit, posting);
  impairments = new ImpairmentService(audit);
  eps = new EpsService(audit, statements);
  taxProvisions = new TaxProvisionService(audit, posting);

  // -- the W74 world: the CoA substrate + the fiscal year + the class family ------
  await withTenant(TENANT_W74, async () => {
    await provisionCoaTemplate();
    const periods = new PeriodService(audit);
    const created = await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    yearId = created.id;
  });
  const su1 = await su();
  const branch = await su1.query<{ id: string }>(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar)
     VALUES (gen_random_uuid(), $1, 'MAIN', 'W74 main', 'الفرع الرئيسي')
     RETURNING id`,
    [TENANT_W74],
  );
  branchId = branch.rows[0]!.id;
  const june = await su1.query<{
    id: string;
    name: string;
    kind: string;
    start_date: string;
    end_date: string;
    status: string;
  }>(
    `SELECT id, name, kind,
       to_char(start_date, 'YYYY-MM-DD') AS start_date,
       to_char(end_date, 'YYYY-MM-DD') AS end_date,
       status
     FROM fiscal_periods
     WHERE tenant_id = $1 AND fiscal_year_id = $2 AND name = 'FY2026-06' LIMIT 1`,
    [TENANT_W74, yearId],
  );
  await su1.end();
  junePeriodId = june.rows[0]!.id;
  junePeriod = {
    id: june.rows[0]!.id,
    name: june.rows[0]!.name,
    kind: june.rows[0]!.kind,
    startDate: june.rows[0]!.start_date,
    endDate: june.rows[0]!.end_date,
    status: june.rows[0]!.status,
  };

  const veh = await withTenant(TENANT_W74, () =>
    categories.create({
      code: "W74-VEH",
      name: "W74 vehicles",
      nameAr: "مركبات W74",
      usefulLifeMonthsDefault: 12,
      depreciationMethodDefault: "STRAIGHT_LINE",
      assetPurposeKey: "FIXED_ASSET",
      accumDepreciationPurposeKey: "ACCUM_DEPRECIATION",
      expensePurposeKey: "DEPRECIATION_EXPENSE",
      note: null,
      noteAr: null,
      actorId: ACTOR,
    }),
  );
  vehCategoryId = veh.id;
  expect(veh.assetClass).toBe("TANGIBLE"); // the shipped default
  expect(veh.indefiniteLife).toBe(false);
  const soft = await withTenant(TENANT_W74, () =>
    categories.create({
      code: "W74-SOFT",
      name: "W74 software (finite-life intangible)",
      nameAr: "برمجيات W74 (غير ملموس محدد العمر)",
      usefulLifeMonthsDefault: 24,
      depreciationMethodDefault: "STRAIGHT_LINE",
      assetPurposeKey: "FIXED_ASSET",
      accumDepreciationPurposeKey: "ACCUM_DEPRECIATION",
      expensePurposeKey: "DEPRECIATION_EXPENSE",
      assetClass: "INTANGIBLE",
      indefiniteLife: false,
      note: null,
      noteAr: null,
      actorId: ACTOR,
    }),
  );
  softCategoryId = soft.id;
  expect(soft.assetClass).toBe("INTANGIBLE");
  // THE INDEFINITE-LIFE INTANGIBLE CLASS (the 0151 law's own member).
  const brand = await withTenant(TENANT_W74, () =>
    categories.create({
      code: "W74-BRAND",
      name: "W74 trademarks (indefinite-life intangible)",
      nameAr: "علامات W74 (غير ملموس غير محدد العمر)",
      // The life column is INERT for the class's members (the runs skip
      // them — the 0151 law); the category default satisfies the shape.
      usefulLifeMonthsDefault: 1200,
      depreciationMethodDefault: "STRAIGHT_LINE",
      assetPurposeKey: "FIXED_ASSET",
      accumDepreciationPurposeKey: "ACCUM_DEPRECIATION",
      expensePurposeKey: "DEPRECIATION_EXPENSE",
      assetClass: "INTANGIBLE",
      indefiniteLife: true,
      note: null,
      noteAr: null,
      actorId: ACTOR,
    }),
  );
  brandCategoryId = brand.id;
  expect(brand.assetClass).toBe("INTANGIBLE");
  expect(brand.indefiniteLife).toBe(true);

  const truck = await withTenant(TENANT_W74, () =>
    assets.create({
      code: "W74-TRUCK",
      name: "W74 truck",
      nameAr: "شاحنة W74",
      categoryId: vehCategoryId,
      branchId,
      acquisitionDate: "2026-01-05",
      cost: "6000.0000",
      actorId: ACTOR,
    }),
  );
  truckAssetId = truck.id;
  const erp = await withTenant(TENANT_W74, () =>
    assets.create({
      code: "W74-ERP",
      name: "W74 ERP licence (finite-life intangible)",
      nameAr: "رخصة ERP (غير ملموس محدد العمر)",
      categoryId: softCategoryId,
      branchId,
      acquisitionDate: "2026-01-05",
      cost: "1200.0000",
      actorId: ACTOR,
    }),
  );
  void erp; // the register read carries the row; the arms address it by code
  const tm = await withTenant(TENANT_W74, () =>
    assets.create({
      code: "W74-TM",
      name: "W74 trademark (indefinite-life intangible)",
      nameAr: "علامة تجارية (غير ملموس غير محدد العمر)",
      categoryId: brandCategoryId,
      branchId,
      acquisitionDate: "2026-01-05",
      cost: "5000.0000",
      actorId: ACTOR,
    }),
  );
  tmAssetId = tm.id;

  // THE JUNE REVENUE ENTRY (posted through the REAL engine): 4000 revenue —
  // the June net income = 4000 − 550 (the G-22 run's journal below) = 3450.
  const sales = await withTenant(TENANT_W74, () => accounting.findAccountByCode("4100"));
  const cash = await withTenant(TENANT_W74, () => accounting.findAccountByCode("1111"));
  if (sales === undefined || cash === undefined) {
    throw new Error("the CoA template fixture accounts are missing");
  }
  await withTenant(TENANT_W74, () =>
    posting.post(
      {
        source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
        entryDate: "2026-06-20",
        fiscalPeriodId: junePeriodId,
        description: { en: "W74 June sales", ar: "مبيعات يونيو W74" },
        currency: "SAR",
        lines: [
          { accountId: cash.id, direction: "DEBIT", amount: "4000.0000" },
          { accountId: sales.id, direction: "CREDIT", amount: "4000.0000" },
        ],
      },
      { postedBy: ACTOR },
    ),
  );

  // THE JUNE RUN — assembled + POSTED (the G-22 journal carries BOTH the
  // depreciation and the amortization legs in ONE run — the machinery is
  // the same, the class re-labels it).
  const assembled = await withTenant(TENANT_W74, () =>
    depreciation.assembleRun({ fiscalPeriodId: junePeriodId, actorId: ACTOR }),
  );
  await withTenant(TENANT_W74, () => runs.postRun({ runId: assembled.run.id, actorId: ACTOR }));

  // THE SHARE REGISTER (IAS 33 — tenant-entered with source evidence):
  // 1000 shares before the window + 300 issued on 2026-06-16.
  await withTenant(TENANT_W74, () =>
    eps.recordMovement(ACTOR, {
      movementNo: "W74-SH-001",
      movementDate: "2026-01-01",
      movementKind: "ISSUE",
      quantity: "1000.0000",
      consideration: "100000.0000",
      sourceRef: "CR-2026-001 (the commercial register extract — the tenant's own evidence)",
      description: "Founding share capital",
    }),
  );
  await withTenant(TENANT_W74, () =>
    eps.recordMovement(ACTOR, {
      movementNo: "W74-SH-002",
      movementDate: "2026-06-16",
      movementKind: "ISSUE",
      quantity: "300.0000",
      consideration: "3600.0000",
      sourceRef: "BOD-2026-06 (the board resolution — the tenant's own evidence)",
      description: "June issuance",
    }),
  );

  // -- the W74B sibling: the EMPTY share register's own world (no CoA, no
  // periods, no movements needed — the statement renders an empty book and
  // the EPS is cleanly omitted; fiscalYearStartOf is the calendar MVP) ----
});

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-054 W-74 — the intangibles + the EPS (L1-22/R-05)", () => {
  it("THE CLASS FAMILY FLOORS: the indefinite-life flag refuses on a TANGIBLE category — typed AND at the DB CHECK", async () => {
    // The service's typed floor (the create path).
    await expect(
      withTenant(TENANT_W74, () =>
        categories.create({
          code: "W74-BAD-TANGIBLE",
          name: "W74 bad tangible",
          nameAr: "فئة ملموسة خاطئة",
          usefulLifeMonthsDefault: 12,
          depreciationMethodDefault: "STRAIGHT_LINE",
          assetPurposeKey: "FIXED_ASSET",
          accumDepreciationPurposeKey: "ACCUM_DEPRECIATION",
          expensePurposeKey: "DEPRECIATION_EXPENSE",
          assetClass: "TANGIBLE",
          indefiniteLife: true,
          note: null,
          noteAr: null,
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "INVALID_AMOUNT" });
    // The service's typed floor (the update path — the NEXT effective pair).
    await expect(
      withTenant(TENANT_W74, () =>
        categories.update(vehCategoryId, { indefiniteLife: true }, ACTOR),
      ),
    ).rejects.toMatchObject({ code: "INVALID_AMOUNT" });
    // The 0151 DB CHECK backstop (the direct floor probe).
    const su0 = await su();
    await expect(
      su0.query(
        `INSERT INTO asset_categories (id, tenant_id, code, name, name_ar,
           useful_life_months_default, depreciation_method_default, asset_purpose_key,
           accum_depreciation_purpose_key, expense_purpose_key, asset_class, indefinite_life)
         VALUES (gen_random_uuid(), $1, 'W74-DB-CHECK', 'db check', 'فحص', 12, 'STRAIGHT_LINE',
           'FIXED_ASSET', 'ACCUM_DEPRECIATION', 'DEPRECIATION_EXPENSE', 'TANGIBLE', true)`,
        [TENANT_W74],
      ),
    ).rejects.toMatchObject({ code: "23514" }); // ck_asset_categories_indefinite_class
    await su0.end();
    // The category list carries the class family.
    const list = await withTenant(TENANT_W74, () => categories.list({}));
    const soft = list.find((row) => row.code === "W74-SOFT")!;
    expect(soft.assetClass).toBe("INTANGIBLE");
    expect(soft.indefiniteLife).toBe(false);
    const brand = list.find((row) => row.code === "W74-BRAND")!;
    expect(brand.assetClass).toBe("INTANGIBLE");
    expect(brand.indefiniteLife).toBe(true);
  });

  it("THE INDEFINITE-LIFE SKIP: the June eligibility excludes the indefinite member with the typed reason", async () => {
    const outcome = await withTenant(TENANT_W74, () =>
      depreciation.eligibleAssetsForPeriod(junePeriod),
    );
    expect(outcome.rejections).toHaveLength(0);
    const codes = outcome.items.map((item) => item.asset.code);
    expect(codes).toContain("W74-TRUCK");
    expect(codes).toContain("W74-ERP");
    expect(codes).not.toContain("W74-TM"); // the skip law
    const excluded = outcome.excluded.find((row) => row.code === "W74-TM");
    expect(excluded).toBeDefined();
    expect(excluded!.reason).toBe("INDEFINITE_LIFE");
    expect(excluded!.detail).toContain("impairment-tested only");
  });

  it("THE AMORTIZATION RE-LABELING: the finite intangible rides the SAME runs machinery with the class on the line view", async () => {
    const listed = await withTenant(TENANT_W74, () => runs.listRuns({}));
    const juneRun = listed.find((row) => row.fiscalPeriodId === junePeriodId)!;
    expect(juneRun.status).toBe("POSTED");
    const workspace = await withTenant(TENANT_W74, () => runs.getRunWorkspace(juneRun.id));
    // BOTH members in ONE run — the same machinery (6000/12 = 500 · 1200/24 = 50).
    expect(workspace.lines).toHaveLength(2);
    const truckLine = workspace.lines.find((line) => line.assetCode === "W74-TRUCK")!;
    const erpLine = workspace.lines.find((line) => line.assetCode === "W74-ERP")!;
    expect(truckLine.assetClass).toBe("TANGIBLE");
    expect(truckLine.periodAmount).toBe("500.0000");
    expect(erpLine.assetClass).toBe("INTANGIBLE"); // the re-labeling carrier
    expect(erpLine.periodAmount).toBe("50.0000");
    expect(workspace.totals.totalAmount).toBe("550.0000");
  });

  it("THE IMPAIRMENT INTERFACE STUB: the DRAFT evidence row + the one-live floor + the no-loss refusal", async () => {
    const recorded = await withTenant(TENANT_W74, () =>
      impairments.record(ACTOR, {
        assetId: tmAssetId,
        fiscalPeriodId: junePeriodId,
        carryingAmount: "5000.0000",
        recoverableAmount: "4000.0000",
        description: "W74 impairment test evidence (the PHASE-066 L2-13 interface)",
      }),
    );
    expect(recorded.status).toBe("DRAFT"); // the stub's own ladder — DRAFT only this phase
    expect(recorded.impairmentNo).toMatch(/^AIM-2026-\d{4}$/);
    expect(recorded.impairmentAmount).toBe("1000.0000"); // the loss is exactly the excess
    // THE ONE-LIVE-TEST FLOOR — typed ahead of the 0151 partial unique.
    await expect(
      withTenant(TENANT_W74, () =>
        impairments.record(ACTOR, {
          assetId: tmAssetId,
          fiscalPeriodId: junePeriodId,
          carryingAmount: "4000.0000",
          recoverableAmount: "3500.0000",
        }),
      ),
    ).rejects.toMatchObject({ code: "ASSET_IMPAIRMENT_STATE_INVALID" });
    // THE NO-LOSS REFUSAL — a recoverable at or above the carrying amount
    // is not an impairment row.
    await expect(
      withTenant(TENANT_W74, () =>
        impairments.record(ACTOR, {
          assetId: truckAssetId,
          fiscalPeriodId: junePeriodId,
          carryingAmount: "5000.0000",
          recoverableAmount: "5000.0000",
        }),
      ),
    ).rejects.toMatchObject({ code: "INVALID_AMOUNT" });
    // The foreign-asset arm (A7 — unknown == foreign, typed 404 shape).
    await expect(
      withTenant(TENANT_W74, () =>
        impairments.record(ACTOR, {
          assetId: "00000000-0000-4000-8000-0000000000ff",
          fiscalPeriodId: junePeriodId,
          carryingAmount: "100.0000",
          recoverableAmount: "50.0000",
        }),
      ),
    ).rejects.toMatchObject({ code: "ASSET_NOT_FOUND" });
    // The listed register carries the DRAFT row.
    const listed = await withTenant(TENANT_W74, () => impairments.list({ assetId: tmAssetId }));
    expect(listed).toHaveLength(1);
    expect(listed[0]!.status).toBe("DRAFT");
  });

  it("THE TAX EXTRACT: the class-aware per-category fold + the impairment-tested disclosure", async () => {
    const extract: FixedAssetTaxExtract = await withTenant(TENANT_W74, () =>
      fixedAssetTaxExtract(junePeriodId),
    );
    expect(extract.periodStart).toBe("2026-06-01");
    expect(extract.periodEnd).toBe("2026-06-30");
    // TANGIBLE → DEPRECIATION · INTANGIBLE → AMORTIZATION (the re-labeling law).
    const soft = extract.categories.find((row) => row.categoryCode === "W74-SOFT")!;
    expect(soft.assetClass).toBe("INTANGIBLE");
    expect(soft.label).toBe("AMORTIZATION");
    expect(soft.periodAmount).toBe("50.0000");
    expect(soft.expensePurposeKey).toBe("DEPRECIATION_EXPENSE");
    const veh = extract.categories.find((row) => row.categoryCode === "W74-VEH")!;
    expect(veh.assetClass).toBe("TANGIBLE");
    expect(veh.label).toBe("DEPRECIATION");
    expect(veh.periodAmount).toBe("500.0000");
    // The class totals fold exactly.
    expect(extract.totals.depreciation).toBe("500.0000");
    expect(extract.totals.amortization).toBe("50.0000");
    // THE INDEFINITE MEMBER: never in the runs — listed impairment-tested.
    expect(extract.impairmentTestedMembers).toHaveLength(1);
    expect(extract.impairmentTestedMembers[0]!.assetCode).toBe("W74-TM");
    expect(extract.impairmentTestedMembers[0]!.categoryCode).toBe("W74-BRAND");
    expect(extract.impairmentTestedMembers[0]!.cost).toBe("5000.0000");
  });

  it("THE PROVISION FEED: the provision run's GET view carries the fixed-asset extract verbatim (the consumed-from law)", async () => {
    const created = await withTenant(TENANT_W74, () =>
      taxProvisions.create(ACTOR, {
        fiscalPeriodId: junePeriodId,
        jurisdiction: "SA",
        rate: "20.0000",
        rateSource: "W74 in-test jurisdiction profile citation (the tenant's own source evidence row)",
      }),
    );
    expect(created.status).toBe("DRAFT");
    const view = await withTenant(TENANT_W74, () => taxProvisions.get(created.id));
    // THE EXTRACT RIDES THE VIEW VERBATIM (never re-implemented on the tax side).
    expect(view.fixedAssetExtract.periodEnd).toBe("2026-06-30");
    expect(view.fixedAssetExtract.totals.depreciation).toBe("500.0000");
    expect(view.fixedAssetExtract.totals.amortization).toBe("50.0000");
    expect(
      view.fixedAssetExtract.impairmentTestedMembers.map((member) => member.assetCode),
    ).toEqual(["W74-TM"]);
  });

  it("THE EPS GOLDEN: the time-weighted average 1150.0000 + the basic EPS exactly 3.0000 + the diluted layer CLEANLY OMITTED", async () => {
    const result = await withTenant(TENANT_W74, () =>
      eps.eps({ dateFrom: "2026-06-01", dateTo: "2026-06-30" }),
    );
    expect(result.computed).toBe(true);
    expect(result.days).toBe(30);
    expect(result.openingShares).toBe("1000.0000");
    // (1000×15 + 1300×15)/30 = 1150 — the time-weighted staircase EXACT.
    expect(result.weightedAverageShares).toBe("1150.0000");
    // The net income 4000 − 550 = 3450 (the statements' own read).
    expect(result.netIncome).toBe("3450.0000");
    expect(result.basicEps).toBe("3.0000");
    // THE DILUTED LAYER — CLEANLY OMITTED (the PHASE-067 instruments interface).
    expect(result.diluted).toBeNull();
    expect(result.dilutedOmissionReason).toContain("PHASE-067");
    // THE REGISTER'S OWN FLOORS: the direction law refuses a contradicting pair.
    await expect(
      withTenant(TENANT_W74, () =>
        eps.recordMovement(ACTOR, {
          movementNo: "W74-SH-BAD",
          movementDate: "2026-07-01",
          movementKind: "ISSUE",
          quantity: "-100.0000",
          sourceRef: "W74 bad direction probe",
        }),
      ),
    ).rejects.toMatchObject({ code: "SHARE_MOVEMENT_INVALID" });
    // THE INVERTED WINDOW refuses typed (the round-trip calendar law).
    await expect(
      withTenant(TENANT_W74, () => eps.eps({ dateFrom: "2026-06-30", dateTo: "2026-06-01" })),
    ).rejects.toMatchObject({ code: "EPS_WINDOW_INVALID" });
  });

  it("THE EMPTY REGISTER: CLEANLY OMITTED (computed: false) — never a zero-share guess", async () => {
    const result = await withTenant(TENANT_W74B, () =>
      eps.eps({ dateFrom: "2026-06-01", dateTo: "2026-06-30" }),
    );
    expect(result.computed).toBe(false);
    expect(result.reason).toBe("SHARE_REGISTER_EMPTY");
  });

  it("THE INCOME STATEMENT'S EPS LINES: the basicEps total + the IAS 33 note on the register's tenant; NO EPS trace on the empty sibling", async () => {
    // The register's tenant — the EPS lines render.
    const outcome = await withTenant(TENANT_W74, () =>
      newRunService().run({
        reportKey: "financial.income-statement",
        params: { dateFrom: "2026-06-01", dateTo: "2026-06-30", locale: "en" },
        ctx: fullContext(TENANT_W74),
      }),
    );
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result!;
    const totals = new Map(result.totals.map((total) => [total.id, total.amount]));
    expect(totals.get("netIncome")).toBe("3450.0000");
    expect(totals.get("basicEps")).toBe("3.0000"); // THE EPS LINE
    expect(result.notes).toBeDefined();
    expect(result.notes!.length).toBe(1);
    expect(result.notes![0]!.en).toContain("IAS 33 disclosure");
    // The empty-register sibling — CLEANLY OMITTED (no EPS trace at all).
    const emptyOutcome = await withTenant(TENANT_W74B, () =>
      newRunService().run({
        reportKey: "financial.income-statement",
        params: { dateFrom: "2026-06-01", dateTo: "2026-06-30", locale: "en" },
        ctx: fullContext(TENANT_W74B),
      }),
    );
    expect(emptyOutcome.status).toBe("SUCCEEDED");
    const emptyResult = emptyOutcome.result!;
    expect(emptyResult.totals.find((total) => total.id === "basicEps")).toBeUndefined();
    expect(emptyResult.notes ?? []).toHaveLength(0); // no trace — cleanly omitted
  });
});
