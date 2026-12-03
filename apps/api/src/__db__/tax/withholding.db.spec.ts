import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ACTOR, newDocId, setupAccountingFixture, su, withTenant } from "../accounting/fixtures";
import * as accounting from "../../modules/accounting/infrastructure/accounting.store";
import * as journal from "../../modules/accounting/infrastructure/journal.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { CoaService } from "../../modules/accounting/application/coa-service";
import { PeriodService } from "../../modules/accounting/application/period-service";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { TaxResolverService } from "../../modules/tax/application/tax-resolver-service";
import { WithholdingService } from "../../modules/tax/application/withholding-service";
import { SupplierInvoiceService } from "../../modules/purchasing/application/supplier-invoices";
import { MatchingService } from "../../modules/purchasing/application/matching";

/**
 * PHASE-054 (W-70 — T-05) — THE WHT RULES ENGINE (the acceptance #4 arms
 * over real PostgreSQL 16 through the REAL services):
 *
 * - THE GREEN GOLDEN: a rule-matched invoice DEDUCTS at the supplier-
 *   invoice posting's own seam (the posting adapter's WHT extension) —
 *   the AP credit reduced by the deduction, the WHT payable account
 *   credited the SAME amount through the REAL engine, the certificate
 *   issued per deduction (the most-specific-wins law: the partner
 *   override 10% beats the general 5%) — and G-72: the WHT payable
 *   liability EQUALS the sum of deducted amounts ALWAYS (across the
 *   fixture set, per the acceptance letter).
 *
 * - THE OVER-APPLICATION REFUSED: the same source never deducts twice
 *   (the idempotent posting replay carries its certificate; the direct
 *   second issuance refuses typed WHT_ALREADY_DEDUCTED — the 0148
 *   uq_withholding_certificates_source_rule's own twin).
 *
 * - THE ONE-SIDED TAMPER REFUSED: a certificate whose linked journal
 *   entry carries NO credit line on the rule's WHT account refuses
 *   typed WHT_JOURNAL_LINK_INVALID (a certificate never stands without
 *   its liability face — G-72's two floors).
 *
 * - THE AMBIGUITY REFUSED: overlapping live partner-specific rules
 *   refuse the posting typed WHT_RULE_AMBIGUOUS (fail-closed — never a
 *   guessed rate; a silent under-deduction is a compliance failure).
 *
 * - THE HONEST ABSENCE: a rule-less partner posts the FULL AP credit
 *   with no WHT line and no certificate (the absence of a rule is a
 *   legal world).
 */

/** The DEDICATED tenant (the W-54/W-69 precedent — never pollute shared goldens). */
const TENANT_W70 = "70707070-7070-4707-8707-707070707070";
/** The second actor (the self-approval block: the approver ≠ the creator). */
const ACTOR_APPROVER = "aaaaaaaa-0000-4000-8000-00000000007c";

