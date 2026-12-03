import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ACTOR, newDocId, setupAccountingFixture, su, withTenant } from "../accounting/fixtures";
import * as accounting from "../../modules/accounting/infrastructure/accounting.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { TaxProvisionService } from "../../modules/tax/application/tax-provision-service";
import { TaxDeclarationService } from "../../modules/tax/application/tax-declaration-service";

/**
 * PHASE-054 (W-69 — T-04/T-06) — THE ZAKAT WORKSHEET + THE DECLARATIONS
 * + THE EXCISE/STAMP FEEDS (the acceptance #3 arms over real PostgreSQL 16
 * through the REAL services):
 *
 * - THE ZAKAT WORKSHEET GREEN ARM: the KSA base from the GL's own reads
 *   through THE DUAL-BOOK ZAKAT REGISTER (the 053 W-58 ruling (د)'s
 *   clause: the IFRS base + the book's tenant-authored reconciling
 *   entry) + the tenant adjustments — NO fabricated KSA formulas (D-05:
 *   the matrices' Zakat rows are REQUIRES_VERIFICATION, assumption
 *   A-003; the worksheet assembles the tenant's own figures);
 * - THE FILING WORKFLOW: prepare → verify → file → archive (the
 *   WorkflowGateway's legacy path — the engine unbound in this spec's
 *   process, the FX precedent verbatim);
 * - THE INV-039 RED ARM: once FILED the declaration is IMMUTABLE — the
 *   typed TAX_DECLARATION_IMMUTABLE refusal + the store-guard WHERE law
 *   (both floors proven);
 * - THE CIT⇔RUN-LINK LAW: an un-posted run refuses typed; a POSTED run
 *   carries its figures into the CIT declaration;
 * - THE EXCISE/STAMP FEEDS: the one-live-position floor + the XOR law
 *   + the declarations' own aggregations.
 */

/** The DEDICATED tenant (the W-54 precedent — never pollute shared goldens). */
const TENANT_W69 = "69696969-6969-4969-8969-696969696969";

