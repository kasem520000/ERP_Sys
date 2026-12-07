import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { BuilderService } from "../../modules/analytics/application/builder-service";
import { BudgetExceededError, checkBudget } from "../../modules/analytics/application/dataset-executor";
import { findDataset } from "../../modules/analytics/registry/datasets";

/**
 * PHASE-057 (W-118 — T-03, CR-27) · the report-builder DB suite — the
 * definitions CRUD + the parameterized executor over real PostgreSQL:
 *
 * - THE ASSEMBLY LAW (acceptance #1): a saved definition runs over the
 *   governed dataset with different parameters — the picks are the
 *   structured shape at EVERY seam (create/update/run), unknown ids fail
 *   typed, and the raw-SQL ban holds at the API boundary (there is no
 *   field that accepts SQL text — the injection-shaped payload rides a
 *   parameter).
 * - THE OA-06 BUDGET LAW (D-03): the hot paths EXPLAIN-verify within their
 *   declared budgets on the seeded data (the estimated-cost evidence is
 *   recorded in the result envelope); the fail-closed arm (the typed
 *   budget-exceeded naming the budget) is proven at the pure check.
 * - THE RUN LEDGER (D-04): every execution writes its report_runs row
 *   (report_key = builder:{definitionId}) with the lifecycle
 *   RUNNING → SUCCEEDED and the result envelope; a failed run records
 *   the typed error (never a mask).
 * - THE ROW SCOPING (W-116's scope conditions): the POS dataset's channel
 *   pin holds — the STANDARD-channel seed rows are invisible there; the
 *   tenant scoping rides the RLS session GUC (the isolation suite's own
 *   A-family; this spec rides the app-role path exactly as production
 *   runs).
 */

const TENANT = "57575757-5757-5757-5757-575757575757";
const ACTOR = "5f5f5f5f-0000-4000-8000-00000000005f";

const BRANCH_ID = "58585858-0000-4000-8000-000000000001";
const CUSTOMER_ID = "58585858-0000-4000-8000-000000000002";
const UOM_ID = "58585858-0000-4000-8000-000000000003";
const ITEM_ID = "58585858-0000-4000-8000-000000000004";
const CATEGORY_ID = "58585858-0000-4000-8000-000000000005";
const INVOICE_1 = "58585858-0000-4000-8000-000000000011";
const INVOICE_2 = "58585858-0000-4000-8000-000000000012";
const INVOICE_3 = "58585858-0000-4000-8000-000000000013";

async function seed(): Promise<void> {
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Analytics Tenant', 'مستأجر التحليلات', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'analytics@iso.test', 'Analytics Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR],
  );
  await su.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'HQ', 'HQ', 'الرئيسي')
     ON CONFLICT (id) DO NOTHING`,
    [BRANCH_ID, TENANT],
  );
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar)
     VALUES ($1, $2, 'CUSTOMER', 'C-1', 'ISO Analytics Customer', 'عميل التحليلات')
     ON CONFLICT (id) DO NOTHING`,
    [CUSTOMER_ID, TENANT],
  );
  await su.query(
    `INSERT INTO uoms (id, tenant_id, code, name)
     VALUES ($1, $2, 'EA', 'Each')
     ON CONFLICT (id) DO NOTHING`,
    [UOM_ID, TENANT],
  );
  await su.query(
    `INSERT INTO item_categories (id, tenant_id, code, name)
     VALUES ($1, $2, 'GEN', 'General')
     ON CONFLICT (id) DO NOTHING`,
    [CATEGORY_ID, TENANT],
  );
  await su.query(
    `INSERT INTO items (id, tenant_id, sku, name, kind, uom_id, category_id)
     VALUES ($1, $2, 'SKU-AN-1', 'Analytics Item', 'STOCK', $3, $4)
     ON CONFLICT (id) DO NOTHING`,
    [ITEM_ID, TENANT, UOM_ID, CATEGORY_ID],
  );
  // Three DRAFT invoices spread over two months (the totals floor holds:
  // gross = net + tax; the status filter is the spec's own arm).
  const invoices: Array<[string, string, number, number]> = [
    [INVOICE_1, "2026-01-10", 1000, 150],
    [INVOICE_2, "2026-01-20", 500, 75],
    [INVOICE_3, "2026-02-05", 250, 37.5],
  ];
  for (const [id, date, net, tax] of invoices) {
    await su.query(
      `INSERT INTO sales_invoices
         (id, tenant_id, branch_id, customer_id, kind, invoice_date, due_date,
          currency_code, status, total_net, total_tax, total_gross, channel)
       VALUES ($1, $2, $3, $4, 'CREDIT', $5, $5, 'SAR', 'DRAFT', $6, $7, $8, 'STANDARD')
       ON CONFLICT (id) DO NOTHING`,
      [id, TENANT, BRANCH_ID, CUSTOMER_ID, date, net, tax, net + tax],
    );
  }
  // Two lines on the first invoice (the sales_by_item dataset's arm).
  const lines: Array<[string, string, number, number, number]> = [
    ["58585858-0000-4000-8000-000000000021", INVOICE_1, 4, 500, 575],
    ["58585858-0000-4000-8000-000000000022", INVOICE_1, 2, 250, 287.5],
  ];
  for (const [index, [id, invoiceId, qty, net, tax]] of lines.entries()) {
    await su.query(
      `INSERT INTO sales_invoice_lines
         (id, tenant_id, invoice_id, line_no, item_id, qty, unit_price,
          net_amount, tax_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (id) DO NOTHING`,
      [id, TENANT, invoiceId, index + 1, ITEM_ID, qty, net, net, tax],
    );
  }
}

