import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ACTOR, setupAccountingFixture, su, withTenant } from "./fixtures";
import { JournalService } from "../../modules/accounting/application/journal-service";
import { StatementQueries } from "../../modules/accounting/application/statement-queries";
import { DualBookService } from "../../modules/accounting/application/dual-book.service";
import { materializeCanonicalBooks } from "../../modules/accounting/infrastructure/books-canonical";
import * as booksStore from "../../modules/accounting/infrastructure/books.store";
import * as accountingStore from "../../modules/accounting/infrastructure/accounting.store";
import { generateUuidV7 } from "@erp/domain-core";

/**
 * PHASE-053 (W-58 — item 17/R-02/D-14, the ruling (د)) — THE DUAL-BOOK
 * DB SPEC (the arms over real PostgreSQL 16 through the REAL services):
 *
 * - THE REGISTER: the two books exist for the seeded tenant (the 0141
 *   migration's platform seed through the migration-plane gate) and the
 *   provisioning hook materializes them idempotently for NEW tenants;
 * - THE ZAKAT RECONCILING ENTRY: a manual journal posted WITH the book
 *   tag lands ZAKAT-tagged (source journal_entry — the tenant's own
 *   authored adjustment, never auto-created);
 * - THE DUAL REPORTING (the same-substrate law): the IFRS statements
 *   (the default — absent book) EXCLUDE the ZAKAT delta; the ZAKAT
 *   statements INCLUDE base + reconciling; the reconciliation report's
 *   difference lines name the ZAKAT deltas EXACTLY;
 * - THE FLOORS: the operational posting source with a book tag refuses
 *   typed (BOOK_TAG_INVALID — the engine's own floor); the 0141
 *   adjusting-only CHECK refuses the direct operational row (23514).
 */

const TENANT = "53535358-5358-4558-8558-535353545358";
const TENANT_NEW = "53535358-5358-4558-8558-535353545359";

let suClient: Client;
let journals: JournalService;
let statements: StatementQueries;
let dualBook: DualBookService;
let cashId = "";
let rentId = "";
let chargeId = "";

beforeAll(async () => {
  await setupAccountingFixture();
  suClient = await su();
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W58 (dual-book)', 'المستأجر المزدوج', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'Tenant W58 new', 'مستأجر جديد', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT, TENANT_NEW],
  );
  await withTenant(TENANT, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    // THE PROVISIONING HOOK (the honest fixture: the spec's tenant is a
    // PROVISIONED tenant — the books materialize at the onboarding site;
    // the 0141 seed's sweep covered only the migration-time tenants).
    await materializeCanonicalBooks();
  });

  const audit = new AuditService(new DrizzleAuditStore());
  const { posting } = await import("./fixtures");
  journals = new JournalService(audit, posting);
  statements = new StatementQueries();
  dualBook = new DualBookService(audit);

  // The IFRS operational base: a rent expense (untagged — the default
  // substrate) + the ZAKAT reconciling adjustment (the zakat-only
  // charge on a mapped account).
  await withTenant(TENANT, async () => {
    const rent = await accountingStore.findAccountByCode("5210");
    const charge = await accountingStore.findAccountByCode("5900");
    const cash = await accountingStore.findAccountByCode("1111");
    if (rent === undefined || charge === undefined || cash === undefined) {
      throw new Error("W58 fixture accounts missing");
    }
    rentId = rent.id;
    chargeId = charge.id;
    cashId = cash.id;
  });

  // THE IFRS BASE ENTRY (untagged — through the manual class).
  await withTenant(TENANT, async () => {
    const draft = await journals.create(ACTOR, {
      entryDate: "2026-09-05",
      description: "W58 IFRS base rent",
      lines: [
        { accountId: rentId, direction: "DEBIT", amount: "1000.0000" },
        { accountId: cashId, direction: "CREDIT", amount: "1000.0000" },
      ],
    });
    await journals.submit(ACTOR, draft.id);
    // The default approval policy (mode none) lands APPROVED at submit.
    await journals.post(ACTOR, draft.id, {});
  });
});

// The fixtures module's audit import (the posting fixture's audit store).
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";

describe("PHASE-053 W-58 — THE REGISTER (the two books, the seed + the hook)", () => {
  it("the provisioning hook materializes the two rows (idempotent ×2) for the fixture tenant and for NEW tenants", async () => {
    const books = await withTenant(TENANT, () => booksStore.listBooks());
    expect(books).toHaveLength(2);
    expect(books[0]!.code).toBe("IFRS");
    expect(books[0]!.isDefault).toBe(true);
    expect(books[1]!.code).toBe("ZAKAT");
    expect(books[1]!.isDefault).toBe(false);

    // THE PROVISIONING HOOK (the future tenants' rows — idempotent ×2).
    await withTenant(TENANT_NEW, async () => {
      await materializeCanonicalBooks();
      await materializeCanonicalBooks();
      const newBooks = await booksStore.listBooks();
      expect(newBooks).toHaveLength(2);
      expect(newBooks[0]!.code).toBe("IFRS");
      expect(newBooks[0]!.isDefault).toBe(true);
    });
  });
});

