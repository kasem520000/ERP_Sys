import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ACTOR, setupAccountingFixture, su, withTenant } from "../accounting/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { PettyCashGuard } from "../../modules/treasury/application/petty-cash-service";
import { AccountService } from "../../modules/treasury/application/account-service";
import { TransferService } from "../../modules/treasury/application/transfer-service";
import { TransferClearingError } from "../../modules/treasury/domain/treasury-errors";
import * as treasuryStore from "../../modules/treasury/infrastructure/treasury.store";

/**
 * PHASE-053 (W-60 — T-06) — THE TRANSFERS' CLEARING LEG DB SPEC (the
 * acceptance #8 transfers arms over real PostgreSQL 16 through the REAL
 * services — the journals through the REAL posting engine, the
 * movements through the REAL transfer machinery extended):
 *
 * - THE DISPATCH (post with viaClearing): DR IN_TRANSIT_CLEARING (A) ·
 *   CR CASH(src) A — the money leaves the source into the
 *   purpose-mapped CoA slot; ONE movement (OUT A from source — INV-019
 *   holds); the destination's receipt PENDING (no IN movement);
 * - THE OUTSTANDING NETTING READ: the open legs — the in-transit
 *   account's journal lines per transfer, Σ(DR − CR) > 0 (the LEDGER
 *   is the truth, never a stored counter);
 * - THE SETTLEMENT: DR CASH(dest) (A−F) · [DR BANK_CHARGES F] ·
 *   CR IN_TRANSIT_CLEARING A — the money arrives; the fee posts at
 *   arrival; ONE movement (IN (A−F) to destination); the outstanding
 *   empties;
 * - INV-019 ON BOTH ACCOUNTS after the full cycle (GL base balance ==
 *   Σ movements);
 * - THE TYPED REFUSALS: the double-settle, the settle of a
 *   direct-posted transfer (no open leg), the settle of a DRAFT — all
 *   TRANSFER_CLEARING_INVALID.
 */

const TENANT_W60C = "53535363-5363-4563-8563-535353545363";

let suClient: Client;
let accounts: AccountService;
let transfers: TransferService;
let srcId = "";
let dstId = "";

beforeAll(async () => {
  await setupAccountingFixture();
  suClient = await su();
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W60c (clearing)', 'المستأجر المقاصة', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W60C],
  );

  const audit = new AuditService(new DrizzleAuditStore());
  const posting = new PostingService(audit, new PartnerSubledgerService());
  accounts = new AccountService(audit);
  transfers = new TransferService(audit, posting, new NumberingService(audit), new PettyCashGuard(audit));

  await withTenant(TENANT_W60C, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertAccountPurpose } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { findAccountByCode, findActivePurpose } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );

    // THE IN-TRANSIT CLEARING PURPOSE — the purpose-mapped CoA slot
    // (the tenant maps it; the engine resolves fail-closed). A
    // dedicated 1260 "cash in transit" child under the OTHER CURRENT
    // ASSETS group (1150 — the funds-between-accounts class).
    if ((await findActivePurpose("IN_TRANSIT_CLEARING")) === undefined) {
      const parent = await findAccountByCode("1150");
      if (parent === undefined) throw new Error("W60c parent 1150 missing");
      const { CoaService } = await import("../../modules/accounting/application/coa-service");
      const coa = new CoaService(audit);
      let slot = await findAccountByCode("1260");
      if (slot === undefined) {
        slot = await coa.create(ACTOR, {
          code: "1260",
          name: "Cash in transit",
          nameAr: "نقدية في الطريق",
          type: "ASSET",
          parentId: parent.id,
          currencyCode: null,
          isGroup: false,
        });
      }
      await insertAccountPurpose({
        purposeKey: "IN_TRANSIT_CLEARING",
        accountId: slot.id,
        activeFrom: "2025-12-01",
      });
    }

    // The fiscal year (the posting engine's own period validation).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    // Two treasury accounts (distinct GLs — the 1:1 law).
    const cash = await findAccountByCode("1111");
    const bank = await findAccountByCode("1121");
    if (cash === undefined || bank === undefined) throw new Error("W60c accounts missing");
    const src = await accounts.open({
      name: "W60c Cash source",
      nameAr: "مصدر النقد",
      type: "CASH",
      accountId: cash.id,
      branchId: null,
      currencyCode: "SAR",
      actorId: ACTOR,
    });
    const dst = await accounts.open({
      name: "W60c Bank dest",
      nameAr: "بنك المقصد",
      type: "BANK",
      accountId: bank.id,
      branchId: null,
      currencyCode: "SAR",
      actorId: ACTOR,
    });
    srcId = src.id;
    dstId = dst.id;
  });
});

