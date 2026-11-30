import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import {
  ACTOR,
  newDocId,
  posting,
  setupAccountingFixture,
  su,
  withTenant,
} from "./fixtures";
import { SegmentStatementsService } from "../../modules/accounting/application/segment-statements.service";

/**
 * PHASE-053 (W-55 — T-06) — THE SEGMENT STATEMENTS DB SPEC (the acceptance
 * #5 arms over real PostgreSQL 16 through the REAL PostingService and the
 * REAL segment-statements service — the dimension engine's own reads,
 * never a parallel computation):
 *
 * - THE PICKER: the segments read lists the ACTIVE definitions with their
 *   registered values (the INACTIVE definition ABSENT; the EMPLOYEE slot
 *   declares its value source);
 * - THE TIE-OUT (§6 #5): two branches produce independent P&L sets; the
 *   consolidated totals equal the Σ of the segment sets over the STAMPED
 *   book (the partition law NAMED: a line unstamped with the dimension
 *   belongs to NO segment — the BAG-stamped and unstamped remainder
 *   reconciles the consolidated exactly);
 * - THE BAG DIMENSION ARM: a BAG filter (the jsonb bag's key) slices the
 *   same windows (the retail product line's own P&L);
 * - THE INDIRECT CASH-FLOW (A-07): the segment's cash-flow renders from
 *   the dimension engine's own reads — net income + the working-capital
 *   deltas tie to the SEGMENT's own cash Δ (difference 0, the cfCashTie
 *   law on the sliced scope); the consolidated read ties identically;
 * - THE YTD SEGMENT: the segment P&L's YTD column is the SEGMENT's own
 *   fiscal-year movement (never the consolidated one);
 * - THE COMPARE (PP-05): the one-click period-vs-period comparison — the
 *   current window + the prior window + the per-line and per-total
 *   variance, exact;
 * - THE REFUSALS: the fail-closed filter laws (SEGMENT_DIMENSION_UNKNOWN ·
 *   SEGMENT_VALUE_UNKNOWN · SEGMENT_DIMENSION_INACTIVE — never a silent
 *   consolidated fallback).
 */

/** The DEDICATED tenant (the W-54 isolation precedent: the tie-out's
 * consolidated read must see ONLY this spec's controlled world). */
const TENANT_W55 = "53535355-5355-4555-8555-535353545355";
const BRANCH_NORTH = "aaaaaaaa-b055-4b55-8b55-aaaaaaaaaa01";
const BRANCH_SOUTH = "aaaaaaaa-b055-4b55-8b55-aaaaaaaaaa02";

let suClient: Client;
let service: SegmentStatementsService;
let revenueAccountId = "";
let rentAccountId = "";
let cashAccountId = "";

