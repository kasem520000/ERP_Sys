import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ACTOR, setupAccountingFixture, su, withTenant } from "../accounting/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { AccountService } from "../../modules/treasury/application/account-service";
import { BankingDetailsInvalidError } from "../../modules/treasury/domain/treasury-errors";

/**
 * PHASE-053 (W-60 — T-04) — THE BANKING COLUMNS' SURFACES DB SPEC (the
 * acceptance #8 banking-columns arms over real PostgreSQL 16 through
 * the REAL AccountService): the 0139 additive family — IBAN (the
 * ISO-13616 shape, up to 34) · SWIFT (the BIC shape — 8 or 11) · bank
 * name · branch name · account number — goes LIVE on the open path +
 * the dedicated banking-update path (the full-family replace; the
 * shapes typed BEFORE the migration's CHECKs — the backstop stays).
 * All nullable: a petty-cash box carries none.
 */

const TENANT_W60B = "53535362-5362-4562-8562-535353545362";

let suClient: Client;
let accounts: AccountService;
let pettyGlId = "";
let bankGl2 = "";
let bankGl3 = "";
let bankGl4 = "";
let bankGl5 = "";

beforeAll(async () => {
  await setupAccountingFixture();
  suClient = await su();
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W60b (banking)', 'المستأجر البنوك', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W60B],
  );

  const audit = new AuditService(new DrizzleAuditStore());
  accounts = new AccountService(audit);

  await withTenant(TENANT_W60B, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { findAccountByCode, findActivePurpose } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    // The 0008 fail-closed gap (the treasury fixture's own note): map
    // the purpose the template deliberately leaves unmarked —
    // PETTY_CASH -> 1112.
    if ((await findActivePurpose("PETTY_CASH")) === undefined) {
      const pettyAccount = await findAccountByCode("1112");
      if (pettyAccount === undefined) throw new Error("W60b account 1112 missing");
      const { insertAccountPurpose } = await import(
        "../../modules/tenancy/infrastructure/tenancy.store"
      );
      await insertAccountPurpose({
        purposeKey: "PETTY_CASH",
        accountId: pettyAccount.id,
        activeFrom: "2025-12-01",
      });
    }
    const petty = await findActivePurpose("PETTY_CASH");
    if (petty === undefined) {
      throw new Error("W60b fixture purposes missing");
    }
    pettyGlId = petty.accountId;
    // The 1:1 GL-link law (uq_cash_accounts_tenant_account — INV-019):
    // each opened treasury account needs its OWN postable GL account —
    // the bank group's children 1122..1125 (the 1155 fixture precedent).
    const { CoaService } = await import("../../modules/accounting/application/coa-service");
    const coa = new CoaService(audit);
    const parent = await findAccountByCode("1120");
    if (parent === undefined) throw new Error("W60b bank group 1120 missing");
    for (const [code, name] of [
      ["1122", "W60b bank account 2"],
      ["1123", "W60b bank account 3"],
      ["1124", "W60b bank account 4"],
      ["1125", "W60b bank account 5"],
    ] as const) {
      const existing = await findAccountByCode(code);
      if (existing !== undefined) continue;
      await coa.create(ACTOR, {
        code,
        name,
        nameAr: `حساب بنكي ${code}`,
        type: "ASSET",
        parentId: parent.id,
        currencyCode: null,
        isGroup: false,
      });
    }
    const byCode = async (code: string): Promise<string> => {
      const account = await findAccountByCode(code);
      if (account === undefined) throw new Error(`W60b account ${code} missing`);
      return account.id;
    };
    bankGl2 = await byCode("1122");
    bankGl3 = await byCode("1123");
    bankGl4 = await byCode("1124");
    bankGl5 = await byCode("1125");
  });
});

