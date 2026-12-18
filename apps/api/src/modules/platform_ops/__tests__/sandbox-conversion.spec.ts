import { beforeEach, describe, expect, it, vi } from "vitest";

import { SandboxConversionService } from "../application/sandbox-conversion-service";
import { SandboxConversionBlockedError } from "../domain/sandbox-conversion-errors";

/**
 * PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW) ·
 * `sandbox-conversion.spec` — THE SANDBOX→PAID CONVERSION SERVICE's unit
 * battery (the unit law: no DB, no Nest container — the
 * campaign-service.spec class: the sandbox store + the tenancy billing
 * store faked, the tenant-context lanes mocked as pass-throughs, the
 * audit + entitlements seams faked):
 *
 * - (i) THE DRY-RUN CHECKS: the SANDBOX + ACTIVE floor (a STANDARD
 *   tenant · a SUSPENDED tenant · an unknown tenant · an unknown plan
 *   all refuse honestly), the THREE QUOTA CHECKS (usage vs the target
 *   plan's limits — the §8 shape), the entitlement diff preview
 *   (grants + drops), and the demo-data state's honest report;
 * - (ii) THE CUTOVER REFUSALS: a blocked dry-run refuses typed; the
 *   guarded kind transition's no-row arm refuses typed (a tenant that
 *   left SANDBOX mid-act);
 * - (iii) THE CUTOVER HAPPY PATH: the guarded transition + the plan
 *   assignment through the EXISTING provisioning seam (the
 *   platform-console assignPlan shape: source 'PLAN', no expiry) + the
 *   platform audit row — all in ONE platform UoW.
 */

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
vi.mock("../../../infra/db/tenant-context", () => ({
  ...tenantContextMock,
}));

vi.mock("../infrastructure/sandbox.store", () => ({
  readSandboxTenantState: vi.fn(),
  readSandboxCurrentPlan: vi.fn(),
  convertSandboxTenant: vi.fn(),
}));

vi.mock("../../tenancy/infrastructure/billing.store", () => ({
  billingSnapshot: vi.fn(),
  findBillingPlanByKey: vi.fn(),
}));

import {
  convertSandboxTenant,
  readSandboxCurrentPlan,
  readSandboxTenantState,
} from "../infrastructure/sandbox.store";
import { billingSnapshot, findBillingPlanByKey } from "../../tenancy/infrastructure/billing.store";
import type { BillingPlanRow } from "../../tenancy/infrastructure/billing.store";

const readSandboxTenantStateMock = vi.mocked(readSandboxTenantState);
const readSandboxCurrentPlanMock = vi.mocked(readSandboxCurrentPlan);
const convertSandboxTenantMock = vi.mocked(convertSandboxTenant);
const billingSnapshotMock = vi.mocked(billingSnapshot);
const findBillingPlanByKeyMock = vi.mocked(findBillingPlanByKey);

const TENANT_ID = "66370000-0000-4000-8000-0000000000aa";
const ACTOR_ID = "66370000-0000-4000-8000-0000000000ff";

const ENTERPRISE_PLAN: BillingPlanRow = {
  id: "30000000-0000-4000-8000-000000000003",
  key: "enterprise",
  name: "Enterprise",
  nameAr: "المؤسسات",
  priceAmount: "899.0000",
  annualPriceAmount: "0.0000",
  currencyCode: "SAR",
  billingPeriod: "MONTHLY",
  limits: { users: 50, branches: 20, warehouses: 40 },
  featureKeys: ["platform.registration", "pos.core", "manufacturing.planning"],
  isActive: true,
  positioning: null,
  highlight: false,
  sortOrder: 3,
};

const STARTER_PLAN: BillingPlanRow = {
  ...ENTERPRISE_PLAN,
  id: "30000000-0000-4000-8000-000000000001",
  key: "starter",
  priceAmount: "0.0000",
  limits: { users: 3, branches: 1, warehouses: 2 },
  featureKeys: ["platform.registration", "pos.core"],
  sortOrder: 1,
};

