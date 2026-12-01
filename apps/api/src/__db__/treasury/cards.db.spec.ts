import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ACTOR, setupAccountingFixture, su, withTenant } from "../accounting/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { TaxResolverService } from "../../modules/tax/application/tax-resolver-service";
import { AccountService } from "../../modules/treasury/application/account-service";
import { PettyCashGuard } from "../../modules/treasury/application/petty-cash-service";
import { ExpenseService } from "../../modules/treasury/application/expense-service";
import { StatementImportService } from "../../modules/treasury/application/statement-import-service";
import { CardsService } from "../../modules/treasury/application/cards-service";
import {
  CorporateCardInputInvalidError,
  CorporateCardStateError,
} from "../../modules/treasury/domain/treasury-errors";
import * as treasuryStore from "../../modules/treasury/infrastructure/treasury.store";

/**
 * PHASE-053 (W-61 — T-11 + items 13–15, D-13) — THE CORPORATE CARDS DB
 * SPEC (the acceptance #8 spend arms' card half over real PostgreSQL 16
 * through the REAL services — the claims engine + the statement-import
 * machinery included):
 *
 * - THE REGISTER (L1-09): the masked-number PCI floor, the linked
 *   CARD-type account (the 0145 widening's own class — a non-CARD account
 *   refuses typed), the suspend/cancel ladder;
 * - THE STATEMENT IMPORT ON THE CARD ACCOUNT: the bank_statements
 *   machinery rides unchanged (the CARD class joins the BANK class at
 *   the import floor);
 * - THE SPLIT ACT: the business/personal pair MUST sum to the line's own
 *   magnitude (the typed refusal otherwise); the business share becomes
 *   a REAL expense claim through the claims engine; ONE split per line;
 * - THE CARD-CHARGE RECONCILIATION SURFACE (the spend side): every line
 *   with its split state + the unsplit outstanding;
 * - THE SETTLEMENT-STATEMENTS RECONCILIATION (T-09/T-10 extended): the
 *   CARD-tender allocments by reference matched against the statement
 *   lines — the per-reference variance (never absorbed);
 * - THE SPLIT-PAYMENT ALLOCMENTS (T-13): the recording + the
 *   by-reference read (the settlement statements' own join key).
 */

const TENANT_W61K = "53535373-5373-4573-8573-535353545373";

let suClient: Client;
let cards: CardsService;
let expenses: ExpenseService;
let statements: StatementImportService;
let treasuryAccounts: AccountService;
let cardAccountId = "";
let bankAccountId = "";
let employeeId = "";

function csvBase64(csv: string): string {
  return Buffer.from(csv, "utf8").toString("base64");
}