let withholding: WithholdingService;
let supplierInvoices: SupplierInvoiceService;
let posting: PostingService;
let whtAccountId = "";
let rentAccountId = "";
let cashAccountId = "";
let branchId = "";
let supplierAId = "";
let supplierBId = "";
let supplierCId = "";
let ruleGeneralId = "";
let ruleOverrideId = "";

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W70 (WHT rules engine)', 'المستأجر محرك الاستقطاع', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W70],
  );
  await su0.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'w70-approver@fixture.test', 'W70 Approver', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR_APPROVER],
  );
  await su0.end();
  await withTenant(TENANT_W70, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertAccountPurpose, insertBranch, listBranches } =
      await import("../../modules/tenancy/infrastructure/tenancy.store");
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const rent = await accounting.findAccountByCode("5210");
    const cash = await accounting.findAccountByCode("1111");
    if (rent === undefined || cash === undefined) {
      throw new Error("the CoA template fixture accounts are missing");
    }
    rentAccountId = rent.id;
    cashAccountId = cash.id;
    // THE WHT PAYABLE ACCOUNT (G-72's liability face — the tenant's own
    // account, tenant data never a seed: the free 2160 slot beside 2155).
    const coa = new CoaService(new AuditService(new DrizzleAuditStore()));
    const liabilityParent = await accounting.findAccountByCode("2100");
    const existing = await accounting.findAccountByCode("2160");
    const whtAccount =
      existing ??
      (await coa.create(ACTOR, {
        code: "2160",
        name: "Withholding tax payable",
        nameAr: "ضريبة الاستقطاع المستحقة",
        type: "LIABILITY",
        parentId: liabilityParent!.id,
        currencyCode: null,
        isGroup: false,
      }));
    whtAccountId = whtAccount.id;
    // The AP_CONTROL purpose (the template's own marker, defensively
    // mapped — the purchasing fixture precedent).
    const { findActivePurpose } = await import("../../modules/accounting/infrastructure/accounting.store");
    if ((await findActivePurpose("AP_CONTROL")) === undefined) {
      const apAccount = await accounting.findAccountByCode("2110");
      await insertAccountPurpose({ purposeKey: "AP_CONTROL", accountId: apAccount!.id, activeFrom: "2025-12-01" });
    }
    // FY2026 (the posting engine's own period window).
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    // The branch (the invoice's own column).
    const branches = await listBranches(null);
    const main = branches.find((b) => b.code === "MAIN") ??
      (await insertBranch({
        code: "MAIN",
        name: "Main branch",
        nameAr: "الفرع الرئيسي",
        address: null,
      }));
    branchId = main.id;
    // The suppliers (A: the override partner · B: the general rule's world
    // · C: the ambiguous pair).
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    const ensureSupplier = async (code: string, name: string) => {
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
    supplierAId = await ensureSupplier("W70-SUPP-A", "W70 Supplier A (override)");
    supplierBId = await ensureSupplier("W70-SUPP-B", "W70 Supplier B (general)");
    supplierCId = await ensureSupplier("W70-SUPP-C", "W70 Supplier C (ambiguous)");
  });
  const audit = new AuditService(new DrizzleAuditStore());
  posting = new PostingService(audit, new PartnerSubledgerService());
  withholding = new WithholdingService(audit);
  supplierInvoices = new SupplierInvoiceService(
    audit,
    posting,
    new NumberingService(audit),
    new TaxResolverService(),
    new MatchingService(),
    withholding,
  );
  // THE RULE SET (tenant data — the rates on the rule rows, never shipped
  // facts): the general SA/SERVICES rule + supplier A's per-partner
  // override (the most-specific-wins law).
  const general = await withTenant(TENANT_W70, () =>
    withholding.registerRule(ACTOR, {
      ruleNo: "WHT-SA-SERVICES-GEN",
      jurisdiction: "SA",
      nature: "SERVICES",
      partnerId: null,
      rate: "5",
      accountId: whtAccountId,
      effectiveFrom: "2026-01-01",
      effectiveTo: null,
      description: "W70 fixture: SA services WHT (the general rule)",
      descriptionAr: null,
    }),
  );
  const override = await withTenant(TENANT_W70, () =>
    withholding.registerRule(ACTOR, {
      ruleNo: "WHT-SA-SERVICES-A",
      jurisdiction: "SA",
      nature: "SERVICES",
      partnerId: supplierAId,
      rate: "10",
      accountId: whtAccountId,
      effectiveFrom: "2026-01-01",
      effectiveTo: null,
      description: "W70 fixture: supplier A's per-partner override",
      descriptionAr: null,
    }),
  );
  ruleGeneralId = general.id;
  ruleOverrideId = override.id;
});

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

/** Posts a no-GRN expense invoice through the REAL service path (create → match → approve → post). */
async function postExpenseInvoice(input: {
  invoiceNo: string;
  supplierId: string;
  netAmount: string;
}): Promise<{ journalEntryId: string; invoiceId: string }> {
  const created = await withTenant(TENANT_W70, () =>
    supplierInvoices.create({
      branchId,
      supplierId: input.supplierId,
      invoiceNo: input.invoiceNo,
      invoiceDate: "2026-08-10",
      dueDate: "2026-09-09",
      currencyCode: "SAR",
      exchangeRate: null,
      poId: null,
      note: null,
      noteAr: null,
      actorId: ACTOR,
      lines: [
        {
          grnLineId: null,
          itemId: null,
          accountId: rentAccountId,
          description: `W70 ${input.invoiceNo} services`,
          descriptionAr: null,
          qty: "1",
          unitPrice: `${input.netAmount}.000000`,
          taxCodeId: null,
          vatRecoverable: null,
          note: null,
        },
      ],
    }),
  );
  await withTenant(TENANT_W70, () =>
    supplierInvoices.recordMatch({
      id: created.id,
      actorId: ACTOR,
      dispositions: [
        { invoiceLineNo: 1, type: "ACCEPT_WITH_REASON", reason: "W70 service invoice — no goods receipt" },
      ],
    }),
  );
  await withTenant(TENANT_W70, () => supplierInvoices.approve(created.id, ACTOR_APPROVER));
  const posted = await withTenant(TENANT_W70, () => supplierInvoices.post(created.id, ACTOR));
  return { journalEntryId: posted.journalEntryId!, invoiceId: created.id };
}