function sandboxTenant(overrides: Record<string, unknown> = {}) {
  return {
    tenantId: TENANT_ID,
    name: "The sandbox probe",
    kind: "SANDBOX",
    status: "ACTIVE",
    expiresAt: "2027-01-15T00:00:00.000Z",
    demoDataPurged: false,
    ...overrides,
  };
}

const auditMock = { record: vi.fn(), recordPlatform: vi.fn() };
const entitlementsMock = { assignPlan: vi.fn() };

const service = () =>
  new SandboxConversionService(auditMock as never, entitlementsMock as never);

beforeEach(() => {
  vi.clearAllMocks();
  readSandboxTenantStateMock.mockResolvedValue(sandboxTenant());
  readSandboxCurrentPlanMock.mockResolvedValue({
    key: "starter",
    featureKeys: ["platform.registration", "inventory.stock_ledger"],
  });
  findBillingPlanByKeyMock.mockResolvedValue(ENTERPRISE_PLAN);
  billingSnapshotMock.mockResolvedValue({
    subscription: null,
    plan: null,
    usage: { users: 5, branches: 2, warehouses: 3 },
  });
  convertSandboxTenantMock.mockResolvedValue(true);
  entitlementsMock.assignPlan.mockResolvedValue({
    planKey: "enterprise",
    grantedKeys: 3,
    expiresAt: null,
  });
  auditMock.recordPlatform.mockResolvedValue(undefined);
});

// ---------------------------------------------------------------------------
// (i) THE DRY-RUN CHECKS.
// ---------------------------------------------------------------------------

