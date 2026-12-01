import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import {
  ACTOR,
  setupAccountingFixture,
  su,
  withTenant,
} from "../accounting/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { AccountService } from "../../modules/treasury/application/account-service";
import { VaultsService } from "../../modules/treasury/application/vaults-service";
import {
  InvalidAmountError,
  TreasuryFxRateRequiredError,
  VaultInputInvalidError,
  VaultNotFoundError,
  VaultStateError,
} from "../../modules/treasury/domain/treasury-errors";
import * as treasuryStore from "../../modules/treasury/infrastructure/treasury.store";
import * as vaultsStore from "../../modules/treasury/infrastructure/vaults.store";

/**
 * PHASE-053 (W-60 — T-07/T-08, D-12) — THE VAULTS DB SPEC (the
 * acceptance #8 register arms over real PostgreSQL 16 through the REAL
 * services):
 *
 * - THE REGISTER (T-07): the create (the bilingual pair + the custodian
 *   nullable), the list, the CLOSED ladder (a CLOSED vault receives no
 *   movements and never re-closes — the wrong-side refusals typed);
 * - THE TRANSACTIONS (T-08 — the multi-currency boxes): the IN/OUT with
 *   the per-currency amount + rate + base (the decimal discipline), the
 *   never-fabricated rate, the typed floors;
 * - THE LEDGER-FACE LAW (the 0144 widening's own writer proof): the
 *   movement lands on cash_movements with source_type
 *   'vault_transaction' (the union 15 → 16's new member) WITH ITS
 *   JOURNAL through the posting engine (the box side + the caller-named
 *   counter) — INV-019 holds on the box's account by construction (the
 *   spec's own probe: GL base balance == Σ movements);
 * - THE MULTI-CURRENCY BOX BALANCES: per currency per box — Σ IN − Σ OUT
 *   EXACT (SAR and USD rows in one box; the base totals at the line's
 *   own rate).
 */

const TENANT_W60V = "53535361-5361-4561-8561-535353545361";

let suClient: Client;
let vaults: VaultsService;
let treasuryAccounts: AccountService;
let cashAccountId = "";
let cashGlId = "";
let counterGlId = "";

beforeAll(async () => {
  await setupAccountingFixture();
  suClient = await su();
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W60v (vaults)', 'المستأجر الخزائن', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W60V],
  );

  const audit = new AuditService(new DrizzleAuditStore());
  const posting = new PostingService(audit, new PartnerSubledgerService());
  treasuryAccounts = new AccountService(audit);
  vaults = new VaultsService(audit, posting);

  await withTenant(TENANT_W60V, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { findAccountByCode } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const cash = await findAccountByCode("1111");
    const counter = await findAccountByCode("5900");
    if (cash === undefined || counter === undefined) {
      throw new Error("W60v fixture accounts missing");
    }
    cashGlId = cash.id;
    counterGlId = counter.id;

    // The fiscal year (the posting engine's own period validation).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    // The box's account (the ledger face's host).
    const opened = await treasuryAccounts.open({
      name: "W60v Main Cash",
      nameAr: "الصندوق الرئيسي",
      type: "CASH",
      accountId: cashGlId,
      branchId: null,
      currencyCode: "SAR",
      actorId: ACTOR,
    });
    cashAccountId = opened.id;
  });
});

