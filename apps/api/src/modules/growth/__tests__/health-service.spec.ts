import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  LOGIN_AUDIT_ACTIONS,
  HealthScoringService,
  healthBandOf,
  type HealthSweepOutcome,
} from "../application/health-service";
import { HEALTH_SWEEP_BATCH_SIZE } from "../application/growth-config";
import { TELEMETRY_MODULE_UNIVERSE_SIZE } from "../infrastructure/telemetry-session.interceptor";
import { HealthTenantNotFoundError } from "../domain/growth-errors";

/**
 * PHASE-065 (W-273 — T-06, D-13) · `health-service.spec` — THE CUSTOMER
 * HEALTH SCORING SERVICE's unit battery (the unit law: no DB, no Nest
 * container — the telemetry-service.spec class: the store plane faked,
 * the tenant-context lanes mocked as pass-throughs, the rubric's own
 * arithmetic proven at the service boundary):
 *
 * - (i) THE THREE AXES (three cases each, the floors included): login
 *   cadence (days/30 × 100: 30 days = 100 · 10 days = 33.33 · 0 days =
 *   0) · module breadth (distinct modules ÷ the frozen universe × 100:
 *   25 = 100 · 3 = 12 · 0 = 0) · support signals (the linear slide
 *   max(0, 100 − 20 × open): 0 open = 100 · 2 = 60 · 5 = 0);
 * - (ii) THE COMPOSITE WEIGHTS (the disclosed default rubric 0.4 /
 *   0.4 / 0.2, each proven in isolation + the mixed case's exact
 *   rounding);
 * - (iii) THE BAND THRESHOLDS (≥ 75 HEALTHY · ≥ 50 WATCH · else
 *   AT_RISK, the boundary arms);
 * - (iv) THE RISK-FLAG DERIVATIONS (the closed vocabulary, each flag's
 *   floor + the fixed order + the empty set);
 * - (v) THE SWEEP (the bounded batch iteration + the upsert shape with
 *   computed_by 'SWEEP' + the advancing keyset cursor + THE ISOLATION
 *   LAW: one tenant's failure never kills the batch);
 * - (vi) THE MANUAL ACT (computed_by 'MANUAL' + the honest typed
 *   not-found);
 * - (vii) THE BINDINGS (the login-success audit vocabulary the axis
 *   reads + the module universe's derived cardinality).
 */

// The mocked seams: the growth store (the health family's reads/writes)
// + the tenant-context lanes (the service's platform UoW + the
// per-tenant withTenantOnTx lane run as pass-throughs over one mock
// handle — the telemetry spec's shape).
const tenantContextMock = vi.hoisted(() => {
  const mockTx = { execute: vi.fn() };
  return {
    mockTx,
    withPlatformScope: <T>(fn: (tx: unknown) => Promise<T>) => fn(mockTx),
    withTenantOnTx: <T>(
      _tenantId: string,
      _tx: unknown,
      fn: (tx: unknown) => Promise<T>,
    ) => fn(mockTx),
  };
});
vi.mock("../../../infra/db/tenant-context", () => tenantContextMock);

vi.mock("../infrastructure/growth.store", () => ({
  readLoginDayCounts: vi.fn(),
  readActiveModuleCount: vi.fn(),
  readOpenSupportTicketCount: vi.fn(),
  readHealthSweepTenantBatch: vi.fn(),
  platformTenantExists: vi.fn(),
  upsertCustomerHealthScore: vi.fn(),
  listCustomerHealthScores: vi.fn(),
}));

import * as growthStore from "../infrastructure/growth.store";
import { Decimal } from "@erp/domain-core";

