import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_B } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { IslamicFinanceSodError } from "../../modules/localization/domain/localization-errors";
import { IslamicFinanceService } from "../../modules/localization/application/islamic-finance-service";

/**
 * PHASE-063 (W-238 — T-08, dated 2026-12-15) ·
 * `islamic-finance-g79.db.spec` — **THE G-79 GOLDEN** (the ID_LEDGER
 * §2 row — 063's OWN allocation, landing ATOMIC with the T-08 writer:
 * the JOURNAL_RULES §7 canon row + note 31 + the
 * ACCOUNTING_INVARIANTS cross-reference, the 061 D-20
 * binding-at-the-delivery precedent; INV-045 stays PHASE-064's — never
 * written here, لا كتابة خارجها), against the REAL embedded
 * PostgreSQL 16 + the REAL PostingService + the REAL
 * IslamicFinanceService (never a mocked seam):
 *
 * **G-79 — the murabaha non-interest consistency: every
 * murabaha/tawarruq posting set is interest-free BY CONSTRUCTION —
 * cost + fixed markup posts to the designated markup-receivable and
 * Islamic-finance-profit accounts, ZERO postings to any
 * interest-bearing purpose, and the deferred installment markup is
 * NEVER re-valued with time.**
 *
 * - T1 THE WALKTHROUGH (the phase doc §6 criterion 5's own letter):
 *   a murabaha AND a tawarruq contract, authored + posted through the
 *   REAL service — every generated journal set satisfies G-79: ONE
 *   journal per contract, balanced (Σ DR = Σ CR in document AND base
 *   currency), every line on the product's THREE designated accounts
 *   (cost · markup-receivable · Islamic-finance-profit — the
 *   pairwise-distinct shape), the receivable leg = cost + markup
 *   EXACTLY, the profit leg = the fixed markup EXACTLY;
 * - T2 THE SCHEDULE IDENTITY: Σ the installments = cost + markup
 *   EXACTLY at the SQL floor, every installment carrying the murabaha
 *   identity (total = cost + markup);
 * - T3 ZERO INTEREST (the structural proof): across EVERY journal
 *   entry the family generated, no line touches any account outside
 *   the products' designated accounts — no interest-bearing purpose
 *   exists anywhere in the set (the platform ships accounting
 *   structures, not rulings; the Sharia-board disclaimer on every
 *   surface is W-239's letter);
 * - T4 NEVER RE-VALUED WITH TIME: the FULL settlement (every
 *   installment paid through the REAL settle act, the contract
 *   flipping active → completed) posts NOTHING — the journal count
 *   per source stays ONE; the fixed markup recognized at the post
 *   never moves with time;
 * - T5 THE SoD ENFORCEMENT: the creator's own post attempt refuses
 *   typed ISLAMIC_FINANCE_SOD_REFUSED with ZERO residue (no journal
 *   at the source key) — a DIFFERENT poster posts green;
 * - T6 THE RLS ISOLATION of the instruments: the tenants' registers
 *   never cross (the B-scoped reads stay empty while the su client
 *   proves this tenant's rows exist).
 */

const TENANT_G79 = "67676767-6767-6767-6767-676767676767";
const G79_AUTHOR = "67676767-0000-4000-8000-0000000000a1";
const G79_POSTER = "67676767-0000-4000-8000-0000000000a2";
const G79_CUSTOMER = "67676767-1000-4000-8000-0000000000c1";
const G79_MUR_COST = "67676767-2000-4000-8000-000000000001";
const G79_MUR_RECV = "67676767-2000-4000-8000-000000000002";
const G79_MUR_PROFIT = "67676767-2000-4000-8000-000000000003";
const G79_TAW_COST = "67676767-2000-4000-8000-000000000004";
const G79_TAW_RECV = "67676767-2000-4000-8000-000000000005";
const G79_TAW_PROFIT = "67676767-2000-4000-8000-000000000006";
const G79_FY2026 = "67676767-3000-4000-8000-0000000000f1";

const audit = new AuditService(new DrizzleAuditStore());
const islamicFinance = new IslamicFinanceService(
  audit,
  new PostingService(audit, new PartnerSubledgerService()),
);

let suClient: Client;
let murabahaProductId = "";
let tawarruqProductId = "";
let murabahaContractId = "";
let tawarruqContractId = "";

/** The murabaha walkthrough's own figures (the worked example): cost
 * 100,000.0000 + fixed markup 15,000.0000 over 6 monthly installments
 * — the remainder split lands 19,166.6667 × 5 + 19,166.6665. */
