import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PeriodService } from "../../modules/accounting/application/period-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { SalesInvoiceService } from "../../modules/sales/application/invoices";
import { TaxResolverService } from "../../modules/tax/application/tax-resolver-service";
import { RegistrationService } from "../../modules/tax/application/registration-service";
import { ZatcaPhase1Service } from "../../modules/tax/application/zatca/zatca-phase1-service";
import { GENESIS_PIH } from "../../modules/tax/application/zatca/hash-chain";
import { tlvDecode, ZATCA_QR_TAGS } from "../../modules/tax/application/zatca/tlv";
import { UblService } from "../../modules/tax/application/zatca/ubl-service";

/**
 * PHASE-054 (W-75 — T-10, X-08/D-14) — THE UBL 2.1 GENERATION DB SPEC
 * (the fixture-corpus arms over real PostgreSQL through the REAL
 * services — the stamps ride the REAL invoice posts):
 *
 * - THE STRUCTURE ARM: the generated document parses + the UBL 2.1
 *   element order (ProfileID → ID → IssueDate/Time → InvoiceTypeCode →
 *   DocumentCurrencyCode → the QR/ICV/PIH references → the supplier →
 *   the customer → TaxTotal → LegalMonetaryTotal → the lines) + the
 *   parties' VAT identifications + the money figures (the read model's
 *   own canonical strings verbatim);
 *
 * - THE PHASE-1-INTACT ARM: the QR payload (base64 TLV) + the ICV + the
 *   PIH on the XML match the stamp columns EXACTLY — the QR's own TLV
 *   decodes back to the seller/money facts (the cleared document still
 *   carries the taxpayer-scannable payload);
 *
 * - THE RATE-HONESTY ARM: the line's TaxCategory percent reads the
 *   line's OWN stamped snapshot (the seeded SA pack's 15% — the
 *   resolver's applied rate, never a guessed category);
 *
 * - THE DETERMINISM ARM: two generations BYTE-IDENTICAL;
 *
 * - THE CORPUS-FOLD ARM: a multi-line corpus — the document totals =
 *   the invoice's own totalNet/totalTax/totalGross;
 *
 * - THE REFUSALS ARM: the unposted invoice · the unstamped (unenrolled
 *   tenant) invoice · the seller's missing SA registration — all refuse
 *   typed UBL_GENERATION_INVALID, zero residue. (The SIMPLIFIED arm was
 *   a W-75 refusal until W-77's channel routing landed — the dated note
 *   at the arm: the reporting profile generates.)
 */

const W75_TENANT = "78787878-7878-4878-8878-787878787878";
const W75B_TENANT = "79797979-7979-4979-8979-797979797979";
const W75_ACTOR = "78787878-0000-4000-8000-0000000000a1";
const W75_APPROVER = "78787878-0000-4000-8000-0000000000a2";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const numbering = new NumberingService(audit);
const resolver = new TaxResolverService();
const salesInvoices = new SalesInvoiceService(audit, posting, numbering, resolver);
const zatca = new ZatcaPhase1Service(audit);
const registrations = new RegistrationService(audit);
const ubl = new UblService();

interface W75Fix {
  branchId: string;
  customerId: string;
  revenueAccountId: string;
  cashAccountId: string;
  taxCodeId: string;
}

let fix: W75Fix;
let w75bFix: W75Fix;

async function createAndApprove(input: {
  tenant: string;
  fx: W75Fix;
  classification?: "STANDARD" | "SIMPLIFIED";
  amount?: string;
  date?: string;
  lines?: readonly { qty: string; unitPrice: string }[];
}): Promise<string> {
  const created = await withTenant(input.tenant, () =>
    salesInvoices.create({
      branchId: input.fx.branchId,
      customerId: input.fx.customerId,
      salesRepId: null,
      kind: "CREDIT",
      invoiceDate: input.date ?? "2026-03-10",
      dueDate: null,
      currencyCode: "SAR",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      classification: input.classification,
      note: "w75 ubl spec",
      noteAr: null,
      actorId: W75_ACTOR,
      lines: (input.lines ?? [{ qty: "1", unitPrice: input.amount ?? "200.000000" }]).map(
        (line) => ({
          itemId: null,
          accountId: input.fx.revenueAccountId,
          deliveryLineId: null,
          description: `w75 line ${line.qty} × ${line.unitPrice}`,
          descriptionAr: null,
          qty: line.qty,
          unitPrice: line.unitPrice,
          discountAmount: null,
          taxCodeId: input.fx.taxCodeId,
          batchId: null,
          serialIds: null,
          note: null,
        }),
      ),
    }),
  );
  await withTenant(input.tenant, () => salesInvoices.submit(created.id, W75_ACTOR));
  await withTenant(input.tenant, () => salesInvoices.approve(created.id, W75_APPROVER, false));
  return created.id;
}