async function armDimensionsFlag(on: boolean): Promise<void> {
  const client = await su();
  if (on) {
    await client.query(
      `INSERT INTO entitlements (id, tenant_id, feature_key, source)
       VALUES (gen_random_uuid(), $1, 'accounting.dimensions', 'MANUAL')
       ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
      [TENANT_W55],
    );
  } else {
    await client.query(
      `DELETE FROM entitlements WHERE tenant_id = $1 AND feature_key = 'accounting.dimensions'`,
      [TENANT_W55],
    );
  }
  await client.end();
}

function entryOf(input: {
  docId: string;
  debitAccountId: string;
  creditAccountId: string;
  amount: string;
  entryDate: string;
  departmentId?: string;
  bagDimensions?: Record<string, string>;
}): Parameters<typeof posting.post>[0] {
  return {
    source: { docType: "journal_entry", docId: input.docId, operation: "post" },
    entryDate: input.entryDate,
    description: { en: "W55 segment-statements spec", ar: "مواصفة القوائم القطاعية" },
    currency: "SAR",
    lines: [
      {
        accountId: input.debitAccountId,
        direction: "DEBIT",
        amount: input.amount,
        ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
        ...(input.bagDimensions !== undefined ? { dimensions: input.bagDimensions } : {}),
      },
      {
        accountId: input.creditAccountId,
        direction: "CREDIT",
        amount: input.amount,
        ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
        ...(input.bagDimensions !== undefined ? { dimensions: input.bagDimensions } : {}),
      },
    ],
  };
}

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W55 (segment statements)', 'المستأجر قوائم قطاعية', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W55],
  );
  await su0.end();
  await withTenant(TENANT_W55, async () => {
    const { provisionCoaTemplate } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await provisionCoaTemplate();
    // The CASH purpose mapping (the tenant-setup step the 0008 header
    // documents — the cash-flow's own cash-equivalent tie needs it).
    const { findAccountByCode, findActivePurpose } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const { insertAccountPurpose } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    if ((await findActivePurpose("CASH")) === undefined) {
      const cash = await findAccountByCode("1111");
      if (cash === undefined) throw new Error("fixture account 1111 missing");
      await insertAccountPurpose({ purposeKey: "CASH", accountId: cash.id, activeFrom: "2026-01-01" });
    }
    const revenue = await findAccountByCode("4100");
    const rent = await findAccountByCode("5210");
    const cash = await findAccountByCode("1111");
    if (revenue === undefined || rent === undefined || cash === undefined) {
      throw new Error("fixture CoA accounts missing");
    }
    revenueAccountId = revenue.id;
    rentAccountId = rent.id;
    cashAccountId = cash.id;
  });
  // The fiscal year (monthly periods — August/September OPEN).
  await withTenant(TENANT_W55, async () => {
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const { AuditService } = await import("../../modules/audit/api/audit");
    const { DrizzleAuditStore } = await import("../../modules/audit/infrastructure/drizzle-audit.store");
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
  });
  suClient = await su();
  // The definitions register: the branch HOT dimension (the two arms'
  // own values) + the product_line BAG + the INACTIVE legacy line + the
  // EMPLOYEE slot definition (the picker's value-source law).
  await suClient.query(
    `INSERT INTO analytic_dimension_definitions (id, tenant_id, code, name, name_ar, kind, hot_slot, "values", status)
     VALUES
       (gen_random_uuid(), $1, 'branch', 'Branch', 'الفرع', 'HOT', 'DEPARTMENT', $2::jsonb, 'ACTIVE'),
       (gen_random_uuid(), $1, 'product_line', 'Product line', 'خط المنتج', 'BAG', NULL, $3::jsonb, 'ACTIVE'),
       (gen_random_uuid(), $1, 'legacy_line', 'Legacy line', 'خط قديم', 'BAG', NULL, $4::jsonb, 'INACTIVE'),
       (gen_random_uuid(), $1, 'sales_rep', 'Sales rep', 'مندوب المبيعات', 'HOT', 'EMPLOYEE', '[]'::jsonb, 'ACTIVE')`,
    [
      TENANT_W55,
      JSON.stringify([
        { code: BRANCH_NORTH, name: "North Branch", nameAr: "فرع الشمال" },
        { code: BRANCH_SOUTH, name: "South Branch", nameAr: "فرع الجنوب" },
      ]),
      JSON.stringify([{ code: "retail", name: "Retail", nameAr: "تجزئة" }]),
      JSON.stringify([{ code: "old", name: "Old", nameAr: "قديم" }]),
    ],
  );
  // The flag ON — the stamps validated end-to-end by the engine (the
  // present-stamp registry laws armed; the unstamped posting stays GREEN
  // with no required_dimensions configured — the neutral-zero floor).
  await armDimensionsFlag(true);
  service = new SegmentStatementsService();

  // THE SEEDED WORLD (August + September, all through the REAL engine):
  await withTenant(TENANT_W55, async () => {
    // August — the North branch: revenue 600 (cash), rent 400.
    await posting.post(entryOf({
      docId: newDocId(), debitAccountId: cashAccountId, creditAccountId: revenueAccountId,
      amount: "600.0000", entryDate: "2026-08-15", departmentId: BRANCH_NORTH,
    }));
    await posting.post(entryOf({
      docId: newDocId(), debitAccountId: rentAccountId, creditAccountId: cashAccountId,
      amount: "400.0000", entryDate: "2026-08-16", departmentId: BRANCH_NORTH,
    }));
    // August — the South branch: revenue 300, rent 200.
    await posting.post(entryOf({
      docId: newDocId(), debitAccountId: cashAccountId, creditAccountId: revenueAccountId,
      amount: "300.0000", entryDate: "2026-08-17", departmentId: BRANCH_SOUTH,
    }));
    await posting.post(entryOf({
      docId: newDocId(), debitAccountId: rentAccountId, creditAccountId: cashAccountId,
      amount: "200.0000", entryDate: "2026-08-18", departmentId: BRANCH_SOUTH,
    }));
    // August — the UNSTAMPED entry (the partition law's own remainder).
    await posting.post(entryOf({
      docId: newDocId(), debitAccountId: cashAccountId, creditAccountId: revenueAccountId,
      amount: "100.0000", entryDate: "2026-08-19",
    }));
    // August — the BAG-stamped entry (the product-line arm — carries the
    // bag stamp and NO branch stamp).
    await posting.post(entryOf({
      docId: newDocId(), debitAccountId: cashAccountId, creditAccountId: revenueAccountId,
      amount: "700.0000", entryDate: "2026-08-20", bagDimensions: { product_line: "retail" },
    }));
    // September — the North branch: revenue 500, rent 300.
    await posting.post(entryOf({
      docId: newDocId(), debitAccountId: cashAccountId, creditAccountId: revenueAccountId,
      amount: "500.0000", entryDate: "2026-09-15", departmentId: BRANCH_NORTH,
    }));
    await posting.post(entryOf({
      docId: newDocId(), debitAccountId: rentAccountId, creditAccountId: cashAccountId,
      amount: "300.0000", entryDate: "2026-09-16", departmentId: BRANCH_NORTH,
    }));
  });
});

afterAll(async () => {
  // The flag back to the declared neutral zero (the standing restore).
  await armDimensionsFlag(false);
  await suClient.end();
});

describe("PHASE-053 W-55 — the segment report picker (acceptance #5's picker arm)", () => {
  it("lists the ACTIVE definitions with their registered values — the INACTIVE definition ABSENT, the EMPLOYEE slot's source declared", async () => {
    const picker = await withTenant(TENANT_W55, () => service.picker());
    const codes = picker.definitions.map((definition) => definition.code);
    expect(codes).toContain("branch");
    expect(codes).toContain("product_line");
    expect(codes).toContain("sales_rep");
    expect(codes).not.toContain("legacy_line"); // INACTIVE — never a picker row
    const branch = picker.definitions.find((definition) => definition.code === "branch")!;
    expect(branch.kind).toBe("HOT");
    expect(branch.hotSlot).toBe("DEPARTMENT");
    expect(branch.valueSource).toBe("REGISTER");
    expect(branch.values.map((value) => value.code).sort()).toEqual([BRANCH_NORTH, BRANCH_SOUTH].sort());
    const productLine = picker.definitions.find((definition) => definition.code === "product_line")!;
    expect(productLine.valueSource).toBe("REGISTER");
    expect(productLine.values).toEqual([{ code: "retail", name: "Retail", nameAr: "تجزئة" }]);
    const salesRep = picker.definitions.find((definition) => definition.code === "sales_rep")!;
    expect(salesRep.valueSource).toBe("EMPLOYEES_REGISTRY"); // the 0132 law: the employees registry is the value source
    expect(salesRep.values).toEqual([]);
  });
});

describe("PHASE-053 W-55 — THE TIE-OUT (§6 #5: two branches' independent P&L sets; the partition law)", () => {
  it("the North branch's own P&L — its lines alone, exact", async () => {
    const is = await withTenant(TENANT_W55, () =>
      service.incomeStatement({
        fromDate: "2026-08-01", toDate: "2026-08-31",
        dimensionCode: "branch", valueId: BRANCH_NORTH,
      }),
    );
    expect(is.totals.grossRevenue).toBe("600.0000");
    expect(is.totals.expenseTotal).toBe("400.0000");
    expect(is.totals.netIncome).toBe("200.0000");
    // The YTD column is the SEGMENT's own fiscal-year movement (August
    // only — the year opened empty).
    expect(is.totals.ytdNetIncome).toBe("200.0000");
  });

  it("the South branch's own P&L — its lines alone, exact", async () => {
    const is = await withTenant(TENANT_W55, () =>
      service.incomeStatement({
        fromDate: "2026-08-01", toDate: "2026-08-31",
        dimensionCode: "branch", valueId: BRANCH_SOUTH,
      }),
    );
    expect(is.totals.grossRevenue).toBe("300.0000");
    expect(is.totals.expenseTotal).toBe("200.0000");
    expect(is.totals.netIncome).toBe("100.0000");
  });

  it("THE CONSOLIDATED SET (no filter) — the single book, exact", async () => {
    const is = await withTenant(TENANT_W55, () =>
      service.incomeStatement({ fromDate: "2026-08-01", toDate: "2026-08-31" }),
    );
    expect(is.totals.grossRevenue).toBe("1700.0000");
    expect(is.totals.expenseTotal).toBe("600.0000");
    expect(is.totals.netIncome).toBe("1100.0000");
  });

  it("THE TIE-OUT: the segment sets + the dimensionless remainder reconcile the consolidated EXACTLY (the partition law)", async () => {
    const [north, south, consolidated] = await Promise.all([
      withTenant(TENANT_W55, () =>
        service.incomeStatement({
          fromDate: "2026-08-01", toDate: "2026-08-31",
          dimensionCode: "branch", valueId: BRANCH_NORTH,
        })),
      withTenant(TENANT_W55, () =>
        service.incomeStatement({
          fromDate: "2026-08-01", toDate: "2026-08-31",
          dimensionCode: "branch", valueId: BRANCH_SOUTH,
        })),
      withTenant(TENANT_W55, () =>
        service.incomeStatement({ fromDate: "2026-08-01", toDate: "2026-08-31" })),
    ]);
    // Σ(segments) over the stamped book: 200 + 100.
    const segmentsTotal = Number(north.totals.netIncome) + Number(south.totals.netIncome);
    // The dimensionless remainder: the unstamped entry (100 net) + the
    // BAG-stamped entry (700 net — product_line stamped, branch unstamped).
    const remainder = 100 + 700;
    expect(segmentsTotal + remainder).toBe(Number(consolidated.totals.netIncome));
    expect(consolidated.totals.netIncome).toBe("1100.0000");
    // The partition law's OWN faces: no segment ever sees the unstamped
    // or the other-dimension-only lines.
    expect(Number(north.totals.grossRevenue) + Number(south.totals.grossRevenue)).toBe(900);
    expect(Number(consolidated.totals.grossRevenue)).toBe(1700);
  });

  it("THE BAG DIMENSION ARM: the product-line filter slices the same windows (the retail line's own P&L)", async () => {
    const is = await withTenant(TENANT_W55, () =>
      service.incomeStatement({
        fromDate: "2026-08-01", toDate: "2026-08-31",
        dimensionCode: "product_line", valueId: "retail",
      }),
    );
    expect(is.totals.grossRevenue).toBe("700.0000");
    expect(is.totals.expenseTotal).toBe("0.0000");
    expect(is.totals.netIncome).toBe("700.0000");
  });
});

describe("PHASE-053 W-55 — THE INDIRECT CASH-FLOW (A-07: the segment's own reads)", () => {
  it("the North branch's cash flow — net income ± deltas ties to the SEGMENT's cash Δ (difference 0)", async () => {
    const cf = await withTenant(TENANT_W55, () =>
      service.cashFlow({
        fromDate: "2026-08-01", toDate: "2026-08-31",
        dimensionCode: "branch", valueId: BRANCH_NORTH,
      }),
    );
    expect(cf.totals.netIncome).toBe("200.0000");
    expect(cf.totals.actualCashDelta).toBe("200.0000"); // +600 revenue cash − 400 rent cash
    expect(cf.totals.computedChange).toBe("200.0000");
    expect(cf.totals.difference).toBe("0.0000"); // the cfCashTie law on the sliced scope
  });

  it("the consolidated cash flow — the same machinery unfiltered (difference 0)", async () => {
    const cf = await withTenant(TENANT_W55, () =>
      service.cashFlow({ fromDate: "2026-08-01", toDate: "2026-08-31" }),
    );
    expect(cf.totals.netIncome).toBe("1100.0000");
    expect(cf.totals.actualCashDelta).toBe("1100.0000");
    expect(cf.totals.difference).toBe("0.0000");
  });
});

describe("PHASE-053 W-55 — THE YTD SEGMENT (the fiscal-year column's own law)", () => {
  it("September's North P&L: the period column September's alone, the YTD column the segment's Aug+Sep movement", async () => {
    const is = await withTenant(TENANT_W55, () =>
      service.incomeStatement({
        fromDate: "2026-09-01", toDate: "2026-09-30",
        dimensionCode: "branch", valueId: BRANCH_NORTH,
      }),
    );
    expect(is.totals.netIncome).toBe("200.0000"); // September alone: 500 − 300
    expect(is.totals.ytdNetIncome).toBe("400.0000"); // Aug 200 + Sep 200 — the SEGMENT's YTD, never the consolidated 1300
  });
});

describe("PHASE-053 W-55 — THE ONE-CLICK PERIOD-VS-PERIOD COMPARISON (PP-05)", () => {
  it("current September vs prior August on the North branch — both windows + the exact variance", async () => {
    const comparison = await withTenant(TENANT_W55, () =>
      service.periodComparison({
        current: { fromDate: "2026-09-01", toDate: "2026-09-30" },
        prior: { fromDate: "2026-08-01", toDate: "2026-08-31" },
        dimensionCode: "branch",
        valueId: BRANCH_NORTH,
      }),
    );
    expect(comparison.current.totals.netIncome).toBe("200.0000");
    expect(comparison.prior.totals.netIncome).toBe("200.0000");
    expect(comparison.variance.totals.netIncome).toEqual({
      current: "200.0000",
      prior: "200.0000",
      delta: "0.0000",
    });
    expect(comparison.variance.totals.netRevenue).toEqual({
      current: "500.0000",
      prior: "600.0000",
      delta: "-100.0000",
    });
    expect(comparison.variance.totals.expenseTotal).toEqual({
      current: "300.0000",
      prior: "400.0000",
      delta: "-100.0000",
    });
    // The per-line variance: the revenue line and the rent line each
    // carries current/prior/delta exactly.
    const revenueLine = comparison.variance.revenue.find(
      (line) => line.accountId === revenueAccountId,
    )!;
    expect(revenueLine.current).toBe("500.0000");
    expect(revenueLine.prior).toBe("600.0000");
    expect(revenueLine.delta).toBe("-100.0000");
    const rentLine = comparison.variance.expenses.find(
      (line) => line.accountId === rentAccountId,
    )!;
    expect(rentLine.current).toBe("300.0000");
    expect(rentLine.prior).toBe("400.0000");
    expect(rentLine.delta).toBe("-100.0000");
  });

  it("the consolidated compare (no segment) — the same one-click over the whole book", async () => {
    const comparison = await withTenant(TENANT_W55, () =>
      service.periodComparison({
        current: { fromDate: "2026-09-01", toDate: "2026-09-30" },
        prior: { fromDate: "2026-08-01", toDate: "2026-08-31" },
      }),
    );
    expect(comparison.prior.totals.netIncome).toBe("1100.0000");
    expect(comparison.current.totals.netIncome).toBe("200.0000");
    expect(comparison.variance.totals.netIncome).toEqual({
      current: "200.0000",
      prior: "1100.0000",
      delta: "-900.0000",
    });
  });
});

describe("PHASE-053 W-55 — THE FAIL-CLOSED REFUSALS (never a silent consolidated fallback)", () => {
  it("an unknown dimension code refuses typed (SEGMENT_DIMENSION_UNKNOWN)", async () => {
    await expect(
      withTenant(TENANT_W55, () =>
        service.incomeStatement({
          fromDate: "2026-08-01", toDate: "2026-08-31",
          dimensionCode: "no_such_dimension", valueId: BRANCH_NORTH,
        })),
    ).rejects.toMatchObject({ code: "SEGMENT_DIMENSION_UNKNOWN" });
  });

  it("an unregistered value refuses typed (SEGMENT_VALUE_UNKNOWN)", async () => {
    await expect(
      withTenant(TENANT_W55, () =>
        service.incomeStatement({
          fromDate: "2026-08-01", toDate: "2026-08-31",
          dimensionCode: "branch", valueId: "aaaaaaaa-b055-4b55-8b55-aaaaaaaaaa99",
        })),
    ).rejects.toMatchObject({ code: "SEGMENT_VALUE_UNKNOWN" });
  });

  it("an INACTIVE definition refuses typed (SEGMENT_DIMENSION_INACTIVE)", async () => {
    await expect(
      withTenant(TENANT_W55, () =>
        service.incomeStatement({
          fromDate: "2026-08-01", toDate: "2026-08-31",
          dimensionCode: "legacy_line", valueId: "old",
        })),
    ).rejects.toMatchObject({ code: "SEGMENT_DIMENSION_INACTIVE" });
  });

  it("a lone dimensionCode without valueId refuses typed at the service face (never a half-filter)", async () => {
    await expect(
      withTenant(TENANT_W55, () =>
        service.incomeStatement({
          fromDate: "2026-08-01", toDate: "2026-08-31",
          dimensionCode: "branch",
        }),
      ),
    ).rejects.toMatchObject({ code: "SEGMENT_VALUE_UNKNOWN" });
  });
});