const MURABAHA = {
  cost: "100000.0000",
  markup: "15000.0000",
  count: 6,
  start: "2026-01-15",
} as const;
/** The tawarruq proof's own figures: cost 50,000.0000 + fixed markup
 * 7,777.7700 over 13 installments (the odd split — the remainder law
 * at its own stress). */
const TAWARRUQ = {
  cost: "50000.0000",
  markup: "7777.7700",
  count: 13,
  start: "2026-02-10",
} as const;

interface JournalLineRow {
  entry_id: string;
  source_id: string | null;
  account_id: string;
  direction: string;
  amount: string;
  base_amount: string;
  partner_id: string | null;
}

async function familyJournalLines(): Promise<JournalLineRow[]> {
  const result = await suClient.query<JournalLineRow>(
    `SELECT e.id AS entry_id, e.source_id, l.account_id, l.direction,
            l.amount::text AS amount, l.base_amount::text AS base_amount, l.partner_id
     FROM journal_entries e
     JOIN journal_lines l ON l.journal_entry_id = e.id AND l.tenant_id = e.tenant_id
     WHERE e.tenant_id = $1 AND e.source_type = 'islamic_finance_contract'`,
    [TENANT_G79],
  );
  return result.rows;
}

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
        TENANT_G79,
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
       ($1, 'Tenant G79 (the golden)', 'مستأجر الذهبية-٧٩', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_G79],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'g79-author@fixture.test', 'G79 Author (owner)', 'x', 'ACTIVE'),
       ($2, 'g79-poster@fixture.test', 'G79 Poster (accountant)', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [G79_AUTHOR, G79_POSTER],
  );
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name) VALUES
       ($1, $2, 'CUSTOMER', 'G79-CUST-01', 'G79 murabaha customer')
     ON CONFLICT (id) DO NOTHING`,
    [G79_CUSTOMER, TENANT_G79],
  );
  // The two products' SIX designated accounts (the murabaha trio + the
  // tawarruq trio — G-79's own shape: pairwise distinct within each
  // product, ACTIVE postable leaves).
  await su.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable) VALUES
       ($1, $7, '2160', 'Murabaha goods (cost)', 'بضاعة المرابحة', 'ASSET', true),
       ($2, $7, '2170', 'Murabaha receivable', 'مديونية المرابحة', 'ASSET', true),
       ($3, $7, '4460', 'Murabaha profit', 'أرباح المرابحة', 'REVENUE', true),
       ($4, $7, '2260', 'Tawarruq goods (cost)', 'بضاعة التورق', 'ASSET', true),
       ($5, $7, '2270', 'Tawarruq receivable', 'مديونية التورق', 'ASSET', true),
       ($6, $7, '4560', 'Tawarruq profit', 'أرباح التورق', 'REVENUE', true)
     ON CONFLICT (id) DO NOTHING`,
    [
      G79_MUR_COST,
      G79_MUR_RECV,
      G79_MUR_PROFIT,
      G79_TAW_COST,
      G79_TAW_RECV,
      G79_TAW_PROFIT,
      TENANT_G79,
    ],
  );
  await su.query(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date) VALUES
       ($1, $2, 'G79-FY2026', '2026-01-01', '2026-12-31')
     ON CONFLICT (id) DO NOTHING`,
    [G79_FY2026, TENANT_G79],
  );
  await seedPeriods(su, G79_FY2026, 2026);
  await su.end();
  suClient = await superuserClient();

  // The two template packs (the murabaha + the tawarruq).
  await withTenant(TENANT_G79, async () => {
    const murabaha = await islamicFinance.createProduct(
      {
        code: "G79-MUR",
        name: "Murabaha template (golden)",
        nameAr: "قالب المرابحة (الذهبية)",
        structure: "murabaha",
        costAccountId: G79_MUR_COST,
        markupReceivableAccountId: G79_MUR_RECV,
        profitAccountId: G79_MUR_PROFIT,
        note: null,
        noteAr: null,
      },
      G79_AUTHOR,
    );
    murabahaProductId = murabaha.id;
    const tawarruq = await islamicFinance.createProduct(
      {
        code: "G79-TAW",
        name: "Tawarruq template (golden)",
        nameAr: "قالب التورق (الذهبية)",
        structure: "tawarruq",
        costAccountId: G79_TAW_COST,
        markupReceivableAccountId: G79_TAW_RECV,
        profitAccountId: G79_TAW_PROFIT,
        note: null,
        noteAr: null,
      },
      G79_AUTHOR,
    );
    tawarruqProductId = tawarruq.id;
  });
});

describe("PHASE-063 W-238 the murabaha non-interest consistency (T-08 — G-79, 063's own golden)", () => {
  it("T5-then-T1: THE SoD ENFORCEMENT + THE WALKTHROUGH — the creator's post refuses typed with zero residue; a different poster posts; EVERY generated journal set satisfies G-79", async () => {
    // THE AUTHORING (both instruments).
    const [murabaha, tawarruq] = await withTenant(TENANT_G79, async () => {
      const m = await islamicFinance.authorContract(
        {
          contractNo: "G79-MUR-001",
          customerId: G79_CUSTOMER,
          productId: murabahaProductId,
          costAmount: MURABAHA.cost,
          markupAmount: MURABAHA.markup,
          installmentCount: MURABAHA.count,
          startDate: MURABAHA.start,
          note: null,
          noteAr: null,
        },
        G79_AUTHOR,
      );
      const t = await islamicFinance.authorContract(
        {
          contractNo: "G79-TAW-001",
          customerId: G79_CUSTOMER,
          productId: tawarruqProductId,
          costAmount: TAWARRUQ.cost,
          markupAmount: TAWARRUQ.markup,
          installmentCount: TAWARRUQ.count,
          startDate: TAWARRUQ.start,
          note: null,
          noteAr: null,
        },
        G79_AUTHOR,
      );
      return [m, t];
    });
    murabahaContractId = murabaha.id;
    tawarruqContractId = tawarruq.id;

    // T5 THE SoD ENFORCEMENT: the creator's own post refuses typed
    // with ZERO residue — no journal at the source key for EITHER
    // instrument.
    await expect(
      withTenant(TENANT_G79, () => islamicFinance.postContract(murabahaContractId, G79_AUTHOR)),
    ).rejects.toBeInstanceOf(IslamicFinanceSodError);
    await expect(
      withTenant(TENANT_G79, () => islamicFinance.postContract(tawarruqContractId, G79_AUTHOR)),
    ).rejects.toBeInstanceOf(IslamicFinanceSodError);
    const residue = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_entries
       WHERE tenant_id = $1 AND source_type = 'islamic_finance_contract'`,
      [TENANT_G79],
    );
    expect(residue.rows[0]!.n).toBe("0");

    // T1 THE WALKTHROUGH: a DIFFERENT poster posts both instruments.
    await withTenant(TENANT_G79, async () => {
      const m = await islamicFinance.postContract(murabahaContractId, G79_POSTER);
      const t = await islamicFinance.postContract(tawarruqContractId, G79_POSTER);
      expect(m.contract.status).toBe("active");
      expect(t.contract.status).toBe("active");
      expect(m.contract.postedBy).toBe(G79_POSTER);
      expect(m.contract.createdBy).toBe(G79_AUTHOR);
    });

    // EVERY generated journal set satisfies G-79: exactly ONE journal
    // per contract, three lines each, balanced, the designated
    // accounts only, the receivable/profit legs EXACT.
    const lines = await familyJournalLines();
    expect(lines).toHaveLength(6);
    const bySource = new Map<string, JournalLineRow[]>();
    for (const line of lines) {
      const bucket = bySource.get(line.source_id ?? "") ?? [];
      bucket.push(line);
      bySource.set(line.source_id ?? "", bucket);
    }
    expect(bySource.size).toBe(2); // ONE journal per contract — no
    // second set, no partial set, zero interest accrual entries.

    const expectG79Set = (
      sourceId: string,
      designated: { cost: string; receivable: string; profit: string },
      cost: string,
      markup: string,
    ): void => {
      const set = bySource.get(sourceId)!;
      expect(set).toHaveLength(3);
      // ZERO INTEREST — the structural proof: every line's account is
      // one of the product's three designated accounts (pairwise
      // distinct — no interest-bearing purpose exists in the set).
      const designatedSet = new Set([designated.cost, designated.receivable, designated.profit]);
      for (const line of set) {
        expect(designatedSet.has(line.account_id)).toBe(true);
      }
      const receivable = set.find(
        (line) => line.account_id === designated.receivable && line.direction === "DEBIT",
      );
      const costLeg = set.find(
        (line) => line.account_id === designated.cost && line.direction === "CREDIT",
      );
      const profit = set.find(
        (line) => line.account_id === designated.profit && line.direction === "CREDIT",
      );
      expect(receivable).toBeDefined();
      expect(costLeg).toBeDefined();
      expect(profit).toBeDefined();
      // cost + fixed markup posts to the designated markup-receivable
      // and Islamic-finance-profit accounts — EXACTLY.
      expect(receivable!.amount).toBe(
        (Number.parseFloat(cost) + Number.parseFloat(markup)).toFixed(4),
      );
      expect(costLeg!.amount).toBe(cost);
      expect(profit!.amount).toBe(markup);
      // Balanced (the engine's own INV-001/002 loop, re-proven at the
      // read): Σ debit = Σ credit in document AND base currency.
      const debits = set
        .filter((line) => line.direction === "DEBIT")
        .reduce((sum, line) => sum + Number.parseFloat(line.amount), 0);
      const credits = set
        .filter((line) => line.direction === "CREDIT")
        .reduce((sum, line) => sum + Number.parseFloat(line.amount), 0);
      expect(debits).toBeCloseTo(credits, 10);
      const baseDebits = set
        .filter((line) => line.direction === "DEBIT")
        .reduce((sum, line) => sum + Number.parseFloat(line.base_amount), 0);
      const baseCredits = set
        .filter((line) => line.direction === "CREDIT")
        .reduce((sum, line) => sum + Number.parseFloat(line.base_amount), 0);
      expect(baseDebits).toBeCloseTo(baseCredits, 10);
      // The customer subledger stamp rides the receivable line.
      expect(receivable!.partner_id).toBe(G79_CUSTOMER);
    };

    expectG79Set(
      murabahaContractId,
      { cost: G79_MUR_COST, receivable: G79_MUR_RECV, profit: G79_MUR_PROFIT },
      MURABAHA.cost,
      MURABAHA.markup,
    );
    expectG79Set(
      tawarruqContractId,
      { cost: G79_TAW_COST, receivable: G79_TAW_RECV, profit: G79_TAW_PROFIT },
      TAWARRUQ.cost,
      TAWARRUQ.markup,
    );
  });

  it("T2 THE SCHEDULE IDENTITY — Σ the installments = cost + markup EXACTLY at the SQL floor, every installment carrying the murabaha identity", async () => {
    const murabaha = await withTenant(TENANT_G79, async () => {
      const schedule = await islamicFinance.listInstallments(murabahaContractId);
      expect(schedule).toHaveLength(MURABAHA.count);
      const costSum = schedule.reduce((sum, row) => sum + Number.parseFloat(row.costAmount), 0);
      const markupSum = schedule.reduce((sum, row) => sum + Number.parseFloat(row.markupAmount), 0);
      const totalSum = schedule.reduce((sum, row) => sum + Number.parseFloat(row.totalAmount), 0);
      expect(costSum).toBeCloseTo(Number.parseFloat(MURABAHA.cost), 10);
      expect(markupSum).toBeCloseTo(Number.parseFloat(MURABAHA.markup), 10);
      // THE ACCEPTANCE'S OWN EQUATION: the installment schedule's total
      // = the contract's cost + fixed markup EXACTLY (through the
      // posting engine's world — the register's Σ equals the journal's
      // receivable leg).
      expect(totalSum).toBeCloseTo(
        Number.parseFloat(MURABAHA.cost) + Number.parseFloat(MURABAHA.markup),
        10,
      );
      // The murabaha identity at EVERY row (the 0230 CHECK).
      for (const row of schedule) {
        expect(
          Number.parseFloat(row.costAmount) + Number.parseFloat(row.markupAmount),
        ).toBeCloseTo(Number.parseFloat(row.totalAmount), 10);
      }
      return schedule;
    });
    expect(murabaha[5]!.totalAmount).toBe("19166.6665"); // the remainder law

    const tawarruq = await withTenant(TENANT_G79, async () => {
      return islamicFinance.listInstallments(tawarruqContractId);
    });
    expect(tawarruq).toHaveLength(TAWARRUQ.count);
    const tawarruqTotal = tawarruq.reduce(
      (sum, row) => sum + Number.parseFloat(row.totalAmount),
      0,
    );
    expect(tawarruqTotal).toBeCloseTo(
      Number.parseFloat(TAWARRUQ.cost) + Number.parseFloat(TAWARRUQ.markup),
      10,
    );
  });

  it("T4 NEVER RE-VALUED WITH TIME — the FULL settlement posts NOTHING: the journal count per source stays ONE; the contract flips active → completed", async () => {
    // The journal count before the settlement wave.
    const before = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_entries
       WHERE tenant_id = $1 AND source_type = 'islamic_finance_contract'`,
      [TENANT_G79],
    );
    expect(before.rows[0]!.n).toBe("2");

    // The FULL settlement of the murabaha (every installment paid
    // through the REAL settle act — the deferred schedule unwinds
    // with ZERO journal movement).
    await withTenant(TENANT_G79, async () => {
      for (let seq = 1; seq <= MURABAHA.count; seq += 1) {
        const settled = await islamicFinance.settleInstallment(
          murabahaContractId,
          seq,
          {},
          G79_POSTER,
        );
        expect(settled.status).toBe("paid");
        expect(settled.paidOn).not.toBeNull();
      }
      const completed = await islamicFinance.getContract(murabahaContractId);
      expect(completed.status).toBe("completed");
    });

    // THE G-79 NEVER-RE-VALUED LETTER, PROVEN: still exactly ONE
    // journal per contract — the fixed markup recognized ONCE at the
    // post NEVER moves with time (no revaluation, no accrual, no
    // time-dependent entry exists anywhere in the set).
    const after = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_entries
       WHERE tenant_id = $1 AND source_type = 'islamic_finance_contract'`,
      [TENANT_G79],
    );
    expect(after.rows[0]!.n).toBe("2");
    const lineCount = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_lines l
       JOIN journal_entries e ON e.id = l.journal_entry_id AND e.tenant_id = l.tenant_id
       WHERE e.tenant_id = $1 AND e.source_type = 'islamic_finance_contract'`,
      [TENANT_G79],
    );
    expect(lineCount.rows[0]!.n).toBe("6"); // 3 + 3 — nothing added

    // The GL balances of the three designated accounts: the
    // receivable carries the FULL deferred amount, the profit the
    // markup — frozen from the post to the full settlement.
    const balances = await suClient.query<{ account_id: string; balance: string }>(
      `SELECT l.account_id,
              SUM(CASE WHEN l.direction = 'DEBIT' THEN l.base_amount ELSE -l.base_amount END)::text AS balance
       FROM journal_lines l
       JOIN journal_entries e ON e.id = l.journal_entry_id AND e.tenant_id = l.tenant_id
       WHERE e.tenant_id = $1 AND e.source_type = 'islamic_finance_contract'
       GROUP BY l.account_id`,
      [TENANT_G79],
    );
    const byAccount = new Map(balances.rows.map((row) => [row.account_id, row.balance]));
    expect(byAccount.get(G79_MUR_RECV)).toBe("115000.0000");
    expect(byAccount.get(G79_MUR_COST)).toBe("-100000.0000");
    expect(byAccount.get(G79_MUR_PROFIT)).toBe("-15000.0000");
  });

  it("T3 ZERO INTEREST — the structural proof over the WHOLE tenant corpus: no account outside the products' designated six ever appears in the family's journals", async () => {
    const lines = await familyJournalLines();
    expect(lines.length).toBeGreaterThanOrEqual(6);
    const designated = new Set([
      G79_MUR_COST,
      G79_MUR_RECV,
      G79_MUR_PROFIT,
      G79_TAW_COST,
      G79_TAW_RECV,
      G79_TAW_PROFIT,
    ]);
    for (const line of lines) {
      expect(designated.has(line.account_id)).toBe(true);
    }
    // And the platform's own purpose catalog carries NO
    // interest-bearing purpose the set could ever touch (the
    // structural floor: no interest-bearing structure exists in the
    // pack by construction — the phase doc's own design law).
    const interestPurposes = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM account_purposes
       WHERE tenant_id = $1 AND (purpose_key ILIKE '%interest%' OR purpose_key ILIKE '%riba%')`,
      [TENANT_G79],
    );
    expect(interestPurposes.rows[0]!.n).toBe("0");
  });

  it("T6 THE RLS ISOLATION of the instruments — the tenants' registers never cross", async () => {
    const counts = await suClient.query<{ p: string; c: string; i: string }>(
      `SELECT
         (SELECT count(*)::text FROM islamic_finance_products WHERE tenant_id = $1) AS p,
         (SELECT count(*)::text FROM islamic_finance_contracts WHERE tenant_id = $1) AS c,
         (SELECT count(*)::text FROM islamic_finance_installments WHERE tenant_id = $1) AS i`,
      [TENANT_G79],
    );
    expect(counts.rows[0]!.p).toBe("2");
    expect(counts.rows[0]!.c).toBe("2");
    expect(counts.rows[0]!.i).toBe("19"); // 6 + 13
    // The B-scoped reads see NOTHING (RLS + the tenant context).
    await withTenant(TENANT_B, async () => {
      const products = await islamicFinance.listProducts({});
      const contracts = await islamicFinance.listContracts({});
      expect(products).toEqual([]);
      expect(contracts).toEqual([]);
    });
  });
});
