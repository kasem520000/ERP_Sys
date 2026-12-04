import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ACTOR, newDocId, posting, setupAccountingFixture, su, withTenant } from "../accounting/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { CoaService } from "../../modules/accounting/application/coa-service";
import { PeriodService } from "../../modules/accounting/application/period-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import * as accounting from "../../modules/accounting/infrastructure/accounting.store";
import { TaxProvisionService } from "../../modules/tax/application/tax-provision-service";
import { TaxDeclarationService } from "../../modules/tax/application/tax-declaration-service";
import { WithholdingService } from "../../modules/tax/application/withholding-service";
import { TaxStatementsService } from "../../modules/tax/application/tax-statements-service";

/**
 * PHASE-054 (W-72 — T-08) — THE MULTI-YEAR TAX STATEMENTS + THE TP
 * EXTRACTS (the acceptance #5 statement arms over real PostgreSQL 16
 * through the REAL services — every figure the engines' own recorded
 * string, folded per fiscal year INSIDE the SQL):
 *
 * - THE MULTI-YEAR COMPARATIVE GOLDEN: two fiscal years of POSTED CIT
 *   runs (G-71's recorded posted figures) + FILED declarations (the
 *   ZAKAT worksheets' own bases · the CIT⇔run declarations · the
 *   EXCISE/STAMP feeds) + the issued WHT certificates (G-72's own
 *   deducted figures — the year riding the linked entry's OWN fiscal
 *   period), one row per (year, jurisdiction, kind, source) with the
 *   per-year totals EXACT.
 *
 * - THE YEAR-SELECTOR LAW: the window SELECTS the years (overlap); the
 *   figures are the years' OWN full recorded figures — a 2025-only
 *   window renders only FY2025 rows (zero FY2026 leakage) and the
 *   shape floors refuse typed (the inverted window, the non-ISO date,
 *   the char(2) jurisdiction).
 *
 * - THE JURISDICTION FILTER: the SA window carries no EG rows and the
 *   EG window carries only EG rows.
 *
 * - THE TP EXTRACT GOLDEN: the per-counterparty fold over the
 *   partner-stamped lines grouped by the entry's OWN fiscal year — the
 *   honest absence (a partner with no stamped lines appears NOWHERE) +
 *   THE BOOK CLAUSE (the IFRS default excludes the ZAKAT reconciling
 *   entry; the ZAKAT clause includes it — the ruling (د)'s own law).
 *
 * - THE DIMENSION FILTER ARM: the segment picker (the 053 dimension
 *   filters riding the segment book picker law) slices the fold to
 *   the stamped lines; the fail-closed refusals typed
 *   (SEGMENT_DIMENSION_UNKNOWN · SEGMENT_VALUE_UNKNOWN).
 *
 * - THE VALUE-BAND ARM: the TENANT-ENTERED ladder bands each line's
 *   own base_amount INSIDE the SQL (B1..Bn + the ≥-last band); the
 *   bands partition each partner-year exactly (Σ bands = the
 *   partner-year totals); the ladder's own floors refuse typed
 *   (non-ascending · >4 · non-positive); an absent ladder = the single
 *   ALL band (never an invented threshold).
 */

/** The DEDICATED tenant (the W-68/W-69/W-70/W-71 precedent — never pollute shared goldens). */
const TENANT_W72 = "72727272-7272-4722-8722-727272727272";

const DEPT_NORTH = "bbbbbbbb-b072-4b72-8b72-bbbbbbbbbb01";
const DEPT_SOUTH = "bbbbbbbb-b072-4b72-8b72-bbbbbbbbbb02";

const BOTH_YEARS = { fromDate: "2025-01-01", toDate: "2026-12-31" };

let statements: TaxStatementsService;
let provisions: TaxProvisionService;
let declarations: TaxDeclarationService;
let withholding: WithholdingService;
let period2025 = "";
let period2026 = "";
let salesAccountId = "";
let rentAccountId = "";
let cashAccountId = "";
let whtAccountId = "";
let partnerAId = "";
let partnerBId = "";

/** The posting helper — the REAL engine, the partner + department stamps
 * on the partner-facing line (the revenue entries stamp the CREDIT sales
 * line; the expense entries stamp the DEBIT rent line). */
