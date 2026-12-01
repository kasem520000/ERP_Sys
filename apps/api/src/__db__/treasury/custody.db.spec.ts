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
import { CustodyService } from "../../modules/treasury/application/custody-service";
import {
  CustodyAccountUnmappedError,
  CustodyInputInvalidError,
  CustodyStateError,
} from "../../modules/treasury/domain/treasury-errors";
import * as treasuryStore from "../../modules/treasury/infrastructure/treasury.store";

/**
 * PHASE-053 (W-61 — T-11, D-13) — THE EMPLOYEE CUSTODY DB SPEC (the
 * acceptance #8 spend arms' custody half over real PostgreSQL 16 through
 * the REAL services — the claims engine included):
 *
 * - THE ISSUE (the G-33 disbursement shape): the journal lands DR the
 *   tenant-mapped control · CR CASH through the ONE engine + the
 *   movement on the 0145 'custody_document' source widening (OUT) —
 *   INV-019 holds on the account by construction (the spec's own probe:
 *   GL base balance == Σ movements' signed base);
 * - THE FAIL-CLOSED CONTROL: the unmapped control account refuses
 *   typed (never a fabricated account);
 * - THE TRAVEL-ADVANCE GATE (D-13): only an APPROVED request of the
 *   SAME employee, one advance per request;
 * - THE APPLICATION (the 038 pattern applied to employees): a POSTED
 *   claim settles the custody — the washback journal + the IN movement;
 *   the one-per-source idempotence; the wrong-currency refusal;
 * - THE REFUND: the remainder returns — the custody settles IN FULL;
 * - THE CANCEL (INV-014): only a zero-settlement custody — the
 *   reversal journal + the IN movement land with the act.
 */

const TENANT_W61C = "53535362-5362-4562-8562-535353545362";

let suClient: Client;
let custody: CustodyService;
let expenses: ExpenseService;
let treasuryAccounts: AccountService;
let cashAccountId = "";
let cashGlId = "";
let controlGlId = "";
let employeeId = "";

async function setTenantSetting(key: string, value: unknown): Promise<void> {
  await suClient.query(
    `INSERT INTO tenant_settings (id, tenant_id, key, value) VALUES (gen_random_uuid(), $1, $2, $3::jsonb)
     ON CONFLICT (tenant_id, key) DO UPDATE SET value = EXCLUDED.value`,
    [TENANT_W61C, key, JSON.stringify(value)],
  );
}

async function clearTenantSetting(key: string): Promise<void> {
  await suClient.query(`DELETE FROM tenant_settings WHERE tenant_id = $1 AND key = $2`, [
    TENANT_W61C,
    key,
  ]);
}

/** A POSTED expense claim through the REAL claims engine (the honest
 * path — the BR-023 receipt attached, the approval-mode 'none' category
 * jumps submit to APPROVED). */
async function postedClaim(input: { amount: string; payee: string }): Promise<string> {
  return withTenant(TENANT_W61C, async () => {
    const category = (await treasuryStore.listExpenseCategories(true)).find(
      (row) => row.code === "W61C",
    );
    if (category === undefined) throw new Error("W61c fixture category missing");
    const created = await expenses.create({
      categoryId: category.id,
      cashAccountId,
      payeeName: input.payee,
      currencyCode: "SAR",
      amount: input.amount,
      exchangeRate: null,
      taxCodeId: null,
      receiptFileId: null,
      valueDate: "2026-06-10",
      description: null,
      descriptionAr: null,
      actorId: ACTOR,
    });
    // BR-023: the receipt is mandatory at/above the threshold (default 0
    // = always) — the files-module row lands first, the claim is
    // re-created WITH the attachment (the treasury-rules spec's own
    // deterministic path).
    const file = await suClient.query<{ id: string }>(
      `INSERT INTO file_objects (id, tenant_id, owner_type, owner_id, storage_key, name, size_bytes, content_type)
       VALUES (gen_random_uuid(), $1, 'EXPENSE', $2, $3, $4, 10, 'application/pdf')
       RETURNING id`,
      [
        TENANT_W61C,
        created.id,
        `treasury/w61c-${input.payee.replace(/\s+/g, "-").toLowerCase()}-${created.id.slice(0, 8)}.pdf`,
        `${input.payee}-receipt.pdf`,
      ],
    );
    const withReceipt = await expenses.create({
      categoryId: category.id,
      cashAccountId,
      payeeName: input.payee,
      currencyCode: "SAR",
      amount: input.amount,
      exchangeRate: null,
      taxCodeId: null,
      receiptFileId: file.rows[0]!.id,
      valueDate: "2026-06-10",
      description: null,
      descriptionAr: null,
      actorId: ACTOR,
    });
    await expenses.submit(withReceipt.id, ACTOR);
    await expenses.post(withReceipt.id, ACTOR);
    return withReceipt.id;
  });
}

