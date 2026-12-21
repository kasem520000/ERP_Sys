import { beforeAll, describe, expect, it } from "vitest";

import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import type { JournalSpec } from "../../modules/accounting/domain/posting-engine/journal-spec";
import { newRunService, ALL_KNOWN_PERMISSIONS } from "../reporting/fixtures";
import type { RunContext } from "../../modules/reporting/application/contract";
import { REPORT_CONTRACTS } from "../../modules/reporting/registry";
import { validateRegistry } from "../../modules/reporting/registry/runtime";

/**
 * PHASE-063 (W-241 — T-11) `yemen-worksheets.db.spec` — THE YEMEN PACK'S
 * SEEDED-DATA COMPUTATION ACCEPTANCE (the phase doc §6 criterion 7's own
 * Yemen letter, proven through the REAL report engine on a real embedded
 * PostgreSQL 16 at the migrated head): "the Yemen worksheets compute on
 * seeded data with rate fields marked for verification".
 *
 * THE D-09 LAW (binding — every arm below exercises it): computation
 * shapes shipped, rates and thresholds marked REQUIRES_VERIFICATION
 * until confirmed against official sources — every rate input and the
 * nisab threshold are REQUIRED caller params with NO defaults, echoed
 * in the rendered output with the REQUIRES_VERIFICATION label; the
 * platform never fabricates an authority rate, never ships a default,
 * and never renders an unlabeled rate figure.
 *
 * - S1 THE REGISTRATION: the registry 157 → 159 — BOTH contracts
 *   validate against the boot rule's known-permission catalog (the
 *   0231-seeded family key localization.country-packs.manage present;
 *   the §13 window 62 STANDING — the worksheets' data sources ride the
 *   already-registered accounting + tenancy modules);
 * - S2 THE SALES-TAX COMPUTATION: the Yemeni tenant's own posted book
 *   (seeded through the REAL PostingService — four balanced journals
 *   over a Yemeni chart) run through the REAL RunService at
 *   caller-supplied rates — the per-account bases VERBATIM from the
 *   SQL fold, the per-row rate echoes + the indicative tax figures all
 *   REQUIRES_VERIFICATION-labeled, the totals the Decimal-exact folds;
 * - S3 THE ZAKAT COMPUTATION incl. THE BELOW-NISAB HONEST 0.0000: the
 *   as-of balance fold at the caller-supplied rate + nisab — the
 *   above-nisab arm computes 230,000 × 2.5% = 5,750.0000 exactly; the
 *   below-nisab arm (a real small book under the same threshold)
 *   renders the HONEST 0.0000 — never a blank, never a fabricated
 *   minimum, never a pro-rated figure;
 * - S4 THE PARAM FLOOR (no default rates): every rate input and the
 *   nisab threshold are REQUIRED — a run missing any of them (or
 *   carrying a malformed figure) is refused at the run seam, never
 *   silently defaulted;
 * - S5 THE PERMISSION FLOOR: a session without the family key is
 *   refused (the contract's own requiredPermission);
 * - S6 THE HONEST EMPTY BOARD + THE ISOLATION FLOOR: a Yemeni tenant
 *   with NO posted entries renders the empty board (zero rows, the
 *   honest 0.0000 zakat, every assertion PASS — nothing rendered
 *   violates the laws), and the tenants' run rows never cross (RLS).
 */

const TENANT_YE = "68686868-6868-6868-6868-686868686868";
const TENANT_YE_B = "68686868-6868-6868-6868-6868686868b8";
const TENANT_YE_C = "68686868-6868-6868-6868-6868686868c8";
const YE_ACTOR = "68686868-0000-4000-8000-0000000000a1";