describe("PHASE-053 W-60 — THE BANKING COLUMNS' SURFACES (T-04: the 0139 family live)", () => {
  it("the open path carries the full family; the read surfaces return it", async () => {
    const opened = await withTenant(TENANT_W60B, () =>
      accounts.open({
        name: "W60b Bank AlRajhi",
        nameAr: "بنك الراجحي",
        type: "BANK",
        accountId: bankGl2,
        branchId: null,
        currencyCode: "SAR",
        actorId: ACTOR,
        banking: {
          iban: "SA0380000000608010167519",
          swift: "RJHISARI",
          bankName: "Al Rajhi Bank",
          branchName: "Olaya",
          bankAccountNo: "608010167519",
        },
      }),
    );
    expect(opened.iban).toBe("SA0380000000608010167519");
    expect(opened.swift).toBe("RJHISARI");
    expect(opened.bankName).toBe("Al Rajhi Bank");
    expect(opened.branchName).toBe("Olaya");
    expect(opened.bankAccountNo).toBe("608010167519");

    const read = await withTenant(TENANT_W60B, () => accounts.find(opened.id));
    expect(read.iban).toBe("SA0380000000608010167519");

    // THE BANKING-UPDATE PATH: the full-family replace (the bank
    // relationship changes; the history stays).
    const updated = await withTenant(TENANT_W60B, () =>
      accounts.updateBanking({
        id: opened.id,
        actorId: ACTOR,
        banking: {
          iban: "SA4420000001234567891234",
          swift: "NCBKSAEK",
          bankName: "SNB",
          branchName: "King Fahd Rd",
          bankAccountNo: "1234567891234",
        },
      }),
    );
    expect(updated.iban).toBe("SA4420000001234567891234");
    expect(updated.swift).toBe("NCBKSAEK");
    expect(updated.bankName).toBe("SNB");
  });

  it("a petty-cash box carries none (the all-nullable law); the update path can add later", async () => {
    const petty = await withTenant(TENANT_W60B, () =>
      accounts.open({
        name: "W60b Petty box",
        nameAr: null,
        type: "PETTY",
        accountId: pettyGlId,
        branchId: null,
        currencyCode: "SAR",
        actorId: ACTOR,
      }),
    );
    expect(petty.iban).toBeNull();
    expect(petty.swift).toBeNull();
    expect(petty.bankName).toBeNull();

    const withBank = await withTenant(TENANT_W60B, () =>
      accounts.updateBanking({
        id: petty.id,
        actorId: ACTOR,
        banking: { bankName: "Drawer bank", bankAccountNo: "DRW-001" },
      }),
    );
    expect(withBank.bankName).toBe("Drawer bank");
    expect(withBank.iban).toBeNull();
  });

  it("THE TYPED SHAPE FLOORS: a bad IBAN and a bad SWIFT refuse typed on BOTH paths (before the 0139 CHECKs)", async () => {
    await expect(
      withTenant(TENANT_W60B, () =>
        accounts.open({
          name: "W60b Bad IBAN",
          nameAr: null,
          type: "BANK",
          accountId: bankGl3,
          branchId: null,
          currencyCode: "SAR",
          actorId: ACTOR,
          banking: { iban: "12not-iban" },
        }),
      ),
    ).rejects.toBeInstanceOf(BankingDetailsInvalidError);
    await expect(
      withTenant(TENANT_W60B, () =>
        accounts.open({
          name: "W60b Bad SWIFT",
          nameAr: null,
          type: "BANK",
          accountId: bankGl4,
          branchId: null,
          currencyCode: "SAR",
          actorId: ACTOR,
          banking: { swift: "RJHI" },
        }),
      ),
    ).rejects.toBeInstanceOf(BankingDetailsInvalidError);

    const opened = await withTenant(TENANT_W60B, () =>
      accounts.open({
        name: "W60b Updatable",
        nameAr: null,
        type: "BANK",
        accountId: bankGl5,
        branchId: null,
        currencyCode: "SAR",
        actorId: ACTOR,
      }),
    );
    await expect(
      withTenant(TENANT_W60B, () =>
        accounts.updateBanking({
          id: opened.id,
          actorId: ACTOR,
          banking: { iban: "XX" },
        }),
      ),
    ).rejects.toBeInstanceOf(BankingDetailsInvalidError);
    await expect(
      withTenant(TENANT_W60B, () =>
        accounts.updateBanking({
          id: opened.id,
          actorId: ACTOR,
          banking: { swift: "BAD-SWIFT-9" },
        }),
      ),
    ).rejects.toBeInstanceOf(BankingDetailsInvalidError);
  });
});