function entryOf(input: {
  amount: string;
  entryDate: string;
  partnerId?: string;
  departmentId?: string;
  /** The credit account: sales (the revenue entries) · the WHT account
   * (the withholding entries) · cash (the default). */
  creditAccountId?: string;
  book?: "ZAKAT";
}): Parameters<typeof posting.post>[0] {
  const creditAccount = input.creditAccountId ?? cashAccountId;
  const isRevenue = creditAccount === salesAccountId;
  const debitAccount = isRevenue ? cashAccountId : rentAccountId;
  return {
    source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
    entryDate: input.entryDate,
    description: { en: "W72 tax-statements spec", ar: "مواصفة البيانات الضريبية" },
    currency: "SAR",
    ...(input.book !== undefined ? { book: input.book } : {}),
    lines: [
      {
        accountId: debitAccount,
        direction: "DEBIT",
        amount: input.amount,
        ...(input.partnerId !== undefined && !isRevenue ? { partnerId: input.partnerId } : {}),
        ...(input.departmentId !== undefined && !isRevenue ? { departmentId: input.departmentId } : {}),
      },
      {
        accountId: creditAccount,
        direction: "CREDIT",
        amount: input.amount,
        ...(input.partnerId !== undefined && isRevenue ? { partnerId: input.partnerId } : {}),
        ...(input.departmentId !== undefined && isRevenue ? { departmentId: input.departmentId } : {}),
      },
    ],
  };
}

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W72 (tax statements)', 'المستأجر البيانات الضريبية', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W72],
  );
  await su0.end();

  const audit = new AuditService(new DrizzleAuditStore());
  statements = new TaxStatementsService();
  provisions = new TaxProvisionService(audit, new PostingService(audit, new PartnerSubledgerService()));
  declarations = new TaxDeclarationService(audit);
  withholding = new WithholdingService(audit);

  await withTenant(TENANT_W72, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const sales = await accounting.findAccountByCode("4100");
    const rent = await accounting.findAccountByCode("5210");
    const cash = await accounting.findAccountByCode("1111");
    if (sales === undefined || rent === undefined || cash === undefined) {
      throw new Error("the CoA template fixture accounts are missing");
    }
    salesAccountId = sales.id;
    rentAccountId = rent.id;
    cashAccountId = cash.id;
    // THE WHT PAYABLE ACCOUNT (G-72's liability face — the W-70 precedent's
    // own free 2160 slot beside 2155).
    const coa = new CoaService(audit);
    const liabilityParent = await accounting.findAccountByCode("2100");
    const existingWht = await accounting.findAccountByCode("2160");
    whtAccountId =
      existingWht !== undefined
        ? existingWht.id
        : (
            await coa.create(ACTOR, {
              code: "2160",
              name: "Withholding tax payable",
              nameAr: "ضريبة الاستقطاع المستحقة",
              type: "LIABILITY",
              parentId: liabilityParent!.id,
              currencyCode: null,
              isGroup: false,
            })
          ).id;

    // The partners: A (the related-party landlord/service provider) ·
    // B (the customer) · C (no transactions — the honest-absence arm).
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    const ensurePartner = async (code: string, name: string) => {
      const found = await partnersStore.findPartnerByCode(code);
      if (found !== undefined) return found.id;
      const created = await partnersStore.insertPartner({
        kind: "SUPPLIER",
        code,
        name,
        nameAr: null,
        taxNumber: null,
        creditLimit: null,
        creditTermsId: null,
        priceListId: null,
      });
      return created.id;
    };
    partnerAId = await ensurePartner("W72-RELATED-A", "W72 Related Party A");
    partnerBId = await ensurePartner("W72-CUSTOMER-B", "W72 Customer B");
    await ensurePartner("W72-SILENT-C", "W72 Silent Partner C");

    // THE TWO FISCAL YEARS (the multi-year world of the statement arms).
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, { name: "FY2025", startDate: "2025-01-01", endDate: "2025-12-31" });
    await periods.createYear(ACTOR, { name: "FY2026", startDate: "2026-01-01", endDate: "2026-12-31" });
  });

  const su1 = await su();
  const p25 = await su1.query<{ id: string }>(
    `SELECT id FROM fiscal_periods WHERE tenant_id = $1 AND name = 'FY2025-08' LIMIT 1`,
    [TENANT_W72],
  );
  const p26 = await su1.query<{ id: string }>(
    `SELECT id FROM fiscal_periods WHERE tenant_id = $1 AND name = 'FY2026-08' LIMIT 1`,
    [TENANT_W72],
  );
  // The HOT dimension register (the 053 segment picker's own world) + the
  // accounting.dimensions flag armed (the W-55 precedent).
  await su1.query(
    `INSERT INTO analytic_dimension_definitions (id, tenant_id, code, name, name_ar, kind, hot_slot, "values", status)
     VALUES (gen_random_uuid(), $1, 'segment', 'Segment', 'القطاع', 'HOT', 'DEPARTMENT', $2::jsonb, 'ACTIVE')
     ON CONFLICT (tenant_id, code) DO NOTHING`,
    [
      TENANT_W72,
      JSON.stringify([
        { code: DEPT_NORTH, name: "North", nameAr: "الشمال" },
        { code: DEPT_SOUTH, name: "South", nameAr: "الجنوب" },
      ]),
    ],
  );
  await su1.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES (gen_random_uuid(), $1, 'accounting.dimensions', 'MANUAL')
     ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
    [TENANT_W72],
  );
  // The excise item (X-04's feed — the W-69 precedent's own shape).
  await su1.query(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, costing_method, base_price)
     VALUES (gen_random_uuid(), $1, 'W72-EXC-ITEM', 'W72 Excise Syrup', 'شراب W72', 'STOCK',
        (SELECT id FROM uoms WHERE tenant_id = $1 AND code = 'PCS' LIMIT 1), 'WAC', 45)
     ON CONFLICT (tenant_id, sku) DO UPDATE SET name = EXCLUDED.name`,
    [TENANT_W72],
  );
  await su1.end();
  period2025 = p25.rows[0]!.id;
  period2026 = p26.rows[0]!.id;

  await withTenant(TENANT_W72, async () => {
    // -----------------------------------------------------------------
    // THE GL WORLD — every entry through the REAL posting engine.
    //
    // FY2025-08: revenue 400 (B, SOUTH) + 2000 (plain) = 2400 ·
    // expenses 1000 (A rent, NORTH) + 500 (A WHT-facing rent) = 1500.
    // FY2026-08 (IFRS): revenue 300 (B, NORTH) + 2000 (plain) = 2300 ·
    // expenses 600 (A, NORTH) + 200 (A, SOUTH) + 300 (A WHT-facing) = 1100
    // + the ZAKAT-book reconciling rent 250 (A — the ruling (د) arm).
    // -----------------------------------------------------------------
    await posting.post(
      entryOf({ amount: "1000.0000", entryDate: "2025-08-15", partnerId: partnerAId, departmentId: DEPT_NORTH }),
      { postedBy: ACTOR },
    );
    await posting.post(
      entryOf({
        amount: "400.0000",
        entryDate: "2025-08-16",
        partnerId: partnerBId,
        departmentId: DEPT_SOUTH,
        creditAccountId: salesAccountId,
      }),
      { postedBy: ACTOR },
    );
    await posting.post(
      entryOf({ amount: "2000.0000", entryDate: "2025-08-17", creditAccountId: salesAccountId }),
      { postedBy: ACTOR },
    );
    const wht2025 = await posting.post(
      entryOf({ amount: "500.0000", entryDate: "2025-08-18", partnerId: partnerAId, creditAccountId: whtAccountId }),
      { postedBy: ACTOR },
    );
    await posting.post(
      entryOf({ amount: "600.0000", entryDate: "2026-08-15", partnerId: partnerAId, departmentId: DEPT_NORTH }),
      { postedBy: ACTOR },
    );
    await posting.post(
      entryOf({ amount: "200.0000", entryDate: "2026-08-16", partnerId: partnerAId, departmentId: DEPT_SOUTH }),
      { postedBy: ACTOR },
    );
    await posting.post(
      entryOf({
        amount: "300.0000",
        entryDate: "2026-08-17",
        partnerId: partnerBId,
        departmentId: DEPT_NORTH,
        creditAccountId: salesAccountId,
      }),
      { postedBy: ACTOR },
    );
    await posting.post(
      entryOf({ amount: "2000.0000", entryDate: "2026-08-18", creditAccountId: salesAccountId }),
      { postedBy: ACTOR },
    );
    await posting.post(
      entryOf({ amount: "250.0000", entryDate: "2026-08-19", partnerId: partnerAId, book: "ZAKAT" }),
      { postedBy: ACTOR },
    );
    const wht2026 = await posting.post(
      entryOf({ amount: "300.0000", entryDate: "2026-08-20", partnerId: partnerAId, creditAccountId: whtAccountId }),
      { postedBy: ACTOR },
    );

    // -----------------------------------------------------------------
    // THE ZAKAT WORKSHEETS (created BEFORE the CIT postings land — the
    // worksheets read their period's ZAKAT book at creation time:
    // FY2025: 2400 − 1500 = 900 − the −100 adjustment = 800;
    // FY2026: 2300 − (600+200+300+250) = 950, no adjustments).
    // -----------------------------------------------------------------
    const zakat2025 = await declarations.createZakatWorksheet(ACTOR, {
      fiscalPeriodId: period2025,
      adjustments: [{ amount: "-100.0000", description: "W72 in-test zakat adjustment" }],
    });
    const zakat2026 = await declarations.createZakatWorksheet(ACTOR, {
      fiscalPeriodId: period2026,
    });

    // -----------------------------------------------------------------
    // THE CIT RUNS — both FY2026 runs computed BEFORE either posts (the
    // provision postings add expense to the period; the computes read
    // the pre-posting GL: both jurisdictions' bases = 1200.0000).
    // -----------------------------------------------------------------
    const run2025 = await provisions.create(ACTOR, {
      fiscalPeriodId: period2025,
      jurisdiction: "SA",
      rate: "20.0000",
      rateSource: "W72 in-test SA jurisdiction profile citation (the tenant's own source evidence row)",
    });
    await provisions.compute(ACTOR, run2025.id, { adjustments: [] });
    const run2026Sa = await provisions.create(ACTOR, {
      fiscalPeriodId: period2026,
      jurisdiction: "SA",
      rate: "20.0000",
      rateSource: "W72 in-test SA jurisdiction profile citation (the tenant's own source evidence row)",
    });
    await provisions.compute(ACTOR, run2026Sa.id, { adjustments: [] });
    const run2026Eg = await provisions.create(ACTOR, {
      fiscalPeriodId: period2026,
      jurisdiction: "EG",
      rate: "20.0000",
      rateSource: "W72 in-test EG jurisdiction profile citation (the tenant's own source evidence row)",
    });
    await provisions.compute(ACTOR, run2026Eg.id, { adjustments: [] });
    // THE VERIFICATION-PROTOCOL ACT (the test IS the protocol — never a
    // seed, never a shipped fact) + the G-71 postings.
    await provisions.recordVerification(ACTOR, run2025.id, { evidence: "W72 SA 2025 verification evidence" });
    await provisions.post(ACTOR, run2025.id);
    await provisions.recordVerification(ACTOR, run2026Sa.id, { evidence: "W72 SA 2026 verification evidence" });
    await provisions.post(ACTOR, run2026Sa.id);
    await provisions.recordVerification(ACTOR, run2026Eg.id, { evidence: "W72 EG 2026 verification evidence" });
    await provisions.post(ACTOR, run2026Eg.id);

    // -----------------------------------------------------------------
    // THE CIT DECLARATIONS (the CIT⇔run-link law — the posted runs' own
    // figures) + the EXCISE/STAMP FEEDS (FY2025 only — the year-scoping
    // proof) + the WHT rule + certificates.
    // -----------------------------------------------------------------
    const cit2025 = await declarations.createCitDeclaration(ACTOR, { provisionRunId: run2025.id });
    const cit2026Sa = await declarations.createCitDeclaration(ACTOR, { provisionRunId: run2026Sa.id });
    const cit2026Eg = await declarations.createCitDeclaration(ACTOR, { provisionRunId: run2026Eg.id });
    const exciseItem = (
      await (await import("../../modules/items/infrastructure/items.store")).findItemBySku("W72-EXC-ITEM")
    )!;
    await declarations.registerExcisePosition(ACTOR, {
      itemId: exciseItem.id,
      jurisdiction: "SA",
      rate: "50.0000",
      effectiveFrom: "2025-01-01",
    });
    const excise2025 = await declarations.createExciseDeclaration(ACTOR, {
      fiscalPeriodId: period2025,
      jurisdiction: "SA",
    });
    await declarations.registerStampDuty(ACTOR, {
      documentKind: "CONTRACT",
      jurisdiction: "SA",
      rate: "0.4000",
      effectiveFrom: "2025-01-01",
    });
    const stamp2025 = await declarations.createStampDeclaration(ACTOR, {
      fiscalPeriodId: period2025,
      jurisdiction: "SA",
    });
    const rule = await withholding.registerRule(ACTOR, {
      ruleNo: "W72-WHT-SERVICE",
      jurisdiction: "SA",
      nature: "SERVICE",
      rate: "10.0000",
      accountId: whtAccountId,
      effectiveFrom: "2025-01-01",
    });
    const certificate2025 = await withholding.issueCertificate(ACTOR, {
      ruleId: rule.id,
      partnerId: partnerAId,
      sourceType: "journal_entry",
      sourceId: wht2025.journalEntryId,
      certificateDate: "2025-08-18",
      currencyCode: "SAR",
      journalEntryId: wht2025.journalEntryId,
      expectedAmount: "500.0000",
    });
    const certificate2026 = await withholding.issueCertificate(ACTOR, {
      ruleId: rule.id,
      partnerId: partnerAId,
      sourceType: "journal_entry",
      sourceId: wht2026.journalEntryId,
      certificateDate: "2026-08-20",
      currencyCode: "SAR",
      journalEntryId: wht2026.journalEntryId,
      expectedAmount: "300.0000",
    });
    expect(certificate2025.amountDeducted).toBe("500.0000");
    expect(certificate2026.amountDeducted).toBe("300.0000");

    // THE FILING WORKFLOW (the legacy path — prepare → verify → file).
    for (const declaration of [zakat2025, zakat2026, cit2025, cit2026Sa, cit2026Eg, excise2025, stamp2025]) {
      await declarations.prepare(ACTOR, declaration.id);
      await declarations.verify(ACTOR, declaration.id, "the W72 statement-spec filing");
      await declarations.file(ACTOR, declaration.id, { filingReference: `W72-${declaration.declarationNo}` });
    }
  });
});

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-054 W-72 — the multi-year tax statements (the acceptance #5 statement arms)", () => {
  it("THE MULTI-YEAR COMPARATIVE GOLDEN: every recorded family per (year, jurisdiction, kind, source) + the per-year totals EXACT", async () => {
    const result = await withTenant(TENANT_W72, () => statements.multiYearPosition(BOTH_YEARS));
    const shape = result.rows.map((row) => [
      row.yearName,
      row.jurisdiction,
      row.taxKind,
      row.source,
      row.recordCount,
      row.baseAmount,
      row.adjustmentsAmount,
      row.finalAmount,
    ]);
    expect(shape).toEqual([
      // FY2025 — SA: the CIT run (900 base · 180 provision), the CIT
      // declaration (the run's own recorded base), the Zakat worksheet
      // (900 − 100 = 800), the WHT certificate (500 deducted), the
      // excise feed (50) + the stamp feed (0.4).
      ["FY2025", "SA", "CIT", "DECLARATIONS", 1, "900.0000", "0.0000", "900.0000"],
      ["FY2025", "SA", "CIT", "RUNS", 1, "900.0000", null, "180.0000"],
      ["FY2025", "SA", "EXCISE", "DECLARATIONS", 1, "50.0000", "0.0000", "50.0000"],
      ["FY2025", "SA", "STAMP", "DECLARATIONS", 1, "0.4000", "0.0000", "0.4000"],
      ["FY2025", "SA", "WHT", "CERTIFICATES", 1, null, null, "500.0000"],
      ["FY2025", "SA", "ZAKAT", "DECLARATIONS", 1, "900.0000", "-100.0000", "800.0000"],
      // FY2026 — SA: the run (1200 · 240) + the declaration (the run's
      // own base) + the Zakat worksheet (950, the ZAKAT book's own
      // figures including the 250 reconciling entry) + the certificate
      // (300); EG: its own run + declaration (the same period GL —
      // the jurisdiction is the PROFILE, never a parallel ledger).
      ["FY2026", "EG", "CIT", "DECLARATIONS", 1, "1200.0000", "0.0000", "1200.0000"],
      ["FY2026", "EG", "CIT", "RUNS", 1, "1200.0000", null, "240.0000"],
      ["FY2026", "SA", "CIT", "DECLARATIONS", 1, "1200.0000", "0.0000", "1200.0000"],
      ["FY2026", "SA", "CIT", "RUNS", 1, "1200.0000", null, "240.0000"],
      ["FY2026", "SA", "WHT", "CERTIFICATES", 1, null, null, "300.0000"],
      ["FY2026", "SA", "ZAKAT", "DECLARATIONS", 1, "950.0000", "0.0000", "950.0000"],
    ]);
    // THE PER-YEAR TOTALS (the SQL's own folds across jurisdictions —
    // the comparative presentation's own order: per (year, kind, source)).
    expect(
      result.yearTotals.map((total) => [
        total.yearName,
        total.taxKind,
        total.source,
        total.recordCount,
        total.baseAmount,
        total.finalAmount,
      ]),
    ).toEqual([
      ["FY2025", "CIT", "DECLARATIONS", 1, "900.0000", "900.0000"],
      ["FY2025", "CIT", "RUNS", 1, "900.0000", "180.0000"],
      ["FY2025", "EXCISE", "DECLARATIONS", 1, "50.0000", "50.0000"],
      ["FY2025", "STAMP", "DECLARATIONS", 1, "0.4000", "0.4000"],
      ["FY2025", "WHT", "CERTIFICATES", 1, null, "500.0000"],
      ["FY2025", "ZAKAT", "DECLARATIONS", 1, "900.0000", "800.0000"],
      ["FY2026", "CIT", "DECLARATIONS", 2, "2400.0000", "2400.0000"],
      ["FY2026", "CIT", "RUNS", 2, "2400.0000", "480.0000"],
      ["FY2026", "WHT", "CERTIFICATES", 1, null, "300.0000"],
      ["FY2026", "ZAKAT", "DECLARATIONS", 1, "950.0000", "950.0000"],
    ]);
  });

  it("THE YEAR-SELECTOR LAW: the window selects the years — a 2025-only window renders ONLY FY2025 (zero FY2026 leakage)", async () => {
    const result = await withTenant(TENANT_W72, () =>
      statements.multiYearPosition({ fromDate: "2025-01-01", toDate: "2025-12-31" }),
    );
    expect(result.rows.map((row) => row.yearName)).toEqual([
      "FY2025",
      "FY2025",
      "FY2025",
      "FY2025",
      "FY2025",
      "FY2025",
    ]);
    // The single-year window the other direction: ONLY FY2026.
    const only2026 = await withTenant(TENANT_W72, () =>
      statements.multiYearPosition({ fromDate: "2026-01-01", toDate: "2026-12-31" }),
    );
    expect(new Set(only2026.rows.map((row) => row.yearName))).toEqual(new Set(["FY2026"]));
    // THE SHAPE FLOORS: the inverted window + the non-ISO date + the
    // char(2) jurisdiction all refuse typed.
    await expect(
      withTenant(TENANT_W72, () =>
        statements.multiYearPosition({ fromDate: "2026-12-31", toDate: "2025-01-01" }),
      ),
    ).rejects.toMatchObject({ code: "TAX_STATEMENT_INVALID" });
    await expect(
      withTenant(TENANT_W72, () =>
        statements.multiYearPosition({ fromDate: "2025-13-01", toDate: "2026-12-31" }),
      ),
    ).rejects.toMatchObject({ code: "TAX_STATEMENT_INVALID" });
    await expect(
      withTenant(TENANT_W72, () =>
        statements.multiYearPosition({ ...BOTH_YEARS, jurisdiction: "SAA" }),
      ),
    ).rejects.toMatchObject({ code: "TAX_STATEMENT_INVALID" });
  });

  it("THE JURISDICTION FILTER: the SA window carries no EG rows · the EG window carries only EG rows", async () => {
    const sa = await withTenant(TENANT_W72, () =>
      statements.multiYearPosition({ ...BOTH_YEARS, jurisdiction: "SA" }),
    );
    expect(sa.rows.map((row) => row.jurisdiction)).toEqual(sa.rows.map(() => "SA"));
    // 10 SA rows: FY2025's six families + FY2026's four (the EG CIT run +
    // declaration pairs excluded — never the SA window's content).
    expect(sa.rows).toHaveLength(10);
    const eg = await withTenant(TENANT_W72, () =>
      statements.multiYearPosition({ ...BOTH_YEARS, jurisdiction: "EG" }),
    );
    expect(
      eg.rows.map((row) => [row.yearName, row.jurisdiction, row.taxKind, row.source]),
    ).toEqual([
      ["FY2026", "EG", "CIT", "DECLARATIONS"],
      ["FY2026", "EG", "CIT", "RUNS"],
    ]);
  });
});

describe("PHASE-054 W-72 — the transfer-pricing disclosure extracts (X-13 — data extracts only)", () => {
  it("THE TP GOLDEN: the per-counterparty fold per the entry's OWN fiscal year — the honest absence + THE BOOK CLAUSE", async () => {
    const result = await withTenant(TENANT_W72, () =>
      statements.transferPricingExtract(BOTH_YEARS),
    );
    expect(
      result.rows.map((row) => [
        row.partnerCode,
        row.yearName,
        row.band,
        row.lineCount,
        row.debitTotal,
        row.creditTotal,
      ]),
    ).toEqual([
      // B FY2025 (the code-ordered fold — "W72-CUSTOMER-B" sorts before
      // "W72-RELATED-A"): the 400 SOUTH sale on the credit sales line.
      ["W72-CUSTOMER-B", "FY2025", "ALL", 1, "0.0000", "400.0000"],
      // B FY2026: the 300 NORTH sale.
      ["W72-CUSTOMER-B", "FY2026", "ALL", 1, "0.0000", "300.0000"],
      // A FY2025: the 1000 NORTH rent + the 500 WHT-facing rent.
      ["W72-RELATED-A", "FY2025", "ALL", 2, "1500.0000", "0.0000"],
      // A FY2026 (IFRS — the default): 600 NORTH + 200 SOUTH + 300
      // WHT-facing = 1100; the ZAKAT-book reconciling 250 EXCLUDED.
      ["W72-RELATED-A", "FY2026", "ALL", 3, "1100.0000", "0.0000"],
    ]);
    // THE HONEST ABSENCE: partner C (no stamped lines) appears NOWHERE.
    expect(result.rows.some((row) => row.partnerCode === "W72-SILENT-C")).toBe(false);
    // THE PARTNER-YEAR TOTALS (the SQL's own fold).
    expect(
      result.partnerYearTotals.map((row) => [row.partnerCode, row.yearName, row.lineCount, row.debitTotal, row.creditTotal]),
    ).toEqual([
      ["W72-CUSTOMER-B", "FY2025", 1, "0.0000", "400.0000"],
      ["W72-CUSTOMER-B", "FY2026", 1, "0.0000", "300.0000"],
      ["W72-RELATED-A", "FY2025", 2, "1500.0000", "0.0000"],
      ["W72-RELATED-A", "FY2026", 3, "1100.0000", "0.0000"],
    ]);
    // THE BOOK CLAUSE (the ruling (د)): the ZAKAT clause INCLUDES the
    // reconciling entry — A's FY2026 fold grows by the 250 (4 lines).
    const zakat = await withTenant(TENANT_W72, () =>
      statements.transferPricingExtract({ ...BOTH_YEARS, book: "ZAKAT" }),
    );
    const zakatA2026 = zakat.rows.find(
      (row) => row.partnerCode === "W72-RELATED-A" && row.yearName === "FY2026",
    )!;
    expect(zakatA2026.lineCount).toBe(4);
    expect(zakatA2026.debitTotal).toBe("1350.0000");
  });

  it("THE DIMENSION FILTER ARM: the segment picker slices the fold to the stamped lines — the fail-closed refusals typed", async () => {
    const north = await withTenant(TENANT_W72, () =>
      statements.transferPricingExtract({
        ...BOTH_YEARS,
        dimensionCode: "segment",
        valueId: DEPT_NORTH,
      }),
    );
    expect(
      north.rows.map((row) => [row.partnerCode, row.yearName, row.lineCount, row.debitTotal, row.creditTotal]),
    ).toEqual([
      // B's NORTH sale only (the SOUTH 400 sale excluded).
      ["W72-CUSTOMER-B", "FY2026", 1, "0.0000", "300.0000"],
      // A's NORTH-stamped lines only: the 1000 rent (the 500 WHT-facing
      // rent carries NO department stamp — excluded, never fabricated).
      ["W72-RELATED-A", "FY2025", 1, "1000.0000", "0.0000"],
      ["W72-RELATED-A", "FY2026", 1, "600.0000", "0.0000"],
    ]);
    // THE REFUSALS: the unknown dimension code + the one-sided filter
    // (the same fail-closed laws the 053 picker carries).
    await expect(
      withTenant(TENANT_W72, () =>
        statements.transferPricingExtract({
          ...BOTH_YEARS,
          dimensionCode: "not-a-dimension",
          valueId: DEPT_NORTH,
        }),
      ),
    ).rejects.toMatchObject({ code: "SEGMENT_DIMENSION_UNKNOWN" });
    await expect(
      withTenant(TENANT_W72, () =>
        statements.transferPricingExtract({ ...BOTH_YEARS, dimensionCode: "segment" }),
      ),
    ).rejects.toMatchObject({ code: "SEGMENT_VALUE_UNKNOWN" });
  });

  it("THE VALUE-BAND ARM: the tenant ladder bands each line's own base_amount INSIDE the SQL — the bands partition the partner-year exactly + the ladder's own floors", async () => {
    const banded = await withTenant(TENANT_W72, () =>
      statements.transferPricingExtract({ ...BOTH_YEARS, bandThresholds: ["500", "1000"] }),
    );
    expect(
      banded.rows.map((row) => [row.partnerCode, row.yearName, row.band, row.lineCount, row.debitTotal, row.creditTotal]),
    ).toEqual([
      // B FY2025: the 400 sale → B1 (< 500).
      ["W72-CUSTOMER-B", "FY2025", "B1", 1, "0.0000", "400.0000"],
      // B FY2026: the 300 sale → B1.
      ["W72-CUSTOMER-B", "FY2026", "B1", 1, "0.0000", "300.0000"],
      // A FY2025: the 500 line lands B2 ([500, 1000)) · the 1000 line
      // lands B3 (≥ 1000).
      ["W72-RELATED-A", "FY2025", "B2", 1, "500.0000", "0.0000"],
      ["W72-RELATED-A", "FY2025", "B3", 1, "1000.0000", "0.0000"],
      // A FY2026: 200 + 300 → B1 · 600 → B2.
      ["W72-RELATED-A", "FY2026", "B1", 2, "500.0000", "0.0000"],
      ["W72-RELATED-A", "FY2026", "B2", 1, "600.0000", "0.0000"],
    ]);
    expect(banded.bandThresholds).toEqual(["500", "1000"]);
    // THE PARTITION LAW: Σ bands per (partner, year) = the partner-year totals EXACTLY.
    for (const total of banded.partnerYearTotals) {
      const bandSum = banded.rows
        .filter((row) => row.partnerId === total.partnerId && row.yearName === total.yearName)
        .reduce((sum, row) => sum + Number(row.lineCount), 0);
      expect(bandSum).toBe(total.lineCount);
    }
    // THE LADDER'S OWN FLOORS: non-ascending · >4 · non-positive — all
    // refuse typed (never a silently-defaulted ladder).
    await expect(
      withTenant(TENANT_W72, () =>
        statements.transferPricingExtract({ ...BOTH_YEARS, bandThresholds: ["500", "500"] }),
      ),
    ).rejects.toMatchObject({ code: "TP_BANDS_INVALID" });
    await expect(
      withTenant(TENANT_W72, () =>
        statements.transferPricingExtract({
          ...BOTH_YEARS,
          bandThresholds: ["100", "200", "300", "400", "500"],
        }),
      ),
    ).rejects.toMatchObject({ code: "TP_BANDS_INVALID" });
    await expect(
      withTenant(TENANT_W72, () =>
        statements.transferPricingExtract({ ...BOTH_YEARS, bandThresholds: ["0", "100"] }),
      ),
    ).rejects.toMatchObject({ code: "TP_BANDS_INVALID" });
    // THE RELATED-PARTY LIST: the tenant's own scoping (the extract
    // never guesses who is related — B's rows vanish under an A-only list).
    const relatedOnly = await withTenant(TENANT_W72, () =>
      statements.transferPricingExtract({ ...BOTH_YEARS, partnerIds: [partnerAId] }),
    );
    expect(new Set(relatedOnly.rows.map((row) => row.partnerCode))).toEqual(new Set(["W72-RELATED-A"]));
    // The empty/absent list = the general fold (B present).
    const general = await withTenant(TENANT_W72, () =>
      statements.transferPricingExtract({ ...BOTH_YEARS, partnerIds: [] }),
    );
    expect(general.rows.some((row) => row.partnerCode === "W72-CUSTOMER-B")).toBe(true);
  });
});
