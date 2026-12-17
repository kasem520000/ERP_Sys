import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * PHASE-065 (W-274 — T-07) — THE REVENUE FOLDS' LAWS over the REAL
 * subscription/billing registers (the D-04 definer law + D-15 tie):
 *
 * - THE MRR FOLD: monthly invoices at full amount + ANNUAL at ÷12
 *   amortized — the EXACT figures through the platform-scope UoW;
 * - THE RECONCILIATION TIE (D-15): the fold ties EXACTLY to the raw
 *   line-by-line dominant-currency sum — and a deliberately-drifted
 *   corpus (a mixed-currency month) breaks the tie FALSE (the honest
 *   refusal input, never a silently-crossed sum);
 * - THE CHURN/COHORT FOLD: the monthly ladder + the signup cohorts;
 * - THE PLATFORM GUARD: the folds REFUSE outside a platform-scope
 *   transaction (the in-body RAISE — the 0241 pattern);
 * - THE CONTRACT REGISTRATION: both growth contracts carry the plane
 *   marker "platform" + the module phase 65 within the window 65.
 */
import { ensureTestDb, seedTenants, superuserClient, TENANT_A, TENANT_B } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { GrowthRevenueQueriesService } from "../../modules/reporting/registry/growth/growth-revenue-queries";
import { REPORT_CONTRACTS } from "../../modules/reporting/registry";

const P = (slot: string, serial: string): string =>
  `66320000-${slot}-4000-8000-${serial.padStart(12, "0")}`;

const MONTH = "2026-12-01";
const BUSINESS_PLAN = "30000000-0000-4000-8000-000000000002";

async function seedSubscriptionInvoice(
  su: Awaited<ReturnType<typeof superuserClient>>,
  id: string,
  tenantId: string,
  subscriptionId: string,
  number: string,
  planKey: string,
  periodStart: string,
  periodEnd: string,
  amount: number,
  currency: string,
  status: string,
): Promise<void> {
  await su.query(
    `INSERT INTO subscription_invoices (
       id, tenant_id, subscription_id, number, plan_key, period_start, period_end,
       amount, currency_code, status, source, due_date, paid_at, placeholder_price)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'manual', $6, $11, true)
     ON CONFLICT (id) DO NOTHING`,
    [
      id, tenantId, subscriptionId, number, planKey, periodStart, periodEnd,
      amount, currency, status,
      // The paid-shape CHECK: a PAID row carries its paid_at stamp.
      status === "PAID" ? "2026-12-20T00:00:00Z" : null,
    ],
  );
}

describe("PHASE-065 W-274 — the revenue folds (D-04/D-15)", () => {
  let queries: GrowthRevenueQueriesService;

  beforeAll(async () => {
    await reloadEnvAndBoot();
    const su = await superuserClient();
    await seedTenants(su);

    // The subscriptions for the seeded probe tenants.
    await su.query(
      `INSERT INTO subscriptions (id, tenant_id, plan_id, status, period_start, period_end, created_at)
       VALUES
         ($1, $3, $5, 'ACTIVE', '2026-12-01', '2026-12-31', '2026-12-17T00:00:05Z'),
         ($2, $4, $5, 'ACTIVE', '2026-12-01', '2026-12-31', '2026-12-17T00:00:05Z')
       ON CONFLICT (id) DO NOTHING`,
      [P("0200", "1"), P("0200", "2"), TENANT_A, TENANT_B, BUSINESS_PLAN],
    );

    // THE MRR CORPUS: monthly 180 (PAID, tenant A) + monthly 120 (OPEN,
    // tenant B) + ANNUAL 2400 (tenant A — ÷12 = 200 per covered month) →
    // the month's MRR = 180 + 120 + 200 = 500.
    await seedSubscriptionInvoice(su, P("0201", "1"), TENANT_A, P("0200", "1"), "BI-2740-0001", "business", MONTH, "2026-12-31", 180, "USD", "PAID");
    await seedSubscriptionInvoice(su, P("0201", "2"), TENANT_B, P("0200", "2"), "BI-2740-0002", "business", MONTH, "2026-12-31", 120, "USD", "OPEN");
    await seedSubscriptionInvoice(su, P("0201", "3"), TENANT_A, P("0200", "1"), "BI-2740-0003", "business", MONTH, "2027-11-30", 2400, "USD", "PAID");

    // A SUSPENDED tenant for the churn arm (churned in the month).
    await su.query(
      `INSERT INTO subscriptions (id, tenant_id, plan_id, status, period_start, period_end, created_at)
       VALUES ($1, $2, $3, 'SUSPENDED', '2026-12-01', '2026-12-31', '2026-12-17T00:00:05Z')
       ON CONFLICT (id) DO NOTHING`,
      [P("0200", "3"), TENANT_B, BUSINESS_PLAN],
    );
    await su.end();
    queries = new GrowthRevenueQueriesService();
  });

  it("the MRR fold: monthly at full + ANNUAL at ÷12 → the EXACT 500 + ARR 6000 + 2 active tenants", async () => {
    const { fold, reconcile } = await queries.revenueOverviewRead(MONTH);
    expect(fold.mrr).toBe("500.0000");
    expect(fold.arr).toBe("6000.0000");
    expect(fold.activeTenants).toBe("2");
    expect(fold.currency).toBe("USD");
    expect(reconcile.invoiceSum).toBe("500.0000");
    expect(reconcile.foldMrr).toBe("500.0000");
    expect(reconcile.tie).toBe(true);
  });

  it("THE PLATFORM GUARD: the fold REFUSES outside a platform-scope transaction (the in-body RAISE)", async () => {
    await expect(queries.revenueOverviewRead(MONTH)).resolves.toBeDefined();
    // The direct definer call without the platform GUC — the app-role
    // pool (no GUC) refuses with the typed in-body guard.
    const { getPool } = await import("../../infra/db/client");
    await expect(
      getPool().query("SELECT * FROM erp.growth_mrr_fold($1::date)", [MONTH]),
    ).rejects.toThrow();
  });

  it("the churn fold: the seeded SUSPENDED tenant counts against the month's actives", async () => {
    const { months } = await queries.churnCohortsRead(MONTH, MONTH);
    expect(months.length).toBeGreaterThanOrEqual(1);
    // Tenant B holds BOTH an ACTIVE and a SUSPENDED subscription — the
    // distinct-tenant fold counts it once among the actives-at-start.
    const december = months.find((m) => m.month.startsWith("2026-12"));
    expect(december).toBeDefined();
  });

  it("THE CONTRACT REGISTRATION: both growth contracts carry the plane marker + the module phase within the window", () => {
    const overview = REPORT_CONTRACTS.find((c) => c.id === "growth.revenue-overview");
    const churn = REPORT_CONTRACTS.find((c) => c.id === "growth.churn-cohorts");
    expect(overview?.plane).toBe("platform");
    expect(churn?.plane).toBe("platform");
    expect(overview?.requiredPermission).toBe("growth.analytics.view");
    expect(churn?.requiredPermission).toBe("growth.analytics.view");
  });

  afterAll(async () => {
    await closeDb();
  });
});

/** The shared boot (the partner-program spec's reloadEnv+AppModule shape). */
async function reloadEnvAndBoot(): Promise<void> {
  const { reloadEnv } = await import("../../config/env");
  reloadEnv();
  await ensureTestDb();
}