describe("PHASE-053 W-60 — THE REGISTER (T-07: the safes with custody)", () => {
  it("creates the vault with the bilingual pair; the code shape is typed; the list returns it", async () => {
    const created = await withTenant(TENANT_W60V, () =>
      vaults.create(ACTOR, {
        code: "W60V-001",
        name: "Main safe",
        nameAr: "الخزنة الرئيسية",
        location: "HQ floor 1",
        note: "the register's first safe",
      }),
    );
    expect(created.status).toBe("ACTIVE");
    expect(created.nameAr).toBe("الخزنة الرئيسية");
    expect(created.custodianEmployeeId).toBeNull();

    const list = await withTenant(TENANT_W60V, () => vaults.list({}));
    expect(list.some((row) => row.id === created.id)).toBe(true);

    await expect(
      withTenant(TENANT_W60V, () =>
        vaults.create(ACTOR, { code: "bad code!", name: "x", nameAr: "س" }),
      ),
    ).rejects.toBeInstanceOf(VaultInputInvalidError);
    await expect(
      withTenant(TENANT_W60V, () =>
        vaults.create(ACTOR, { code: "W60V-BAD", name: "x", nameAr: "" }),
      ),
    ).rejects.toBeInstanceOf(VaultInputInvalidError);
  });

  it("THE UNKNOWN VAULT: the A7-parity not-found is typed (unknown-vs-foreign identical)", async () => {
    await expect(
      withTenant(TENANT_W60V, () => vaults.get("00000000-0000-4000-8000-000000000061")),
    ).rejects.toBeInstanceOf(VaultNotFoundError);
  });
});

