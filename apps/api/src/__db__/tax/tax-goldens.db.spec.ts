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
import { TaxProvisionService } from "../../modules/tax/application/tax-provision-service";
import { TaxDeclarationService } from "../../modules/tax/application/tax-declaration-service";
import { WithholdingService } from "../../modules/tax/application/withholding-service";
import { SupplierInvoiceService } from "../../modules/purchasing/application/supplier-invoices";
import { MatchingService } from "../../modules/purchasing/application/matching";
import { ZatcaClearanceClient } from "../../modules/tax/application/zatca/clearance-client";
import { ZatcaGenerationAdapter } from "../../modules/tax/adapters/zatca/zatca-stub";
import { EtaSubmissionClient } from "../../modules/tax/application/eta/eta-client";
import { EtaStubAdapter } from "../../modules/tax/adapters/eta/eta-stub";

/**
 * PHASE-054 (W-80 — T-16's golden share, step 2 — THE PROOF PACK, dated
 * 2026-12-05) · `tax-goldens.db.spec` — the proof pack's golden family
 * (the 053 W-65 depth-goldens pattern verbatim): the TWO reserved
 * journal-rule invariants' GOLDEN TRANSCRIPTS through the REAL engines
 * on the golden family's OWN dedicated tenant + **THE MANDATORY FAILURE
 * PACKS** (the typed refusals with the full payloads, ZERO RESIDUE,
 * and the flip-and-restore — the very same paths GREEN through the
 * clean shape) + **THE INV-039 RED/GREEN PAIR** (the declaration
 * immutability once FILED) + **THE CROSS-PHASE GATE PACK** (the two
 * e-invoicing substrate seams' production clients refusing every live
 * call with the explicit UNVERIFIED error naming the unmet gate items):
 *
 * - **G-71** (the CIT provision's balanced accrual journal — D-05's
 *   rate-honesty floor): the GL world seeded through the REAL posting
 *   engine (2400 revenue − 900 expense − 100 deduction = 1400 base ×
 *   20% tenant-entered rate = 280 provision) with the FAILURE PACK:
 *   the unverified profile's posting REFUSED typed RATE_UNVERIFIED
 *   naming the jurisdiction + the verification state, ZERO residue at
 *   the source key (the worksheet stays COMPUTED, no journal row ever
 *   lands) — then THE FLIP-AND-RESTORE: the in-test verification
 *   protocol act (the test IS the protocol — never a seed, never a
 *   shipped fact) flips the profile VERIFIED and the VERY SAME post
 *   lands the balanced accrual pair (DR TAX_PROVISION_EXPENSE /
 *   CR TAX_PROVISION_LIABILITY at the 0153 marker rows — ΣDR = ΣCR
 *   EXACTLY, the engine's own verification loop).
 *
 * - **G-72** (the WHT payable liability = the sum of deducted amounts
 *   — ALWAYS): the rule-matched supplier invoices through the REAL
 *   SupplierInvoiceService (the most-specific-wins law: the partner
 *   override 10% beats the general 5%) with the certificates issued
 *   per deduction and the payable's own trial-balance credit equal to
 *   the certificates' EXACT sum — then the FAILURE PACK: the
 *   overlapping partner-specific pair REFUSES the posting typed
 *   WHT_RULE_AMBIGUOUS with the full payload (fail-closed — never a
 *   guessed rate; a silent under-deduction is a compliance failure),
 *   ZERO residue (no journal, no certificate — the refusal rolled back
 *   atomically; G-72's standing world unchanged) — then THE
 *   FLIP-AND-RESTORE: deactivating one member of the pair and the
 *   VERY SAME invoice posts GREEN (the surviving rule's deduction +
 *   its certificate; G-72 exact again over the grown world).
 *
 * - **INV-039** (the declaration immutability once FILED — the 0147
 *   two-floors law): the RED/GREEN pair — the GREEN side: the CIT
 *   declaration over the G-71 POSTED run walks the pre-filed ladder
 *   prepare → verify GREEN (the same acts that will refuse once
 *   filed); the FILED hop lands the filing stamps together; the RED
 *   side: the very same acts REFUSE typed TAX_DECLARATION_IMMUTABLE
 *   with the full payload + the store-guard WHERE law (a direct
 *   status write on a FILED row matches NOTHING — the figures stand).
 *
 * - **THE CROSS-PHASE GATE PACK** (the PHASE-023/037 substrate seams —
 *   RISK-005/007, DR-001/DR-003 OPEN): the two production clients
 *   (the ZATCA-2 clearance/reporting client over the declared-
 *   unverified transport + the Egypt ETA client over the documented
 *   stub) REFUSE every live call with the explicit UNVERIFIED error
 *   NAMING the unmet gate items (GATE-1…GATE-4, the checklists
 *   carried verbatim) — no wire format fabricated, no partial
 *   submission, the regimeVerified flag reading false on both.
 */