function buildBuilderService(): BuilderService {
  const audit = new AuditService(new DrizzleAuditStore());
  const numbering = new NumberingService(audit);
  return new BuilderService(numbering);
}

beforeAll(async () => {
  ensureTestDb();
  await seed();
});

const SALES_PICKS = {
  dimensionIds: ["month", "branch"],
  measureIds: ["net_total", "invoice_count"],
  filters: [
    { filterId: "date_from", operator: "gte" as const, values: ["2026-01-01"] },
    { filterId: "date_to", operator: "lte" as const, values: ["2026-12-31"] },
  ],
  limit: 100,
};

describe("PHASE-057 W-118 — the report-builder definitions CRUD + the executor", () => {
  it("(a) the dataset catalog read lists the governed registry with its whitelists", () => {
    const service = buildBuilderService();
    const catalog = service.listDatasets();
    expect(catalog.length).toBe(11);
    const sales = catalog.find((d) => (d as { id: string }).id === "sales");
    expect(sales).toBeDefined();
  });

  it("(b) creates a definition with the RD- numbering and re-runs it with different parameters (acceptance #1)", async () => {
    const service = buildBuilderService();
    const created = await withTenant(TENANT, () =>
      service.createDefinition({
        name: "Monthly sales by branch",
        nameAr: "المبيعات الشهرية حسب الفرع",
        datasetId: "sales",
        picks: SALES_PICKS,
        paramDefaults: {},
        chartType: "bar",
        actorId: ACTOR,
      }),
    );
    expect(created.definitionNo).toMatch(/^RD-\d{4}-\d{6}$/);
    expect(created.datasetId).toBe("sales");

    // The first run — the WHOLE year.
    const first = await withTenant(TENANT, () =>
      service.runDefinition(created.id, { requestedBy: ACTOR }),
    );
    expect(first.status).toBe("SUCCEEDED");
    expect(first.result.rowCount).toBe(2); // January + February
    const janRow = first.result.rows.find((r) => r.d_month === "2026-01");
    expect(janRow?.m_net_total).toBe("1500.0000"); // 1000 + 500 — wire major-unit strings
    expect(janRow?.m_invoice_count).toBe(2);
    expect(first.result.estimatedCost).toBeLessThanOrEqual(
      findDataset("sales")!.budget.maxEstimatedCost,
    );

    // The re-run with DIFFERENT parameters — February only.
    const second = await withTenant(TENANT, () =>
      service.runDefinition(created.id, {
        requestedBy: ACTOR,
        filters: [
          { filterId: "date_from", operator: "gte", values: ["2026-02-01"] },
          { filterId: "date_to", operator: "lte", values: ["2026-02-28"] },
        ],
      }),
    );
    expect(second.status).toBe("SUCCEEDED");
    expect(second.result.rowCount).toBe(1);
    expect(second.result.rows[0]?.d_month).toBe("2026-02");
    expect(second.result.rows[0]?.m_net_total).toBe("250.0000");

    // The run ledger carries BOTH runs (report_key = builder:{id}).
    const runs = await withTenant(TENANT, () => service.listRuns(created.id, 10));
    expect(runs.length).toBeGreaterThanOrEqual(2);
    expect(runs.every((r) => r.reportKey === `builder:${created.id}`)).toBe(true);
    expect(runs[0]?.status).toBe("SUCCEEDED");

    // The update seam re-validates the picks (the raw-SQL ban holds).
    const updated = await withTenant(TENANT, () =>
      service.updateDefinition(created.id, {
        picks: { ...SALES_PICKS, limit: 50 },
        actorId: ACTOR,
      }),
    );
    expect(updated.version).toBeGreaterThan(created.version);
    await expect(
      withTenant(TENANT, () =>
        service.updateDefinition(created.id, {
          picks: { ...SALES_PICKS, dimensionIds: ["1; DROP TABLE sales_invoices"] },
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/unknown-dimension" });

    // The plain delete works (no dependents).
    await withTenant(TENANT, async () => {
      await service.deleteDefinition(created.id);
    });
    await expect(
      withTenant(TENANT, () => service.getDefinition(created.id)),
    ).rejects.toMatchObject({ code: "analytics/definition-not-found" });
  });

  it("(c) THE RAW-SQL BAN at the create seam — unknown ids fail typed; the injection-shaped VALUE rides a parameter", async () => {
    const service = buildBuilderService();
    await expect(
      withTenant(TENANT, () =>
        service.createDefinition({
          name: "Injection probe",
          nameAr: null,
          datasetId: "pg_catalog.pg_tables",
          picks: SALES_PICKS,
          paramDefaults: {},
          chartType: "table",
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/unknown-dataset" });
    await expect(
      withTenant(TENANT, () =>
        service.createDefinition({
          name: "Injection probe 2",
          nameAr: null,
          datasetId: "sales",
          picks: { ...SALES_PICKS, dimensionIds: ["month); DROP TABLE report_definitions; --"] },
          paramDefaults: {},
          chartType: "table",
          actorId: ACTOR,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/unknown-dimension" });
    // The injection-shaped status VALUE rides a parameter — it matches
    // nothing, it never executes.
    const preview = await withTenant(TENANT, () =>
      service.previewQuery({
        datasetId: "sales",
        dimensionIds: ["status"],
        measureIds: ["invoice_count"],
        filters: [
          {
            filterId: "status",
            operator: "eq",
            values: ["DRAFT' OR '1'='1"],
          },
        ],
        limit: 10,
      }),
    );
    expect(preview.rowCount).toBe(0);
  });

  it("(d) THE OA-06 BUDGET LAW — the hot paths EXPLAIN-verify within their budgets; the check fails closed typed", () => {
    const sales = findDataset("sales")!;
    expect(checkBudget(sales, sales.budget.maxEstimatedCost)).toBe(
      sales.budget.maxEstimatedCost,
    );
    expect(() => checkBudget(sales, sales.budget.maxEstimatedCost + 0.01)).toThrow(
      BudgetExceededError,
    );
  });

  it("(e) the ad-hoc preview honors the dataset scope conditions (the POS channel pin)", async () => {
    const service = buildBuilderService();
    // The pos_sales dataset's channel pin is a MANDATORY scope condition:
    // the STANDARD-channel seed rows are invisible there.
    const pos = await withTenant(TENANT, () =>
      service.previewQuery({
        datasetId: "pos_sales",
        dimensionIds: ["status"],
        measureIds: ["invoice_count"],
        filters: [],
        limit: 10,
      }),
    );
    expect(pos.rowCount).toBe(0);
  });

  it("(f) the sales_by_item dataset joins the lines to the items (the item hierarchy)", async () => {
    const service = buildBuilderService();
    const result = await withTenant(TENANT, () =>
      service.previewQuery({
        datasetId: "sales_by_item",
        dimensionIds: ["item"],
        measureIds: ["qty_total", "net_total"],
        filters: [],
        limit: 10,
      }),
    );
    expect(result.rowCount).toBe(1);
    const row = result.rows[0]!;
    expect(row.d_item).toBe("Analytics Item");
    expect(row.m_qty_total).toBe("6.000000");
    expect(row.m_net_total).toBe("750.0000");
  });

  it("(g) a disallowed operator surfaces a typed run failure in the ledger — never a mask (the never-mask law)", async () => {
    const service = buildBuilderService();
    const created = await withTenant(TENANT, () =>
      service.createDefinition({
        name: "Broken measure probe",
        nameAr: null,
        datasetId: "sales",
        picks: SALES_PICKS,
        paramDefaults: {},
        chartType: "table",
        actorId: ACTOR,
      }),
    );
    // The missing-required-filter arm (the ar_aging as-of law) fails typed
    // at the preview seam — never a silent zero-row result.
    await expect(
      withTenant(TENANT, () =>
        service.previewQuery({
          datasetId: "ar_aging",
          dimensionIds: ["bucket"],
          measureIds: ["outstanding_total"],
          filters: [],
          limit: 10,
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/missing-required-filter" });
    // The run path records the failure in the ledger: a disallowed
    // operator (status carries eq/neq/in only) fails typed at the
    // assembly — the run row records the typed error code.
    await expect(
      withTenant(TENANT, () =>
        service.runDefinition(created.id, {
          requestedBy: ACTOR,
          filters: [{ filterId: "status", operator: "gt", values: ["POSTED"] }],
        }),
      ),
    ).rejects.toMatchObject({ code: "analytics/operator-not-allowed" });
    const runs = await withTenant(TENANT, () => service.listRuns(created.id, 10));
    expect(runs.some((run) => run.status === "FAILED")).toBe(true);
    expect(runs.find((run) => run.status === "FAILED")?.errorCode).toBe(
      "analytics/operator-not-allowed",
    );
    await withTenant(TENANT, async () => {
      await service.deleteDefinition(created.id);
    });
  });
});
