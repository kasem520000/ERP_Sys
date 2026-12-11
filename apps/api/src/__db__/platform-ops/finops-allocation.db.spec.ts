import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { Decimal, Money, generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { withTenant, withPlatformScope } from "../../infra/db/tenant-context";
import { sql } from "drizzle-orm";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { FinopsService, FINOPS_CSV_HEADER } from "../../modules/platform_ops/application/finops-service";
import { buildBuilderService } from "../analytics/fixtures";
import * as quotaStore from "../../modules/platform_ops/infrastructure/quota.store";
import { FinopsPeriodInvalidError } from "../../modules/platform_ops/domain/finops-errors";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-12, dated 2026-12-11) ·
 * `finops-allocation.db.spec` — THE FINOPS ENGINE's own proof against
 * the REAL embedded PostgreSQL (the phase doc §2 item 13's letter:
 * «finops_cost_records and cost-allocation views per tenant/module,
 * ingesting cloud billing exports joined to the quota usage counters»
 * — D-17's shape):
 *
 * - F1 THE INGESTION: the documented CSV lands row-for-row (the raw
 *   line preserved verbatim; the tenant-labeled lines behind the
 *   tenant GUC; the shared lines behind the platform GUC), audited.
 * - F2 THE IDEMPOTENT NATURAL KEY: the re-ingest of the same export
 *   SKIPS every line (inserted 0, skipped all) — never a re-doubled
 *   sum.
 * - F3 THE VALIDATION-FIRST REFUSALS: a bad line refuses the WHOLE
 *   import typed BEFORE any row lands (an unknown tenant axis too) —
 *   the register keeps its exact count after every refused import.
 * - F4 THE ALLOCATION BOARD (the documented formula): the four-axis
 *   mean share over the W-157 quota counters, the exact minor-unit
 *   split, the residue law (Σ allocated = the pool EXACTLY), the
 *   module folds, the direct + allocated + total triads.
 * - F5 THE HONEST FLOORS: an ACTIVE tenant with NO quota row carries
 *   no evidence → no share; a SUSPENDED tenant is outside the fleet.
 * - F6 THE SCOPE LAWS: the evidence page reads exactly the caller's
 *   chosen scope; a tenant GUC never sees another tenant's lines nor
 *   the platform-shared lines (the 0194 RLS policy honored — never
 *   bypassed).
 */

const HEADER = FINOPS_CSV_HEADER.join(",");

const audit = new AuditService(new DrizzleAuditStore());
const finops = new FinopsService(audit);

let su: Client;
let tenantHeavy: string;
let tenantLight: string;
let tenantNoQuota: string;
let tenantSuspended: string;
let actorId: string;

/** The quota row + the counter shape for a fleet member (the W-157
 * store's own provision + the superuser shape — the same fixture
 * discipline as the quota-engine spec). */
async function provisionQuota(
  tenantId: string,
  axes: { storage: number; documents: number; api: number; reports: number },
): Promise<void> {
  await withTenant(tenantId, async (tx) => {
    await quotaStore.ensureRow(tx);
  });
  await su.query(
    `UPDATE tenant_quotas SET storage_bytes_used = $2, document_count_used = $3,
       api_calls_monthly_used = $4, report_runs_monthly_used = $5
     WHERE tenant_id = $1`,
    [tenantId, axes.storage, axes.documents, axes.api, axes.reports],
  );
}

async function rowCount(): Promise<number> {
  const result = await su.query<{ n: string }>(`SELECT count(*)::text AS n FROM finops_cost_records`);
  return Number(result.rows[0]?.n ?? "0");
}

/**
 * THE FLEET MIRROR (F4's own helper): the documented formula's weights
 * computed over the LIVE fleet — every ACTIVE tenant's quota axes (the
 * W-157 register's own truth), the axis fleet totals, the four-axis
 * mean per member. The service's board must match this mirror exactly
 * (the STRONGER proof — the formula, not the constants).
 */
async function mirrorFleetWeights(): Promise<{
  weightByTenant: (tenantId: string) => Decimal | undefined;
  weightSum: Decimal;
}> {
  const { withPlatformScope: mirrorPlatformScope } = await import("../../infra/db/tenant-context");
  const axesByTenant = new Map<string, number[]>();
  await mirrorPlatformScope(async (tx) => {
    const fleetRows = await tx.execute<{ tenantId: string }>(
      sql`SELECT id AS "tenantId" FROM tenants WHERE status = 'ACTIVE'`,
    );
    for (const member of fleetRows.rows) {
      const quota = await withTenant(member.tenantId, async (memberTx) => quotaStore.findRow(memberTx));
      if (quota !== undefined) {
        axesByTenant.set(member.tenantId, [
          Number(quota.storageBytesUsed),
          quota.documentCountUsed,
          quota.apiCallsMonthlyUsed,
          quota.reportRunsMonthlyUsed,
        ]);
      }
    }
  });
  const axisTotals = [0, 1, 2, 3].map((axis) =>
    [...axesByTenant.values()].reduce((sum, axes) => sum + (axes[axis] ?? 0), 0),
  );
  const even = axisTotals.every((total) => total === 0);
  const weights = new Map<string, Decimal>();
  for (const [tenantId, axes] of axesByTenant) {
    if (even) {
      weights.set(tenantId, new Decimal(1));
      continue;
    }
    let shareSum = new Decimal(0);
    let countedAxes = 0;
    axes.forEach((used, axis) => {
      const total = axisTotals[axis] ?? 0;
      if (total === 0) return;
      shareSum = shareSum.plus(new Decimal(used).div(new Decimal(total)));
      countedAxes += 1;
    });
    weights.set(tenantId, countedAxes === 0 ? new Decimal(0) : shareSum.div(new Decimal(countedAxes)));
  }
  const weightSum = [...weights.values()].reduce((sum, weight) => sum.plus(weight), new Decimal(0));
  return {
    weightByTenant: (tenantId: string) => weights.get(tenantId),
    weightSum,
  };
}

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  actorId = generateUuidV7();
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'FinOps Operator', 'x-fixture-not-a-real-hash', 'ACTIVE')`,
    [actorId, `finops-actor-${Date.now()}@fixture.test`],
  );
  // The fleet: HEAVY (the dominant consumer) + LIGHT (the light one)
  // + NO-QUOTA (active, never provisioned) + SUSPENDED (outside the
  // fleet by the tenants register's own status).
  const ids: string[] = [];
  for (const label of ["Heavy", "Light", "NoQuota", "Suspended"]) {
    const tenantId = generateUuidV7();
    await su.query(
      `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone, status)
       VALUES ($1, $2, $3, 'SAR', 'SA', 'Asia/Riyadh', $4)`,
      [tenantId, `FinOps Tenant ${label}`, `مستأجر التكاليف ${label}`, label === "Suspended" ? "SUSPENDED" : "ACTIVE"],
    );
    ids.push(tenantId);
  }
  [tenantHeavy, tenantLight, tenantNoQuota, tenantSuspended] = ids as [string, string, string, string];
  // THE FOUR COUNTER SHAPES (the axis shares the board's math walks):
  //   storage: heavy 600/1000 · light 400/1000 → shares 0.6 / 0.4
  //   documents: heavy 30/100 · light 70/100   → shares 0.3 / 0.7
  //   api calls: a SILENT axis (both 0) — no evidence
  //   report runs: heavy 50/100 · light 50/100 → shares 0.5 / 0.5
  //   weights: heavy mean(0.6, 0.3, 0.5) = 1.4/3 · light mean(0.4, 0.7, 0.5) = 1.6/3
  await provisionQuota(tenantHeavy, { storage: 600, documents: 30, api: 0, reports: 50 });
  await provisionQuota(tenantLight, { storage: 400, documents: 70, api: 0, reports: 50 });
});

afterAll(async () => {
  await su?.end().catch(() => undefined);
});

describe("PHASE-059 W-167 — THE FINOPS ENGINE (D-17 — ingestion, idempotency, the four-axis-mean allocation)", () => {
  it("F1 — THE INGESTION: the documented CSV lands row-for-row, the raw line preserved, audited", async () => {
    const csv =
      `${HEADER}\n` +
      `2026-11,compute,api,${tenantHeavy},120.5000,SAR\n` +
      `2026-11,storage,docs,${tenantHeavy},30.0000,SAR\n` +
      `2026-11,database,,${tenantLight},19.5000,SAR\n` +
      `2026-11,platform-shared,,,75.0000,SAR\n` +
      `2026-11,monitoring,,,25.0000,SAR\n`;
    const outcome = await finops.ingest(actorId, { source: "aws-2026-11", csv });
    expect(outcome.lines).toBe(5);
    expect(outcome.inserted).toBe(5);
    expect(outcome.skipped).toBe(0);
    expect(outcome.periods).toEqual(["2026-11"]);

    // The register rows: the tenant-labeled lines behind their own GUCs…
    await withTenant(tenantHeavy, async (tx) => {
      const rows = await tx.execute<{ service: string; module: string | null; raw_line: unknown }>(
        sql`SELECT service, module, raw_line FROM finops_cost_records WHERE billing_period = '2026-11'`,
      );
      expect(rows.rows).toHaveLength(2);
      expect(rows.rows.map((row) => row.service).sort()).toEqual(["compute", "storage"]);
      // THE RAW LINE PRESERVED VERBATIM (the evidence discipline): the
      // parsed field map + the line number ride the jsonb.
      const first = rows.rows.find((row) => row.service === "compute");
      expect(first?.raw_line).toMatchObject({ line: 2, service: "compute", costAmount: "120.5000" });
    });
    // …and the SHARED lines behind the platform GUC only (0194 §4's
    // policy: the tenant GUC never sees them — F6 re-asserts). The
    // count is scoped to THIS run's source labels: the shared
    // suite's register is one database, the co-resident probes
    // (ops-explain-budgets' P5 rows ride the same period) are the
    // OTHER specs' own evidence, never this spec's count.
    await withPlatformScope(async (tx) => {
      const rows = await tx.execute<{ n: string }>(
        sql`SELECT count(*)::text AS n FROM finops_cost_records
            WHERE billing_period = '2026-11' AND tenant_id IS NULL
              AND source LIKE 'aws-2026-11%'`,
      );
      expect(rows.rows[0]?.n).toBe("2");
      const audited = await tx.execute<{ action: string }>(
        sql`SELECT action FROM audit_events WHERE tenant_id IS NULL AND action = 'platform.finops.ingested'`,
      );
      expect(audited.rows.length).toBeGreaterThanOrEqual(1);
    });
  });

  it("F2 — THE IDEMPOTENT NATURAL KEY: the re-ingest skips every line (never a re-doubled sum)", async () => {
    const before = await rowCount();
    const csv =
      `${HEADER}\n` +
      `2026-11,compute,api,${tenantHeavy},120.5000,SAR\n` +
      `2026-11,storage,docs,${tenantHeavy},30.0000,SAR\n`;
    const outcome = await finops.ingest(actorId, { source: "aws-2026-11", csv });
    expect(outcome.inserted).toBe(0);
    expect(outcome.skipped).toBe(2);
    expect(await rowCount()).toBe(before);
    // A DIFFERENT source label lands the same axes again (the natural
    // key carries the source: a correction export is a new evidence
    // set — FINOPS.md §4's own letter).
    const corrected = await finops.ingest(actorId, { source: "aws-2026-11-r1", csv });
    expect(corrected.inserted).toBe(2);
    expect(await rowCount()).toBe(before + 2);
  });

  it("F3 — THE VALIDATION-FIRST REFUSALS: a bad line refuses the WHOLE import before any row lands", async () => {
    const before = await rowCount();
    // The header contract.
    await expect(finops.ingest(actorId, { source: "aws-bad", csv: "wrong,header\nx" })).rejects.toThrow(
      /header/,
    );
    // A bad period on line 2 — typed with the line number.
    await expect(
      finops.ingest(actorId, { source: "aws-bad", csv: `${HEADER}\n2026-13,storage,,,1.0000,SAR\n` }),
    ).rejects.toThrow(/line 2: billing_period/);
    // An UNKNOWN TENANT axis — the whole import refuses before the
    // first insert (the live-register validation).
    await expect(
      finops.ingest(actorId, {
        source: "aws-bad",
        csv: `${HEADER}\n2026-11,storage,,${generateUuidV7()},1.0000,SAR\n`,
      }),
    ).rejects.toThrow(/does not exist/);
    // NO partial import: the register count stands exactly.
    expect(await rowCount()).toBe(before);
    // The period floor at the read seams too.
    await expect(finops.allocationBoard("2026-13")).rejects.toThrow(FinopsPeriodInvalidError);
    await expect(finops.records({ period: "nope" })).rejects.toThrow(FinopsPeriodInvalidError);
  });

  it("F4 — THE ALLOCATION BOARD: the four-axis mean, the exact split, the residue law", async () => {
    const board = await finops.allocationBoard("2026-11");
    expect(board.period).toBe("2026-11");
    expect(board.formula).toBe("four-axis-mean");
    // The fleet: every ACTIVE tenant — the members of THIS spec ride
    // a shared plane with the suite's co-resident fixtures (the seeded
    // A/B pair + the platform tenant + every prior spec's tenants),
    // so the FLEET MEMBERSHIP is the stable assertion: heavy + light +
    // noQuota present, the suspended one OUT.
    expect(board.fleetSize).toBeGreaterThanOrEqual(3);
    const heavy = board.rows.find((row) => row.tenantId === tenantHeavy);
    const light = board.rows.find((row) => row.tenantId === tenantLight);
    expect(heavy).toBeDefined();
    expect(light).toBeDefined();
    // THE SHARED POOL: this run's two lines (75 + 25 SAR) ride the same
    // shared plane as the co-resident probes' rows — the POOL TOTAL is
    // the register's own truth at read time; the split asserts against
    // THE MIRRORED FORMULA over the ACTUAL fleet (the same Decimal
    // math, the same weights, the same residue law) — stable in every
    // environment, and a STRONGER proof than fixed constants: the
    // service must implement FINOPS.md §3 exactly, whatever the fleet.
    const pool = board.sharedPool.find((entry) => entry.currency === "SAR");
    expect(pool).toBeDefined();
    expect(pool?.lines).toBeGreaterThanOrEqual(2);
    // THE MIRROR — the documented formula over the live fleet:
    // every ACTIVE tenant's quota axes (the W-157 store's own reader,
    // per-operation scoped), the axis fleet totals, the mean shares,
    // the normalization, the round_half_up split, the residue on the
    // highest-weight member.
    const { weightByTenant, weightSum: mirroredWeightSum } = await mirrorFleetWeights();
    expect(heavy?.weight).toBe(
      mirroredWeightSum.gt(0)
        ? weightByTenant(tenantHeavy)!.div(mirroredWeightSum).toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toString()
        : "0",
    );
    expect(light?.weight).toBe(
      mirroredWeightSum.gt(0)
        ? weightByTenant(tenantLight)!.div(mirroredWeightSum).toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toString()
        : "0",
    );
    const poolMinor = Money.fromString(pool?.cost ?? "0", "SAR").toMinorUnits();
    const mirroredShares = new Map<string, bigint>();
    let heaviest: { tenantId: string; weight: Decimal } | undefined;
    for (const member of board.rows) {
      const weight = weightByTenant(member.tenantId);
      if (weight === undefined || !weight.gt(0)) {
        continue;
      }
      const share = new Decimal(poolMinor.toString())
        .times(weight)
        .div(mirroredWeightSum)
        .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
      mirroredShares.set(member.tenantId, BigInt(share.toString()));
      if (heaviest === undefined || weight.gt(heaviest.weight)) {
        heaviest = { tenantId: member.tenantId, weight };
      }
    }
    const mirroredAllocatedSum = [...mirroredShares.values()].reduce((sum, value) => sum + value, 0n);
    if (heaviest !== undefined) {
      mirroredShares.set(
        heaviest.tenantId,
        (mirroredShares.get(heaviest.tenantId) ?? 0n) + (poolMinor - mirroredAllocatedSum),
      );
    }
    const heavySar = heavy?.currencies.find((entry) => entry.currency === "SAR");
    const lightSar = light?.currencies.find((entry) => entry.currency === "SAR");
    expect(heavySar).toBeDefined();
    expect(lightSar).toBeDefined();
    expect(Number(heavySar?.direct ?? "0")).toBe(301); // the compute + storage lines × both sources (the r1 pair is new evidence).
    expect(heavySar?.allocated).toBe(Money.fromMinorUnits(mirroredShares.get(tenantHeavy) ?? 0n, "SAR").format());
    expect(Number(lightSar?.direct ?? "0")).toBe(19.5);
    expect(lightSar?.allocated).toBe(Money.fromMinorUnits(mirroredShares.get(tenantLight) ?? 0n, "SAR").format());
    // THE TRIAD LAW: total = direct + allocated, per member.
    expect(heavySar?.total).toBe((Number(heavySar?.direct) + Number(heavySar?.allocated)).toFixed(2));
    expect(lightSar?.total).toBe((Number(lightSar?.direct) + Number(lightSar?.allocated)).toFixed(2));
    // THE RESIDUE LAW: Σ allocated = the pool EXACTLY.
    const allocatedSum = board.rows.reduce(
      (sum, row) => sum + Number(row.currencies.find((entry) => entry.currency === "SAR")?.allocated ?? "0"),
      0,
    );
    expect(Number(allocatedSum.toFixed(2))).toBe(Number(pool?.cost ?? "0"));
    // THE MODULE FOLDS: the export's own attribution (the direct lines
    // grouped by module) — the money axis carries its currency.
    const heavyModules = heavy?.modules ?? [];
    expect(heavyModules.map((entry) => entry.module).sort()).toEqual(["api", "docs"]);
    expect(heavyModules.find((entry) => entry.module === "docs")?.cost).toContain("60.00 SAR");
  });

  it("F5 — THE HONEST FLOORS: no quota row → no share; a suspended tenant stays outside the fleet", async () => {
    const board = await finops.allocationBoard("2026-11");
    const noQuota = board.rows.find((row) => row.tenantId === tenantNoQuota);
    expect(noQuota).toBeDefined();
    expect(noQuota?.weight).toBe("0"); // no evidence → no share.
    expect(
      noQuota?.currencies.every((entry) => entry.allocated === "0.00" && entry.total === entry.direct),
    ).toBe(true);
    expect(board.rows.find((row) => row.tenantId === tenantSuspended)).toBeUndefined();
  });

  it("F6 — THE SCOPE LAWS: the evidence page reads exactly the caller's chosen scope", async () => {
    // The platform scope (no tenantId): the SHARED lines only (the
    // read's invariant) — THIS run's two lines ride the page among the
    // co-resident probes' rows (the same shared plane, one register).
    const shared = await finops.records({ period: "2026-11", limit: 200 });
    expect(shared.rows.length).toBeGreaterThanOrEqual(2);
    expect(shared.rows.every((row) => row.tenantId === null)).toBe(true);
    const mine = shared.rows.filter((row) => (row.source ?? "").startsWith("aws-2026-11"));
    expect(mine.length).toBe(2);
    expect(mine.map((row) => Number(row.costAmount)).sort()).toEqual([25, 75]);
    // The tenant scope: exactly that tenant's lines.
    const heavys = await finops.records({ period: "2026-11", tenantId: tenantHeavy });
    expect(heavys.rows.length).toBe(4); // the aws pair + the r1 correction pair.
    expect(heavys.rows.every((row) => row.tenantId === tenantHeavy)).toBe(true);
    // The tenant GUC itself NEVER sees the shared lines nor another
    // tenant's rows (0194 §4's policy — the service never bypasses).
    await withTenant(tenantLight, async (tx) => {
      const rows = await tx.execute<{ n: string }>(
        sql`SELECT count(*)::text AS n FROM finops_cost_records WHERE billing_period = '2026-11'`,
      );
      expect(Number(rows.rows[0]?.n ?? "0")).toBe(1); // its own line only.
    });
  });

  it("F7 — THE GOVERNED DATASET (D-17's dataset law): ops_finops through the structured picks, the budget held, the typed refusals", async () => {
    const builder = buildBuilderService();
    // The registry lists the governed dataset.
    expect((builder.listDatasets() as { id: string }[]).some((entry) => entry.id === "ops_finops")).toBe(true);
    // THE STRUCTURED PICKS over the tenant's OWN register (the raw-SQL
    // ban: the picks validate against the whitelist; the executor rides
    // the EXPLAIN budget first).
    const definition = await withTenant(tenantHeavy, async () =>
      builder.createDefinition({
        name: "W167 FinOps allocation by service",
        nameAr: "توزيع تكاليف W-167 حسب الخدمة",
        datasetId: "ops_finops",
        picks: {
          dimensionIds: ["service"],
          measureIds: ["cost_total", "cost_lines"],
          filters: [
            { filterId: "billing_period", operator: "eq", values: ["2026-11"] },
          ],
          limit: 100,
        },
        paramDefaults: { billing_period: "2026-11" },
        chartType: "bar",
        actorId,
      }),
    );
    const run = await withTenant(tenantHeavy, async () =>
      builder.runDefinition(definition.id, { requestedBy: actorId }),
    );
    expect(run.status).toBe("SUCCEEDED");
    // The tenant's own direct lines only (301.00 over 4 rows — the
    // heavy pair + the r1 correction pair; the SHARED lines are
    // invisible to the tenant plane by the register's own RLS).
    const rows = run.result.rows as unknown as Record<string, unknown>[];
    expect(rows.length).toBe(2); // compute + storage.
    const total = rows.reduce((sum, row) => sum + Number(row.m_cost_total ?? "0"), 0);
    expect(total).toBe(301);
    const lines = rows.reduce((sum, row) => sum + Number(row.m_cost_lines ?? 0), 0);
    expect(lines).toBe(4);
    // THE OA-06 BUDGET HELD (the executor's own EXPLAIN evidence, in
    // the run's own record — the fail-closed proof's positive arm).
    expect(Number((run.result as { estimatedCost?: number }).estimatedCost ?? 0)).toBeLessThanOrEqual(1500);
    // THE TYPED REFUSALS: an unknown dimension / an unknown dataset
    // never reach SQL (the whitelist's own floors).
    await withTenant(tenantHeavy, async () => {
      await expect(
        builder.createDefinition({
          name: "W167 FinOps bad pick",
          nameAr: null,
          datasetId: "ops_finops",
          picks: { dimensionIds: ["not_a_dimension"], measureIds: ["cost_total"], filters: [], limit: 10 },
          paramDefaults: {},
          chartType: "bar",
          actorId,
        }),
      ).rejects.toThrow();
      await expect(
        builder.createDefinition({
          name: "W167 FinOps bad dataset",
          nameAr: null,
          datasetId: "not_a_dataset",
          picks: { dimensionIds: ["service"], measureIds: ["cost_total"], filters: [], limit: 10 },
          paramDefaults: {},
          chartType: "bar",
          actorId,
        }),
      ).rejects.toThrow(/Unknown dataset/);
    });
  });
});