const readLoginDayCountsMock = vi.mocked(growthStore.readLoginDayCounts);
const readActiveModuleCountMock = vi.mocked(growthStore.readActiveModuleCount);
const readOpenSupportTicketCountMock = vi.mocked(growthStore.readOpenSupportTicketCount);
const readHealthSweepTenantBatchMock = vi.mocked(growthStore.readHealthSweepTenantBatch);
const platformTenantExistsMock = vi.mocked(growthStore.platformTenantExists);
const upsertCustomerHealthScoreMock = vi.mocked(growthStore.upsertCustomerHealthScore);
const listCustomerHealthScoresMock = vi.mocked(growthStore.listCustomerHealthScores);

const TENANT_A = "66030000-0000-4000-8000-0000000000aa";
const TENANT_B = "66030000-0000-4000-8000-0000000000bb";
const TENANT_C = "66030000-0000-4000-8000-0000000000cc";
const NOW = new Date("2026-12-18T09:00:00.000Z");

const service = () => new HealthScoringService();

/** Seeds the three axes' reads for one tenant (the store plane faked —
 * the service boundary is the rubric's own proof line). */
function seedSignals(input: {
  loginDays30?: number;
  loginDays14?: number;
  distinctModules?: number;
  openTickets?: number;
}): void {
  readLoginDayCountsMock.mockResolvedValue({
    days30: input.loginDays30 ?? 0,
    days14: input.loginDays14 ?? 0,
  });
  readActiveModuleCountMock.mockResolvedValue(input.distinctModules ?? 0);
  readOpenSupportTicketCountMock.mockResolvedValue(input.openTickets ?? 0);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PHASE-065 W-273 (i) — THE THREE AXES (D-13, the floors included)", () => {
  it("LOGIN CADENCE: 30 distinct days = 100 · 10 days = 33.33 · 0 days = 0 (days/30 × 100)", async () => {
    const cases: readonly [number, string][] = [
      [30, "100.00"],
      [10, "33.33"],
      [0, "0.00"],
    ];
    for (const [days, expected] of cases) {
      seedSignals({ loginDays30: days, loginDays14: days, distinctModules: 25, openTickets: 0 });
      const health = await service().computeForTenant(TENANT_A, NOW);
      expect(health.loginCadenceScore, `${days} days`).toBe(expected);
    }
  });

  it("MODULE BREADTH: 25 modules = 100 · 3 modules = 12 · 0 modules = 0 (distinct ÷ the frozen universe × 100)", async () => {
    const cases: readonly [number, string][] = [
      [25, "100.00"],
      [3, "12.00"],
      [0, "0.00"],
    ];
    for (const [modules, expected] of cases) {
      seedSignals({ loginDays30: 30, loginDays14: 30, distinctModules: modules, openTickets: 0 });
      const health = await service().computeForTenant(TENANT_A, NOW);
      expect(health.breadthScore, `${modules} modules`).toBe(expected);
      // The denominator is the IMPORTED constant, disclosed per row.
      expect(health.moduleUniverseSize).toBe(TELEMETRY_MODULE_UNIVERSE_SIZE);
    }
  });

  it("SUPPORT SIGNALS: 0 open = 100 · 2 open = 60 · 5 open = 0 (the linear slide, floored)", async () => {
    const cases: readonly [number, string][] = [
      [0, "100.00"],
      [2, "60.00"],
      [5, "0.00"],
    ];
    for (const [open, expected] of cases) {
      seedSignals({ loginDays30: 30, loginDays14: 30, distinctModules: 25, openTickets: open });
      const health = await service().computeForTenant(TENANT_A, NOW);
      expect(health.supportScore, `${open} open`).toBe(expected);
    }
  });

  it("the login read receives the identity login path's own action vocabulary (the bind)", async () => {
    seedSignals({ loginDays30: 1, loginDays14: 1 });
    await service().computeForTenant(TENANT_A, NOW);
    expect(readLoginDayCountsMock).toHaveBeenCalledTimes(1);
    const call = readLoginDayCountsMock.mock.calls[0]!;
    expect(call[3]).toEqual([...LOGIN_AUDIT_ACTIONS]);
    expect([...LOGIN_AUDIT_ACTIONS]).toEqual([
      "user.login",
      "sso_login.succeeded",
      "sso_login.user_provisioned",
    ]);
  });

  it("the window bounds derive from the act's own clock (30d + 14d, the `now` seam)", async () => {
    seedSignals({});
    await service().computeForTenant(TENANT_A, NOW);
    const [tx, since30, since14] = readLoginDayCountsMock.mock.calls[0]!;
    expect(tx).toBe(tenantContextMock.mockTx);
    expect(since30).toBe("2026-11-18T09:00:00.000Z");
    expect(since14).toBe("2026-12-04T09:00:00.000Z");
    const [txB, sinceModules] = readActiveModuleCountMock.mock.calls[0]!;
    expect(txB).toBe(tenantContextMock.mockTx);
    expect(sinceModules).toBe("2026-11-18T09:00:00.000Z");
  });
});