describe("PHASE-053 W-58 — THE ZAKAT RECONCILING ENTRY (the tenant's own authored adjustment)", () => {
  it("the manual journal posted WITH the book tag lands ZAKAT-tagged", async () => {
    const posted = await withTenant(TENANT, async () => {
      const draft = await journals.create(ACTOR, {
        entryDate: "2026-09-20",
        description: "W58 Zakat adjustment",
        lines: [
          { accountId: chargeId, direction: "DEBIT", amount: "300.0000" },
          { accountId: cashId, direction: "CREDIT", amount: "300.0000" },
        ],
      });
      await journals.submit(ACTOR, draft.id);
      // The default approval policy (mode none) lands APPROVED at submit.
      return journals.post(ACTOR, draft.id, { book: "ZAKAT" });
    });
    const entry = (
      await suClient.query(
        `SELECT book, source_type AS "sourceType" FROM journal_entries WHERE id = $1`,
        [posted.result.journalEntryId],
      )
    ).rows[0]!;
    expect(entry.book).toBe("ZAKAT");
    expect(entry.sourceType).toBe("journal_entry");
  });

  it("the engine refuses an operational source with a book tag typed (BOOK_TAG_INVALID)", async () => {
    const { posting } = await import("./fixtures");
    await expect(
      withTenant(TENANT, () =>
        posting.post(
          {
            source: { docType: "sales_invoice", docId: generateUuidV7(), operation: "post" },
            entryDate: "2026-09-21",
            currency: "SAR",
            lines: [
              { accountId: rentId, direction: "DEBIT", amount: "10.0000" },
              { accountId: cashId, direction: "CREDIT", amount: "10.0000" },
            ],
            book: "ZAKAT",
          },
          { postedBy: ACTOR },
        ),
      ),
    ).rejects.toMatchObject({ code: "BOOK_TAG_INVALID" });
  });

  it("the 0141 adjusting-only CHECK refuses the direct operational row (23514)", async () => {
    await expect(
      suClient.query(
        `INSERT INTO journal_entries (id, tenant_id, entry_no, entry_date, fiscal_period_id,
             currency_code, exchange_rate, status, source_type, source_id, operation, book)
         VALUES (gen_random_uuid(), $1, 'JE-W58-CHECK', '2026-09-22',
                 (SELECT id FROM fiscal_periods WHERE tenant_id = $1 AND name = 'FY2026-09' LIMIT 1),
                 'SAR', '1', 'POSTED', 'sales_invoice', gen_random_uuid(), 'post', 'ZAKAT')`,
        [TENANT],
      ),
    ).rejects.toThrow();
  });
});

describe("PHASE-053 W-58 — THE DUAL REPORTING (the same substrate, the difference lines exact)", () => {
  it("the IFRS statements (default) exclude the ZAKAT delta; the ZAKAT statements include base + reconciling; the report names the deltas", async () => {
    const window = { fromDate: "2026-09-01", toDate: "2026-09-30", asOf: null };

    // THE TRIAL BALANCE: the default (IFRS) — the zakat-only charge
    // account (5900) carries NO row (its only posting is the ZAKAT
    // adjustment); the rent account carries 1,000.
    const ifrs = await withTenant(TENANT, () => statements.trialBalance({ ...window, book: undefined }));
    const ifrsCharge = ifrs.rows.find((row) => row.code === "5900");
    expect(ifrsCharge).toBeUndefined();
    const ifrsRent = ifrs.rows.find((row) => row.code === "5210")!;
    expect(ifrsRent.periodDebit).toBe("1000.0000");

    // THE ZAKAT STATEMENTS: the base + the reconciling entry — the
    // charge account appears with its 300 delta, the rent unchanged.
    const zakat = await withTenant(TENANT, () =>
      statements.trialBalance({ ...window, book: { kind: "ZAKAT" } }),
    );
    const zakatCharge = zakat.rows.find((row) => row.code === "5900")!;
    expect(zakatCharge.periodDebit).toBe("300.0000");
    const zakatRent = zakat.rows.find((row) => row.code === "5210")!;
    expect(zakatRent.periodDebit).toBe("1000.0000");

    // THE BOOK-RECONCILIATION REPORT: the difference lines name the
    // ZAKAT deltas EXACTLY (the charge 300 DR + the cash 300 CR, the
    // per-account aggregate).
    const report = await withTenant(TENANT, () =>
      dualBook.reconciliationReport({ fromDate: "2026-09-01", toDate: "2026-09-30", asOf: null }),
    );
    expect(report.differences.length).toBeGreaterThanOrEqual(2);
    const chargeRows = report.differences.filter((row) => row.accountCode === "5900");
    expect(chargeRows.length).toBe(1);
    expect(chargeRows[0]!.direction).toBe("DEBIT");
    expect(chargeRows[0]!.baseAmount).toBe("300.0000");
    const chargeDelta = report.accountDeltas.find((row) => row.accountCode === "5900")!;
    expect(chargeDelta.delta).toBe("300.0000");
    const cashDelta = report.accountDeltas.find((row) => row.accountCode === "1111")!;
    expect(cashDelta.delta).toBe("-300.0000");
  });
});
