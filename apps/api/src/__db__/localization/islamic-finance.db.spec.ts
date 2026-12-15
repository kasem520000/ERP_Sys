import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_B } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import {
  IslamicFinanceInvalidError,
  IslamicFinanceSodError,
  IslamicFinanceStateError,
} from "../../modules/localization/domain/localization-errors";
import { IslamicFinanceService } from "../../modules/localization/application/islamic-finance-service";

/**
 * PHASE-063 (W-238 — T-08) `islamic-finance.db.spec` — THE INSTRUMENT
 * LIFECYCLE ACCEPTANCE (the phase doc §6 criterion 5's first half —
 * "a Murabaha contract walkthrough proves zero interest postings: cost
 * + fixed markup receivable + installment schedule → every journal
 * set satisfies G-79"; the G-79 golden invariant itself is pinned by
 * the companion `islamic-finance-g79.db.spec`, ATOMIC with this
 * wave's writer), proven through the REAL service + the REAL standing
 * engine on a real embedded PostgreSQL 16 at the migrated head
 * (schema_version 231 — the 0230 registers):
 *
 * - L1 THE PRODUCT BOARD: the template create with the THREE
 *   pairwise-distinct ACTIVE postable account refs (G-79's own shape
 *   — the colliding refs + the non-postable account are the typed
 *   refusals), the metadata patch, the retire move, and the retired
 *   template never authors a contract;
 * - L2 THE AUTHORING ACT: the draft contract + the DERIVED installment
 *   schedule at the SQL floor (every installment total = cost +
 *   markup — the 0230 CHECK's own identity; Σ = the contract's cost +
 *   markup EXACTLY), the created_by stamp (the SoD register anchor),
 *   the duplicate contract_no + unknown-customer refusals;
 * - L3 THE SoD REFUSAL: the creator's own post attempt refuses typed
 *   ISLAMIC_FINANCE_SOD_REFUSED with ZERO residue (no journal entry
 *   at the source key; the register stays draft);
 * - L4 THE POSTING ACT: a DIFFERENT poster posts the ONE recognition
 *   journal through the standing engine (DR the designated
 *   markup-receivable at cost + fixed markup · CR the designated
 *   cost · CR the designated Islamic-finance-profit — balanced, the
 *   partner stamp on the receivable line, the source chain complete),
 *   the contract flips active with the SoD stamps (posted_by ≠
 *   created_by + posted_at), and the CONVERGED REPLAY re-posts to
 *   the SAME entry (INV-013) with zero new ledger effects;
 * - L5 THE SETTLE ACT: the installments flip paid with paid_on, the
 *   settle posts NO journal (the fixed markup was recognized ONCE at
 *   the post — never re-valued with time), the LAST settle flips the
 *   contract active → completed, and the already-paid re-settle
 *   converges;
 * - L6 THE RLS ISOLATION: the tenants' registers never cross (the
 *   B-scoped reads stay empty while the su client proves A's rows
 *   exist).
 */

const TENANT_IF = "66666666-6666-6666-6666-666666666666";
const IF_AUTHOR = "66666666-0000-4000-8000-0000000000a1";
const IF_POSTER = "66666666-0000-4000-8000-0000000000a2";
const IF_CUSTOMER = "66666666-1000-4000-8000-0000000000c1";
const IF_ACC_COST = "66666666-2000-4000-8000-000000000001";
const IF_ACC_RECV = "66666666-2000-4000-8000-000000000002";
const IF_ACC_PROFIT = "66666666-2000-4000-8000-000000000003";
const IF_ACC_BLOCKED = "66666666-2000-4000-8000-000000000004";
const IF_FY2026 = "66666666-3000-4000-8000-0000000000f1";

const audit = new AuditService(new DrizzleAuditStore());
const islamicFinance = new IslamicFinanceService(
  audit,
  new PostingService(audit, new PartnerSubledgerService()),
);

let suClient: Client;
let productId = "";
let contractId = "";