describe("PHASE-065 W-273 (ii) — THE COMPOSITE WEIGHTS (the disclosed default rubric)", () => {
  it("each weight in isolation: login 0.4 · breadth 0.4 · support 0.2", async () => {
    // login alone (30 days = 100, breadth 0, support 100): 40 + 0 + 20.
    seedSignals({ loginDays30: 30, loginDays14: 30, distinctModules: 0, openTickets: 0 });
    expect((await service().computeForTenant(TENANT_A, NOW)).score).toBe("60.00");
    // breadth alone (0 logins, 25 modules = 100, support 100): 0 + 40 + 20.
    seedSignals({ loginDays30: 0, loginDays14: 0, distinctModules: 25, openTickets: 0 });
    expect((await service().computeForTenant(TENANT_A, NOW)).score).toBe("60.00");
    // support alone (0 logins, 0 modules, 0 open = 100): 0 + 0 + 20.
    seedSignals({ loginDays30: 0, loginDays14: 0, distinctModules: 0, openTickets: 0 });
    expect((await service().computeForTenant(TENANT_A, NOW)).score).toBe("20.00");
  });

  it("the mixed case: 0.4 × 33.33 + 0.4 × 12 + 0.2 × 60 = 30.13 (the DB spec's exact-row mirror)", async () => {
    seedSignals({ loginDays30: 10, loginDays14: 4, distinctModules: 3, openTickets: 2 });
    const health = await service().computeForTenant(TENANT_A, NOW);
    expect(health.loginCadenceScore).toBe("33.33");
    expect(health.breadthScore).toBe("12.00");
    expect(health.supportScore).toBe("60.00");
    expect(health.score).toBe("30.13");
    // The composite derives from the ROUNDED axes — a reader recomputing
    // from the stored axes gets the stored composite (the ADR-0009
    // half-up law through Decimal, never the forbidden float round).
    expect(
      new Decimal(0.4 * 33.33 + 0.4 * 12 + 0.2 * 60)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        .toFixed(2),
    ).toBe("30.13");
  });

  it("the ceiling: every axis 100 → the composite 100.00", async () => {
    seedSignals({ loginDays30: 30, loginDays14: 30, distinctModules: 25, openTickets: 0 });
    const health = await service().computeForTenant(TENANT_A, NOW);
    expect(health.score).toBe("100.00");
    expect(health.band).toBe("HEALTHY");
  });
});

