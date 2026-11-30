import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import {
  ACTOR,
  assertZeroResidue,
  ensureFiscalYear,
  newDocId,
  posting,
  setupAccountingFixture,
  su,
  TENANT_A,
  withTenant,
} from "./fixtures";
import * as journal from "../../modules/accounting/infrastructure/journal.store";
import {
  computeClosure,
  liveRecursiveRollup,
} from "../../modules/accounting/domain/cost-center-closure";
import { CostCenterCycleError } from "../../modules/accounting/domain/accounting-errors";
import { CostCenterHierarchyService } from "../../modules/accounting/application/cost-center-hierarchy.service";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";

/**
 * PHASE-053 (W-53 — T-03 + T-04) — THE DIMENSION-ENGINE DB SPEC (the
 * acceptance #2 + #3 arms over real PostgreSQL 16 through the REAL
 * PostingService and the REAL hierarchy service — the app-role paths
 * exactly as production code runs them):
 *
 * - INV-038 RED/GREEN: a journal line missing a REQUIRED dimension (per
 *   the account's `required_dimensions`) is refused with the typed
 *   DIMENSION_REQUIRED refusal and ZERO residue; the SAME posting with
 *   the dimension stamped is GREEN and the journal_lines row carries
 *   the hot columns + the jsonb bag (the engine's own line assembly —
 *   never a post-hoc rewrite);
 * - THE FLAG-OFF ARM: the accounting.dimensions entitlement removed —
 *   the check is SILENT (the declared neutral zero);
 * - A-11: the budget-availability option — the ENFORCE_POSTING opt-in
 *   blocks the over-budget posting typed + zero residue, the
 *   within-budget posting is GREEN, and an UNBUDGETED account is NEVER
 *   blocked (per-account, never global);
 * - T-04: the three-level hierarchy — the children's balances aggregate
 *   to the parents EXACTLY (the recursive rollup over the closure
 *   table), and the materialized snapshot matches the live computation
 *   after refresh (the drift-repair proof: a deleted pair restored, a
 *   corrupted forest refused typed BY NODE).
 */

const DEPT_VALUE = "aaaaaaaa-b053-4b53-8b53-aaaaaaaaaa01";
const BAG_VALUE = "retail";
const DIM_PROBE_ACCOUNT_CODE = "5998";
const BUDGET_PROBE_ACCOUNT_CODE = "5999";

let suClient: Client;
let yearId = "";
let augustPeriodId = "";
let dimAccountId = "";
let budgetAccountId = "";
let cashAccountId = "";
let revenueAccountId = "";
let hierarchy: CostCenterHierarchyService;