async function seedPeriods(
  su: Client,
  fiscalYearId: string,
  year: number,
): Promise<void> {
  for (let month = 1; month <= 12; month += 1) {
    const start = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    await su.query(
      `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
       VALUES ($1, $2, $3, $4, 'REGULAR', $5, $6, 'OPEN')`,
      [
        generateUuidV7(),
        TENANT_IF,
        fiscalYearId,
        `${year}-${String(month).padStart(2, "0")}`,
        start,
        end,
      ],
    );
  }
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su as never);
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant IF (islamic finance)', 'مستأجر التمويل الإسلامي', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_IF],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'if-author@fixture.test', 'IF Author (owner)', 'x', 'ACTIVE'),
       ($2, 'if-poster@fixture.test', 'IF Poster (accountant)', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [IF_AUTHOR, IF_POSTER],
  );
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name) VALUES
       ($1, $2, 'CUSTOMER', 'IF-CUST-01', 'Murabaha customer')
     ON CONFLICT (id) DO NOTHING`,
    [IF_CUSTOMER, TENANT_IF],
  );
  // The three designated accounts (G-79's own shape — pairwise
  // distinct, ACTIVE, postable leaves) + the deliberately BLOCKED one
  // (a group node — is_postable false) for the L1 refusal arm.
  await su.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable) VALUES
       ($1, $7, '1160', 'Murabaha goods (cost)', 'بضاعة المرابحة', 'ASSET', true),
       ($2, $7, '1170', 'Islamic-finance receivable', 'مديونية التمويل الإسلامي', 'ASSET', true),
       ($3, $7, '4310', 'Islamic-finance profit', 'أرباح التمويل الإسلامي', 'REVENUE', true),
       ($4, $7, '9990', 'Blocked group node', 'عقد مجمّع', 'ASSET', false),
       ($5, $7, '1180', 'Tawarruq goods (cost)', 'بضاعة التورق', 'ASSET', true),
       ($6, $7, '4320', 'Tawarruq profit', 'أرباح التورق', 'REVENUE', true)
     ON CONFLICT (id) DO NOTHING`,
    [
      IF_ACC_COST,
      IF_ACC_RECV,
      IF_ACC_PROFIT,
      IF_ACC_BLOCKED,
      "66666666-2000-4000-8000-000000000005",
      "66666666-2000-4000-8000-000000000006",
      TENANT_IF,
    ],
  );
  await su.query(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date) VALUES
       ($1, $2, 'IF-FY2026', '2026-01-01', '2026-12-31')
     ON CONFLICT (id) DO NOTHING`,
    [IF_FY2026, TENANT_IF],
  );
  await seedPeriods(su, IF_FY2026, 2026);
  await su.end();
  suClient = await superuserClient();
});

describe("PHASE-063 W-238 L1 — the product board (the template pack)", () => {
  it("create + list + patch + retire through the REAL service; the pairwise-distinct + postable floors refuse typed", async () => {
    // The colliding refs (G-79's own shape floor).
    await withTenant(TENANT_IF, async () => {
      await expect(
        islamicFinance.createProduct(
          {
            code: "IF-MUR-01",
            name: "Murabaha template",
            nameAr: "قالب المرابحة",
            structure: "murabaha",
            costAccountId: IF_ACC_COST,
            markupReceivableAccountId: IF_ACC_COST,
            profitAccountId: IF_ACC_PROFIT,
            note: null,
            noteAr: null,
          },
          IF_AUTHOR,
        ),
      ).rejects.toBeInstanceOf(IslamicFinanceInvalidError);
      // The non-postable account (a group node) is the typed refusal.
      await expect(
        islamicFinance.createProduct(
          {
            code: "IF-MUR-01",
            name: "Murabaha template",
            nameAr: null,
            structure: "murabaha",
            costAccountId: IF_ACC_BLOCKED,
            markupReceivableAccountId: IF_ACC_RECV,
            profitAccountId: IF_ACC_PROFIT,
            note: null,
            noteAr: null,
          },
          IF_AUTHOR,
        ),
      ).rejects.toBeInstanceOf(IslamicFinanceInvalidError);
      // The green create.
      const product = await islamicFinance.createProduct(
        {
          code: "IF-MUR-01",
          name: "Murabaha template",
          nameAr: "قالب المرابحة",
          structure: "murabaha",
          costAccountId: IF_ACC_COST,
          markupReceivableAccountId: IF_ACC_RECV,
          profitAccountId: IF_ACC_PROFIT,
          note: null,
          noteAr: null,
        },
        IF_AUTHOR,
      );
      productId = product.id;
      expect(product.status).toBe("active");
      expect(product.structure).toBe("murabaha");
      // The duplicate code is the typed refusal (the board's codes are
      // tenant-unique).
      await expect(
        islamicFinance.createProduct(
          {
            code: "IF-MUR-01",
            name: "Duplicate",
            nameAr: null,
            structure: "murabaha",
            costAccountId: IF_ACC_COST,
            markupReceivableAccountId: IF_ACC_RECV,
            profitAccountId: IF_ACC_PROFIT,
            note: null,
            noteAr: null,
          },
          IF_AUTHOR,
        ),
      ).rejects.toBeInstanceOf(IslamicFinanceInvalidError);
      // The metadata patch.
      const patched = await islamicFinance.updateProduct(
        product.id,
        { name: "Murabaha template (amended)", note: "The board's own label" },
        IF_AUTHOR,
      );
      expect(patched.name).toBe("Murabaha template (amended)");
      expect(patched.note).toBe("The board's own label");
      expect(patched.version).toBeGreaterThan(product.version);
      // The board lists its row.
      const board = await islamicFinance.listProducts({ structure: "murabaha" });
      expect(board.map((row) => row.code)).toContain("IF-MUR-01");
    });
  });

  it("the retired template never authors a contract (the board's own close)", async () => {
    await withTenant(TENANT_IF, async () => {
      const retired = await islamicFinance.retireProduct(productId, IF_AUTHOR);
      expect(retired.status).toBe("retired");
      await expect(
        islamicFinance.authorContract(
          {
            contractNo: "IFC-RETIRE-PROBE",
            customerId: IF_CUSTOMER,
            productId: productId,
            costAmount: "100.0000",
            markupAmount: "10.0000",
            installmentCount: 1,
            startDate: "2026-02-01",
            note: null,
            noteAr: null,
          },
          IF_AUTHOR,
        ),
      ).rejects.toBeInstanceOf(IslamicFinanceStateError);
      // Re-retire is the typed state refusal (the frozen machine).
      await expect(islamicFinance.retireProduct(productId, IF_AUTHOR)).rejects.toBeInstanceOf(
        IslamicFinanceStateError,
      );
    });
    // Re-activate the template for the L2 lifecycle (a fresh template
    // row — the retired one is history, the honest path).
    await withTenant(TENANT_IF, async () => {
      const fresh = await islamicFinance.createProduct(
        {
          code: "IF-MUR-02",
          name: "Murabaha template (lifecycle)",
          nameAr: null,
          structure: "murabaha",
          costAccountId: IF_ACC_COST,
          markupReceivableAccountId: IF_ACC_RECV,
          profitAccountId: IF_ACC_PROFIT,
          note: null,
          noteAr: null,
        },
        IF_AUTHOR,
      );
      productId = fresh.id;
    });
  });
});

describe("PHASE-063 W-238 L2 — the authoring act (the draft + the derived schedule)", () => {
  it("the draft contract carries the DERIVED schedule at the SQL floor: every installment total = cost + markup · Σ = 115,000.0000 EXACTLY · the created_by stamp", async () => {
    await withTenant(TENANT_IF, async () => {
      const contract = await islamicFinance.authorContract(
        {
          contractNo: "IFC-2026-001",
          customerId: IF_CUSTOMER,
          productId: productId,
          costAmount: "100000.0000",
          markupAmount: "15000.0000",
          installmentCount: 6,
          startDate: "2026-01-15",
          note: null,
          noteAr: null,
        },
        IF_AUTHOR,
      );
      contractId = contract.id;
      expect(contract.status).toBe("draft");
      expect(contract.createdBy).toBe(IF_AUTHOR);
      expect(contract.postedBy).toBeNull();
      expect(contract.postedAt).toBeNull();
      const installments = await islamicFinance.listInstallments(contract.id);
      expect(installments).toHaveLength(6);
      const totalSum = installments.reduce(
        (sum, row) => sum + Number.parseFloat(row.totalAmount),
        0,
      );
      expect(totalSum).toBeCloseTo(115_000, 10);
      // THE MURABAHA IDENTITY at every row (the 0230 CHECK's own
      // floor, proven by the read).
      for (const row of installments) {
        expect(
          Number.parseFloat(row.costAmount) + Number.parseFloat(row.markupAmount),
        ).toBeCloseTo(Number.parseFloat(row.totalAmount), 10);
        expect(row.status).toBe("scheduled");
        expect(row.paidOn).toBeNull();
      }
      // The remainder law: the last installment carries the exact
      // remainder (5 × 19,166.6667 + 19,166.6665).
      expect(installments[5]!.totalAmount).toBe("19166.6665");
      expect(installments[0]!.dueDate).toBe("2026-02-15");
      // The duplicate contract_no + the unknown customer refuse typed.
      await expect(
        islamicFinance.authorContract(
          {
            contractNo: "IFC-2026-001",
            customerId: IF_CUSTOMER,
            productId: productId,
            costAmount: "1.0000",
            markupAmount: "0.0000",
            installmentCount: 1,
            startDate: "2026-02-01",
            note: null,
            noteAr: null,
          },
          IF_AUTHOR,
        ),
      ).rejects.toBeInstanceOf(IslamicFinanceInvalidError);
      await expect(
        islamicFinance.authorContract(
          {
            contractNo: "IFC-2026-X",
            customerId: "11111111-1111-4111-8111-111111111111",
            productId: productId,
            costAmount: "1.0000",
            markupAmount: "0.0000",
            installmentCount: 1,
            startDate: "2026-02-01",
            note: null,
            noteAr: null,
          },
          IF_AUTHOR,
        ),
      ).rejects.toBeInstanceOf(IslamicFinanceInvalidError);
    });
  });
});

describe("PHASE-063 W-238 L3 — THE SoD REFUSAL (the phase doc's own law: creator ≠ poster)", () => {
  it("the creator's own post attempt refuses typed with ZERO residue (no journal at the source key; the register stays draft)", async () => {
    await withTenant(TENANT_IF, async () => {
      await expect(islamicFinance.postContract(contractId, IF_AUTHOR)).rejects.toBeInstanceOf(
        IslamicFinanceSodError,
      );
    });
    const residue = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_entries
       WHERE tenant_id = $1 AND source_type = 'islamic_finance_contract' AND source_id = $2`,
      [TENANT_IF, contractId],
    );
    expect(residue.rows[0]!.n).toBe("0");
    const contract = await withTenant(TENANT_IF, () => islamicFinance.getContract(contractId));
    expect(contract.status).toBe("draft");
    expect(contract.postedBy).toBeNull();
  });
});