describe("PHASE-065 W-273 (iii) — THE BAND THRESHOLDS (≥ 75 HEALTHY · ≥ 50 WATCH · else AT_RISK)", () => {
  it("the boundary ladder (the pure derivation's exact arms)", () => {
    expect(healthBandOf(100)).toBe("HEALTHY");
    expect(healthBandOf(75)).toBe("HEALTHY");
    expect(healthBandOf(74.99)).toBe("WATCH");
    expect(healthBandOf(50)).toBe("WATCH");
    expect(healthBandOf(49.99)).toBe("AT_RISK");
    expect(healthBandOf(0)).toBe("AT_RISK");
  });

  it("end-to-end through the axes: 88 → HEALTHY · 30.13 → AT_RISK", async () => {
    // 27 days (90) + 20 modules (80) + 0 open (100): 36 + 32 + 20 = 88.
    seedSignals({ loginDays30: 27, loginDays14: 27, distinctModules: 20, openTickets: 0 });
    const healthy = await service().computeForTenant(TENANT_A, NOW);
    expect(healthy.score).toBe("88.00");
    expect(healthy.band).toBe("HEALTHY");

    seedSignals({ loginDays30: 10, loginDays14: 4, distinctModules: 3, openTickets: 2 });
    const atRisk = await service().computeForTenant(TENANT_A, NOW);
    expect(atRisk.score).toBe("30.13");
    expect(atRisk.band).toBe("AT_RISK");
  });
});

describe("PHASE-065 W-273 (iv) — THE RISK FLAGS (the closed vocabulary, derived from the axes)", () => {
  it("no_recent_logins: fires on ZERO login days inside the 14d window, never on one", async () => {
    seedSignals({ loginDays30: 10, loginDays14: 0, distinctModules: 25, openTickets: 0 });
    expect((await service().computeForTenant(TENANT_A, NOW)).riskFlags).toEqual([
      "no_recent_logins",
    ]);
    seedSignals({ loginDays30: 10, loginDays14: 1, distinctModules: 25, openTickets: 0 });
    expect((await service().computeForTenant(TENANT_A, NOW)).riskFlags).toEqual([]);
  });

  it("narrow_module_use: fires BELOW the breadth floor 25 (24 = 6 modules), never at-or-above it (28 = 7)", async () => {
    seedSignals({ loginDays30: 30, loginDays14: 30, distinctModules: 6, openTickets: 0 });
    expect((await service().computeForTenant(TENANT_A, NOW)).riskFlags).toEqual([
      "narrow_module_use",
    ]);
    seedSignals({ loginDays30: 30, loginDays14: 30, distinctModules: 7, openTickets: 0 });
    expect((await service().computeForTenant(TENANT_A, NOW)).riskFlags).toEqual([]);
  });

  it("open_support_tickets: fires at ≥ 3 open tickets, never at 2", async () => {
    seedSignals({ loginDays30: 30, loginDays14: 30, distinctModules: 25, openTickets: 3 });
    expect((await service().computeForTenant(TENANT_A, NOW)).riskFlags).toEqual([
      "open_support_tickets",
    ]);
    seedSignals({ loginDays30: 30, loginDays14: 30, distinctModules: 25, openTickets: 2 });
    expect((await service().computeForTenant(TENANT_A, NOW)).riskFlags).toEqual([]);
  });

  it("all three flags together, in the vocabulary's fixed order", async () => {
    seedSignals({ loginDays30: 0, loginDays14: 0, distinctModules: 0, openTickets: 5 });
    const health = await service().computeForTenant(TENANT_A, NOW);
    expect(health.riskFlags).toEqual([
      "no_recent_logins",
      "narrow_module_use",
      "open_support_tickets",
    ]);
  });
});