// The Yemeni chart (the tenant's own accounts — plain postable leaves,
// no purpose bindings: the worksheets fold the posted book by the
// account's own type, never by a purpose map).
const YE_ACC_CASH = "68686868-2000-4000-8000-000000000001";
const YE_ACC_AR = "68686868-2000-4000-8000-000000000002";
const YE_ACC_AP = "68686868-2000-4000-8000-000000000003";
const YE_ACC_REV_SALES = "68686868-2000-4000-8000-000000000004";
const YE_ACC_REV_SERVICES = "68686868-2000-4000-8000-000000000005";
const YE_ACC_COGS = "68686868-2000-4000-8000-000000000006";
const YE_ACC_OPEX = "68686868-2000-4000-8000-000000000007";
const YE_B_ACC_CASH = "68686868-3000-4000-8000-000000000001";
const YE_B_ACC_REV = "68686868-3000-4000-8000-000000000002";

// Fixed INV-013 source keys — idempotent across every re-entry.
const YE_DOC = {
  j1: "68686868-5000-4000-8000-000000000001",
  j2: "68686868-5000-4000-8000-000000000002",
  j3: "68686868-5000-4000-8000-000000000003",
  j4: "68686868-5000-4000-8000-000000000004",
} as const;
const YE_B_DOC = { j5: "68686868-6000-4000-8000-000000000001" } as const;

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());
const runs = newRunService();

function yeContext(tenantId: string, permissions: ReadonlySet<string>): RunContext {
  return {
    tenantId,
    userId: YE_ACTOR,
    effectiveBranchIds: null,
    baseCurrency: "YER",
    permissions,
  };
}

async function seedPeriods(
  su: {
    query: (
      text: string,
      values?: unknown[],
    ) => Promise<{ rows: unknown[] }>;
  },
  tenantId: string,
  fiscalYearId: string,
  year: number,
): Promise<void> {
  for (let month = 1; month <= 12; month += 1) {
    const start = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
    const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    await su.query(
      `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date, status)
       VALUES ($1, $2, $3, $4, 'REGULAR', $5, $6, 'OPEN')`,
      [generateUuidV7(), tenantId, fiscalYearId, `${year}-${String(month).padStart(2, "0")}`, start, end],
    );
  }
}

/** J1 — the cash sale: DR cash 200,000 / CR sales revenue 200,000. */
function j1Spec(): JournalSpec {
  return {
    source: { docType: "journal_entry", docId: YE_DOC.j1, operation: "post" },
    entryDate: "2026-01-10",
    description: { en: "cash sales", ar: "مبيعات نقدية" },
    currency: "YER",
    lines: [
      { accountId: YE_ACC_CASH, direction: "DEBIT", amount: "200000.0000" },
      { accountId: YE_ACC_REV_SALES, direction: "CREDIT", amount: "200000.0000" },
    ],
  };
}

/** J2 — the credit services sale: DR AR 100,000 / CR service revenue 100,000. */
function j2Spec(): JournalSpec {
  return {
    source: { docType: "journal_entry", docId: YE_DOC.j2, operation: "post" },
    entryDate: "2026-01-15",
    description: { en: "credit services", ar: "خدمات آجلة" },
    currency: "YER",
    lines: [
      { accountId: YE_ACC_AR, direction: "DEBIT", amount: "100000.0000" },
      { accountId: YE_ACC_REV_SERVICES, direction: "CREDIT", amount: "100000.0000" },
    ],
  };
}

/** J3 — the paid purchases: DR COGS 40,000 + DR OPEX 10,000 / CR cash 50,000. */
function j3Spec(): JournalSpec {
  return {
    source: { docType: "journal_entry", docId: YE_DOC.j3, operation: "post" },
    entryDate: "2026-01-20",
    description: { en: "paid purchases", ar: "مشتريات مدفوعة" },
    currency: "YER",
    lines: [
      { accountId: YE_ACC_COGS, direction: "DEBIT", amount: "40000.0000" },
      { accountId: YE_ACC_OPEX, direction: "DEBIT", amount: "10000.0000" },
      { accountId: YE_ACC_CASH, direction: "CREDIT", amount: "50000.0000" },
    ],
  };
}