let provisions: TaxProvisionService;
let declarations: TaxDeclarationService;
let posting: PostingService;
let yearId = "";
let augustPeriodId = "";
let salesAccountId = "";
let rentAccountId = "";
let cashAccountId = "";
let itemId = "";

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W69 (tax declarations)', 'المستأجر الإقرارات', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W69],
  );
  await su0.end();
  await withTenant(TENANT_W69, async () => {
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
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    const created = await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    yearId = created.id;
  });
  const su1 = await su();
  const august = await su1.query<{ id: string }>(
    `SELECT id FROM fiscal_periods
      WHERE tenant_id = $1 AND fiscal_year_id = $2 AND name = 'FY2026-08' LIMIT 1`,
    [TENANT_W69, yearId],
  );
  augustPeriodId = august.rows[0]!.id;
  const item = await su1.query<{ id: string }>(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, costing_method, base_price)
     VALUES (gen_random_uuid(), $1, 'W69-EXC-ITEM', 'W69 Excise Syrup', 'شراب الختان', 'STOCK',
        (SELECT id FROM uoms WHERE tenant_id = $1 AND code = 'PCS' LIMIT 1), 'WAC', 45)
     ON CONFLICT (tenant_id, sku) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [TENANT_W69],
  );
  await su1.end();
  itemId = item.rows[0]!.id;
  const audit = new AuditService(new DrizzleAuditStore());
  posting = new PostingService(audit, new PartnerSubledgerService());
  provisions = new TaxProvisionService(audit, posting);
  declarations = new TaxDeclarationService(audit);
  // THE SEEDED GL WORLD: the IFRS base entry + the ZAKAT reconciling
  // entry (the tenant-authored book row) — both through the REAL engine.
  await withTenant(TENANT_W69, async () => {
    await posting.post(
      {
        source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
        entryDate: "2026-08-10",
        fiscalPeriodId: augustPeriodId,
        description: { en: "W69 sales", ar: "مبيعات W69" },
        currency: "SAR",
        lines: [
          { accountId: cashAccountId, direction: "DEBIT", amount: "1000.0000" },
          { accountId: salesAccountId, direction: "CREDIT", amount: "1000.0000" },
        ],
      },
      { postedBy: ACTOR },
    );
    await posting.post(
      {
        source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
        entryDate: "2026-08-11",
        fiscalPeriodId: augustPeriodId,
        description: { en: "W69 rent", ar: "إيجار W69" },
        currency: "SAR",
        lines: [
          { accountId: rentAccountId, direction: "DEBIT", amount: "300.0000" },
          { accountId: cashAccountId, direction: "CREDIT", amount: "300.0000" },
        ],
      },
      { postedBy: ACTOR },
    );
    // THE ZAKAT-BOOK RECONCILING ENTRY (DR revenue 40 / CR cash 40 —
    // the tenant-authored book row; the W-58 ruling (د)'s own shape:
    // the reconciling entry ADJUSTS the Zakat basis, never the IFRS
    // statements).
    await posting.post(
      {
        source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
        entryDate: "2026-08-12",
        fiscalPeriodId: augustPeriodId,
        description: { en: "W69 Zakat reconciling entry", ar: "قيد تسوية الزكاة W69" },
        currency: "SAR",
        book: "ZAKAT",
        lines: [
          { accountId: salesAccountId, direction: "DEBIT", amount: "40.0000" },
          { accountId: cashAccountId, direction: "CREDIT", amount: "40.0000" },
        ],
      },
      { postedBy: ACTOR },
    );
  });
});

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-054 W-69 — the Zakat worksheet + the declarations + excise/stamp (acceptance #3)", () => {
  it("THE ZAKAT WORKSHEET GREEN ARM: the KSA base through the dual-book ZAKAT register + the adjustments", async () => {
    const declaration = await withTenant(TENANT_W69, () =>
      declarations.createZakatWorksheet(ACTOR, {
        fiscalPeriodId: augustPeriodId,
        adjustments: [{ amount: "-30.0000", description: "W69 worksheet adjustment" }],
      }),
    );
    expect(declaration.taxKind).toBe("ZAKAT");
    expect(declaration.jurisdiction).toBe("SA");
    expect(declaration.status).toBe("DRAFT");
    expect(declaration.declarationNo).toMatch(/^ZKT-2026-\d{4}$/);
    // THE DUAL-BOOK BASE: the IFRS P&L (1000 − 300) + the ZAKAT
    // reconciling entry (revenue −40) = 960 − 300 = 660.
    expect(declaration.baseAmount).toBe("660.0000");
    expect(declaration.adjustmentsAmount).toBe("-30.0000");
    expect(declaration.finalBaseAmount).toBe("630.0000");
  });

  it("THE FILING WORKFLOW: prepare → verify → file → archive (the gateway's legacy path)", async () => {
    const prepared = await withTenant(TENANT_W69, async () => {
      const list = await declarations.list({ taxKind: "ZAKAT" });
      return declarations.prepare(ACTOR, list[0]!.id);
    });
    expect(prepared.status).toBe("PREPARED");
    const verified = await withTenant(TENANT_W69, () =>
      declarations.verify(ACTOR, prepared.id, "the worksheet verified"),
    );
    expect(verified.status).toBe("VERIFIED");
    const filed = await withTenant(TENANT_W69, () =>
      declarations.file(ACTOR, verified.id, { filingReference: "W69-ZAKAT-FILING-001" }),
    );
    expect(filed.status).toBe("FILED");
    expect(filed.filingReference).toBe("W69-ZAKAT-FILING-001");
    expect(filed.filedAt).not.toBeNull();
    const archived = await withTenant(TENANT_W69, () => declarations.archive(ACTOR, filed.id));
    expect(archived.status).toBe("ARCHIVED");
  });

  it("THE INV-039 RED ARM: once ARCHIVED the declaration is IMMUTABLE (both floors)", async () => {
    const archived = (await withTenant(TENANT_W69, () => declarations.list({ taxKind: "ZAKAT" })))[0]!;
    expect(archived.status).toBe("ARCHIVED");
    // The service floor: the typed TAX_DECLARATION_IMMUTABLE refusal.
    await expect(
      withTenant(TENANT_W69, () => declarations.verify(ACTOR, archived.id, "late verify")),
    ).rejects.toMatchObject({
      code: "TAX_DECLARATION_IMMUTABLE",
      details: { declarationId: archived.id, status: "ARCHIVED" },
    });
    // The store-guard WHERE law: a direct status write on an ARCHIVED
    // row matches NOTHING (the second floor, proven at the DB itself).
    const guard = await withTenant(TENANT_W69, async () => {
      const { updateDeclarationStatus } = await import(
        "../../modules/tax/infrastructure/tax-declaration.store"
      );
      return updateDeclarationStatus(archived.id, "DRAFT");
    });
    expect(guard).toBeUndefined();
    const after = await withTenant(TENANT_W69, () => declarations.get(archived.id));
    expect(after.status).toBe("ARCHIVED");
    expect(after.finalBaseAmount).toBe("630.0000"); // the figures stand
  });

  it("THE CIT⇔RUN-LINK LAW: an un-posted run refuses typed; a POSTED run carries its figures", async () => {
    // An un-posted (DRAFT) run refuses the CIT declaration typed.
    const draftRun = await withTenant(TENANT_W69, () =>
      provisions.create(ACTOR, {
        fiscalPeriodId: augustPeriodId,
        jurisdiction: "SA",
        rate: "20.0000",
        rateSource: "W69 in-test jurisdiction profile citation",
      }),
    );
    await expect(
      withTenant(TENANT_W69, () =>
        declarations.createCitDeclaration(ACTOR, { provisionRunId: draftRun.id }),
      ),
    ).rejects.toMatchObject({ code: "CIT_RUN_LINK_INVALID" });
    // The full W-68 flow lands a POSTED run; the CIT declaration carries
    // its figures (the run-link law).
    await withTenant(TENANT_W69, async () => {
      await provisions.compute(ACTOR, draftRun.id, {});
      await provisions.recordVerification(ACTOR, draftRun.id, {
        evidence: "W69 in-test verification citation",
      });
      await provisions.post(ACTOR, draftRun.id);
    });
    const cit = await withTenant(TENANT_W69, () =>
      declarations.createCitDeclaration(ACTOR, { provisionRunId: draftRun.id }),
    );
    expect(cit.taxKind).toBe("CIT");
    expect(cit.provisionRunId).toBe(draftRun.id);
    expect(cit.baseAmount).toBe("700.0000"); // the statutory IFRS base (1000 − 300 — the ZAKAT book never pollutes the CIT basis)
    expect(cit.declarationNo).toMatch(/^CIT-2026-\d{4}$/);
  });

  it("THE EXCISE/STAMP FEEDS: the one-live-position floor + the XOR law + the declarations", async () => {
    // The excise position register (X-04) + its one-live floor.
    const position = await withTenant(TENANT_W69, () =>
      declarations.registerExcisePosition(ACTOR, {
        itemId,
        jurisdiction: "SA",
        rate: "50.0000",
        effectiveFrom: "2026-01-01",
      }),
    );
    expect(position.positionNo).toMatch(/^EXC-2026-\d{4}$/);
    await expect(
      withTenant(TENANT_W69, () =>
        declarations.registerExcisePosition(ACTOR, {
          itemId,
          jurisdiction: "SA",
          rate: "50.0000",
          effectiveFrom: "2026-01-01",
        }),
      ),
    ).rejects.toMatchObject({ code: "EXCISE_POSITION_INVALID" });
    const excise = await withTenant(TENANT_W69, () =>
      declarations.createExciseDeclaration(ACTOR, {
        fiscalPeriodId: augustPeriodId,
        jurisdiction: "SA",
      }),
    );
    expect(excise.taxKind).toBe("EXCISE");
    expect(excise.finalBaseAmount).toBe("50.0000"); // the register's own figure
    // The stamp duty register (X-05) + the XOR law's two refusals.
    await expect(
      withTenant(TENANT_W69, () =>
        declarations.registerStampDuty(ACTOR, {
          documentKind: "CONTRACT",
          jurisdiction: "SA",
          effectiveFrom: "2026-01-01",
        }),
      ),
    ).rejects.toMatchObject({ code: "STAMP_REGISTER_INVALID" });
    await expect(
      withTenant(TENANT_W69, () =>
        declarations.registerStampDuty(ACTOR, {
          documentKind: "CONTRACT",
          jurisdiction: "SA",
          rate: "0.4000",
          fixedAmount: "100.0000",
          effectiveFrom: "2026-01-01",
        }),
      ),
    ).rejects.toMatchObject({ code: "STAMP_REGISTER_INVALID" });
    const stamp = await withTenant(TENANT_W69, () =>
      declarations.registerStampDuty(ACTOR, {
        documentKind: "CONTRACT",
        jurisdiction: "SA",
        rate: "0.4000",
        effectiveFrom: "2026-01-01",
      }),
    );
    expect(stamp.registerNo).toMatch(/^STP-2026-\d{4}$/);
    const stampDeclaration = await withTenant(TENANT_W69, () =>
      declarations.createStampDeclaration(ACTOR, {
        fiscalPeriodId: augustPeriodId,
        jurisdiction: "SA",
      }),
    );
    expect(stampDeclaration.taxKind).toBe("STAMP");
    expect(stampDeclaration.finalBaseAmount).toBe("0.4000"); // the register's own figure
  });
});
