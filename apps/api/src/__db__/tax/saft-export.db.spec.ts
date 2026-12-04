import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ACTOR, newDocId, posting, setupAccountingFixture, su, withTenant } from "../accounting/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PeriodService } from "../../modules/accounting/application/period-service";
import * as accounting from "../../modules/accounting/infrastructure/accounting.store";
import { FilesService } from "../../modules/files/application/files.service";
import { S3FilesStore } from "../../modules/files/infrastructure/s3-files.store";
import { TaxCodesService } from "../../modules/tax/application/codes-service";
import { SaftExportService, SAFT_SCHEMA_VERSION } from "../../modules/tax/application/saft-export-service";

/**
 * PHASE-054 (W-73 — T-09) — THE SAF-T-STYLE AUDIT FILE EXPORT (the
 * acceptance #6 arms over real PostgreSQL 16 + the real s3rver-backed
 * file face — THE SCHEMA VALIDATION RUNS IN THIS SUITE, never by eye):
 *
 * - THE STRUCTURE ARM: the generated document carries the documented
 *   schema map's fixed section order (Header → MasterFiles →
 *   TransactionLines → TaxDetails) with the map's own elements, and the
 *   master sections render the DB's OWN register counts exactly.
 *
 * - THE FIGURES ARM: every rendered figure ties to the DB's own rows —
 *   the entries over the window (BOTH books: the ZAKAT reconciling entry
 *   renders with its Book element), the lines' scale-4 amounts, the
 *   per-tax-code fold (the counts + the debit/credit sums computed
 *   inside the SQL), and the effective rate the resolver's own read
 *   returns at the window's end (the seeded SA pack's 15.0000).
 *
 * - THE ESCAPING ARM: names carrying the XML-special characters
 *   (`< > & " '`) render escaped — no raw text ever rides the document.
 *
 * - THE FILE FACE ARM: the stored object's bytes are byte-identical to
 *   the returned document (the sha256 + the byte count + the signed-URL
 *   round-trip fetch — the export-service pattern's own contract).
 *
 * - THE REFUSALS ARM: the inverted window + the shape-plausible
 *   non-date refuse typed SAFT_EXPORT_INVALID (the round-trip calendar
 *   law, the W-72 statements' precedent verbatim).
 */

/** The DEDICATED tenant (the W-68…W-72 precedent — never pollute shared goldens). */
const TENANT_W73 = "73737373-7373-4733-8733-737373737373";

/** The export window (the December entry stays OUT — the window arm's own proof). */
const WINDOW = { fromDate: "2026-01-01", toDate: "2026-11-30" };

const PARTNER_A_NAME = `W73 "A" <Related & Co'>`;

let saft: SaftExportService;
let codes: TaxCodesService;
let files: FilesService;
let salesAccountId = "";
let rentAccountId = "";
let cashAccountId = "";
let partnerAId = "";
let partnerBId = "";
let taxCodeId = "";
let xml = "";
let sha256 = "";
let bytes = 0;
let url = "";

/** The structural walker (xmllint-free — the suite's own map walker):
 * extracts one element's inner text from a document section. */
function textOf(section: string, name: string): string | undefined {
  const match = section.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return match === null ? undefined : match[1]!;
}

/** All inner texts of an element within a section. */
function textsOf(section: string, name: string): string[] {
  return [...section.matchAll(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "g"))].map(
    (match) => match[1]!,
  );
}