describe("PHASE-054 W-70 — the WHT rules engine (acceptance #4)", () => {
  it("THE GREEN GOLDEN: the rule-matched deduction at posting + the certificates + G-72 (the most-specific wins)", async () => {
    // Supplier A: the per-partner OVERRIDE (10%) beats the general 5%.
    // The canonical G-08 order + the WHT leg: DR rent · CR AP (net) ·
    // CR WHT (the deduction) — the AP credit reduced by the SAME amount.
    const a = await postExpenseInvoice({ invoiceNo: "W70-SUP-A-001", supplierId: supplierAId, netAmount: "1000" });
    const aLines = await withTenant(TENANT_W70, () => journal.listLines(a.journalEntryId));
    expect(aLines).toEqual([
      expect.objectContaining({ accountId: rentAccountId, direction: "DEBIT", amount: "1000.0000" }),
      expect.objectContaining({ direction: "CREDIT", amount: "900.0000" }),
      expect.objectContaining({ accountId: whtAccountId, direction: "CREDIT", amount: "100.0000" }),
    ]);
    // ΣDR = ΣCR (the engine's own floor — the deduction never unbalances).
    const sumOf = (lines: typeof aLines, dir: string) =>
      lines
        .filter((line) => line.direction === dir)
        .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(sumOf(aLines, "DEBIT")).toBe(sumOf(aLines, "CREDIT"));

    // Supplier B: the GENERAL rule (5%).
    const b = await postExpenseInvoice({ invoiceNo: "W70-SUP-B-001", supplierId: supplierBId, netAmount: "1000" });
    const bLines = await withTenant(TENANT_W70, () => journal.listLines(b.journalEntryId));
    expect(bLines.filter((line) => line.accountId === whtAccountId)).toEqual([
      expect.objectContaining({ direction: "CREDIT", amount: "50.0000" }),
    ]);

    // THE CERTIFICATES (one per deduction — G-72's evidence face).
    const certificates = await withTenant(TENANT_W70, () => withholding.listCertificates({}));
    expect(certificates).toHaveLength(2);
    const certA = certificates.find((row) => row.sourceId === a.invoiceId)!;
    const certB = certificates.find((row) => row.sourceId === b.invoiceId)!;
    expect(certA.certificateNo).toMatch(/^WHT-2026-\d{4}$/);
    expect(certA.ruleId).toBe(ruleOverrideId); // the override won
    expect(certA.partnerId).toBe(supplierAId);
    expect(certA.amountDeducted).toBe("100.0000");
    expect(certA.journalEntryId).toBe(a.journalEntryId);
    expect(certA.certificateDate).toBe("2026-08-10");
    expect(certA.currencyCode).toBe("SAR");
    expect(certB.ruleId).toBe(ruleGeneralId);
    expect(certB.amountDeducted).toBe("50.0000");

    // G-72: the WHT payable liability EQUALS the sum of deducted amounts
    // (the GL's DR-positive convention: the liability carries the credit-
    // negative balance face; the payable's own magnitude = the credits).
    const balances = await withTenant(TENANT_W70, () =>
      journal.trialBalances({ fromDate: "2026-01-01", toDate: "2026-12-31" }),
    );
    const whtBalance = balances.find((row) => row.accountId === whtAccountId);
    expect(whtBalance?.balance).toBe("-150.0000");
    expect(Number(whtBalance?.debit)).toBe(0); // no debit lines (the zero renders scale-less)
    expect(whtBalance?.credit).toBe("150.0000");
    const certificateSum = certificates.reduce((sum, row) => sum + Number(row.amountDeducted), 0);
    expect(certificateSum).toBe(150);
  });

  it("THE OVER-APPLICATION REFUSED: the same source never deducts twice (both floors)", async () => {
    const certificatesBefore = await withTenant(TENANT_W70, () => withholding.listCertificates({}));
    const countBefore = certificatesBefore.length;
    const invoices = await withTenant(TENANT_W70, () =>
      supplierInvoices.list({ status: "POSTED", limit: 10 }),
    );
    const invoiceA = invoices.find((row) => row.invoiceNo === "W70-SUP-A-001")!;

    // The idempotent posting replay: the certificate already stands.
    const replay = await withTenant(TENANT_W70, () => supplierInvoices.post(invoiceA.id, ACTOR));
    expect(replay.idempotentReplay).toBe(true);
    const certificatesAfterReplay = await withTenant(TENANT_W70, () => withholding.listCertificates({}));
    expect(certificatesAfterReplay).toHaveLength(countBefore); // no second certificate

    // The direct second issuance: the typed floor ahead of the 0148 unique.
    const first = certificatesBefore.find((row) => row.sourceId === invoiceA.id)!;
    await expect(
      withTenant(TENANT_W70, () =>
        withholding.issueCertificate(ACTOR, {
          ruleId: first.ruleId,
          partnerId: first.partnerId,
          sourceType: "supplier_invoice",
          sourceId: invoiceA.id,
          certificateDate: "2026-08-10",
          currencyCode: "SAR",
          journalEntryId: first.journalEntryId!,
          expectedAmount: first.amountDeducted,
        }),
      ),
    ).rejects.toMatchObject({
      code: "WHT_ALREADY_DEDUCTED",
      details: { sourceType: "supplier_invoice", sourceId: invoiceA.id, ruleId: first.ruleId },
    });
  });

  it("THE ONE-SIDED TAMPER REFUSED: a certificate never stands without its liability face", async () => {
    // A plain journal entry with NO WHT credit line (DR rent / CR cash).
    const plain = await withTenant(TENANT_W70, () =>
      posting.post(
        {
          source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
          entryDate: "2026-08-11",
          description: { en: "W70 plain entry (no WHT leg)", ar: "قيد عادي بدون استقطاع" },
          currency: "SAR",
          lines: [
            { accountId: rentAccountId, direction: "DEBIT", amount: "10.0000" },
            { accountId: cashAccountId, direction: "CREDIT", amount: "10.0000" },
          ],
        },
        { postedBy: ACTOR },
      ),
    );
    // The tamper: issue a certificate against the rule + the plain entry
    // (the sales account is NOT the rule's WHT account — the liability
    // face is absent). The typed refusal fires.
    await expect(
      withTenant(TENANT_W70, () =>
        withholding.issueCertificate(ACTOR, {
          ruleId: ruleGeneralId,
          partnerId: supplierBId,
          sourceType: "journal_entry",
          sourceId: plain.journalEntryId,
          certificateDate: "2026-08-11",
          currencyCode: "SAR",
          journalEntryId: plain.journalEntryId,
          expectedAmount: "10.0000",
        }),
      ),
    ).rejects.toMatchObject({
      code: "WHT_JOURNAL_LINK_INVALID",
      details: { journalEntryId: plain.journalEntryId, ruleId: ruleGeneralId, accountId: whtAccountId },
    });
    // No certificate landed for the tamper.
    const tamperCertificates = await withTenant(TENANT_W70, () =>
      withholding.listCertificates({ sourceType: "journal_entry", sourceId: plain.journalEntryId }),
    );
    expect(tamperCertificates).toHaveLength(0);
  });

  it("THE AMBIGUITY REFUSED: overlapping live partner-specific rules refuse the posting typed", async () => {
    // Register the ambiguous pair for supplier C (two live partner-
    // specific rules at the same date — the tenant's overlap).
    await withTenant(TENANT_W70, async () => {
      await withholding.registerRule(ACTOR, {
        ruleNo: "WHT-SA-C-1",
        jurisdiction: "SA",
        nature: "SERVICES",
        partnerId: supplierCId,
        rate: "5",
        accountId: whtAccountId,
        effectiveFrom: "2026-01-01",
        effectiveTo: null,
        description: "W70 ambiguity pair (first)",
        descriptionAr: null,
      });
      await withholding.registerRule(ACTOR, {
        ruleNo: "WHT-SA-C-2",
        jurisdiction: "SA",
        nature: "RENT",
        partnerId: supplierCId,
        rate: "5",
        accountId: whtAccountId,
        effectiveFrom: "2026-01-01",
        effectiveTo: null,
        description: "W70 ambiguity pair (second)",
        descriptionAr: null,
      });
    });
    // The invoice creation + match + approval succeed; the POSTING
    // refuses (fail-closed — never a guessed rate).
    const created = await withTenant(TENANT_W70, () =>
      supplierInvoices.create({
        branchId,
        supplierId: supplierCId,
        invoiceNo: "W70-SUP-C-001",
        invoiceDate: "2026-08-10",
        dueDate: "2026-09-09",
        currencyCode: "SAR",
        exchangeRate: null,
        poId: null,
        note: null,
        noteAr: null,
        actorId: ACTOR,
        lines: [
          {
            grnLineId: null,
            itemId: null,
            accountId: rentAccountId,
            description: "W70 ambiguous services",
            descriptionAr: null,
            qty: "1",
            unitPrice: "200.000000",
            taxCodeId: null,
            vatRecoverable: null,
            note: null,
          },
        ],
      }),
    );
    await withTenant(TENANT_W70, () =>
      supplierInvoices.recordMatch({
        id: created.id,
        actorId: ACTOR,
        dispositions: [
          { invoiceLineNo: 1, type: "ACCEPT_WITH_REASON", reason: "W70 service invoice — no goods receipt" },
        ],
      }),
    );
    await withTenant(TENANT_W70, () => supplierInvoices.approve(created.id, ACTOR_APPROVER));
    await expect(
      withTenant(TENANT_W70, () => supplierInvoices.post(created.id, ACTOR)),
    ).rejects.toMatchObject({
      code: "WHT_RULE_AMBIGUOUS",
      details: { partnerId: supplierCId, documentDate: "2026-08-10", ruleNos: ["WHT-SA-C-1", "WHT-SA-C-2"] },
    });
    // The refusal rolled back atomically: no journal, no certificate.
    const cCertificates = await withTenant(TENANT_W70, () =>
      withholding.listCertificates({ partnerId: supplierCId }),
    );
    expect(cCertificates).toHaveLength(0);
    // G-72 still holds on the standing world (the refusal changed nothing).
    const balances = await withTenant(TENANT_W70, () =>
      journal.trialBalances({ fromDate: "2026-01-01", toDate: "2026-12-31" }),
    );
    const whtBalance = balances.find((row) => row.accountId === whtAccountId);
    expect(whtBalance?.credit).toBe("150.0000");
  });

  it("THE HONEST ABSENCE: deactivating the rule stops the deduction — the FULL AP credit, no WHT line", async () => {
    // With the GENERAL rule standing, every partner without their own
    // override deducts (the first run's own honest catch: supplier D was
    // NOT rule-less — the general rule applied). The honest absence is
    // the DEACTIVATED world: the general rule stops, the next invoice
    // posts the FULL AP credit with no WHT leg and no certificate.
    const deactivated = await withTenant(TENANT_W70, () =>
      withholding.deactivateRule(ACTOR, ruleGeneralId),
    );
    expect(deactivated.status).toBe("INACTIVE");
    const e = await postExpenseInvoice({ invoiceNo: "W70-SUP-B-002", supplierId: supplierBId, netAmount: "600" });
    const eLines = await withTenant(TENANT_W70, () => journal.listLines(e.journalEntryId));
    expect(eLines.filter((line) => line.accountId === whtAccountId)).toHaveLength(0); // no WHT leg
    const apCredit = eLines.find((line) => line.direction === "CREDIT");
    expect(apCredit?.amount).toBe("600.0000"); // the FULL AP credit
    const eCertificates = await withTenant(TENANT_W70, () =>
      withholding.listCertificates({ sourceId: e.invoiceId }),
    );
    expect(eCertificates).toHaveLength(0); // no certificate — the honest absence
    // G-72 STILL holds: the liability equals the deducted sums exactly.
    const balances = await withTenant(TENANT_W70, () =>
      journal.trialBalances({ fromDate: "2026-01-01", toDate: "2026-12-31" }),
    );
    const whtBalance = balances.find((row) => row.accountId === whtAccountId);
    const certificates = await withTenant(TENANT_W70, () => withholding.listCertificates({}));
    expect(certificates).toHaveLength(2); // exactly the two rule-matched deductions
    const certificateSum = certificates.reduce((sum, row) => sum + Number(row.amountDeducted), 0);
    expect(certificateSum).toBe(150);
    expect(whtBalance?.credit).toBe("150.0000");
  });
});