describe("PHASE-063 W-238 L4 — THE POSTING ACT (the recognition journal through the standing engine)", () => {
  it("a DIFFERENT poster posts the ONE balanced journal + the SoD stamps land; the CONVERGED REPLAY returns the SAME entry with zero new ledger effects", async () => {
    // L3 left the contract draft; the accountant posts it.
    const first = await withTenant(TENANT_IF, () =>
      islamicFinance.postContract(contractId, IF_POSTER),
    );
    expect(first.contract.status).toBe("active");
    expect(first.contract.postedBy).toBe(IF_POSTER);
    expect(first.contract.postedAt).not.toBeNull();
    // The SoD stamps: the poster is NEVER the creator.
    expect(first.contract.postedBy).not.toBe(first.contract.createdBy);
    expect(first.journalEntryId).toBeTruthy();

    // The journal set: ONE entry, balanced, the three designated
    // accounts, the partner stamp on the receivable line.
    const entries = await suClient.query<{
      id: string;
      entry_no: string;
      status: string;
      source_type: string;
      source_id: string;
      operation: string;
    }>(
      `SELECT id, entry_no, status, source_type, source_id, operation
       FROM journal_entries
       WHERE tenant_id = $1 AND source_type = 'islamic_finance_contract' AND source_id = $2`,
      [TENANT_IF, contractId],
    );
    expect(entries.rows).toHaveLength(1);
    const entry = entries.rows[0]!;
    expect(entry.operation).toBe("post");
    expect(entry.status).toBe("POSTED");
    expect(entry.entry_no).toMatch(/^JE-/); // the engine's own numbering
    expect(entry.id).toBe(first.journalEntryId);

    const lines = await suClient.query<{
      account_id: string;
      direction: string;
      amount: string;
      base_amount: string;
      partner_id: string | null;
    }>(
      `SELECT account_id, direction, amount::text AS amount, base_amount::text AS base_amount, partner_id
       FROM journal_lines WHERE tenant_id = $1 AND journal_entry_id = $2 ORDER BY line_no`,
      [TENANT_IF, entry.id],
    );
    expect(lines.rows).toHaveLength(3);
    const [receivable, cost, profit] = lines.rows;
    expect(receivable!.account_id).toBe(IF_ACC_RECV);
    expect(receivable!.direction).toBe("DEBIT");
    expect(receivable!.amount).toBe("115000.0000");
    expect(receivable!.partner_id).toBe(IF_CUSTOMER); // the customer subledger stamp
    expect(cost!.account_id).toBe(IF_ACC_COST);
    expect(cost!.direction).toBe("CREDIT");
    expect(cost!.amount).toBe("100000.0000");
    expect(profit!.account_id).toBe(IF_ACC_PROFIT);
    expect(profit!.direction).toBe("CREDIT");
    expect(profit!.amount).toBe("15000.0000");
    // Balanced in document + base currency (the engine's own loop).
    const debits = lines.rows
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number.parseFloat(line.base_amount), 0);
    const credits = lines.rows
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number.parseFloat(line.base_amount), 0);
    expect(debits).toBeCloseTo(credits, 10);

    // THE CONVERGED REPLAY: a re-post (the racing/retry shape) returns
    // the SAME entry id — INV-013 idempotence; zero new lines.
    const replay = await withTenant(TENANT_IF, () =>
      islamicFinance.postContract(contractId, IF_POSTER),
    );
    expect(replay.journalEntryId).toBe(first.journalEntryId);
    const lineCount = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_lines
       WHERE tenant_id = $1 AND journal_entry_id = $2`,
      [TENANT_IF, entry.id],
    );
    expect(lineCount.rows[0]!.n).toBe("3");
    // The ACTIVE contract never cancels through this machine (the
    // reversals-only undo law).
    await expect(
      withTenant(TENANT_IF, () => islamicFinance.cancelContract(contractId, IF_AUTHOR)),
    ).rejects.toBeInstanceOf(IslamicFinanceStateError);
  });

  it("the draft abort cancels a DRAFT contract (with its schedule) — never a delete", async () => {
    const cancelled = await withTenant(TENANT_IF, async () => {
      const draft = await islamicFinance.authorContract(
        {
          contractNo: "IFC-2026-ABORT",
          customerId: IF_CUSTOMER,
          productId: productId,
          costAmount: "500.0000",
          markupAmount: "50.0000",
          installmentCount: 2,
          startDate: "2026-03-01",
          note: null,
          noteAr: null,
        },
        IF_AUTHOR,
      );
      const aborted = await islamicFinance.cancelContract(draft.id, IF_AUTHOR);
      expect(aborted.status).toBe("cancelled");
      const schedule = await islamicFinance.listInstallments(draft.id);
      expect(schedule.map((row) => row.status)).toEqual(["cancelled", "cancelled"]);
      return aborted;
    });
    expect(cancelled.status).toBe("cancelled");
  });
});

describe("PHASE-063 W-238 L5 — THE SETTLE ACT (the deferred schedule)", () => {
  it("the installments flip paid with paid_on; the settle posts NO journal; the LAST settle flips active → completed; the re-settle converges", async () => {
    // Journal count before the settles (the GL-frozen floor).
    const before = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_entries
       WHERE tenant_id = $1 AND source_type = 'islamic_finance_contract'`,
      [TENANT_IF],
    );
    const beforeCount = before.rows[0]!.n;

    await withTenant(TENANT_IF, async () => {
      // Settling a NON-final installment: the contract stays active.
      const first = await islamicFinance.settleInstallment(
        contractId,
        1,
        { paidOn: "2026-02-20" },
        IF_POSTER,
      );
      expect(first.status).toBe("paid");
      expect(first.paidOn).toBe("2026-02-20");
      const contract = await islamicFinance.getContract(contractId);
      expect(contract.status).toBe("active");
      // The already-paid re-settle converges (the flip is the
      // idempotence stamp).
      const again = await islamicFinance.settleInstallment(
        contractId,
        1,
        { paidOn: "2026-02-20" },
        IF_POSTER,
      );
      expect(again.status).toBe("paid");
      // The remaining five.
      for (let seq = 2; seq <= 6; seq += 1) {
        const settled = await islamicFinance.settleInstallment(
          contractId,
          seq,
          {},
          IF_POSTER,
        );
        expect(settled.status).toBe("paid");
      }
      // THE LAST SETTLE flips active → completed.
      const completed = await islamicFinance.getContract(contractId);
      expect(completed.status).toBe("completed");
    });

    // The GL is FROZEN from the post to the full settlement: the
    // settle posted NO journal (the fixed markup was recognized ONCE
    // at the post — never re-valued with time).
    const after = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_entries
       WHERE tenant_id = $1 AND source_type = 'islamic_finance_contract'`,
      [TENANT_IF],
    );
    expect(after.rows[0]!.n).toBe(beforeCount);

    // A cancelled installment never settles (the typed state refusal).
    await withTenant(TENANT_IF, async () => {
      const drafts = await islamicFinance.listContracts({ status: "cancelled" });
      const aborted = drafts.find((row) => row.contractNo === "IFC-2026-ABORT");
      expect(aborted).toBeDefined();
      await expect(
        islamicFinance.settleInstallment(aborted!.id, 1, {}, IF_POSTER),
      ).rejects.toBeInstanceOf(IslamicFinanceStateError);
    });
  });
});

describe("PHASE-063 W-238 L6 — the RLS isolation (the registers never cross)", () => {
  it("a foreign tenant's scoped reads stay empty while the su client proves A's rows exist", async () => {
    const counts = await suClient.query<{ p: string; c: string; i: string }>(
      `SELECT
         (SELECT count(*)::text FROM islamic_finance_products WHERE tenant_id = $1) AS p,
         (SELECT count(*)::text FROM islamic_finance_contracts WHERE tenant_id = $1) AS c,
         (SELECT count(*)::text FROM islamic_finance_installments WHERE tenant_id = $1) AS i`,
      [TENANT_IF],
    );
    expect(Number.parseInt(counts.rows[0]!.p, 10)).toBeGreaterThanOrEqual(2);
    expect(Number.parseInt(counts.rows[0]!.c, 10)).toBeGreaterThanOrEqual(2);
    expect(Number.parseInt(counts.rows[0]!.i, 10)).toBeGreaterThanOrEqual(8);
    // The B-scoped reads see NOTHING (RLS + the tenant context).
    await withTenant(TENANT_B, async () => {
      const products = await islamicFinance.listProducts({});
      const contracts = await islamicFinance.listContracts({});
      expect(products).toEqual([]);
      expect(contracts).toEqual([]);
      await expect(islamicFinance.getContract(contractId)).rejects.toThrow();
    });
  });
});