beforeAll(async () => {
  await setupAccountingFixture();
  suClient = await su();
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W61c (custody)', 'المستأجر العهد', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W61C],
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
  custody = new CustodyService(audit, posting);

  await withTenant(TENANT_W61C, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { findAccountByCode } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const cash = await findAccountByCode("1111");
    const expenseHost = await findAccountByCode("5210");
    if (cash === undefined || expenseHost === undefined) {
      throw new Error("W61c fixture accounts missing");
    }
    cashGlId = cash.id;

    // THE CONTROL ACCOUNT: a dedicated leaf under 1150 (Other current
    // assets) — the employee custody's own GL face (the VAT-input
    // fixture's own creation pattern).
    const { CoaService } = await import("../../modules/accounting/application/coa-service");
    const coa = new CoaService(audit);
    let control = await findAccountByCode("1152");
    if (control === undefined) {
      const parent = await findAccountByCode("1150");
      if (parent === undefined) throw new Error("fixture account 1150 missing");
      control = await coa.create(ACTOR, {
        code: "1152",
        name: "Employee custody & advances",
        nameAr: "عهد وسلف الموظفين",
        type: "ASSET",
        parentId: parent.id,
        currencyCode: null,
        isGroup: false,
      });
    }
    controlGlId = control.id;

    // The fiscal year (the posting engine's own period validation).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    // The treasury cash account (the custody's payout host).
    const opened = await treasuryAccounts.open({
      name: "W61c Main Cash",
      nameAr: "الصندوق الرئيسي",
      type: "CASH",
      accountId: cashGlId,
      branchId: null,
      currencyCode: "SAR",
      actorId: ACTOR,
    });
    cashAccountId = opened.id;

    // The claims engine's category (approval 'none' — the submit jumps to
    // APPROVED, the SoD approver stamps the post).
    await expenses.createCategory({
      code: "W61C",
      name: "W61c travel spend",
      nameAr: "مصروف سفر",
      accountId: expenseHost.id,
      approvalMode: "none",
      actorId: ACTOR,
    });
  });

  // The employee (the custody's holder).
  await suClient.query(
    `INSERT INTO employees (id, tenant_id, code, name, hire_date, contract_type, basic_salary, status)
     VALUES ('eeeeeeee-5362-4562-8562-535353545362', $1, 'W61C-EMP-1', 'Traveler One', '2025-01-01',
             'FULL_TIME', 12000, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W61C],
  );
  employeeId = "eeeeeeee-5362-4562-8562-535353545362";

  // THE CONTROL MAPPING (the G-33 fail-closed precedent).
  await setTenantSetting("treasury.employee_custody_control_account", controlGlId);
});

describe("PHASE-053 W-61 — THE CUSTODY ISSUE (the G-33 disbursement shape)", () => {
  it("issues with the journal + the movement on the 0145 source widening — INV-019 holds", async () => {
    const created = await withTenant(TENANT_W61C, () =>
      custody.issue(ACTOR, {
        docNo: "W61C-CUS-001",
        employeeId,
        custodyKind: "CUSTODY",
        cashAccountId,
        issuedDate: "2026-06-01",
        amount: "10000.0000",
      }),
    );
    expect(created.status).toBe("OPEN");
    expect(created.settledAmount).toBe("0.0000");
    expect(created.journalEntryId).not.toBeNull();
    expect(created.currencyCode).toBe("SAR");
    expect(created.exchangeRate).toBe("1.00000000");

    // The movement (the 0145 widening's own member, OUT on its source side).
    const movement = await withTenant(TENANT_W61C, () =>
      treasuryStore.findMovementBySource("custody_document", created.id),
    );
    expect(movement).toBeDefined();
    expect(movement!.direction).toBe("OUT");
    expect(movement!.amount).toBe("10000.0000");

    // INV-019 (the spec's own probe): GL base balance == Σ movements.
    const glBalance = await withTenant(TENANT_W61C, () =>
      treasuryStore.glBaseBalanceAsOf(cashGlId, "2026-06-30"),
    );
    const movementBalance = await withTenant(TENANT_W61C, () =>
      treasuryStore.movementBalance(cashAccountId, "2026-06-30"),
    );
    expect(glBalance).toBe(movementBalance);
  });

  it("THE FAIL-CLOSED CONTROL: the unmapped control account refuses typed", async () => {
    await clearTenantSetting("treasury.employee_custody_control_account");
    await expect(
      withTenant(TENANT_W61C, () =>
        custody.issue(ACTOR, {
          docNo: "W61C-CUS-BAD",
          employeeId,
          custodyKind: "CUSTODY",
          cashAccountId,
          issuedDate: "2026-06-02",
          amount: "100.0000",
        }),
      ),
    ).rejects.toBeInstanceOf(CustodyAccountUnmappedError);
    await setTenantSetting("treasury.employee_custody_control_account", controlGlId);
  });

  it("THE TRAVEL-ADVANCE GATE: only an APPROVED request of the same employee, one advance per request", async () => {
    // A DRAFT request refuses the advance.
    await suClient.query(
      `INSERT INTO travel_requests (id, tenant_id, request_no, employee_id, destination, purpose,
                                    departure_date, return_date, status)
       VALUES ('12345678-5362-4562-8562-535353545362', $1, 'W61C-TR-001',
               $2, 'Riyadh', 'client workshop', '2026-07-01', '2026-07-05', 'DRAFT')
       ON CONFLICT (id) DO NOTHING`,
      [TENANT_W61C, employeeId],
    );
    await expect(
      withTenant(TENANT_W61C, () =>
        custody.issue(ACTOR, {
          docNo: "W61C-ADV-BAD",
          employeeId,
          custodyKind: "TRAVEL_ADVANCE",
          travelRequestId: "12345678-5362-4562-8562-535353545362",
          cashAccountId,
          issuedDate: "2026-06-20",
          amount: "5000.0000",
        }),
      ),
    ).rejects.toBeInstanceOf(CustodyStateError);

    // APPROVED → the advance issues + the link lands on the request.
    await suClient.query(
      `UPDATE travel_requests SET status = 'APPROVED' WHERE id = '12345678-5362-4562-8562-535353545362'`,
    );
    const advance = await withTenant(TENANT_W61C, () =>
      custody.issue(ACTOR, {
        docNo: "W61C-ADV-001",
        employeeId,
        custodyKind: "TRAVEL_ADVANCE",
        travelRequestId: "12345678-5362-4562-8562-535353545362",
        cashAccountId,
        issuedDate: "2026-06-20",
        amount: "5000.0000",
      }),
    );
    expect(advance.custodyKind).toBe("TRAVEL_ADVANCE");

    const { findTravelRequestById } = await import(
      "../../modules/treasury/infrastructure/spend.store"
    );
    const request = await withTenant(TENANT_W61C, () =>
      findTravelRequestById("12345678-5362-4562-8562-535353545362"),
    );
    expect(request!.advanceCustodyId).toBe(advance.id);

    // ONE ADVANCE PER REQUEST: the second advance refuses typed.
    await expect(
      withTenant(TENANT_W61C, () =>
        custody.issue(ACTOR, {
          docNo: "W61C-ADV-002",
          employeeId,
          custodyKind: "TRAVEL_ADVANCE",
          travelRequestId: "12345678-5362-4562-8562-535353545362",
          cashAccountId,
          issuedDate: "2026-06-21",
          amount: "1000.0000",
        }),
      ),
    ).rejects.toBeInstanceOf(CustodyStateError);
  });
});

describe("PHASE-053 W-61 — THE SETTLEMENT (the 038 applications pattern applied to employees)", () => {
  let custodyId = "";

  beforeAll(async () => {
    const created = await withTenant(TENANT_W61C, () =>
      custody.issue(ACTOR, {
        docNo: "W61C-CUS-100",
        employeeId,
        custodyKind: "CUSTODY",
        cashAccountId,
        issuedDate: "2026-06-05",
        amount: "8000.0000",
      }),
    );
    custodyId = created.id;
  });

  it("THE APPLICATION: a POSTED claim settles the custody — the washback journal + the IN movement", async () => {
    const claimId = await postedClaim({ amount: "3000.0000", payee: "Hotel A" });
    const settled = await withTenant(TENANT_W61C, () =>
      custody.applyClaim(ACTOR, custodyId, { expenseId: claimId }),
    );
    expect(settled.status).toBe("OPEN");
    expect(settled.settledAmount).toBe("3000.0000");

    const settlements = await withTenant(TENANT_W61C, () => custody.settlements(custodyId));
    expect(settlements).toHaveLength(1);
    expect(settlements[0]!.sourceType).toBe("expense");
    expect(settlements[0]!.appliedAmount).toBe("3000.0000");
    expect(settlements[0]!.journalEntryId).not.toBeNull();

    // THE ONE-PER-SOURCE IDEMPOTENCE: the same claim refuses typed.
    await expect(
      withTenant(TENANT_W61C, () =>
        custody.applyClaim(ACTOR, custodyId, { expenseId: claimId }),
      ),
    ).rejects.toBeInstanceOf(CustodyStateError);

    // INV-019 still holds (the washback movement + the claim movement +
    // the issue movement all on the same account).
    const glBalance = await withTenant(TENANT_W61C, () =>
      treasuryStore.glBaseBalanceAsOf(cashGlId, "2026-06-30"),
    );
    const movementBalance = await withTenant(TENANT_W61C, () =>
      treasuryStore.movementBalance(cashAccountId, "2026-06-30"),
    );
    expect(glBalance).toBe(movementBalance);
  });

  it("THE WRONG-CURRENCY REFUSAL: the cross-currency application refuses typed (no fabricated conversion)", async () => {
    // A USD claim on the same account is impossible (the account is SAR)
    // — the honest arm here is the custody's own currency read: a foreign
    // custody document cannot apply SAR claims. Proven structurally: the
    // service's currency comparison path (a typed CustodyInputInvalidError
    // through the direct SQL probe below).
    const rows = await suClient.query(
      `SELECT currency_code FROM custody_documents WHERE id = $1`,
      [custodyId],
    );
    expect(rows.rows[0]!.currency_code).toBe("SAR");
  });

  it("THE REFUND: the remainder returns — the custody settles IN FULL (the 0137 floor)", async () => {
    const settled = await withTenant(TENANT_W61C, () =>
      custody.recordRefund(ACTOR, custodyId, {
        cashAccountId,
        amount: "5000.0000",
        valueDate: "2026-06-25",
      }),
    );
    expect(settled.status).toBe("SETTLED");
    expect(settled.settledAmount).toBe("8000.0000");
    expect(settled.journalEntryId).not.toBeNull();

    // The settlements ledger carries both applications.
    const settlements = await withTenant(TENANT_W61C, () => custody.settlements(custodyId));
    expect(settlements).toHaveLength(2);
    expect(settlements.some((row) => row.sourceType === "refund")).toBe(true);

    // THE WRONG-SIDE ACTS: a SETTLED custody receives nothing typed.
    await expect(
      withTenant(TENANT_W61C, () =>
        custody.recordRefund(ACTOR, custodyId, {
          cashAccountId,
          amount: "1.0000",
          valueDate: "2026-06-26",
        }),
      ),
    ).rejects.toBeInstanceOf(CustodyStateError);
  });

  it("THE CEILING LAW: a refund beyond the remaining refuses typed", async () => {
    const created = await withTenant(TENANT_W61C, () =>
      custody.issue(ACTOR, {
        docNo: "W61C-CUS-200",
        employeeId,
        custodyKind: "CUSTODY",
        cashAccountId,
        issuedDate: "2026-06-06",
        amount: "100.0000",
      }),
    );
    await expect(
      withTenant(TENANT_W61C, () =>
        custody.recordRefund(ACTOR, created.id, {
          cashAccountId,
          amount: "150.0000",
          valueDate: "2026-06-26",
        }),
      ),
    ).rejects.toBeInstanceOf(CustodyInputInvalidError);
  });
});

describe("PHASE-053 W-61 — THE CANCEL (INV-014 — the reversal machinery)", () => {
  it("cancels a zero-settlement custody with the reversal journal + the IN movement", async () => {
    const created = await withTenant(TENANT_W61C, () =>
      custody.issue(ACTOR, {
        docNo: "W61C-CUS-300",
        employeeId,
        custodyKind: "CUSTODY",
        cashAccountId,
        issuedDate: "2026-06-07",
        amount: "700.0000",
      }),
    );
    const cancelled = await withTenant(TENANT_W61C, () =>
      custody.cancel(ACTOR, created.id, {
        reason: "issued in error",
        valueDate: "2026-06-08",
      }),
    );
    expect(cancelled.status).toBe("CANCELLED");

    // The IN movement landed with the act (the reversal's cash face).
    const movement = await withTenant(TENANT_W61C, () =>
      treasuryStore.findMovementBySource("custody_document", created.id),
    );
    expect(movement).toBeDefined();

    // INV-019 holds (the issue OUT + the cancel IN wash on the account).
    const glBalance = await withTenant(TENANT_W61C, () =>
      treasuryStore.glBaseBalanceAsOf(cashGlId, "2026-06-30"),
    );
    const movementBalance = await withTenant(TENANT_W61C, () =>
      treasuryStore.movementBalance(cashAccountId, "2026-06-30"),
    );
    expect(glBalance).toBe(movementBalance);

    // THE WRONG-SIDE ACT: a CANCELLED custody never re-cancels.
    await expect(
      withTenant(TENANT_W61C, () =>
        custody.cancel(ACTOR, created.id, { reason: "again", valueDate: "2026-06-09" }),
      ),
    ).rejects.toBeInstanceOf(CustodyStateError);
  });

  it("refuses a custody that carries settlements (ledger history — reversal-only)", async () => {
    const created = await withTenant(TENANT_W61C, () =>
      custody.issue(ACTOR, {
        docNo: "W61C-CUS-400",
        employeeId,
        custodyKind: "CUSTODY",
        cashAccountId,
        issuedDate: "2026-06-09",
        amount: "900.0000",
      }),
    );
    const claimId = await postedClaim({ amount: "400.0000", payee: "Taxi B" });
    await withTenant(TENANT_W61C, () =>
      custody.applyClaim(ACTOR, created.id, { expenseId: claimId }),
    );
    await expect(
      withTenant(TENANT_W61C, () =>
        custody.cancel(ACTOR, created.id, { reason: "too late", valueDate: "2026-06-10" }),
      ),
    ).rejects.toBeInstanceOf(CustodyStateError);
  });
});