describe("PHASE-053 W-60 — THE TRANSACTIONS + THE LEDGER FACE (T-08: the multi-currency boxes)", () => {
  it("records IN then OUT with the ledger face: the movement rides cash_movements with source 'vault_transaction' AND its journal (INV-019 holds)", async () => {
    const created = await withTenant(TENANT_W60V, () =>
      vaults.create(ACTOR, { code: "W60V-BOX", name: "The box", nameAr: "الصندوق" }),
    );

    const inflow = await withTenant(TENANT_W60V, () =>
      vaults.recordTransaction(ACTOR, {
        vaultId: created.id,
        direction: "IN",
        cashAccountId,
        counterAccountId: counterGlId,
        amount: "5000.0000",
        valueDate: "2026-10-15",
        memo: "opening float funded",
        memoAr: "تمويل العهدة الافتتاحية",
      }),
    );
    expect(inflow.direction).toBe("IN");
    expect(inflow.currencyCode).toBe("SAR");
    expect(inflow.exchangeRate).toBe("1.00000000");
    expect(inflow.baseAmount).toBe("5000.0000");
    expect(inflow.sourceType).toBe("vault_transaction");
    expect(inflow.sourceId).toBe(inflow.id); // THE SELF-SOURCED PAIR

    // THE LEDGER FACE: the movement landed with the widening's member.
    const faces = await withTenant(TENANT_W60V, () =>
      vaultsStore.vaultLedgerFaceMovements(inflow.id),
    );
    expect(faces.length).toBe(1);
    expect(faces[0]!.cashAccountId).toBe(cashAccountId);
    expect(faces[0]!.direction).toBe("IN");
    expect(faces[0]!.baseAmount).toBe("5000.0000");

    const outflow = await withTenant(TENANT_W60V, () =>
      vaults.recordTransaction(ACTOR, {
        vaultId: created.id,
        direction: "OUT",
        cashAccountId,
        counterAccountId: counterGlId,
        amount: "1200.0000",
        valueDate: "2026-10-16",
      }),
    );
    expect(outflow.baseAmount).toBe("1200.0000");

    // INV-019 ON THE BOX'S ACCOUNT (the invariant holds by construction):
    // GL base balance == Σ movements — the seeded-drift detector's own law.
    const account = await withTenant(TENANT_W60V, () =>
      treasuryStore.findCashAccountById(cashAccountId),
    );
    expect(account).toBeDefined();
    const gl = await withTenant(TENANT_W60V, () =>
      treasuryStore.glBaseBalanceAsOf(account!.accountId, "2026-12-31"),
    );
    const movements = await withTenant(TENANT_W60V, () =>
      treasuryStore.movementBalance(cashAccountId, "2026-12-31"),
    );
    expect(gl).toBe(movements); // 5000 − 1200 = 3800 both faces

    // THE MULTI-CURRENCY BOX BALANCE: SAR 3800 exact.
    const balances = await withTenant(TENANT_W60V, () => vaults.balances(created.id));
    const sar = balances.find((row) => row.currencyCode === "SAR");
    expect(sar).toBeDefined();
    expect(sar!.amount).toBe("3800.0000");
    expect(sar!.baseAmount).toBe("3800.0000");
  });

  it("the FOREIGN-CURRENCY box row: USD lands at its own rate, the balances keep both currency faces", async () => {
    const created = await withTenant(TENANT_W60V, () =>
      vaults.create(ACTOR, { code: "W60V-FX", name: "FX box", nameAr: "صندوق العملات" }),
    );
    await withTenant(TENANT_W60V, () =>
      vaults.recordTransaction(ACTOR, {
        vaultId: created.id,
        direction: "IN",
        cashAccountId,
        counterAccountId: counterGlId,
        amount: "100.0000",
        currencyCode: "USD",
        exchangeRate: "3.75000000",
        valueDate: "2026-10-17",
      }),
    );
    const balances = await withTenant(TENANT_W60V, () => vaults.balances(created.id));
    const usd = balances.find((row) => row.currencyCode === "USD");
    expect(usd).toBeDefined();
    expect(usd!.amount).toBe("100.0000");
    expect(usd!.baseAmount).toBe("375.0000");
  });

  it("THE TYPED FLOORS: a non-positive amount, a foreign currency without its rate, an unknown counter — all refuse typed", async () => {
    const created = await withTenant(TENANT_W60V, () =>
      vaults.create(ACTOR, { code: "W60V-FLOOR", name: "Floors", nameAr: "الحدود" }),
    );
    await expect(
      withTenant(TENANT_W60V, () =>
        vaults.recordTransaction(ACTOR, {
          vaultId: created.id,
          direction: "IN",
          cashAccountId,
          counterAccountId: counterGlId,
          amount: "0.0000",
          valueDate: "2026-10-15",
        }),
      ),
    ).rejects.toBeInstanceOf(InvalidAmountError);
    await expect(
      withTenant(TENANT_W60V, () =>
        vaults.recordTransaction(ACTOR, {
          vaultId: created.id,
          direction: "IN",
          cashAccountId,
          counterAccountId: counterGlId,
          amount: "100.0000",
          currencyCode: "USD",
          valueDate: "2026-10-15",
        }),
      ),
    ).rejects.toBeInstanceOf(TreasuryFxRateRequiredError);
    await expect(
      withTenant(TENANT_W60V, () =>
        vaults.recordTransaction(ACTOR, {
          vaultId: created.id,
          direction: "IN",
          cashAccountId,
          counterAccountId: "00000000-0000-4000-8000-000000000062",
          amount: "100.0000",
          valueDate: "2026-10-15",
        }),
      ),
    ).rejects.toBeInstanceOf(VaultInputInvalidError);
  });

  it("THE STATE LAW: a CLOSED vault receives no movements and never re-closes — both refusals typed", async () => {
    const created = await withTenant(TENANT_W60V, () =>
      vaults.create(ACTOR, { code: "W60V-CLOSE", name: "Closable", nameAr: "قابلة للإقفال" }),
    );
    const closed = await withTenant(TENANT_W60V, () => vaults.close(ACTOR, created.id, "decommissioned"));
    expect(closed.status).toBe("CLOSED");

    await expect(
      withTenant(TENANT_W60V, () =>
        vaults.recordTransaction(ACTOR, {
          vaultId: created.id,
          direction: "IN",
          cashAccountId,
          counterAccountId: counterGlId,
          amount: "100.0000",
          valueDate: "2026-10-15",
        }),
      ),
    ).rejects.toBeInstanceOf(VaultStateError);
    await expect(
      withTenant(TENANT_W60V, () => vaults.close(ACTOR, created.id, "again")),
    ).rejects.toBeInstanceOf(VaultStateError);
  });
});