describe("PHASE-053 W-60 — THE IN-TRANSIT CLEARING LEGS (T-06)", () => {
  it("THE DISPATCH: the clearing-mode post lands the in-transit leg; the outstanding read carries it; the destination's receipt is PENDING", async () => {
    const created = await withTenant(TENANT_W60C, () =>
      transfers.create({
        fromAccountId: srcId,
        toAccountId: dstId,
        currencyCode: "SAR",
        amount: "10000.0000",
        feeAmount: "25.0000",
        exchangeRate: null,
        valueDate: "2026-10-20",
        reference: "W60c clearing dispatch",
        description: "Cheque deposit (in transit)",
        descriptionAr: "إيداع شيك (في الطريق)",
        actorId: ACTOR,
      }),
    );
    const posted = await withTenant(TENANT_W60C, () =>
      transfers.post(created.id, ACTOR, { viaClearing: true }),
    );
    expect(posted.viaClearing).toBe(true);
    expect(posted.transferNo).toMatch(/^TRF-/);

    const row = await withTenant(TENANT_W60C, () => transfers.find(created.id));
    expect(row.status).toBe("POSTED");

    // ONE movement OUT on the source; the destination's receipt PENDING.
    const srcMovements = await withTenant(TENANT_W60C, () =>
      treasuryStore.listMovements({ cashAccountId: srcId, limit: 50 }),
    );
    const outLegs = srcMovements.filter((m) => m.sourceId === created.id);
    expect(outLegs.length).toBe(1);
    expect(outLegs[0]!.direction).toBe("OUT");
    expect(outLegs[0]!.baseAmount).toBe("10000.0000");
    const dstMovements = await withTenant(TENANT_W60C, () =>
      treasuryStore.listMovements({ cashAccountId: dstId, limit: 50 }),
    );
    expect(dstMovements.filter((m) => m.sourceId === created.id).length).toBe(0);

    // THE OUTSTANDING NETTING READ: the open leg carries the full
    // dispatched base (the ledger's own truth).
    const outstanding = await withTenant(TENANT_W60C, () => transfers.clearingOutstanding());
    const mine = outstanding.find((row) => row.transferId === created.id);
    expect(mine).toBeDefined();
    expect(mine!.outstandingBase).toBe("10000.0000");
    expect(mine!.fromName).toBe("W60c Cash source");
    expect(mine!.toName).toBe("W60c Bank dest");
  });

  it("THE SETTLEMENT: the money arrives (the destination's receipt + the fee at arrival + the in-transit CR); the outstanding empties; INV-019 holds on both accounts", async () => {
    const list = await withTenant(TENANT_W60C, () =>
      transfers.list({ status: "POSTED", limit: 10 }),
    );
    const clearingTransfer = list.find((row) => row.reference === "W60c clearing dispatch")!;

    const settled = await withTenant(TENANT_W60C, () =>
      transfers.settleClearing({ id: clearingTransfer.id, settleDate: "2026-10-23", actorId: ACTOR }),
    );
    expect(settled.idempotentReplay).toBe(false);
    expect(settled.journalEntryId).toBeTruthy();

    // The destination's receipt landed: IN (A − F) at the settle date.
    const dstMovements = await withTenant(TENANT_W60C, () =>
      treasuryStore.listMovements({ cashAccountId: dstId, limit: 50 }),
    );
    const inLeg = dstMovements.find((m) => m.sourceId === clearingTransfer.id);
    expect(inLeg).toBeDefined();
    expect(inLeg!.direction).toBe("IN");
    expect(inLeg!.baseAmount).toBe("9975.0000"); // 10000 − 25

    // THE OUTSTANDING READ EMPTIES (fully settled).
    const outstanding = await withTenant(TENANT_W60C, () => transfers.clearingOutstanding());
    expect(outstanding.find((row) => row.transferId === clearingTransfer.id)).toBeUndefined();

    // INV-019 ON BOTH ACCOUNTS (GL == Σ movements — the invariant the
    // clearing cycle must preserve end to end).
    for (const accountId of [srcId, dstId]) {
      const account = await withTenant(TENANT_W60C, () =>
        treasuryStore.findCashAccountById(accountId),
      );
      const gl = await withTenant(TENANT_W60C, () =>
        treasuryStore.glBaseBalanceAsOf(account!.accountId, "2026-12-31"),
      );
      const movements = await withTenant(TENANT_W60C, () =>
        treasuryStore.movementBalance(accountId, "2026-12-31"),
      );
      expect(gl).toBe(movements);
    }

    // THE TYPED REFUSALS: the double-settle (no open leg anymore).
    await expect(
      withTenant(TENANT_W60C, () =>
        transfers.settleClearing({ id: clearingTransfer.id, settleDate: "2026-10-24", actorId: ACTOR }),
      ),
    ).rejects.toBeInstanceOf(TransferClearingError);
  });

  it("THE DIRECT-POSTED TRANSFER has no clearing leg — the settle refuses typed; the direct G-12 shape is unchanged", async () => {
    const created = await withTenant(TENANT_W60C, () =>
      transfers.create({
        fromAccountId: srcId,
        toAccountId: dstId,
        currencyCode: "SAR",
        amount: "500.0000",
        feeAmount: "0.0000",
        exchangeRate: null,
        valueDate: "2026-10-21",
        reference: "W60c direct",
        description: "Direct transfer",
        descriptionAr: "تحويل مباشر",
        actorId: ACTOR,
      }),
    );
    await withTenant(TENANT_W60C, () => transfers.post(created.id, ACTOR));
    const row = await withTenant(TENANT_W60C, () => transfers.find(created.id));
    expect(row.status).toBe("POSTED");

    await expect(
      withTenant(TENANT_W60C, () =>
        transfers.settleClearing({ id: created.id, settleDate: "2026-10-22", actorId: ACTOR }),
      ),
    ).rejects.toBeInstanceOf(TransferClearingError);
  });

  it("THE DRAFT TRANSFER refuses its settle typed (only a POSTED transfer settles)", async () => {
    const created = await withTenant(TENANT_W60C, () =>
      transfers.create({
        fromAccountId: srcId,
        toAccountId: dstId,
        currencyCode: "SAR",
        amount: "300.0000",
        feeAmount: "0.0000",
        exchangeRate: null,
        valueDate: "2026-10-22",
        reference: "W60c draft",
        description: "Never posted",
        descriptionAr: "لم يُرحّل",
        actorId: ACTOR,
      }),
    );
    await expect(
      withTenant(TENANT_W60C, () =>
        transfers.settleClearing({ id: created.id, settleDate: "2026-10-23", actorId: ACTOR }),
      ),
    ).rejects.toBeInstanceOf(TransferClearingError);
  });
});