describe("PHASE-065 W-280 (i) — THE DRY-RUN CHECKS", () => {
  it("an eligible sandbox: eligible true, every quota check ok, the entitlement diff (grants + drops), the demo-data state honest, the PLACEHOLDER price preview", async () => {
    const verdict = await service().dryRun(TENANT_ID, "enterprise");
    expect(verdict.eligible).toBe(true);
    expect(verdict.blockers).toEqual([]);
    expect(verdict.quotaChecks).toEqual([
      { limit: "users", usage: 5, limitValue: 50, ok: true },
      { limit: "branches", usage: 2, limitValue: 20, ok: true },
      { limit: "warehouses", usage: 3, limitValue: 40, ok: true },
    ]);
    // The current plan (starter) carries inventory.stock_ledger (dropped
    // by enterprise) while enterprise grants pos.core +
    // manufacturing.planning over the starter set.
    expect(verdict.entitlementDiff).toEqual({
      granted: ["pos.core", "manufacturing.planning"],
      dropped: ["inventory.stock_ledger"],
    });
    expect(verdict.currentPlanKey).toBe("starter");
    expect(verdict.demoDataPending).toBe(true);
    expect(verdict.pricePreview).toEqual({
      amount: "899.0000",
      currencyCode: "SAR",
      placeholder: true,
    });
  });

  it("a STANDARD tenant refuses honestly (not_sandbox — e.g. the post-cutover re-run)", async () => {
    readSandboxTenantStateMock.mockResolvedValue(
      sandboxTenant({ kind: "STANDARD", expiresAt: "2027-01-15T00:00:00.000Z" }),
    );
    const verdict = await service().dryRun(TENANT_ID, "enterprise");
    expect(verdict.eligible).toBe(false);
    expect(verdict.blockers.map((b) => b.code)).toEqual(["not_sandbox"]);
  });

  it("a SUSPENDED tenant refuses honestly (not_active)", async () => {
    readSandboxTenantStateMock.mockResolvedValue(sandboxTenant({ status: "SUSPENDED" }));
    const verdict = await service().dryRun(TENANT_ID, "enterprise");
    expect(verdict.blockers.map((b) => b.code)).toEqual(["not_active"]);
  });

  it("an unknown tenant refuses honestly (the empty panel, never fabricated)", async () => {
    readSandboxTenantStateMock.mockResolvedValue(undefined);
    const verdict = await service().dryRun(TENANT_ID, "enterprise");
    expect(verdict.eligible).toBe(false);
    expect(verdict.blockers.map((b) => b.code)).toEqual(["tenant_unknown"]);
    expect(verdict.quotaChecks).toEqual([]);
    expect(verdict.entitlementDiff).toEqual({ granted: [], dropped: [] });
  });

  it("an unknown target plan refuses honestly (plan_unknown)", async () => {
    findBillingPlanByKeyMock.mockResolvedValue(undefined);
    const verdict = await service().dryRun(TENANT_ID, "ghost");
    expect(verdict.blockers.map((b) => b.code)).toEqual(["plan_unknown"]);
  });

  it("the quota gate: usage over the target plan's limits blocks (the §8 shape, numbers and all)", async () => {
    findBillingPlanByKeyMock.mockResolvedValue(STARTER_PLAN);
    billingSnapshotMock.mockResolvedValue({
      subscription: null,
      plan: null,
      usage: { users: 7, branches: 2, warehouses: 3 },
    });
    const verdict = await service().dryRun(TENANT_ID, "starter");
    expect(verdict.eligible).toBe(false);
    expect(verdict.blockers).toContainEqual({
      code: "quota_users",
      usage: 7,
      limitValue: 3,
    });
    expect(verdict.quotaChecks.find((check) => check.limit === "users")).toMatchObject({
      usage: 7,
      limitValue: 3,
      ok: false,
    });
  });

  it("the purge evidence flips the demo-data state (the board's own audit fold)", async () => {
    readSandboxTenantStateMock.mockResolvedValue(sandboxTenant({ demoDataPurged: true }));
    const verdict = await service().dryRun(TENANT_ID, "enterprise");
    expect(verdict.demoDataPending).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// (ii) THE CUTOVER REFUSALS.
// ---------------------------------------------------------------------------

describe("PHASE-065 W-280 (ii) — THE CUTOVER REFUSALS", () => {
  it("a blocked dry-run refuses typed (the act never proceeds past a blocked verification)", async () => {
    billingSnapshotMock.mockResolvedValue({
      subscription: null,
      plan: null,
      usage: { users: 99, branches: 0, warehouses: 0 },
    });
    await expect(service().cutover(ACTOR_ID, TENANT_ID, "enterprise")).rejects.toBeInstanceOf(
      SandboxConversionBlockedError,
    );
    expect(convertSandboxTenantMock).not.toHaveBeenCalled();
    expect(entitlementsMock.assignPlan).not.toHaveBeenCalled();
  });

  it("the guarded transition's no-row arm refuses typed (a tenant that left SANDBOX mid-act)", async () => {
    convertSandboxTenantMock.mockResolvedValue(false);
    await expect(service().cutover(ACTOR_ID, TENANT_ID, "enterprise")).rejects.toBeInstanceOf(
      SandboxConversionBlockedError,
    );
    expect(entitlementsMock.assignPlan).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// (iii) THE CUTOVER HAPPY PATH (the existing provisioning seam + the audit row).
// ---------------------------------------------------------------------------

describe("PHASE-065 W-280 (iii) — THE CUTOVER HAPPY PATH", () => {
  it("converts the kind + assigns the plan through the EXISTING seam + writes the platform audit row", async () => {
    const outcome = await service().cutover(ACTOR_ID, TENANT_ID, "enterprise");
    expect(outcome).toEqual({
      tenantId: TENANT_ID,
      planKey: "enterprise",
      kind: "STANDARD",
      grantedKeys: 3,
    });
    expect(convertSandboxTenantMock).toHaveBeenCalledWith(
      tenantContextMock.mockTx,
      TENANT_ID,
    );
    // THE EXISTING PROVISIONING SEAM — the platform-console assignPlan
    // act's own shape: source 'PLAN', no expiry.
    expect(entitlementsMock.assignPlan).toHaveBeenCalledWith(ACTOR_ID, {
      planKey: "enterprise",
      source: "PLAN",
      expiresAt: null,
    });
    expect(auditMock.recordPlatform).toHaveBeenCalledWith({
      action: "platform.sandbox.converted",
      entityType: "tenant",
      entityId: TENANT_ID,
      actorId: ACTOR_ID,
      before: { kind: "SANDBOX" },
      after: { kind: "STANDARD", planKey: "enterprise" },
    });
  });
});