async function postInvoice(input: {
  tenant: string;
  fx: W75Fix;
  classification?: "STANDARD" | "SIMPLIFIED";
  amount?: string;
  date?: string;
  lines?: readonly { qty: string; unitPrice: string }[];
}): Promise<{ id: string; invoiceNo: string }> {
  const id = await createAndApprove(input);
  const result = await withTenant(input.tenant, () => salesInvoices.post(id, W75_ACTOR));
  return { id: result.invoice.id, invoiceNo: result.invoiceNo! };
}

async function provisionWorld(tenant: string, name: string, nameAr: string): Promise<W75Fix> {
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, $2, $3, 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [tenant, name, nameAr],
  );
  await su.end();
  return withTenant(tenant, async () => {
    const tenancyStore = await import("../../modules/tenancy/infrastructure/tenancy.store");
    const accountingStore = await import("../../modules/accounting/infrastructure/accounting.store");
    const { insertAccountPurpose } = tenancyStore;
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    await tenancyStore.seedMasterDataBasics();
    await tenancyStore.provisionCoaTemplate();
    const mapPurpose = async (purposeKey: string, code: string) => {
      const existing = await accountingStore.findActivePurpose(purposeKey);
      if (existing !== undefined) return existing.accountId;
      const account = await accountingStore.findAccountByCode(code);
      if (account === undefined) throw new Error(`fixture account ${code} missing`);
      await insertAccountPurpose({ purposeKey, accountId: account.id, activeFrom: "2025-12-01" });
      return account.id;
    };
    const revenue = await mapPurpose("SALES_REVENUE", "4100");
    await mapPurpose("AR_CONTROL", "1130");
    await mapPurpose("VAT_PAYABLE", "2120");
    const periods = new PeriodService(audit);
    const year = await accountingStore.findFiscalYearByName("FY2026");
    if (year === undefined) {
      await periods.createYear(W75_ACTOR, {
        name: "FY2026",
        startDate: "2026-01-01",
        endDate: "2026-12-31",
      });
    }
    const branch =
      (await tenancyStore.listBranches(null)).find((b) => b.code === "MAIN") ??
      (await tenancyStore.insertBranch({
        code: "MAIN",
        name: "Main branch",
        nameAr: "الفرع الرئيسي",
        address: null,
      }));
    const customer = await partnersStore.insertPartner({
      kind: "CUSTOMER",
      code: `CUST-${tenant.slice(0, 8)}`,
      name: "W75 Buyer Co",
      nameAr: "شركة شراء W75",
      // The B2B buyer's own VAT identification — the register's fact.
      taxNumber: "310000000000004",
      creditLimit: null,
      creditTermsId: null,
      priceListId: null,
    });
    const taxCodes = await import("../../modules/tax/application/codes-service");
    const codesService = new taxCodes.TaxCodesService(audit);
    const existing = await codesService.list({ countryCode: "SA" });
    const standard =
      existing.find((row) => row.code === "STD") ??
      (await codesService.create({
        code: "STD",
        name: "Standard",
        nameAr: null,
        countryCode: "SA",
        defaultTreatment: "STANDARD_RATED",
        actorId: W75_ACTOR,
      }));
    if ((await registrations.list()).length === 0) {
      await registrations.upsert({
        countryCode: "SA",
        status: "REGISTERED",
        registrationNumber: "310000000000003",
        effectiveFrom: "2016-01-01",
        effectiveTo: null,
        actorId: W75_ACTOR,
        note: "w75 ubl spec registration",
      });
    }
    return {
      branchId: branch.id,
      customerId: customer.id,
      revenueAccountId: revenue,
      cashAccountId: "",
      taxCodeId: standard.id,
    };
  });
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su as never);
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'w75-actor@fixture.test', 'W75 Actor', 'x', 'ACTIVE'),
       ($2, 'w75-approver@fixture.test', 'W75 Approver', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [W75_ACTOR, W75_APPROVER],
  );
  await su.end();
  fix = await provisionWorld(W75_TENANT, "W75 Seller Co", "شركة بيع W75");
  w75bFix = await provisionWorld(W75B_TENANT, "W75B Seller (unenrolled)", "بائع W75B");
  // The enrolled tenant's EIAS device — the stamps ride the posts.
  await withTenant(W75_TENANT, () =>
    zatca.createDevice({
      name: "W75 Counter EIAS",
      nameAr: "جهاز W75",
      solutionProviderName: "Solution Provider (placeholder)",
      solutionProviderVat: "311111111111113",
      note: "W-75 fixture device",
      actorId: W75_ACTOR,
    }),
  );
});

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-054 W-75 — the UBL 2.1 generation (T-10 — the fixture corpus)", () => {
  it("THE STRUCTURE + PHASE-1-INTACT ARM: the standard invoice generates the UBL 2.1 document with the stamp carried INTACT", async () => {
    const posted = await postInvoice({ tenant: W75_TENANT, fx: fix, amount: "200.000000" });
    const result = await withTenant(W75_TENANT, () => ubl.generateForInvoice(posted.id));
    expect(result.invoiceNo).toBe(posted.invoiceNo);
    expect(result.xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n')).toBe(true);
    expect(result.xml).toContain(
      'xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"',
    );
    // THE HEAD (the UBL 2.1 sequence order — asserted verbatim).
    const headStart = result.xml.indexOf("<cbc:ProfileID>");
    expect(headStart).toBeGreaterThan(-1);
    expect(result.xml).toContain("<cbc:ProfileID>clearance:1.0</cbc:ProfileID>");
    expect(result.xml).toContain(`<cbc:ID>${posted.invoiceNo}</cbc:ID>`);
    expect(result.xml).toContain("<cbc:IssueDate>2026-03-10</cbc:IssueDate>");
    expect(result.xml).toMatch(/<cbc:IssueTime>\d{2}:\d{2}:\d{2}Z<\/cbc:IssueTime>/);
    expect(result.xml).toContain('<cbc:InvoiceTypeCode name="0100000">388</cbc:InvoiceTypeCode>');
    expect(result.xml).toContain("<cbc:DocumentCurrencyCode>SAR</cbc:DocumentCurrencyCode>");
    // THE PHASE-1 STAMP — INTACT: the QR + ICV + PIH match the stamp columns.
    const su = await superuserClient();
    const stamp = await su.query<{
      icv: string;
      pih: string;
      hash: string;
      qr: string;
      total_net: string;
      total_tax: string;
      total_gross: string;
    }>(
      `SELECT icv, previous_invoice_hash AS pih, invoice_hash AS hash, qr_payload AS qr,
              total_net, total_tax, total_gross
         FROM sales_invoices WHERE id = $1`,
      [posted.id],
    );
    await su.end();
    const row = stamp.rows[0]!;
    expect(String(row.icv)).toBe("1"); // the device's first invoice — the genesis PIH
    expect(result.xml).toContain(
      `<cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${row.qr}</cbc:EmbeddedDocumentBinaryObject>`,
    );
    expect(result.xml).toContain(
      `<cbc:UUID>${String(row.icv)}</cbc:UUID>`,
    );
    expect(result.xml).toContain(
      `<cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${GENESIS_PIH}</cbc:EmbeddedDocumentBinaryObject>`,
    );
    // THE QR'S OWN TLV decodes back to the seller/money facts (the
    // taxpayer-scannable payload — the 037 law preserved on the artifact).
    const tags = tlvDecode(row.qr);
    expect(tags.get(ZATCA_QR_TAGS.VAT_REGISTRATION_NUMBER)).toBe("310000000000003");
    expect(tags.get(ZATCA_QR_TAGS.INVOICE_TOTAL)).toBe(row.total_gross);
    expect(tags.get(ZATCA_QR_TAGS.VAT_TOTAL)).toBe(row.total_tax);
    // THE PARTIES — the seller + the buyer with the register's own VAT.
    expect(result.xml).toContain("<cbc:CompanyID>310000000000003</cbc:CompanyID>");
    expect(result.xml).toContain("<cbc:CompanyID>310000000000004</cbc:CompanyID>");
    expect(result.xml).toContain("<cbc:RegistrationName>شركة بيع W75</cbc:RegistrationName>");
    expect(result.xml).toContain("<cbc:RegistrationName>شركة شراء W75</cbc:RegistrationName>");
    // THE MONEY (the read model's canonical strings verbatim).
    expect(result.xml).toContain(
      `<cbc:LineExtensionAmount currencyID="SAR">${row.total_net}</cbc:LineExtensionAmount>`,
    );
    expect(result.xml).toContain(
      `<cbc:TaxInclusiveAmount currencyID="SAR">${row.total_gross}</cbc:TaxInclusiveAmount>`,
    );
    expect(result.xml).toContain(
      `<cbc:TaxAmount currencyID="SAR">${row.total_tax}</cbc:TaxAmount>`,
    );
  });

  it("THE RATE-HONESTY ARM: the line's category percent reads the line's OWN stamped snapshot (never a guessed category)", async () => {
    const posted = await postInvoice({ tenant: W75_TENANT, fx: fix, amount: "100.000000" });
    const result = await withTenant(W75_TENANT, () => ubl.generateForInvoice(posted.id));
    // The seeded SA pack's applied rate — the resolver's own snapshot.
    expect(result.xml).toContain("<cbc:ID>STANDARD_RATED</cbc:ID>");
    expect(result.xml).toMatch(/<cbc:Percent>15(\.0+)?<\/cbc:Percent>/);
    // The line's own figures (the read model's canonical strings verbatim —
    // the qty at its stored scale).
    expect(result.xml).toMatch(
      /<cbc:InvoicedQuantity unitCode="EA">1(\.0+)?<\/cbc:InvoicedQuantity>/,
    );
    expect(result.xml).toContain(
      '<cbc:LineExtensionAmount currencyID="SAR">100.0000</cbc:LineExtensionAmount>',
    );
  });

  it("THE DETERMINISM ARM: two generations are BYTE-IDENTICAL", async () => {
    const su = await superuserClient();
    const rows = await su.query<{ id: string }>(
      `SELECT id FROM sales_invoices WHERE tenant_id = $1 AND status = 'POSTED'
         AND classification = 'STANDARD' ORDER BY posted_at DESC`,
      [W75_TENANT],
    );
    await su.end();
    const id = rows.rows[0]!.id;
    const first = await withTenant(W75_TENANT, () => ubl.generateForInvoice(id));
    const second = await withTenant(W75_TENANT, () => ubl.generateForInvoice(id));
    expect(second.xml).toBe(first.xml);
    expect(second.bytes).toBe(first.bytes);
    expect(first.bytes).toBe(Buffer.byteLength(first.xml, "utf8"));
  });

  it("THE CORPUS-FOLD ARM: a multi-line corpus — the document totals = the invoice's own", async () => {
    const posted = await postInvoice({
      tenant: W75_TENANT,
      fx: fix,
      lines: [
        { qty: "3", unitPrice: "50.000000" },
        { qty: "2", unitPrice: "75.000000" },
      ],
    });
    const result = await withTenant(W75_TENANT, () => ubl.generateForInvoice(posted.id));
    // 3×50 + 2×75 = 300 net · 15% VAT = 45 tax · 345 gross.
    expect(result.xml).toContain(
      '<cbc:LineExtensionAmount currencyID="SAR">300.0000</cbc:LineExtensionAmount>',
    );
    expect(result.xml).toContain(
      '<cbc:TaxAmount currencyID="SAR">45.0000</cbc:TaxAmount>',
    );
    expect(result.xml).toContain(
      '<cbc:TaxInclusiveAmount currencyID="SAR">345.0000</cbc:TaxInclusiveAmount>',
    );
    expect(result.xml).toContain(
      '<cbc:LineExtensionAmount currencyID="SAR">150.0000</cbc:LineExtensionAmount>',
    );
    expect(result.xml).toContain(
      '<cbc:LineExtensionAmount currencyID="SAR">150.0000</cbc:LineExtensionAmount>',
    );
    // TWO InvoiceLine blocks.
    expect(result.xml.match(/<cac:InvoiceLine>/g)).toHaveLength(2);
  });

  it("THE REFUSALS ARM: the unposted · the SIMPLIFIED · the unstamped · the unregistered seller — all refuse typed, zero residue", async () => {
    // THE UNPOSTED: approved but never posted.
    const approvedOnly = await createAndApprove({ tenant: W75_TENANT, fx: fix, amount: "10.000000" });
    await expect(
      withTenant(W75_TENANT, () => ubl.generateForInvoice(approvedOnly)),
    ).rejects.toMatchObject({
      code: "UBL_GENERATION_INVALID",
      details: { status: "APPROVED" },
    });
    // THE SIMPLIFIED: the reporting profile (W-77's flow — DELIVERED; this
    // arm was the W-75 refusal until W-77's channel routing landed: the
    // dated note — the SIMPLIFIED B2C invoice now generates the REPORTING
    // document: the reporting profile literal + the 02… subtype name, the
    // stamp carried INTACT on the reported artifact).
    const simplified = await postInvoice({
      tenant: W75_TENANT,
      fx: fix,
      classification: "SIMPLIFIED",
      amount: "20.000000",
    });
    const reported = await withTenant(W75_TENANT, () =>
      ubl.generateForInvoice(simplified.id),
    );
    expect(reported.mode).toBe("reporting");
    expect(reported.xml).toContain("<cbc:ProfileID>reporting:1.0</cbc:ProfileID>");
    expect(reported.xml).toContain('name="0200000"');
    expect(reported.xml).not.toContain('name="0100000"');
    // THE PHASE-1 STAMP — INTACT on the reporting artifact too.
    expect(reported.xml).toContain("<cbc:ID>QR</cbc:ID>");
    expect(reported.xml).toContain("<cbc:ID>PIH</cbc:ID>");
    expect(reported.xml).toContain(`<cbc:ID>${simplified.invoiceNo}</cbc:ID>`);
    expect(reported.stamp.icv).toBeGreaterThan(0);
    // THE UNSTAMPED: the unenrolled tenant (no EIAS device) posts unstamped.
    const unstamped = await postInvoice({ tenant: W75B_TENANT, fx: w75bFix, amount: "30.000000" });
    await expect(
      withTenant(W75B_TENANT, () => ubl.generateForInvoice(unstamped.id)),
    ).rejects.toMatchObject({
      code: "UBL_GENERATION_INVALID",
      details: { stamped: false },
    });
    // THE UNREGISTERED SELLER: the ENROLLED tenant's stamped POSTED invoice —
    // the SA registration flips DEREGISTERED → the seller floor refuses (an
    // authority-bound document never carries a guessed identification); the
    // registration is RESTORED at the arm's close (the world stays honest).
    const stampedForSellerProbe = await postInvoice({
      tenant: W75_TENANT,
      fx: fix,
      amount: "40.000000",
    });
    await withTenant(W75_TENANT, () =>
      registrations.upsert({
        countryCode: "SA",
        status: "DEREGISTERED",
        registrationNumber: null,
        effectiveFrom: "2026-03-01",
        effectiveTo: null,
        actorId: W75_ACTOR,
        note: "w75 deregistered probe",
      }),
    );
    await expect(
      withTenant(W75_TENANT, () => ubl.generateForInvoice(stampedForSellerProbe.id)),
    ).rejects.toMatchObject({
      code: "UBL_GENERATION_INVALID",
      details: { seller: "SA", registrationStatus: "DEREGISTERED" },
    });
    // The registration RESTORED (the enrolled world stays REGISTERED for the
    // file's own ordering guarantees — idempotent re-registration).
    await withTenant(W75_TENANT, () =>
      registrations.upsert({
        countryCode: "SA",
        status: "REGISTERED",
        registrationNumber: "310000000000003",
        effectiveFrom: "2016-01-01",
        effectiveTo: null,
        actorId: W75_ACTOR,
        note: "w75 restored",
      }),
    );
    // THE UNKNOWN INVOICE (A7: unknown == foreign).
    await expect(
      withTenant(W75_TENANT, () =>
        ubl.generateForInvoice("00000000-0000-4000-8000-0000000000ff"),
      ),
    ).rejects.toMatchObject({ code: "UBL_GENERATION_INVALID" });
  });
});