describe("PHASE-065 W-273 (v) — THE SWEEP (the bounded batch iteration + the upsert shape)", () => {
  /**
   * The fleet page mock (the keyset pages' honest shape): the FIRST page
   * rides FULL (the batch bound — the loop keeps paging only while a
   * full page returns), the second page is the short tail, the third
   * (were it ever read) is empty.
   */
  function seedFleet(): void {
    readHealthSweepTenantBatchMock.mockImplementation(async (_tx, after) => {
      if (after === undefined) {
        const fullPage: { tenantId: string; createdAt: string }[] = [
          { tenantId: TENANT_A, createdAt: "2026-01-01T00:00:00.000Z" },
          { tenantId: TENANT_B, createdAt: "2026-01-02T00:00:00.000Z" },
        ];
        for (let i = 0; i < HEALTH_SWEEP_BATCH_SIZE - 2; i += 1) {
          fullPage.push({
            tenantId: `filler-${i}`,
            createdAt: `2026-01-03T00:00:${String(i % 60).padStart(2, "0")}.000Z`,
          });
        }
        return fullPage;
      }
      if (after.tenantId.startsWith("filler-")) {
        return [{ tenantId: TENANT_C, createdAt: "2026-02-01T00:00:00.000Z" }];
      }
      return [];
    });
    upsertCustomerHealthScoreMock.mockImplementation(
      async (_tx, input: growthStore.UpsertCustomerHealthScoreInput) => ({
        id: "66030000-0000-4000-8000-0000000000d1",
        tenantId: input.tenantId,
        score: input.score,
        band: input.band,
        loginCadenceScore: input.loginCadenceScore,
        breadthScore: input.breadthScore,
        supportScore: input.supportScore,
        riskFlags: [...input.riskFlags],
        computedAt: "2026-12-18T09:00:00.000Z",
        computedBy: input.computedBy,
      }),
    );
  }

  it("iterates the fleet's keyset pages and upserts EVERY tenant with computed_by 'SWEEP'", async () => {
    seedFleet();
    seedSignals({ loginDays30: 10, loginDays14: 4, distinctModules: 3, openTickets: 2 });

    const outcome: HealthSweepOutcome = await service().recomputeAll(NOW);
    // The full page (200: TENANT_A + TENANT_B + 198 fillers) + the short
    // tail page (TENANT_C) = 201 computed, nothing failed.
    expect(outcome).toEqual({ computed: HEALTH_SWEEP_BATCH_SIZE + 1, failed: 0 });

    // The pages: the first page rides NO cursor; the second rides the
    // first page's LAST (createdAt, tenantId) — the advancing keyset
    // cursor (the loop stops on the short page, never a third read).
    expect(readHealthSweepTenantBatchMock).toHaveBeenCalledTimes(2);
    expect(readHealthSweepTenantBatchMock.mock.calls[0]![1]).toBeUndefined();
    const pageTail = readHealthSweepTenantBatchMock.mock.calls[1]![1]!;
    const lastFiller = HEALTH_SWEEP_BATCH_SIZE - 3;
    expect(pageTail.tenantId).toBe(`filler-${lastFiller}`);
    expect(pageTail.createdAt).toBe(
      `2026-01-03T00:00:${String(lastFiller % 60).padStart(2, "0")}.000Z`,
    );

    // THE UPSERT SHAPE: one per fleet tenant, computed_by 'SWEEP', the
    // exact derived row (the shared signals seeded above).
    expect(upsertCustomerHealthScoreMock).toHaveBeenCalledTimes(
      HEALTH_SWEEP_BATCH_SIZE + 1,
    );
    const upserts = upsertCustomerHealthScoreMock.mock.calls.map(
      (call) => call[1] as growthStore.UpsertCustomerHealthScoreInput,
    );
    expect(upserts[0]!.tenantId).toBe(TENANT_A);
    expect(upserts[1]!.tenantId).toBe(TENANT_B);
    expect(upserts[upserts.length - 1]!.tenantId).toBe(TENANT_C);
    for (const input of upserts) {
      expect(input).toMatchObject({
        score: "30.13",
        band: "AT_RISK",
        loginCadenceScore: "33.33",
        breadthScore: "12.00",
        supportScore: "60.00",
        riskFlags: ["narrow_module_use"],
        computedBy: "SWEEP",
      });
    }
  });

  it("THE ISOLATION LAW: one tenant's failure never kills the batch (counted, the rest computed)", async () => {
    seedFleet();
    // The lane's own call counter: the SECOND tenant's read fails (a
    // poisoned lane); the others answer the seeded signals.
    let laneCallNo = 0;
    readLoginDayCountsMock.mockImplementation(async () => {
      laneCallNo += 1;
      if (laneCallNo === 2) {
        throw new Error("tenant B's read failed (the isolated lane)");
      }
      return { days30: 1, days14: 1 };
    });
    readActiveModuleCountMock.mockResolvedValue(1);
    readOpenSupportTicketCountMock.mockResolvedValue(0);

    const outcome = await service().recomputeAll(NOW);
    expect(outcome).toEqual({ computed: HEALTH_SWEEP_BATCH_SIZE, failed: 1 });
    // The failed tenant NEVER reaches the register writer.
    const upserted = upsertCustomerHealthScoreMock.mock.calls.map(
      (call) => (call[1] as growthStore.UpsertCustomerHealthScoreInput).tenantId,
    );
    expect(upserted).toHaveLength(HEALTH_SWEEP_BATCH_SIZE);
    expect(upserted[0]).toBe(TENANT_A);
    expect(upserted).not.toContain(TENANT_B);
    expect(upserted[upserted.length - 1]).toBe(TENANT_C);
  });
});