/** J4 — the on-account purchases: DR OPEX 20,000 / CR AP 20,000. */
function j4Spec(): JournalSpec {
  return {
    source: { docType: "journal_entry", docId: YE_DOC.j4, operation: "post" },
    entryDate: "2026-01-25",
    description: { en: "on-account purchases", ar: "مشتريات بالحساب" },
    currency: "YER",
    lines: [
      { accountId: YE_ACC_OPEX, direction: "DEBIT", amount: "20000.0000" },
      { accountId: YE_ACC_AP, direction: "CREDIT", amount: "20000.0000" },
    ],
  };
}

/** J5 (the below-nisab tenant's whole book): DR cash 20,000 / CR revenue 20,000. */
function j5Spec(): JournalSpec {
  return {
    source: { docType: "journal_entry", docId: YE_B_DOC.j5, operation: "post" },
    entryDate: "2026-01-08",
    description: { en: "small book sale", ar: "بيع كتاب صغير" },
    currency: "YER",
    lines: [
      { accountId: YE_B_ACC_CASH, direction: "DEBIT", amount: "20000.0000" },
      { accountId: YE_B_ACC_REV, direction: "CREDIT", amount: "20000.0000" },
    ],
  };
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su as never);
  for (const [tenantId, name] of [
    [TENANT_YE, "Tenant YE (Yemen worksheets)"],
    [TENANT_YE_B, "Tenant YE-B (below nisab)"],
    [TENANT_YE_C, "Tenant YE-C (empty board)"],
  ] as const) {
    await su.query(
      `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
         ($1, $2, 'المستأجر اليمني', 'YER', 'YE', 'Asia/Aden')
       ON CONFLICT (id) DO NOTHING`,
      [tenantId, name],
    );
  }
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'ye-actor@fixture.test', 'YE Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [YE_ACTOR],
  );
  // The main tenant's Yemeni chart.
  await su.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable) VALUES
       ($1, $9, '1110', 'Cash on hand', 'النقد بالصندوق', 'ASSET', true),
       ($2, $9, '1130', 'Accounts receivable', 'الذمم المدينة', 'ASSET', true),
       ($3, $9, '2110', 'Accounts payable', 'الذمم الدائنة', 'LIABILITY', true),
       ($4, $9, '4100', 'Sales revenue', 'إيرادات المبيعات', 'REVENUE', true),
       ($5, $9, '4110', 'Service revenue', 'إيرادات الخدمات', 'REVENUE', true),
       ($6, $9, '5100', 'Cost of goods sold', 'تكلفة المبيعات', 'EXPENSE', true),
       ($7, $9, '5200', 'Operating expenses', 'مصروفات تشغيلية', 'EXPENSE', true),
       ($8, $9, '5210', 'Blocked group node', 'عقد مجمّع', 'EXPENSE', false)
     ON CONFLICT (id) DO NOTHING`,
    [
      YE_ACC_CASH,
      YE_ACC_AR,
      YE_ACC_AP,
      YE_ACC_REV_SALES,
      YE_ACC_REV_SERVICES,
      YE_ACC_COGS,
      YE_ACC_OPEX,
      "68686868-2000-4000-8000-000000000008",
      TENANT_YE,
    ],
  );
  // The below-nisab tenant's small chart.
  await su.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable) VALUES
       ($1, $3, '1110', 'Cash on hand', 'النقد بالصندوق', 'ASSET', true),
       ($2, $3, '4100', 'Sales revenue', 'إيرادات المبيعات', 'REVENUE', true)
     ON CONFLICT (id) DO NOTHING`,
    [YE_B_ACC_CASH, YE_B_ACC_REV, TENANT_YE_B],
  );
  const YE_FY = "68686868-4000-4000-8000-000000000001";
  const YE_B_FY = "68686868-4000-4000-8000-000000000002";
  await su.query(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date) VALUES
       ($1, $3, 'YE-FY2026', '2026-01-01', '2026-12-31'),
       ($2, $4, 'YE-B-FY2026', '2026-01-01', '2026-12-31')
     ON CONFLICT (id) DO NOTHING`,
    [YE_FY, YE_B_FY, TENANT_YE, TENANT_YE_B],
  );
  await seedPeriods(su, TENANT_YE, YE_FY, 2026);
  await seedPeriods(su, TENANT_YE_B, YE_B_FY, 2026);
  await su.end();

  // THE SEEDED BOOKS — through the REAL PostingService (the standing
  // engine, INV-013-idempotent on the fixed source keys above).
  await withTenant(TENANT_YE, async () => {
    await posting.post(j1Spec(), { postedBy: YE_ACTOR });
    await posting.post(j2Spec(), { postedBy: YE_ACTOR });
    await posting.post(j3Spec(), { postedBy: YE_ACTOR });
    await posting.post(j4Spec(), { postedBy: YE_ACTOR });
  });
  await withTenant(TENANT_YE_B, async () => {
    await posting.post(j5Spec(), { postedBy: YE_ACTOR });
  });
});

describe("PHASE-063 W-241 — the Yemen worksheets: the registration + the D-09 computation acceptance", () => {
  it("S1 — the registry 157 → 159: BOTH contracts validate against the boot rule's known-permission catalog (localization.country-packs.manage present, the window 62 standing)", () => {
    const result = validateRegistry([...REPORT_CONTRACTS], {
      knownPermissions: ALL_KNOWN_PERMISSIONS,
    });
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.count).toBe(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment); // PHASE-065 (W-282, dated 2026-12-18): re-anchored 160 → 164 — the four growth report contracts (W-274/W-275), the W-189 all-pin-sites law honored at the gates wave // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; the §13 window 62 STANDING — the worksheets' data sources ride the already-registered accounting + tenancy modules);
    const salesTax = REPORT_CONTRACTS.find((row) => row.id === "localization.yemen-sales-tax");
    expect(salesTax).toBeDefined();
    expect(salesTax!.requiredPermission).toBe("localization.country-packs.manage");
    expect(salesTax!.dataSources.map((source) => source.module)).toEqual(["accounting", "tenancy"]);
    const zakat = REPORT_CONTRACTS.find((row) => row.id === "localization.yemen-zakat-al-mal");
    expect(zakat).toBeDefined();
    expect(zakat!.requiredPermission).toBe("localization.country-packs.manage");
    expect(zakat!.dataSources.map((source) => source.module)).toEqual(["accounting", "tenancy"]);
  });

  it("S2 — THE SALES-TAX COMPUTATION: the worksheet computes on the seeded book at the caller-supplied rates, every rate echo + indicative figure REQUIRES_VERIFICATION-labeled", async () => {
    const outcome = await withTenant(TENANT_YE, () =>
      runs.run({
        reportKey: "localization.yemen-sales-tax",
        params: {
          dateFrom: "2026-01-01",
          dateTo: "2026-01-31",
          salesRatePct: "5",
          purchaseRatePct: "5",
          locale: "en",
        },
        ctx: yeContext(TENANT_YE, new Set(["localization.country-packs.manage"])),
      }),
    );
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result!;
    // Four rows: the two REVENUE accounts (the sales side) + the two
    // EXPENSE accounts (the purchases side) — the SQL's own type/code order.
    expect(result.rows).toHaveLength(4);
    const salesRev = result.rows.find((row) => row.values.accountCode === "4100")!;
    expect(salesRev.groupKey).toBe("sales");
    expect(salesRev.values.postedBase).toBe("200000.0000");
    expect(salesRev.values.rateEcho).toBe("5% REQUIRES_VERIFICATION");
    expect(salesRev.values.indicativeTax).toBe("10000.0000");
    const servicesRev = result.rows.find((row) => row.values.accountCode === "4110")!;
    expect(servicesRev.values.postedBase).toBe("100000.0000");
    expect(servicesRev.values.indicativeTax).toBe("5000.0000");
    const cogs = result.rows.find((row) => row.values.accountCode === "5100")!;
    expect(cogs.groupKey).toBe("purchases");
    expect(cogs.values.postedBase).toBe("40000.0000");
    expect(cogs.values.rateEcho).toBe("5% REQUIRES_VERIFICATION");
    expect(cogs.values.indicativeTax).toBe("2000.0000");
    const opex = result.rows.find((row) => row.values.accountCode === "5200")!;
    expect(opex.values.postedBase).toBe("30000.0000");
    expect(opex.values.indicativeTax).toBe("1500.0000");
    // The Decimal-exact totals at the caller-supplied rates.
    const total = (id: string) => result.totals.find((entry) => entry.id === id)!.amount;
    expect(total("sales-base")).toBe("300000.0000");
    expect(total("purchases-base")).toBe("70000.0000");
    expect(total("indicative-output-tax")).toBe("15000.0000");
    expect(total("indicative-input-credit")).toBe("3500.0000");
    expect(total("indicative-net-payable")).toBe("11500.0000");
    // The D-09 labels land in the totals' own labels + the notes.
    expect(
      result.totals.find((entry) => entry.id === "indicative-output-tax")!.label.en,
    ).toContain("REQUIRES_VERIFICATION");
    expect(result.notes!.some((note) => note.en.includes("REQUIRES_VERIFICATION"))).toBe(true);
    // The honest jurisdiction provenance — the tenant's own register.
    expect(result.notes!.some((note) => note.en.includes("YE") && note.en.includes("YER"))).toBe(
      true,
    );
    // Both block-on-fail laws PASS over the rendered set.
    expect(result.assertions.every((entry) => entry.status === "PASS")).toBe(true);
  });

  it("S3 — THE ZAKAT COMPUTATION incl. THE BELOW-NISAB HONEST 0.0000: the as-of balance fold at the caller-supplied rate + nisab", async () => {
    // THE ABOVE-NISAB ARM: assets 250,000 − liabilities 20,000 = the
    // base 230,000 ≥ the caller-supplied nisab 85,000 → 230,000 × 2.5%
    // = 5,750.0000 EXACTLY.
    const outcome = await withTenant(TENANT_YE, () =>
      runs.run({
        reportKey: "localization.yemen-zakat-al-mal",
        params: { asOf: "2026-01-31", zakatRatePct: "2.5", nisabAmount: "85000", locale: "en" },
        ctx: yeContext(TENANT_YE, new Set(["localization.country-packs.manage"])),
      }),
    );
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result!;
    expect(result.rows).toHaveLength(3);
    const cash = result.rows.find((row) => row.values.accountCode === "1110")!;
    expect(cash.groupKey).toBe("asset");
    expect(cash.values.balance).toBe("150000.0000");
    const receivable = result.rows.find((row) => row.values.accountCode === "1130")!;
    expect(receivable.values.balance).toBe("100000.0000");
    const payable = result.rows.find((row) => row.values.accountCode === "2110")!;
    expect(payable.groupKey).toBe("liability");
    expect(payable.values.balance).toBe("20000.0000");
    const total = (id: string) => result.totals.find((entry) => entry.id === id)!.amount;
    expect(total("zakatable-assets")).toBe("250000.0000");
    expect(total("deductible-liabilities")).toBe("20000.0000");
    expect(total("zakat-base")).toBe("230000.0000");
    // THE D-09 ECHOES: the caller's own inputs VERBATIM with the label.
    expect(total("nisab-echo")).toBe("85000 REQUIRES_VERIFICATION");
    expect(total("zakat-rate-echo")).toBe("2.5% REQUIRES_VERIFICATION");
    expect(total("zakat-due")).toBe("5750.0000");
    expect(result.assertions.every((entry) => entry.status === "PASS")).toBe(true);

    // THE BELOW-NISAB ARM: a REAL small book (20,000) under the same
    // caller-supplied nisab → the HONEST 0.0000 — never a blank, never
    // a fabricated minimum, never a pro-rated figure.
    const belowOutcome = await withTenant(TENANT_YE_B, () =>
      runs.run({
        reportKey: "localization.yemen-zakat-al-mal",
        params: { asOf: "2026-01-31", zakatRatePct: "2.5", nisabAmount: "85000", locale: "ar" },
        ctx: yeContext(TENANT_YE_B, new Set(["localization.country-packs.manage"])),
      }),
    );
    expect(belowOutcome.status).toBe("SUCCEEDED");
    const below = belowOutcome.result!;
    const belowTotal = (id: string) => below.totals.find((entry) => entry.id === id)!.amount;
    expect(belowTotal("zakat-base")).toBe("20000.0000");
    expect(belowTotal("zakat-due")).toBe("0.0000");
    // The nisab law's own assertion re-derives the honest zero.
    const nisabLaw = below.assertions.find((entry) => entry.id === "zakat-nisab-law")!;
    expect(nisabLaw.status).toBe("PASS");
    expect(nisabLaw.compared).toEqual({ left: "0.0000", right: "0.0000" });
    expect(below.assertions.every((entry) => entry.status === "PASS")).toBe(true);
  });

  it("S4 — THE PARAM FLOOR (no default rates): every rate input + the nisab threshold are REQUIRED — a run missing any of them (or carrying a malformed figure) is refused, never silently defaulted", async () => {
    const ctx = yeContext(TENANT_YE, new Set(["localization.country-packs.manage"]));
    // The sales-tax worksheet: both rates REQUIRED.
    await expect(
      withTenant(TENANT_YE, () =>
        runs.run({
          reportKey: "localization.yemen-sales-tax",
          params: { dateFrom: "2026-01-01", dateTo: "2026-01-31", purchaseRatePct: "5", locale: "en" },
          ctx,
        }),
      ),
    ).rejects.toThrow(/parameters invalid/);
    await expect(
      withTenant(TENANT_YE, () =>
        runs.run({
          reportKey: "localization.yemen-sales-tax",
          params: { dateFrom: "2026-01-01", dateTo: "2026-01-31", salesRatePct: "5", locale: "en" },
          ctx,
        }),
      ),
    ).rejects.toThrow(/parameters invalid/);
    // A malformed rate ("5%" is not a decimal-string percentage) is the
    // same typed refusal — the floor is the shape, not the presence.
    await expect(
      withTenant(TENANT_YE, () =>
        runs.run({
          reportKey: "localization.yemen-sales-tax",
          params: { dateFrom: "2026-01-01", dateTo: "2026-01-31", salesRatePct: "5%", purchaseRatePct: "5", locale: "en" },
          ctx,
        }),
      ),
    ).rejects.toThrow(/parameters invalid/);
    // The zakat worksheet: the rate AND the nisab both REQUIRED.
    await expect(
      withTenant(TENANT_YE, () =>
        runs.run({
          reportKey: "localization.yemen-zakat-al-mal",
          params: { asOf: "2026-01-31", nisabAmount: "85000", locale: "en" },
          ctx,
        }),
      ),
    ).rejects.toThrow(/parameters invalid/);
    await expect(
      withTenant(TENANT_YE, () =>
        runs.run({
          reportKey: "localization.yemen-zakat-al-mal",
          params: { asOf: "2026-01-31", zakatRatePct: "2.5", locale: "en" },
          ctx,
        }),
      ),
    ).rejects.toThrow(/parameters invalid/);
    // A malformed nisab (a negative figure) is refused — never coerced.
    await expect(
      withTenant(TENANT_YE, () =>
        runs.run({
          reportKey: "localization.yemen-zakat-al-mal",
          params: { asOf: "2026-01-31", zakatRatePct: "2.5", nisabAmount: "-85000", locale: "en" },
          ctx,
        }),
      ),
    ).rejects.toThrow(/parameters invalid/);
  });

  it("S5 — THE PERMISSION FLOOR: a session without the country-pack family key is refused at the run seam (the contract's own requiredPermission)", async () => {
    await expect(
      withTenant(TENANT_YE, () =>
        runs.run({
          reportKey: "localization.yemen-sales-tax",
          params: { dateFrom: "2026-01-01", dateTo: "2026-01-31", salesRatePct: "5", purchaseRatePct: "5", locale: "en" },
          ctx: yeContext(TENANT_YE, new Set(["reporting.reports.run"])),
        }),
      ),
    ).rejects.toThrow(/localization.country-packs.manage/);
    await expect(
      withTenant(TENANT_YE, () =>
        runs.run({
          reportKey: "localization.yemen-zakat-al-mal",
          params: { asOf: "2026-01-31", zakatRatePct: "2.5", nisabAmount: "85000", locale: "en" },
          ctx: yeContext(TENANT_YE, new Set(["reporting.reports.run"])),
        }),
      ),
    ).rejects.toThrow(/localization.country-packs.manage/);
  });

  it("S6 — THE HONEST EMPTY BOARD + THE ISOLATION FLOOR: a Yemeni tenant with NO posted entries renders the empty board, and the tenants' run rows never cross (RLS)", async () => {
    const salesTaxOutcome = await withTenant(TENANT_YE_C, () =>
      runs.run({
        reportKey: "localization.yemen-sales-tax",
        params: { dateFrom: "2026-01-01", dateTo: "2026-01-31", salesRatePct: "5", purchaseRatePct: "5", locale: "ar" },
        ctx: yeContext(TENANT_YE_C, new Set(["localization.country-packs.manage"])),
      }),
    );
    expect(salesTaxOutcome.status).toBe("SUCCEEDED");
    const salesTax = salesTaxOutcome.result!;
    expect(salesTax.rows).toHaveLength(0);
    expect(salesTax.totals.find((entry) => entry.id === "sales-base")!.amount).toBe("0.0000");
    expect(salesTax.totals.find((entry) => entry.id === "indicative-net-payable")!.amount).toBe("0.0000");
    // Nothing rendered violates the worksheet/rate laws — the empty
    // board is the evidence (the W-237 empty-board precedent).
    expect(salesTax.assertions.every((entry) => entry.status === "PASS")).toBe(true);

    const zakatOutcome = await withTenant(TENANT_YE_C, () =>
      runs.run({
        reportKey: "localization.yemen-zakat-al-mal",
        params: { asOf: "2026-01-31", zakatRatePct: "2.5", nisabAmount: "85000", locale: "ar" },
        ctx: yeContext(TENANT_YE_C, new Set(["localization.country-packs.manage"])),
      }),
    );
    expect(zakatOutcome.status).toBe("SUCCEEDED");
    const zakat = zakatOutcome.result!;
    expect(zakat.rows).toHaveLength(0);
    expect(zakat.totals.find((entry) => entry.id === "zakat-base")!.amount).toBe("0.0000");
    // The empty board's honest zakat: the base 0.0000 sits below the
    // caller-supplied nisab → the honest 0.0000, never a blank.
    expect(zakat.totals.find((entry) => entry.id === "zakat-due")!.amount).toBe("0.0000");
    expect(zakat.assertions.every((entry) => entry.status === "PASS")).toBe(true);

    // The run rows land in each tenant's OWN register (RLS) — the S2/S3
    // runs for the main tenant, the below-nisab run for the second, the
    // empty-board runs for the third, never crossed.
    const su = await superuserClient();
    const counts = await su.query<{ tenant_id: string; report_key: string; n: number }>(
      `SELECT tenant_id, report_key, count(*)::int AS n FROM report_runs
         WHERE report_key IN ('localization.yemen-sales-tax', 'localization.yemen-zakat-al-mal')
         AND tenant_id IN ($1, $2, $3)
         GROUP BY tenant_id, report_key ORDER BY tenant_id, report_key`,
      [TENANT_YE, TENANT_YE_B, TENANT_YE_C],
    );
    await su.end();
    const byTenant = new Map(counts.rows.map((row) => [`${row.tenant_id}:${row.report_key}`, row.n]));
    expect(byTenant.get(`${TENANT_YE}:localization.yemen-sales-tax`)).toBe(1);
    expect(byTenant.get(`${TENANT_YE}:localization.yemen-zakat-al-mal`)).toBe(1);
    expect(byTenant.get(`${TENANT_YE_B}:localization.yemen-zakat-al-mal`)).toBe(1);
    expect(byTenant.get(`${TENANT_YE_B}:localization.yemen-sales-tax`)).toBeUndefined();
    expect(byTenant.get(`${TENANT_YE_C}:localization.yemen-sales-tax`)).toBe(1);
    expect(byTenant.get(`${TENANT_YE_C}:localization.yemen-zakat-al-mal`)).toBe(1);
  });
});