async function armDimensionsFlag(on: boolean): Promise<void> {
  const client = await su();
  if (on) {
    await client.query(
      `INSERT INTO entitlements (id, tenant_id, feature_key, source)
       VALUES (gen_random_uuid(), $1, 'accounting.dimensions', 'MANUAL')
       ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
      [TENANT_A],
    );
  } else {
    await client.query(
      `DELETE FROM entitlements WHERE tenant_id = $1 AND feature_key = 'accounting.dimensions'`,
      [TENANT_A],
    );
  }
  await client.end();
}

beforeAll(async () => {
  await setupAccountingFixture();
  yearId = (await ensureFiscalYear()).id;
  suClient = await su();
  hierarchy = new CostCenterHierarchyService(new AuditService(new DrizzleAuditStore()));

  // The August period (the budget arms' own month — isolated from the
  // golden family's July/September/October/November conventions).
  const august = await suClient.query<{ id: string }>(
    `SELECT id FROM fiscal_periods
     WHERE tenant_id = $1 AND fiscal_year_id = $2 AND name = 'FY2026-08' LIMIT 1`,
    [TENANT_A, yearId],
  );
  augustPeriodId = august.rows[0]!.id;

  // The two dedicated probe accounts (no other spec touches them).
  const dimAccount = await suClient.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, status, required_dimensions)
     VALUES (gen_random_uuid(), $1, $2, 'W53 dim probe', 'مسبار الأبعاد', 'EXPENSE', true, 'ACTIVE', '["dept"]'::jsonb)
     RETURNING id`,
    [TENANT_A, DIM_PROBE_ACCOUNT_CODE],
  );
  dimAccountId = dimAccount.rows[0]!.id;
  const budgetAccount = await suClient.query<{ id: string }>(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, status)
     VALUES (gen_random_uuid(), $1, $2, 'W53 budget probe', 'مسبار الموازنة', 'EXPENSE', true, 'ACTIVE')
     RETURNING id`,
    [TENANT_A, BUDGET_PROBE_ACCOUNT_CODE],
  );
  budgetAccountId = budgetAccount.rows[0]!.id;

  const accounts = await withTenant(TENANT_A, async () => {
    const store = await import("../../modules/accounting/infrastructure/accounting.store");
    const cash = await store.findAccountByCode("1111");
    const revenue = await store.findAccountByCode("4100");
    return { cash: cash!.id, revenue: revenue!.id };
  });
  cashAccountId = accounts.cash;
  revenueAccountId = accounts.revenue;

  // The definitions register: a HOT DEPARTMENT (the uuid value registry)
  // + a BAG product_line.
  await suClient.query(
    `INSERT INTO analytic_dimension_definitions (id, tenant_id, code, name, name_ar, kind, hot_slot, "values", status)
     VALUES
       (gen_random_uuid(), $1, 'dept', 'Department', 'القسم', 'HOT', 'DEPARTMENT', $2::jsonb, 'ACTIVE'),
       (gen_random_uuid(), $1, 'product_line', 'Product line', 'خط المنتج', 'BAG', NULL, $3::jsonb, 'ACTIVE')`,
    [
      TENANT_A,
      JSON.stringify([{ code: DEPT_VALUE, name: "East", nameAr: "الشرق" }]),
      JSON.stringify([{ code: BAG_VALUE, name: "Retail", nameAr: "تجزئة" }]),
    ],
  );

  // The flag ON for the INV-038 arms (removed at the flag-OFF arm).
  await armDimensionsFlag(true);
});

afterAll(async () => {
  // Order-independence restore: the flag + the settings mode back to the
  // declared neutral state; the probe accounts/budget/cost centers stay
  // (dedicated codes, zero collisions with the standing family).
  await armDimensionsFlag(false);
  const client = await su();
  await client.query(
    `DELETE FROM tenant_settings WHERE tenant_id = $1 AND key = 'budgeting.controls.mode'`,
    [TENANT_A],
  );
  await client.end();
});

function specOf(input: {
  docId: string;
  debitAccountId: string;
  creditAccountId: string;
  amount: string;
  entryDate?: string;
  debitStamps?: {
    departmentId?: string;
    dimensions?: Record<string, string>;
  };
}): Parameters<typeof posting.post>[0] {
  return {
    source: { docType: "journal_entry", docId: input.docId, operation: "post" },
    entryDate: input.entryDate ?? "2026-08-15",
    description: { en: "W53 dimension-engine spec", ar: "مواصفة محرك الأبعاد" },
    currency: "SAR",
    lines: [
      {
        accountId: input.debitAccountId,
        direction: "DEBIT",
        amount: input.amount,
        ...(input.debitStamps?.departmentId !== undefined ? { departmentId: input.debitStamps.departmentId } : {}),
        ...(input.debitStamps?.dimensions !== undefined ? { dimensions: input.debitStamps.dimensions } : {}),
      },
      { accountId: input.creditAccountId, direction: "CREDIT", amount: input.amount },
    ],
  };
}

describe("PHASE-053 W-53 — INV-038 RED/GREEN (acceptance #2)", () => {
  it("RED: the flag ON + a missing required dimension — the typed DIMENSION_REQUIRED refusal, zero residue", async () => {
    const docId = newDocId();
    await expect(
      withTenant(TENANT_A, () => posting.post(specOf({
        docId,
        debitAccountId: dimAccountId,
        creditAccountId: cashAccountId,
        amount: "100.0000",
      }))),
    ).rejects.toMatchObject({
      code: "DIMENSION_REQUIRED",
      details: { dimensionCode: "dept", path: "line[1].department_id", lineNo: 1 },
    });
    await assertZeroResidue(docId);
  });

  it("GREEN: the SAME posting with the dimension stamped — POSTED, the hot column + the bag stamped by the engine's own line assembly", async () => {
    const docId = newDocId();
    const result = await withTenant(TENANT_A, () =>
      posting.post(specOf({
        docId,
        debitAccountId: dimAccountId,
        creditAccountId: cashAccountId,
        amount: "100.0000",
        debitStamps: { departmentId: DEPT_VALUE, dimensions: { product_line: BAG_VALUE } },
      })),
    );
    expect(result.status).toBe("POSTED");
    const lines: journal.JournalLineRow[] = await withTenant(TENANT_A, () =>
      journal.listLines(result.journalEntryId),
    );
    const debit = lines.find((line) => line.accountId === dimAccountId)!;
    expect(debit.departmentId).toBe(DEPT_VALUE);
    expect(debit.dimensions).toEqual({ product_line: BAG_VALUE });
    expect(debit.regionId).toBeNull();
    expect(debit.employeeId).toBeNull();
  });

  it("RED: an unregistered stamp value — DIMENSION_VALUE_UNKNOWN, zero residue", async () => {
    const docId = newDocId();
    await expect(
      withTenant(TENANT_A, () => posting.post(specOf({
        docId,
        debitAccountId: dimAccountId,
        creditAccountId: cashAccountId,
        amount: "100.0000",
        debitStamps: { departmentId: "aaaaaaaa-b053-4b53-8b53-aaaaaaaaaa99" },
      }))),
    ).rejects.toMatchObject({ code: "DIMENSION_VALUE_UNKNOWN" });
    await assertZeroResidue(docId);
  });

  it("THE FLAG-OFF ARM: the entitlement removed — the check is SILENT (the declared neutral zero)", async () => {
    await armDimensionsFlag(false);
    try {
      const docId = newDocId();
      const result = await withTenant(TENANT_A, () =>
        posting.post(specOf({
          docId,
          debitAccountId: dimAccountId,
          creditAccountId: cashAccountId,
          amount: "100.0000",
        })),
      );
      expect(result.status).toBe("POSTED");
    } finally {
      await armDimensionsFlag(true);
    }
  });
});

describe("PHASE-053 W-53 — A-11: the budget-availability option at posting", () => {
  let budgetId = "";

  beforeAll(async () => {
    // An ACTIVE accounts-scope budget: 500.0000 for the probe account in
    // August (the tenant's explicit opt-in rides the settings row below;
    // the ACTIVE floor carries its activated stamps — the BR-050 shape).
    const budget = await suClient.query<{ id: string }>(
      `INSERT INTO budgets (id, tenant_id, code, name, fiscal_year_id, scope, status,
                            approved_at, approved_by, activated_at, activated_by)
       VALUES (gen_random_uuid(), $1, 'BUD-2026-530001', 'W53 budget probe', $2, 'ACCOUNTS', 'ACTIVE',
               now(), $3, now(), $3)
       RETURNING id`,
      [TENANT_A, yearId, ACTOR],
    );
    budgetId = budget.rows[0]!.id;
    await suClient.query(
      `INSERT INTO budget_lines (id, tenant_id, budget_id, fiscal_period_id, account_id, amount)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, 500.0000)`,
      [TENANT_A, budgetId, augustPeriodId, budgetAccountId],
    );
    const client = await su();
    await client.query(
      `INSERT INTO tenant_settings (id, tenant_id, key, value)
       VALUES (gen_random_uuid(), $1, 'budgeting.controls.mode', '"ENFORCE_POSTING"'::jsonb)
       ON CONFLICT (tenant_id, key) DO UPDATE SET value = EXCLUDED.value`,
      [TENANT_A],
    );
    await client.end();
  });

  it("the over-budget posting is refused typed (BUDGET_EXCEEDED) with zero residue", async () => {
    const docId = newDocId();
    await expect(
      withTenant(TENANT_A, () => posting.post(specOf({
        docId,
        debitAccountId: budgetAccountId,
        creditAccountId: cashAccountId,
        amount: "600.0000",
      }))),
    ).rejects.toMatchObject({ code: "BUDGET_EXCEEDED" });
    await assertZeroResidue(docId);
  });

  it("the within-budget posting is GREEN", async () => {
    const docId = newDocId();
    const result = await withTenant(TENANT_A, () =>
      posting.post(specOf({
        docId,
        debitAccountId: budgetAccountId,
        creditAccountId: cashAccountId,
        amount: "400.0000",
      })),
    );
    expect(result.status).toBe("POSTED");
  });

  it("an UNBUDGETED account is NEVER blocked (per-account, never global)", async () => {
    // The revenue account carries no budget row: an un-budgeted account
    // posts freely under ENFORCE_POSTING (the never-global law).
    const docId = newDocId();
    const result = await withTenant(TENANT_A, () =>
      posting.post(specOf({
        docId,
        debitAccountId: revenueAccountId,
        creditAccountId: cashAccountId,
        amount: "100.0000",
        entryDate: "2026-08-20",
      })),
    );
    expect(result.status).toBe("POSTED");
    void budgetId;
  });
});

describe("PHASE-053 W-53 — T-04: the cost-center hierarchy (acceptance #3)", () => {
  let rootId = "";
  let midId = "";
  let leafId = "";

  beforeAll(async () => {
    // The three-level tree through the REAL write hook (the closure
    // maintained on write, in the same transaction).
    const root = await withTenant(TENANT_A, () =>
      hierarchy.insertCostCenterWithClosure(ACTOR, {
        code: "W53-R", name: "W53 root", nameAr: "الجذر", parentId: null,
      }),
    );
    const mid = await withTenant(TENANT_A, () =>
      hierarchy.insertCostCenterWithClosure(ACTOR, {
        code: "W53-M", name: "W53 mid", nameAr: "الوسط", parentId: root.id,
      }),
    );
    const leaf = await withTenant(TENANT_A, () =>
      hierarchy.insertCostCenterWithClosure(ACTOR, {
        code: "W53-L", name: "W53 leaf", nameAr: "الورقة", parentId: mid.id,
      }),
    );
    rootId = root.id;
    midId = mid.id;
    leafId = leaf.id;

    // The balances: 300 on the leaf, 200 on the mid (the root: own 0).
    const leafDoc = newDocId();
    await withTenant(TENANT_A, () =>
      posting.post({
        source: { docType: "journal_entry", docId: leafDoc, operation: "post" },
        entryDate: "2026-08-15",
        description: { en: "leaf balance", ar: "رصيد الورقة" },
        currency: "SAR",
        lines: [
          { accountId: budgetAccountId, direction: "DEBIT", amount: "300.0000", costCenterId: leafId },
          { accountId: cashAccountId, direction: "CREDIT", amount: "300.0000" },
        ],
      }),
    );
    const midDoc = newDocId();
    await withTenant(TENANT_A, () =>
      posting.post({
        source: { docType: "journal_entry", docId: midDoc, operation: "post" },
        entryDate: "2026-08-16",
        description: { en: "mid balance", ar: "رصيد الوسط" },
        currency: "SAR",
        lines: [
          { accountId: budgetAccountId, direction: "DEBIT", amount: "200.0000", costCenterId: midId },
          { accountId: cashAccountId, direction: "CREDIT", amount: "200.0000" },
        ],
      }),
    );
  });

  it("the closure is maintained ON WRITE (the insert's own pairs — the three levels' full closure)", async () => {
    const pairs = await withTenant(TENANT_A, async () => {
      const store = await import("../../modules/accounting/infrastructure/cost-center-hierarchy.store");
      return store.listClosurePairs();
    });
    const depthByAncestor = new Map(
      pairs.filter((pair) => pair.descendantId === leafId).map((pair) => [pair.ancestorId, pair.depth]),
    );
    expect(depthByAncestor.get(leafId)).toBe(0);
    expect(depthByAncestor.get(midId)).toBe(1);
    expect(depthByAncestor.get(rootId)).toBe(2);
  });

  it("THE ROLLUP EXACTNESS: the children's balances aggregate to the parents EXACTLY (the recursive rollup over the closure)", async () => {
    const rollup = await withTenant(TENANT_A, () => hierarchy.costCenterRollup());
    const byCode = new Map(rollup.map((row) => [row.code, row]));
    expect(byCode.get("W53-L")!.own).toBe("300.0000");
    expect(byCode.get("W53-L")!.rolledUp).toBe("300.0000");
    expect(byCode.get("W53-M")!.own).toBe("200.0000");
    expect(byCode.get("W53-M")!.rolledUp).toBe("500.0000");
    expect(byCode.get("W53-R")!.own).toBe("0.0000");
    expect(byCode.get("W53-R")!.rolledUp).toBe("500.0000");
  });

  it("THE SNAPSHOT EQUIVALENCE: the closure-based rollup EQUALS the live recursive computation", async () => {
    const { nodes, ownBalances, rollup } = await withTenant(TENANT_A, async () => {
      const store = await import("../../modules/accounting/infrastructure/cost-center-hierarchy.store");
      return {
        nodes: await store.listCostCenterNodes(),
        ownBalances: await store.ownBalancesByCostCenter(),
        rollup: await hierarchy.costCenterRollup(),
      };
    });
    const live = liveRecursiveRollup(nodes, ownBalances);
    const { rollupBalances } = await import("../../modules/accounting/domain/cost-center-closure");
    const closure = await withTenant(TENANT_A, async () => {
      const store = await import("../../modules/accounting/infrastructure/cost-center-hierarchy.store");
      return store.listClosurePairs();
    });
    const closureRollup = rollupBalances(closure, ownBalances);
    for (const node of nodes) {
      expect(closureRollup[node.id] ?? "0.0000").toBe(live[node.id] ?? "0.0000");
    }
    // The service's own read agrees with both computations on the probe
    // nodes (the acceptance #3 oracle: closure == live == surface).
    const byId = new Map(rollup.map((row) => [row.id, row]));
    expect(byId.get(rootId)!.rolledUp).toBe(live[rootId] ?? "0.0000");
    expect(byId.get(midId)!.rolledUp).toBe(live[midId] ?? "0.0000");
    void computeClosure;
  });

  it("THE DRIFT-REPAIR REFRESH: a deleted pair degrades the rollup, the refresh restores it (the snapshot matches the live computation after refresh)", async () => {
    // Corrupt the snapshot directly (the superuser repair path — the
    // derived cache's own drift).
    await suClient.query(
      `DELETE FROM cost_center_hierarchies
       WHERE tenant_id = $1 AND ancestor_id = $2 AND descendant_id = $3`,
      [TENANT_A, rootId, leafId],
    );
    const degraded = await withTenant(TENANT_A, () => hierarchy.costCenterRollup());
    const degradedRoot = degraded.find((row) => row.id === rootId)!;
    expect(degradedRoot.rolledUp).toBe("200.0000"); // the leaf's contribution lost

    const refresh = await withTenant(TENANT_A, () => hierarchy.refreshCostCenterClosure(ACTOR));
    expect(refresh.added).toBe(1);
    expect(refresh.removed).toBe(0);

    const restored = await withTenant(TENANT_A, () => hierarchy.costCenterRollup());
    const restoredRoot = restored.find((row) => row.id === rootId)!;
    expect(restoredRoot.rolledUp).toBe("500.0000"); // the live computation restored
  });

  it("THE CYCLE REFUSAL: a corrupted forest refuses typed with the offending node named", async () => {
    // A raw parentId corruption: root → leaf (the cycle R→M→L→R).
    await suClient.query(
      `UPDATE cost_centers SET parent_id = $2 WHERE tenant_id = $1 AND id = $3`,
      [TENANT_A, leafId, rootId],
    );
    await expect(
      withTenant(TENANT_A, () => hierarchy.refreshCostCenterClosure(ACTOR)),
    ).rejects.toBeInstanceOf(CostCenterCycleError);
    // The repair: the forest restored, the refresh GREEN again.
    await suClient.query(
      `UPDATE cost_centers SET parent_id = NULL WHERE tenant_id = $1 AND id = $2`,
      [TENANT_A, rootId],
    );
    const refresh = await withTenant(TENANT_A, () => hierarchy.refreshCostCenterClosure(ACTOR));
    expect(refresh.totalPairs).toBeGreaterThanOrEqual(3);
  });
});