describe("PHASE-065 W-273 (vi) — THE MANUAL ACT (computed_by 'MANUAL' + the typed not-found)", () => {
  it("upserts ONE tenant's row with computed_by 'MANUAL' and returns it", async () => {
    platformTenantExistsMock.mockResolvedValue(true);
    seedSignals({ loginDays30: 10, loginDays14: 4, distinctModules: 3, openTickets: 2 });
    upsertCustomerHealthScoreMock.mockResolvedValue({
      id: "66030000-0000-4000-8000-0000000000d2",
      tenantId: TENANT_A,
      score: "30.13",
      band: "AT_RISK",
      loginCadenceScore: "33.33",
      breadthScore: "12.00",
      supportScore: "60.00",
      riskFlags: ["narrow_module_use"],
      computedAt: "2026-12-18T09:00:00.000Z",
      computedBy: "MANUAL",
    });

    const row = await service().recomputeOne(TENANT_A, NOW);
    expect(row.computedBy).toBe("MANUAL");
    expect(upsertCustomerHealthScoreMock).toHaveBeenCalledTimes(1);
    expect(upsertCustomerHealthScoreMock.mock.calls[0]![1]).toMatchObject({
      tenantId: TENANT_A,
      score: "30.13",
      band: "AT_RISK",
      computedBy: "MANUAL",
    });
  });

  it("refuses the honest typed not-found when the tenant id resolves to no register row", async () => {
    platformTenantExistsMock.mockResolvedValue(false);
    await expect(service().recomputeOne(TENANT_B, NOW)).rejects.toBeInstanceOf(
      HealthTenantNotFoundError,
    );
    expect(upsertCustomerHealthScoreMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-065 W-273 (vii) — THE BOARD (the console read through the store)", () => {
  it("rides the platform-scope store read with the clamped bound", async () => {
    listCustomerHealthScoresMock.mockResolvedValue([]);
    await service().board();
    await service().board(2);
    await service().board(999);
    expect(listCustomerHealthScoresMock).toHaveBeenNthCalledWith(
      1,
      tenantContextMock.mockTx,
      200,
    );
    expect(listCustomerHealthScoresMock).toHaveBeenNthCalledWith(
      2,
      tenantContextMock.mockTx,
      2,
    );
    expect(listCustomerHealthScoresMock).toHaveBeenNthCalledWith(
      3,
      tenantContextMock.mockTx,
      200,
    );
  });
});

describe("PHASE-065 W-273 (viii) — THE MODULE UNIVERSE (the derived denominator)", () => {
  it("is the frozen route-family map's DISTINCT module values — 25, not the 27 families (the derived pin)", () => {
    // The pin (dated): the frozen map's current cardinality — pricing
    // folds into sales and bi folds into analytics, so the universe is
    // the distinct VALUES (25); the map's growth is a dated disclosed
    // edit, and this pin forces its re-anchor.
    expect(TELEMETRY_MODULE_UNIVERSE_SIZE).toBe(25);
  });
});