function entryOf(input: {
  amount: string;
  entryDate: string;
  partnerId?: string;
  taxCodeId?: string;
  creditAccountId?: string;
  book?: "ZAKAT";
}): Parameters<typeof posting.post>[0] {
  const creditAccount = input.creditAccountId ?? cashAccountId;
  const isRevenue = creditAccount === salesAccountId;
  const debitAccount = isRevenue ? cashAccountId : rentAccountId;
  return {
    source: { docType: "journal_entry", docId: newDocId(), operation: "post" },
    entryDate: input.entryDate,
    description: { en: "W73 SAF-T spec", ar: "مواصفة ملف التدقيق" },
    currency: "SAR",
    ...(input.book !== undefined ? { book: input.book } : {}),
    lines: [
      {
        accountId: debitAccount,
        direction: "DEBIT",
        amount: input.amount,
        ...(input.partnerId !== undefined && !isRevenue ? { partnerId: input.partnerId } : {}),
        ...(input.taxCodeId !== undefined && !isRevenue ? { taxCodeId: input.taxCodeId } : {}),
      },
      {
        accountId: creditAccount,
        direction: "CREDIT",
        amount: input.amount,
        ...(input.partnerId !== undefined && isRevenue ? { partnerId: input.partnerId } : {}),
        ...(input.taxCodeId !== undefined && isRevenue ? { taxCodeId: input.taxCodeId } : {}),
      },
    ],
  };
}

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W73 & <SAF-T> "export"', 'المستأجر ملف التدقيق', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W73],
  );
  await su0.end();

  const audit = new AuditService(new DrizzleAuditStore());
  codes = new TaxCodesService(audit);
  files = new FilesService(new S3FilesStore());
  saft = new SaftExportService(audit, files);

  await withTenant(TENANT_W73, async () => {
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

    // THE TAX CODE (the register's own row — the stamps reference it).
    const taxCode = await codes.create({
      code: "VAT15",
      name: "W73 VAT 15%",
      nameAr: "ضريبة W73",
      countryCode: "SA",
      defaultTreatment: "STANDARD_RATED",
      actorId: ACTOR,
    });
    taxCodeId = taxCode.id;

    // THE PARTNERS (A's name carries the five XML-special characters).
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
    partnerAId = await ensurePartner("W73-A", PARTNER_A_NAME);
    partnerBId = await ensurePartner("W73-B", "W73 Customer B");

    // THE FISCAL YEAR (the December entry stays out of the export window).
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, { name: "FY2026", startDate: "2026-01-01", endDate: "2026-12-31" });
  });

  const su1 = await su();
  // THE ITEM (the master register's own row).
  await su1.query(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, costing_method, base_price)
     VALUES (gen_random_uuid(), $1, 'W73-ITEM', 'W73 Service Item', 'صنف W73', 'SERVICE',
        (SELECT id FROM uoms WHERE tenant_id = $1 AND code = 'HR' LIMIT 1), 'WAC', 45)
     ON CONFLICT (tenant_id, sku) DO UPDATE SET name = EXCLUDED.name`,
    [TENANT_W73],
  );
  await su1.end();

  // THE GL WORLD (all through the REAL posting engine):
  // E1 (in-window): DR rent 1000 (A, VAT15) / CR cash 1000.
  // E2 (in-window): DR cash 400 / CR sales 400 (B, VAT15).
  // E3 (in-window, ZAKAT book): DR rent 250 (A, VAT15) / CR cash 250.
  // E4 (OUT of the window — December): DR rent 700 (A) / CR cash 700.
  await withTenant(TENANT_W73, async () => {
    await posting.post(
      entryOf({
        amount: "1000.0000",
        entryDate: "2026-08-15",
        partnerId: partnerAId,
        taxCodeId,
      }),
      { postedBy: ACTOR },
    );
    await posting.post(
      entryOf({
        amount: "400.0000",
        entryDate: "2026-08-16",
        partnerId: partnerBId,
        taxCodeId,
        creditAccountId: salesAccountId,
      }),
      { postedBy: ACTOR },
    );
    await posting.post(
      entryOf({
        amount: "250.0000",
        entryDate: "2026-08-17",
        partnerId: partnerAId,
        taxCodeId,
        book: "ZAKAT",
      }),
      { postedBy: ACTOR },
    );
    await posting.post(
      entryOf({
        amount: "700.0000",
        entryDate: "2026-12-20",
        partnerId: partnerAId,
        taxCodeId,
      }),
      { postedBy: ACTOR },
    );
  });

  // THE EXPORT (the wizard's own act).
  const result = await withTenant(TENANT_W73, () =>
    saft.exportAuditFile(ACTOR, WINDOW),
  );
  xml = result.xml;
  sha256 = result.sha256;
  bytes = result.bytes;
  url = result.url;
});

afterAll(async () => {
  const { closeDb } = await import("../../infra/db/client");
  await closeDb();
});

describe("PHASE-054 W-73 — the SAF-T-style audit file export (the acceptance #6 arms — the schema validation IN this suite)", () => {
  it("THE STRUCTURE ARM: the documented map's fixed section order + the master sections render the DB's OWN register counts", async () => {
    // The declaration + the fixed section order (the map §1 — asserted verbatim).
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<AuditFile>')).toBe(true);
    expect(xml.trim().endsWith("</AuditFile>")).toBe(true);
    const headerAt = xml.indexOf("<Header>");
    const masterAt = xml.indexOf("<MasterFiles>");
    const txAt = xml.indexOf("<TransactionLines>");
    const taxAt = xml.indexOf("<TaxDetails>");
    expect(headerAt).toBeGreaterThanOrEqual(0);
    expect(masterAt).toBeGreaterThan(headerAt);
    expect(txAt).toBeGreaterThan(masterAt);
    expect(taxAt).toBeGreaterThan(txAt);
    const header = xml.slice(headerAt, masterAt);
    // The header block (the map §2 — the element order asserted verbatim).
    expect(header).toContain(`<SchemaVersion>${SAFT_SCHEMA_VERSION}</SchemaVersion>`);
    expect(header).toContain(`<BaseCurrency>SAR</BaseCurrency>`);
    expect(header).toContain(`<CountryCode>SA</CountryCode>`);
    expect(header).toContain(`<WindowFrom>${WINDOW.fromDate}</WindowFrom>`);
    expect(header).toContain(`<WindowTo>${WINDOW.toDate}</WindowTo>`);
    expect(textOf(header, "GeneratedAt")).toMatch(/^\d{4}-\d{2}-\d{2}T/); // the DB's own clock
    // The master sections render the DB's OWN counts (never a hardcoded figure).
    const su0 = await su();
    const counts = await su0.query<{ accounts: number; partners: number; items: number; codes: number }>(
      `SELECT
         (SELECT count(*) FROM accounts WHERE tenant_id = $1)::int AS accounts,
         (SELECT count(*) FROM partners WHERE tenant_id = $1 AND deleted_at IS NULL)::int AS partners,
         (SELECT count(*) FROM items WHERE tenant_id = $1)::int AS items,
         (SELECT count(*) FROM tax_codes WHERE tenant_id = $1)::int AS codes`,
      [TENANT_W73],
    );
    await su0.end();
    const master = xml.slice(masterAt, txAt);
    expect(textsOf(master, "Account")).toHaveLength(counts.rows[0]!.accounts);
    expect(textsOf(master, "Partner")).toHaveLength(counts.rows[0]!.partners);
    expect(textsOf(master, "Item")).toHaveLength(counts.rows[0]!.items);
    expect(textsOf(master, "TaxCode")).toHaveLength(counts.rows[0]!.codes);
    // The known register facts render (the template's accounts + the
    // controlled world's own rows).
    expect(master).toContain("<Code>4100</Code>");
    expect(master).toContain("<Code>VAT15</Code>");
    expect(master).toContain("<DefaultTreatment>STANDARD_RATED</DefaultTreatment>");
    expect(master).toContain("<Sku>W73-ITEM</Sku>");
  });

  it("THE FIGURES ARM: the window's entries (BOTH books) + the lines' scale-4 figures + the tax fold + the resolver's own effective rate", async () => {
    const tx = xml.slice(xml.indexOf("<TransactionLines>"), xml.indexOf("<TaxDetails>"));
    const entries = textsOf(tx, "JournalEntry");
    // THREE in-window entries (E4's December date stays OUT — the window arm).
    expect(entries).toHaveLength(3);
    // The ZAKAT reconciling entry renders with its Book element (the
    // ruling (د)'s NULL tag rendered as IFRS on the base entries).
    const books = entries.map((entry) => textOf(entry, "Book"));
    expect(books.sort()).toEqual(["IFRS", "IFRS", "ZAKAT"]);
    // The lines: six in total (both sides per entry), the partner +
    // tax-code stamps on the partner-facing lines (one side — the
    // counterparty's own facing line, the W-72 convention).
    const lines = entries.flatMap((entry) => textsOf(entry, "Line"));
    expect(lines).toHaveLength(6);
    const amounts = lines.map((line) => textOf(line, "Amount")).sort();
    expect(amounts).toEqual(["1000.0000", "1000.0000", "250.0000", "250.0000", "400.0000", "400.0000"]);
    expect(lines.filter((line) => textOf(line, "TaxCode") === "VAT15")).toHaveLength(3);
    expect(lines.filter((line) => textOf(line, "PartnerCode") === "W73-A")).toHaveLength(2);
    expect(lines.filter((line) => textOf(line, "PartnerCode") === "W73-B")).toHaveLength(1);
    // THE TAX FOLD (per code: the window's STAMPED lines — the facing
    // lines: the two rent debits + the sales credit).
    const details = xml.slice(xml.indexOf("<TaxDetails>"));
    const taxEntry = textOf(details, "TaxEntry")!;
    expect(textOf(taxEntry, "Code")).toBe("VAT15");
    expect(textOf(taxEntry, "Treatment")).toBe("STANDARD_RATED");
    expect(textOf(taxEntry, "LineCount")).toBe("3");
    expect(textOf(taxEntry, "DebitTotal")).toBe("1250.0000");
    expect(textOf(taxEntry, "CreditTotal")).toBe("400.0000");
    // THE EFFECTIVE RATE (the resolver's own read at the window's end —
    // the seeded SA pack's STANDARD_RATED row: 15.0000).
    expect(textOf(taxEntry, "EffectiveRate")).toBe("15.0000");
    // E4's December entry is NOWHERE in the document (the window's own law).
    expect(xml).not.toContain("700.0000");
  });

  it("THE ESCAPING ARM: the XML-special characters render escaped — no raw text ever rides the document", async () => {
    // The tenant name `Tenant W73 & <SAF-T> "export"` renders escaped.
    expect(xml).toContain("Tenant W73 &amp; &lt;SAF-T&gt; &quot;export&quot;");
    // The partner name `W73 "A" <Related & Co'>` renders escaped (all five).
    expect(xml).toContain("W73 &quot;A&quot; &lt;Related &amp; Co&apos;&gt;");
    // The text nodes (the tags stripped) carry NO raw specials — every
    // < > " in the text is escaped — and after ONE unescape no escape
    // sequence remains (no double-escaping anywhere).
    const textNodes = xml.replace(/<[^>]+>/g, "");
    expect(textNodes).not.toMatch(/[<>"]/);
    const unescaped = textNodes
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'");
    expect(unescaped).not.toMatch(/&[a-z]+;/);
  });

  it("THE FILE FACE ARM: the stored bytes are byte-identical + the sha256 + the signed-URL round-trip", async () => {
    // The sha256 + the byte count (the export-service pattern's own contract).
    const { createHash } = await import("node:crypto");
    expect(createHash("sha256").update(Buffer.from(xml, "utf8")).digest("hex")).toBe(sha256);
    expect(bytes).toBe(Buffer.byteLength(xml, "utf8"));
    // The signed URL reads the same bytes back (the s3rver-backed face).
    const fetched = await fetch(url);
    expect(fetched.status).toBe(200);
    expect(await fetched.text()).toBe(xml);
  });

  it("THE REFUSALS ARM: the inverted window + the shape-plausible non-date refuse typed (the round-trip calendar law)", async () => {
    await expect(
      withTenant(TENANT_W73, () =>
        saft.exportAuditFile(ACTOR, { fromDate: "2026-11-30", toDate: "2026-01-01" }),
      ),
    ).rejects.toMatchObject({ code: "SAFT_EXPORT_INVALID" });
    await expect(
      withTenant(TENANT_W73, () =>
        saft.exportAuditFile(ACTOR, { fromDate: "2026-02-30", toDate: "2026-11-30" }),
      ),
    ).rejects.toMatchObject({ code: "SAFT_EXPORT_INVALID" });
  });
});