/** The DEDICATED tenant (the W-68/W-69/W-70 precedent — never pollute shared goldens). */
const TENANT_W80G = "80808080-8080-4808-8808-808080808180";
/** The second actor (the self-approval block: the approver ≠ the creator). */
const ACTOR_APPROVER = "aaaaaaaa-0000-4000-8000-00000000008d";

let provisions: TaxProvisionService;
let declarations: TaxDeclarationService;
let withholding: WithholdingService;
let supplierInvoices: SupplierInvoiceService;
let posting: PostingService;
let augustPeriodId = "";
let salesAccountId = "";
let rentAccountId = "";
let cashAccountId = "";
let whtAccountId = "";
let branchId = "";
let supplierXId = "";
let supplierYId = "";
let supplierZId = "";
let ruleGeneralId = "";
let ruleOverrideId = "";

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W80G (tax proof pack)', 'المستأجر حزمة إثبات الضرائب', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W80G],
  );
  await su0.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'w80g-approver@fixture.test', 'W80G Approver', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR_APPROVER],
  );
  await su0.end();
  await withTenant(TENANT_W80G, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertAccountPurpose, insertBranch, listBranches } =
      await import("../../modules/tenancy/infrastructure/tenancy.store");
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
    if ((await accounting.findActivePurpose("AP_CONTROL")) === undefined) {
      const apAccount = await accounting.findAccountByCode("2110");
      await insertAccountPurpose({ purposeKey: "AP_CONTROL", accountId: apAccount!.id, activeFrom: "2025-12-01" });
    }
    // The G-71 purpose pair resolves from the 0153 template markers.
    for (const purposeKey of ["TAX_PROVISION_EXPENSE", "TAX_PROVISION_LIABILITY"]) {
      if ((await accounting.findActivePurpose(purposeKey)) === undefined) {
        throw new Error(`the ${purposeKey} purpose is unmapped after the template provisioning`);
      }
    }
    // FY2026 through the REAL period service (the engine's own reads).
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
    // The suppliers (X: the override partner · Y: the ambiguous pair ·
    // Z: the general rule's world).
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
    supplierXId = await ensureSupplier("W80G-SUP-X", "W80G Supplier X (override)");
    supplierYId = await ensureSupplier("W80G-SUP-Y", "W80G Supplier Y (ambiguous)");
    supplierZId = await ensureSupplier("W80G-SUP-Z", "W80G Supplier Z (general)");
  });
  const su1 = await su();
  const august = await su1.query<{ id: string }>(
    `SELECT id FROM fiscal_periods
      WHERE tenant_id = $1 AND name = 'FY2026-08' LIMIT 1`,
    [TENANT_W80G],
  );
  await su1.end();
  augustPeriodId = august.rows[0]!.id;
  const audit = new AuditService(new DrizzleAuditStore());
  posting = new PostingService(audit, new PartnerSubledgerService());
  provisions = new TaxProvisionService(audit, posting);
  declarations = new TaxDeclarationService(audit);
  withholding = new WithholdingService(audit);
  supplierInvoices = new SupplierInvoiceService(
    audit,
    posting,
    new NumberingService(audit),
    new TaxResolverService(),
    new MatchingService(),
    withholding,
  );
  // THE SEEDED GL WORLD — posted through the REAL engine inside August:
  // 2400 revenue − 900 expense (the worksheet's own components).
  await withTenant(TENANT_W80G, async () => {
    await posting.post(
      {
        source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
        entryDate: "2026-08-10",
        fiscalPeriodId: augustPeriodId,
        description: { en: "W80G sales", ar: "مبيعات W80G" },
        currency: "SAR",
        lines: [
          { accountId: cashAccountId, direction: "DEBIT", amount: "2400.0000" },
          { accountId: salesAccountId, direction: "CREDIT", amount: "2400.0000" },
        ],
      },
      { postedBy: ACTOR },
    );
    await posting.post(
      {
        source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
        entryDate: "2026-08-11",
        fiscalPeriodId: augustPeriodId,
        description: { en: "W80G rent", ar: "إيجار W80G" },
        currency: "SAR",
        lines: [
          { accountId: rentAccountId, direction: "DEBIT", amount: "900.0000" },
          { accountId: cashAccountId, direction: "CREDIT", amount: "900.0000" },
        ],
      },
      { postedBy: ACTOR },
    );
  });
  // THE RULE SET (tenant data — the rates on the rule rows, never shipped
  // facts): the general SA/SERVICES rule + supplier X's per-partner
  // override (the most-specific-wins law).
  const general = await withTenant(TENANT_W80G, () =>
    withholding.registerRule(ACTOR, {
      ruleNo: "WHT-SA-SERVICES-GEN",
      jurisdiction: "SA",
      nature: "SERVICES",
      partnerId: null,
      rate: "5",
      accountId: whtAccountId,
      effectiveFrom: "2026-01-01",
      effectiveTo: null,
      description: "W80G fixture: SA services WHT (the general rule)",
      descriptionAr: null,
    }),
  );
  const override = await withTenant(TENANT_W80G, () =>
    withholding.registerRule(ACTOR, {
      ruleNo: "WHT-SA-SERVICES-X",
      jurisdiction: "SA",
      nature: "SERVICES",
      partnerId: supplierXId,
      rate: "10",
      accountId: whtAccountId,
      effectiveFrom: "2026-01-01",
      effectiveTo: null,
      description: "W80G fixture: supplier X's per-partner override",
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
  const created = await withTenant(TENANT_W80G, () =>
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
          description: `W80G ${input.invoiceNo} services`,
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
  await withTenant(TENANT_W80G, () =>
    supplierInvoices.recordMatch({
      id: created.id,
      actorId: ACTOR,
      dispositions: [
        { invoiceLineNo: 1, type: "ACCEPT_WITH_REASON", reason: "W80G service invoice — no goods receipt" },
      ],
    }),
  );
  await withTenant(TENANT_W80G, () => supplierInvoices.approve(created.id, ACTOR_APPROVER));
  const posted = await withTenant(TENANT_W80G, () => supplierInvoices.post(created.id, ACTOR));
  return { journalEntryId: posted.journalEntryId!, invoiceId: created.id };
}

describe("PHASE-054 W-80 — THE PROOF PACK's golden family (T-16)", () => {
  it("G-71 GOLDEN + THE MANDATORY FAILURE PACK: the RATE_UNVERIFIED refusal (zero residue) → the verification act → the balanced accrual journal ΣDR = ΣCR exactly", async () => {
    // The worksheet: the GL-derived base over the engine's own reads
    // (2400 − 900 − 100 deduction = 1400) at the tenant-entered rate.
    const created = await withTenant(TENANT_W80G, () =>
      provisions.create(ACTOR, {
        fiscalPeriodId: augustPeriodId,
        jurisdiction: "SA",
        rate: "20.0000",
        rateSource: "W80G in-test jurisdiction profile citation (the tenant's own source evidence row)",
      }),
    );
    expect(created.status).toBe("DRAFT");
    expect(created.verificationStatus).toBe("REQUIRES_VERIFICATION"); // the shipped default — D-05
    expect(created.runNo).toMatch(/^TPR-2026-\d{4}$/);
    const computed = await withTenant(TENANT_W80G, () =>
      provisions.compute(ACTOR, created.id, {
        adjustments: [
          {
            component: "DEDUCTION",
            accountId: salesAccountId,
            amount: "-100.0000",
            description: "W80G worksheet deduction",
          },
        ],
      }),
    );
    expect(computed.run.status).toBe("COMPUTED");
    expect(computed.run.computedBase).toBe("1400.0000");
    expect(computed.run.provisionAmount).toBe("280.0000"); // 20% × 1400 — the money rounds ONCE
    expect(computed.lines.map((line) => [line.component, line.amount])).toEqual([
      ["REVENUE", "2400.0000"],
      ["EXPENSE", "-900.0000"],
      ["DEDUCTION", "-100.0000"],
    ]);

    // ── THE MANDATORY FAILURE PACK (the RED side): the unverified
    //    profile's posting REFUSES typed with the full payload — the
    //    worksheet mode is its only mode; ZERO residue at the source key.
    await expect(withTenant(TENANT_W80G, () => provisions.post(ACTOR, created.id))).rejects.toMatchObject({
      code: "RATE_UNVERIFIED",
      details: { jurisdiction: "SA", verificationStatus: "REQUIRES_VERIFICATION" },
    });
    const residue = await withTenant(TENANT_W80G, () =>
      journal.findEntryBySourceKey("tax_provision", created.id, "post"),
    );
    expect(residue).toBeUndefined();
    const afterRefusal = await withTenant(TENANT_W80G, () => provisions.get(created.id));
    expect(afterRefusal.run.status).toBe("COMPUTED"); // the worksheet stays
    expect(afterRefusal.run.journalEntryId).toBeNull();

    // ── THE FLIP-AND-RESTORE (the GREEN side): the in-test verification
    //    protocol act (the test IS the protocol — never a seed, never a
    //    shipped fact) → the VERY SAME post lands the balanced accrual pair.
    const verified = await withTenant(TENANT_W80G, () =>
      provisions.recordVerification(ACTOR, created.id, {
        evidence: "W80G in-test verification: the official-source evidence citation (README §4 protocol)",
      }),
    );
    expect(verified.verificationStatus).toBe("VERIFIED");
    expect(verified.verifiedAt).not.toBeNull();
    const posted = await withTenant(TENANT_W80G, () => provisions.post(ACTOR, created.id));
    expect(posted.status).toBe("POSTED");
    expect(posted.journalEntryId).not.toBeNull();
    expect(posted.postedAt).not.toBeNull();

    // THE G-71 GOLDEN: ΣDR = ΣCR exactly, at the 0153 marker rows' own
    // purpose-mapped accounts (never a parallel posting path).
    const lines = await withTenant(TENANT_W80G, () => journal.listLines(posted.journalEntryId!));
    expect(lines).toHaveLength(2);
    const debit = lines.filter((line) => line.direction === "DEBIT");
    const credit = lines.filter((line) => line.direction === "CREDIT");
    expect(debit).toHaveLength(1);
    expect(credit).toHaveLength(1);
    expect(debit[0]!.amount).toBe("280.0000");
    expect(credit[0]!.amount).toBe("280.0000"); // ΣDR = ΣCR — G-71 exactly
    const expenseMapping = await withTenant(TENANT_W80G, () =>
      accounting.findActivePurpose("TAX_PROVISION_EXPENSE"),
    );
    const liabilityMapping = await withTenant(TENANT_W80G, () =>
      accounting.findActivePurpose("TAX_PROVISION_LIABILITY"),
    );
    expect(debit[0]!.accountId).toBe(expenseMapping!.accountId); // 5970
    expect(credit[0]!.accountId).toBe(liabilityMapping!.accountId); // 2155
  });

  it("G-72 GOLDEN: the rule-matched deductions at the posting seam + the certificates + the payable liability = the certificates' EXACT sum", async () => {
    // Supplier X: the per-partner OVERRIDE (10%) beats the general 5% —
    // the canonical order + the WHT leg: DR rent · CR AP (net) · CR WHT.
    const x = await postExpenseInvoice({ invoiceNo: "W80G-SUP-X-001", supplierId: supplierXId, netAmount: "1000" });
    const xLines = await withTenant(TENANT_W80G, () => journal.listLines(x.journalEntryId));
    expect(xLines).toEqual([
      expect.objectContaining({ accountId: rentAccountId, direction: "DEBIT", amount: "1000.0000" }),
      expect.objectContaining({ direction: "CREDIT", amount: "900.0000" }),
      expect.objectContaining({ accountId: whtAccountId, direction: "CREDIT", amount: "100.0000" }),
    ]);
    // Supplier Z: the GENERAL rule (5%).
    const z = await postExpenseInvoice({ invoiceNo: "W80G-SUP-Z-001", supplierId: supplierZId, netAmount: "1000" });
    const zLines = await withTenant(TENANT_W80G, () => journal.listLines(z.journalEntryId));
    expect(zLines.filter((line) => line.accountId === whtAccountId)).toEqual([
      expect.objectContaining({ direction: "CREDIT", amount: "50.0000" }),
    ]);

    // THE CERTIFICATES (one per deduction — G-72's evidence face).
    const certificates = await withTenant(TENANT_W80G, () => withholding.listCertificates({}));
    expect(certificates).toHaveLength(2);
    const certX = certificates.find((row) => row.sourceId === x.invoiceId)!;
    const certZ = certificates.find((row) => row.sourceId === z.invoiceId)!;
    expect(certX.certificateNo).toMatch(/^WHT-2026-\d{4}$/);
    expect(certX.ruleId).toBe(ruleOverrideId); // the override won
    expect(certX.partnerId).toBe(supplierXId);
    expect(certX.amountDeducted).toBe("100.0000");
    expect(certX.journalEntryId).toBe(x.journalEntryId);
    expect(certX.certificateDate).toBe("2026-08-10");
    expect(certX.currencyCode).toBe("SAR");
    expect(certZ.ruleId).toBe(ruleGeneralId);
    expect(certZ.amountDeducted).toBe("50.0000");

    // G-72: the WHT payable liability EQUALS the sum of deducted amounts
    // (the GL's DR-positive convention: the liability's credit face).
    const balances = await withTenant(TENANT_W80G, () =>
      journal.trialBalances({ fromDate: "2026-01-01", toDate: "2026-12-31" }),
    );
    const whtBalance = balances.find((row) => row.accountId === whtAccountId);
    expect(whtBalance?.balance).toBe("-150.0000");
    expect(whtBalance?.credit).toBe("150.0000");
    const certificateSum = certificates.reduce((sum, row) => sum + Number(row.amountDeducted), 0);
    expect(certificateSum).toBe(150);
  });

  it("G-72 FAILURE PACK: the overlapping partner-specific pair refuses the posting typed with the full payload — zero residue — then the flip-and-restore posts the SAME invoice GREEN", async () => {
    // Register the ambiguous pair for supplier Y (two live partner-specific
    // rules at the same date — the tenant's overlap).
    await withTenant(TENANT_W80G, async () => {
      await withholding.registerRule(ACTOR, {
        ruleNo: "WHT-SA-Y-1",
        jurisdiction: "SA",
        nature: "SERVICES",
        partnerId: supplierYId,
        rate: "5",
        accountId: whtAccountId,
        effectiveFrom: "2026-01-01",
        effectiveTo: null,
        description: "W80G ambiguity pair (first)",
        descriptionAr: null,
      });
      await withholding.registerRule(ACTOR, {
        ruleNo: "WHT-SA-Y-2",
        jurisdiction: "SA",
        nature: "RENT",
        partnerId: supplierYId,
        rate: "5",
        accountId: whtAccountId,
        effectiveFrom: "2026-01-01",
        effectiveTo: null,
        description: "W80G ambiguity pair (second)",
        descriptionAr: null,
      });
    });
    // The invoice creation + match + approval succeed; the POSTING
    // refuses (fail-closed — never a guessed rate).
    const created = await withTenant(TENANT_W80G, () =>
      supplierInvoices.create({
        branchId,
        supplierId: supplierYId,
        invoiceNo: "W80G-SUP-Y-001",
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
            description: "W80G ambiguous services",
            descriptionAr: null,
            qty: "1",
            unitPrice: "400.000000",
            taxCodeId: null,
            vatRecoverable: null,
            note: null,
          },
        ],
      }),
    );
    await withTenant(TENANT_W80G, () =>
      supplierInvoices.recordMatch({
        id: created.id,
        actorId: ACTOR,
        dispositions: [
          { invoiceLineNo: 1, type: "ACCEPT_WITH_REASON", reason: "W80G service invoice — no goods receipt" },
        ],
      }),
    );
    await withTenant(TENANT_W80G, () => supplierInvoices.approve(created.id, ACTOR_APPROVER));
    await expect(withTenant(TENANT_W80G, () => supplierInvoices.post(created.id, ACTOR))).rejects.toMatchObject({
      code: "WHT_RULE_AMBIGUOUS",
      details: { partnerId: supplierYId, documentDate: "2026-08-10", ruleNos: ["WHT-SA-Y-1", "WHT-SA-Y-2"] },
    });
    // ZERO RESIDUE: the refusal rolled back atomically — no journal, no
    // certificate; G-72's standing world unchanged.
    const yCertificates = await withTenant(TENANT_W80G, () =>
      withholding.listCertificates({ partnerId: supplierYId }),
    );
    expect(yCertificates).toHaveLength(0);
    const balancesBefore = await withTenant(TENANT_W80G, () =>
      journal.trialBalances({ fromDate: "2026-01-01", toDate: "2026-12-31" }),
    );
    const whtBefore = balancesBefore.find((row) => row.accountId === whtAccountId);
    expect(whtBefore?.credit).toBe("150.0000"); // unchanged

    // ── THE FLIP-AND-RESTORE (the GREEN side): deactivate one member of
    //    the pair → the VERY SAME invoice posts GREEN through the clean
    //    shape (the surviving rule deducts; G-72 exact again).
    const rulesBefore = await withTenant(TENANT_W80G, () => withholding.listRules());
    const secondRule = rulesBefore.find((row) => row.ruleNo === "WHT-SA-Y-2")!;
    const survivingRule = rulesBefore.find((row) => row.ruleNo === "WHT-SA-Y-1")!;
    const deactivated = await withTenant(TENANT_W80G, () => withholding.deactivateRule(ACTOR, secondRule.id));
    expect(deactivated.status).toBe("INACTIVE");
    const posted = await withTenant(TENANT_W80G, () => supplierInvoices.post(created.id, ACTOR));
    expect(posted.journalEntryId).not.toBeNull();
    const yLines = await withTenant(TENANT_W80G, () => journal.listLines(posted.journalEntryId!));
    expect(yLines.filter((line) => line.accountId === whtAccountId)).toEqual([
      expect.objectContaining({ direction: "CREDIT", amount: "20.0000" }), // 400 × 5%
    ]);
    const certificatesAfter = await withTenant(TENANT_W80G, () => withholding.listCertificates({}));
    expect(certificatesAfter).toHaveLength(3);
    const certY = certificatesAfter.find((row) => row.sourceId === created.id)!;
    expect(certY.ruleId).toBe(survivingRule.id);
    expect(certY.amountDeducted).toBe("20.0000");
    // G-72 EXACT over the grown world: the payable = the certificates' sum.
    const balancesAfter = await withTenant(TENANT_W80G, () =>
      journal.trialBalances({ fromDate: "2026-01-01", toDate: "2026-12-31" }),
    );
    const whtAfter = balancesAfter.find((row) => row.accountId === whtAccountId);
    expect(whtAfter?.credit).toBe("170.0000");
    const certificateSumAfter = certificatesAfter.reduce((sum, row) => sum + Number(row.amountDeducted), 0);
    expect(certificateSumAfter).toBe(170);
  });

  it("INV-039 RED/GREEN PAIR: the pre-filed ladder GREEN → the FILED hop → the same acts REFUSE typed + the store-guard WHERE law", async () => {
    // The GREEN side: the CIT declaration over the G-71 POSTED run walks
    // the pre-filed ladder (the same acts that will refuse once filed).
    const runs = await withTenant(TENANT_W80G, () => provisions.list({ jurisdiction: "SA" }));
    const postedRun = runs.find((candidate) => candidate.status === "POSTED")!;
    const declaration = await withTenant(TENANT_W80G, () =>
      declarations.createCitDeclaration(ACTOR, { provisionRunId: postedRun.id }),
    );
    expect(declaration.taxKind).toBe("CIT");
    expect(declaration.status).toBe("DRAFT");
    expect(declaration.declarationNo).toMatch(/^CIT-2026-\d{4}$/);
    expect(declaration.baseAmount).toBe("1400.0000"); // the run's own recorded base
    expect(declaration.finalBaseAmount).toBe("1400.0000");
    const prepared = await withTenant(TENANT_W80G, () => declarations.prepare(ACTOR, declaration.id));
    expect(prepared.status).toBe("PREPARED");
    const verified = await withTenant(TENANT_W80G, () =>
      declarations.verify(ACTOR, prepared.id, "the worksheet verified"),
    );
    expect(verified.status).toBe("VERIFIED");
    // The FILED hop: the human act with the mandatory filing reference.
    const filed = await withTenant(TENANT_W80G, () =>
      declarations.file(ACTOR, verified.id, { filingReference: "W80G-CIT-FILING-001" }),
    );
    expect(filed.status).toBe("FILED");
    expect(filed.filingReference).toBe("W80G-CIT-FILING-001");
    expect(filed.filedAt).not.toBeNull();

    // ── THE RED SIDE (INV-039): once FILED the declaration is IMMUTABLE
    //    — the typed refusal with the full payload (the service floor).
    await expect(
      withTenant(TENANT_W80G, () => declarations.verify(ACTOR, filed.id, "late verify")),
    ).rejects.toMatchObject({
      code: "TAX_DECLARATION_IMMUTABLE",
      details: { declarationId: filed.id, status: "FILED" },
    });
    await expect(
      withTenant(TENANT_W80G, () => declarations.prepare(ACTOR, filed.id)),
    ).rejects.toMatchObject({ code: "TAX_DECLARATION_IMMUTABLE" });
    // The store-guard WHERE law (the second floor, proven at the DB
    // itself): a direct status write on a FILED row matches NOTHING.
    const guard = await withTenant(TENANT_W80G, async () => {
      const { updateDeclarationStatus } = await import(
        "../../modules/tax/infrastructure/tax-declaration.store"
      );
      return updateDeclarationStatus(filed.id, "DRAFT");
    });
    expect(guard).toBeUndefined();
    const after = await withTenant(TENANT_W80G, () => declarations.get(filed.id));
    expect(after.status).toBe("FILED");
    expect(after.finalBaseAmount).toBe("1400.0000"); // the figures stand
  });

  it("THE CROSS-PHASE GATE PACK: the ZATCA-2 + ETA production clients refuse every live call with the UNVERIFIED error naming GATE-1…GATE-4 — no fabricated wire format", async () => {
    // (a) THE ZATCA-2 SEAM (the PHASE-037 substrate — RISK-005, DR-001
    //     OPEN): the production wiring's own client over the declared-
    //     unverified transport refuses the live call BEFORE anything
    //     persists — the unmet gate items named verbatim.
    const zatcaClient = new ZatcaClearanceClient(new ZatcaGenerationAdapter());
    expect(zatcaClient.regimeVerified).toBe(false); // the gate's own state
    let zatcaRefusal: unknown;
    try {
      zatcaRefusal = await zatcaClient.submit({
        countryCode: "SA",
        sourceType: "sales_invoice",
        sourceId: newDocId(),
        document: { mode: "clearance" },
      });
    } catch (error) {
      zatcaRefusal = error;
    }
    expect(zatcaRefusal).toMatchObject({ code: "ZATCA_REGIME_UNVERIFIED" });
    const zatcaItems = (zatcaRefusal as { details?: { unmetGateItems?: string[] } }).details
      ?.unmetGateItems ?? [];
    expect(zatcaItems).toHaveLength(4);
    expect(zatcaItems.join(" ")).toContain("GATE-1");
    expect(zatcaItems.join(" ")).toContain("GATE-2");
    expect(zatcaItems.join(" ")).toContain("GATE-3");
    expect(zatcaItems.join(" ")).toContain("GATE-4");

    // (b) THE EGYPT ETA SEAM (the DR-003 DEFERRED recommendation — the
    //     provider-swap law's mirror): the documented stub transport
    //     refuses the live submission the same way.
    const etaClient = new EtaSubmissionClient(new EtaStubAdapter());
    expect(etaClient.regimeVerified).toBe(false);
    let etaRefusal: unknown;
    try {
      etaRefusal = await etaClient.submit({
        countryCode: "EG",
        sourceType: "sales_invoice",
        sourceId: newDocId(),
        document: {},
      });
    } catch (error) {
      etaRefusal = error;
    }
    expect(etaRefusal).toMatchObject({ code: "ETA_REGIME_UNVERIFIED" });
    const etaItems = (etaRefusal as { details?: { unmetGateItems?: string[] } }).details
      ?.unmetGateItems ?? [];
    expect(etaItems).toHaveLength(4);
    expect(etaItems.join(" ")).toContain("GATE-1");
    expect(etaItems.join(" ")).toContain("GATE-2");
    expect(etaItems.join(" ")).toContain("GATE-3");
    expect(etaItems.join(" ")).toContain("GATE-4");
  });
});