beforeAll(async () => {
  await setupAccountingFixture();
  suClient = await su();
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W61k (cards)', 'المستأجر البطاقات', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W61K],
  );

  const audit = new AuditService(new DrizzleAuditStore());
  const posting = new PostingService(audit, new PartnerSubledgerService());
  const numbering = new NumberingService(audit);
  treasuryAccounts = new AccountService(audit);
  expenses = new ExpenseService(
    audit,
    posting,
    numbering,
    new PettyCashGuard(audit),
    new TaxResolverService(),
  );
  statements = new StatementImportService(audit);
  cards = new CardsService(audit, expenses);

  await withTenant(TENANT_W61K, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { findAccountByCode } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const bank = await findAccountByCode("1121");
    const expenseHost = await findAccountByCode("5210");
    if (bank === undefined || expenseHost === undefined) {
      throw new Error("W61k fixture accounts missing");
    }

    // THE CARD CLEARING LEAF under 1110 (the cards' own GL face).
    const { CoaService } = await import("../../modules/accounting/application/coa-service");
    const coa = new CoaService(audit);
    let cardGl = await findAccountByCode("1113");
    if (cardGl === undefined) {
      const parent = await findAccountByCode("1110");
      if (parent === undefined) throw new Error("fixture account 1110 missing");
      cardGl = await coa.create(ACTOR, {
        code: "1113",
        name: "Corporate cards clearing",
        nameAr: "تسوية بطاقات الشركة",
        type: "ASSET",
        parentId: parent.id,
        currencyCode: null,
        isGroup: false,
      });
    }

    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    // THE CARD-TYPE ACCOUNT (the 0145 widening's own class) + a BANK
    // account (the wrong-type refusal's own probe).
    const cardAccount = await treasuryAccounts.open({
      name: "W61k Corporate Cards",
      nameAr: "بطاقات الشركة",
      type: "CARD",
      accountId: cardGl.id,
      branchId: null,
      currencyCode: "SAR",
      actorId: ACTOR,
    });
    cardAccountId = cardAccount.id;
    const bankAccount = await treasuryAccounts.open({
      name: "W61k Bank",
      nameAr: "البنك",
      type: "BANK",
      accountId: bank.id,
      branchId: null,
      currencyCode: "SAR",
      actorId: ACTOR,
    });
    bankAccountId = bankAccount.id;

    await expenses.createCategory({
      code: "W61K",
      name: "W61k card spend",
      nameAr: "مصروف البطاقات",
      accountId: expenseHost.id,
      approvalMode: "none",
      actorId: ACTOR,
    });
  });

  await suClient.query(
    `INSERT INTO employees (id, tenant_id, code, name, hire_date, contract_type, basic_salary, status)
     VALUES ('eeeeeeee-5373-4573-8573-535353545373', $1, 'W61K-EMP-1', 'Cardholder One', '2025-01-01',
             'FULL_TIME', 14000, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W61K],
  );
  employeeId = "eeeeeeee-5373-4573-8573-535353545373";
});

describe("PHASE-053 W-61 — THE CARD REGISTER (L1-09)", () => {
  it("registers with the masked PCI floor + the linked CARD-type account; the wrong shapes refuse typed", async () => {
    const created = await withTenant(TENANT_W61K, () =>
      cards.register(ACTOR, {
        cardNoMasked: "****4444",
        holderEmployeeId: employeeId,
        issuerBank: "Gulf Bank",
        limitAmount: "50000.0000",
        cashAccountId: cardAccountId,
        expiryMonth: "2029-12",
      }),
    );
    expect(created.status).toBe("ACTIVE");
    expect(created.currencyCode).toBe("SAR");

    // THE PCI FLOOR: a full PAN refuses typed.
    await expect(
      withTenant(TENANT_W61K, () =>
        cards.register(ACTOR, {
          cardNoMasked: "4111111111111111",
          holderEmployeeId: employeeId,
          issuerBank: "Gulf Bank",
          limitAmount: "1000.0000",
          cashAccountId: cardAccountId,
        }),
      ),
    ).rejects.toBeInstanceOf(CorporateCardInputInvalidError);

    // THE WRONG ACCOUNT TYPE: a BANK account refuses typed (the 0145
    // widening's own class).
    await expect(
      withTenant(TENANT_W61K, () =>
        cards.register(ACTOR, {
          cardNoMasked: "****5555",
          holderEmployeeId: employeeId,
          issuerBank: "Gulf Bank",
          limitAmount: "1000.0000",
          cashAccountId: bankAccountId,
        }),
      ),
    ).rejects.toBeInstanceOf(CorporateCardInputInvalidError);
  });

  it("THE LADDER: only an ACTIVE card suspends; a CANCELLED card never re-cancels", async () => {
    const created = await withTenant(TENANT_W61K, () =>
      cards.register(ACTOR, {
        cardNoMasked: "****6666",
        holderEmployeeId: employeeId,
        issuerBank: "Gulf Bank",
        limitAmount: "1000.0000",
        cashAccountId: cardAccountId,
      }),
    );
    const suspended = await withTenant(TENANT_W61K, () =>
      cards.suspend(ACTOR, created.id),
    );
    expect(suspended.status).toBe("SUSPENDED");
    await expect(withTenant(TENANT_W61K, () => cards.suspend(ACTOR, created.id))).rejects.toBeInstanceOf(
      CorporateCardStateError,
    );
    const cancelled = await withTenant(TENANT_W61K, () => cards.cancel(ACTOR, created.id));
    expect(cancelled.status).toBe("CANCELLED");
    await expect(withTenant(TENANT_W61K, () => cards.cancel(ACTOR, created.id))).rejects.toBeInstanceOf(
      CorporateCardStateError,
    );
  });
});

describe("PHASE-053 W-61 — THE STATEMENT IMPORT + THE SPLIT ACT + THE SURFACES", () => {
  let lineId = "";
  let line2Id = "";

  it("imports the card statement on the CARD-type account (the machinery rides unchanged)", async () => {
    const csv = [
      "date,amount,reference,description",
      "2026-07-05,-1000.00,BATCH-77,Client dinner + personal",
      "2026-07-06,-250.00,BATCH-77,Fuel",
    ].join("\n");
    const result = await withTenant(TENANT_W61K, () =>
      statements.import({
        cashAccountId: cardAccountId,
        fileName: "card-statement-a.csv",
        contentBase64: csvBase64(csv),
        actorId: ACTOR,
      }),
    );
    expect(result.idempotentReplay).toBe(false);
    expect(result.statement.lineCount).toBe(2);
    const lines = await withTenant(TENANT_W61K, () => statements.lines(result.statement.id));
    lineId = lines[0]!.id;
    line2Id = lines[1]!.id;
    expect(lines[0]!.amount).toBe("-1000.0000");
  });

  it("THE SPLIT ACT: the pair sums to the line's magnitude; the business share becomes a REAL claim", async () => {
    const category = await withTenant(TENANT_W61K, async () => {
      const row = (await treasuryStore.listExpenseCategories(true)).find((r) => r.code === "W61K");
      if (row === undefined) throw new Error("W61k fixture category missing");
      return row;
    });
    const { split, claimId } = await withTenant(TENANT_W61K, () =>
      cards.splitStatementLine(ACTOR, {
        lineId,
        businessAmount: "800.0000",
        personalAmount: "200.0000",
        categoryId: category.id,
      }),
    );
    expect(split.businessAmount).toBe("800.0000");
    expect(split.personalAmount).toBe("200.0000");
    const claim = await withTenant(TENANT_W61K, () => expenses.find(claimId));
    expect(claim.claimKind).toBe("EXPENSE");
    expect(claim.amount).toBe("800.0000");
    expect(claim.cashAccountId).toBe(cardAccountId);
    expect(claim.status).toBe("DRAFT");

    // THE PAIR LAW: a mismatched pair refuses typed (never a silent
    // remainder).
    await expect(
      withTenant(TENANT_W61K, () =>
        cards.splitStatementLine(ACTOR, {
          lineId: line2Id,
          businessAmount: "200.0000",
          personalAmount: "200.0000",
          categoryId: category.id,
        }),
      ),
    ).rejects.toBeInstanceOf(CorporateCardInputInvalidError);

    // THE ONE-SPLIT-PER-LINE floor.
    await expect(
      withTenant(TENANT_W61K, () =>
        cards.splitStatementLine(ACTOR, {
          lineId,
          businessAmount: "800.0000",
          personalAmount: "200.0000",
          categoryId: category.id,
        }),
      ),
    ).rejects.toBeInstanceOf(CorporateCardStateError);
  });

  it("THE CARD-CHARGE RECONCILIATION SURFACE: the split state + the unsplit outstanding", async () => {
    const recon = await withTenant(TENANT_W61K, () => cards.cardReconciliation(cardAccountId));
    expect(recon.totals.lines).toBe(2);
    expect(recon.totals.businessTotal).toBe("800.0000");
    expect(recon.totals.personalTotal).toBe("200.0000");
    expect(recon.totals.unsplitCount).toBe(1);
    expect(recon.totals.unsplitTotal).toBe("250.0000");
    const splitLine = recon.lines.find((row) => row.lineId === lineId);
    expect(splitLine!.claimStatus).toBe("DRAFT");
  });

  it("THE ALLOCMENTS (T-13) + THE SETTLEMENT MATCHES (T-09/T-10): the reference join with the variance", async () => {
    // THE ACQUIRING SIDE lives on the BANK account (the gateway settles
    // the card sales INTO the bank): the CARD-tender allocments carry the
    // gateway batch reference; the gateway's settlement statement lists
    // the settled batches as positive lines with the SAME reference —
    // the surface reconciles the two by reference. TWO receipts (the
    // one-allocment-per-(document, tender, account) floor — the same
    // tender to the same account within ONE document is one row).
    const sourceIdA = "99999999-5373-4573-8573-5353535453a1";
    const sourceIdB = "99999999-5373-4573-8573-5353535453b2";
    await withTenant(TENANT_W61K, () =>
      cards.recordAllocment(ACTOR, {
        sourceType: "receipt",
        sourceId: sourceIdA,
        tender: "CARD",
        cashAccountId: bankAccountId,
        amount: "600.0000",
        reference: "BATCH-77",
      }),
    );
    await withTenant(TENANT_W61K, () =>
      cards.recordAllocment(ACTOR, {
        sourceType: "receipt",
        sourceId: sourceIdB,
        tender: "CARD",
        cashAccountId: bankAccountId,
        amount: "400.0000",
        reference: "BATCH-77",
      }),
    );
    const byReference = await withTenant(TENANT_W61K, () =>
      cards.listAllocmentsByReference({ tender: "CARD", reference: "BATCH-77" }),
    );
    expect(byReference).toHaveLength(2);

    // The gateway's settlement statement on the bank: BATCH-77 settled in
    // full + BATCH-88 settled with NO recorded tenders (the honest
    // outstanding — never absorbed).
    const csv = [
      "date,amount,reference,description",
      "2026-07-07,1000.00,BATCH-77,Gateway settlement",
      "2026-07-07,300.00,BATCH-88,Gateway settlement",
    ].join("\n");
    await withTenant(TENANT_W61K, () =>
      statements.import({
        cashAccountId: bankAccountId,
        fileName: "gateway-settlement-a.csv",
        contentBase64: csvBase64(csv),
        actorId: ACTOR,
      }),
    );

    const matches = await withTenant(TENANT_W61K, () =>
      cards.settlementMatches(bankAccountId),
    );
    const reconciled = matches.find((row) => row.reference === "BATCH-77");
    expect(reconciled).toBeDefined();
    expect(reconciled!.allocmentTotal).toBe("1000.0000");
    expect(reconciled!.statementTotal).toBe("1000.0000");
    expect(reconciled!.variance).toBe("0.0000");
    const outstanding = matches.find((row) => row.reference === "BATCH-88");
    expect(outstanding).toBeDefined();
    expect(outstanding!.allocmentTotal).toBe("0.0000");
    expect(outstanding!.statementTotal).toBe("300.0000");
    expect(outstanding!.variance).toBe("-300.0000");
  });
});
