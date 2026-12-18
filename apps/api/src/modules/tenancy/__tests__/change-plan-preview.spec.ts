import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PlanNotFoundError } from "../domain/tenancy-errors";
import { InvalidSubscriptionTransitionError } from "../domain/subscription-errors";

/**
 * PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW) ·
 * `change-plan-preview.spec` — THE PRORATION PREVIEW's unit battery (the
 * unit law: no DB, no Nest container — the campaign-service.spec class:
 * the billing store faked, the tenant-context lane mocked):
 *
 * - (i) THE DIRECTION RESOLUTION: TRIAL → "trial_step" (the FULL price
 *   preview); sortOrder-up → "upgrade"; the same plan (no pending
 *   downgrade) → "same"; everything else → "downgrade";
 * - (ii) THE PLACEHOLDER ⚠ OQ-002 PRORATION SHAPE: the remaining-day
 *   fraction × the target price over the current periodStart/periodEnd
 *   — the canonical four-decimal string, integer micro-unit arithmetic
 *   (the half-way rounding pinned), the degenerate-period guard, and
 *   the trial_step's FULL price;
 * - (iii) THE BLOCKERS PASS-THROUGH: a downgrade carries the SAME §8
 *   blockers read the confirm act enforces; every other direction
 *   carries the honest empty list;
 * - (iv) THE PURE-READ LAW: no billing event, no checkout session, no
 *   subscription mutation — the preview informs, the confirm decides.
 */

const tenantContextMock = vi.hoisted(() => ({
  requireTenantContext: () => ({ tenantId: "66360000-0000-4000-8000-0000000000aa" }),
}));
vi.mock("../../../infra/db/tenant-context", () => ({
  ...tenantContextMock,
  withTenant: vi.fn(),
}));

vi.mock("../infrastructure/billing.store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../infrastructure/billing.store")>();
  return {
    ...actual,
    currentSubscriptionRow: vi.fn(),
    findBillingPlanByKey: vi.fn(),
    findBillingPlanById: vi.fn(),
    billingSnapshot: vi.fn(),
    recordBillingEvent: vi.fn(),
    insertSubscriptionInvoice: vi.fn(),
    updateSubscriptionRow: vi.fn(),
    nextInvoiceNumber: vi.fn(),
  };
});

import * as billingStore from "../infrastructure/billing.store";
import type {
  BillingPlanRow,
  SubscriptionRow,
} from "../infrastructure/billing.store";

const currentSubscriptionRowMock = vi.mocked(billingStore.currentSubscriptionRow);
const findBillingPlanByKeyMock = vi.mocked(billingStore.findBillingPlanByKey);
const findBillingPlanByIdMock = vi.mocked(billingStore.findBillingPlanById);
const billingSnapshotMock = vi.mocked(billingStore.billingSnapshot);
const recordBillingEventMock = vi.mocked(billingStore.recordBillingEvent);
const insertSubscriptionInvoiceMock = vi.mocked(billingStore.insertSubscriptionInvoice);
const updateSubscriptionRowMock = vi.mocked(billingStore.updateSubscriptionRow);

vi.mock("../../../config/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../config/env")>();
  return { ...actual, env: { ...actual.env, WEB_BASE_URL: "http://localhost:3000" } };
});

import { SubscriptionService } from "../application/billing/subscription-service";

const STARTER_ID = "30000000-0000-4000-8000-000000000001";
const BUSINESS_ID = "30000000-0000-4000-8000-000000000002";
const ENTERPRISE_ID = "30000000-0000-4000-8000-000000000003";
const SUBSCRIPTION_ID = "66360000-0000-4000-8000-0000000000s1";
const TENANT = "66360000-0000-4000-8000-0000000000aa";

/** The whole spec's deterministic clock — the proration reads Date.now(). */
const NOW = new Date("2026-12-18T09:00:00.000Z");

/** A plan row factory (the seed's own axes). */
function planRow(overrides: Partial<BillingPlanRow> = {}): BillingPlanRow {
  return {
    id: BUSINESS_ID,
    key: "business",
    name: "Business",
    nameAr: "الأعمال",
    priceAmount: "299.0000",
    annualPriceAmount: "0.0000",
    currencyCode: "SAR",
    billingPeriod: "MONTHLY",
    limits: { users: 10, branches: 3, warehouses: 6 },
    featureKeys: [],
    isActive: true,
    positioning: null,
    highlight: false,
    sortOrder: 2,
    ...overrides,
  };
}

/** A subscription row factory (the current period is the caller's axis). */
function subscriptionRow(overrides: Partial<SubscriptionRow> = {}): SubscriptionRow {
  return {
    id: SUBSCRIPTION_ID,
    tenantId: TENANT,
    planId: BUSINESS_ID,
    status: "ACTIVE",
    periodStart: "2026-12-01",
    periodEnd: "2026-12-31",
    provider: null,
    providerRef: null,
    providerCheckoutRef: null,
    providerSubscriptionRef: null,
    providerCustomerRef: null,
    trialEndsAt: null,
    graceEndsAt: null,
    dunningStep: 0,
    cancelAtPeriodEnd: false,
    pendingPlanId: null,
    journeyCompletedAt: null,
    ...overrides,
  };
}

const service = () =>
  new SubscriptionService(
    { record: vi.fn(), recordPlatform: vi.fn() } as never,
    { record: vi.fn(), prefsFor: vi.fn(), notifyOwner: vi.fn() } as never,
    {} as never,
    {} as never,
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------
// (i) THE DIRECTION RESOLUTION.
// ---------------------------------------------------------------------------

describe("PHASE-065 W-280 (i) — THE DIRECTION RESOLUTION", () => {
  it("a TRIAL subscription resolves trial_step (the first paid step)", async () => {
    // The trial sits on business (startTrial's own plan); the preview
    // targets enterprise — a DIFFERENT plan, the first paid step out.
    currentSubscriptionRowMock.mockResolvedValue(
      subscriptionRow({ status: "TRIAL", trialEndsAt: "2026-12-25T09:00:00.000Z" }),
    );
    findBillingPlanByKeyMock.mockResolvedValue(
      planRow({ id: ENTERPRISE_ID, key: "enterprise", sortOrder: 3 }),
    );
    findBillingPlanByIdMock.mockResolvedValue(planRow());
    const preview = await service().previewChangePlan({ planKey: "enterprise" });
    expect(preview.direction).toBe("trial_step");
    expect(preview.currentPlanKey).toBe("business");
    expect(preview.targetPlanKey).toBe("enterprise");
  });

  it("a sortOrder-up target resolves upgrade", async () => {
    currentSubscriptionRowMock.mockResolvedValue(subscriptionRow({ planId: BUSINESS_ID }));
    findBillingPlanByKeyMock.mockResolvedValue(
      planRow({ id: ENTERPRISE_ID, key: "enterprise", sortOrder: 3 }),
    );
    findBillingPlanByIdMock.mockResolvedValue(planRow());
    const preview = await service().previewChangePlan({ planKey: "enterprise" });
    expect(preview.direction).toBe("upgrade");
  });

  it("the same plan (no pending downgrade) resolves same — the honest verdict, never the refusal", async () => {
    currentSubscriptionRowMock.mockResolvedValue(subscriptionRow({ planId: BUSINESS_ID }));
    findBillingPlanByKeyMock.mockResolvedValue(planRow());
    findBillingPlanByIdMock.mockResolvedValue(planRow());
    const preview = await service().previewChangePlan({ planKey: "business" });
    expect(preview.direction).toBe("same");
    expect(preview.currentPlanKey).toBe("business");
    expect(preview.targetPlanKey).toBe("business");
  });

  it("a sortOrder-down target resolves downgrade", async () => {
    currentSubscriptionRowMock.mockResolvedValue(subscriptionRow({ planId: BUSINESS_ID }));
    findBillingPlanByKeyMock.mockResolvedValue(
      planRow({ id: STARTER_ID, key: "starter", sortOrder: 1 }),
    );
    findBillingPlanByIdMock.mockResolvedValue(planRow());
    billingSnapshotMock.mockResolvedValue({
      subscription: null,
      plan: null,
      usage: { users: 1, branches: 0, warehouses: 0 },
    });
    const preview = await service().previewChangePlan({ planKey: "starter" });
    expect(preview.direction).toBe("downgrade");
  });

  it("the honest typed refusals: no subscription, SUSPENDED, unknown plan", async () => {
    currentSubscriptionRowMock.mockResolvedValue(undefined);
    await expect(service().previewChangePlan({ planKey: "business" })).rejects.toBeInstanceOf(
      InvalidSubscriptionTransitionError,
    );

    currentSubscriptionRowMock.mockResolvedValue(subscriptionRow({ status: "SUSPENDED" }));
    await expect(service().previewChangePlan({ planKey: "business" })).rejects.toBeInstanceOf(
      InvalidSubscriptionTransitionError,
    );

    currentSubscriptionRowMock.mockResolvedValue(subscriptionRow());
    findBillingPlanByKeyMock.mockResolvedValue(undefined);
    await expect(service().previewChangePlan({ planKey: "ghost" })).rejects.toBeInstanceOf(
      PlanNotFoundError,
    );
  });
});

// ---------------------------------------------------------------------------
// (ii) THE PLACEHOLDER ⚠ OQ-002 PRORATION SHAPE.
// ---------------------------------------------------------------------------

describe("PHASE-065 W-280 (ii) — THE PLACEHOLDER PRORATION SHAPE", () => {
  it("the remaining-day fraction × the target price: Dec 01 → Dec 31 at Dec 18 09:00 = 13.5/30 days × 299.0000", async () => {
    currentSubscriptionRowMock.mockResolvedValue(subscriptionRow());
    findBillingPlanByKeyMock.mockResolvedValue(planRow({ key: "enterprise", priceAmount: "299.0000", sortOrder: 3 }));
    findBillingPlanByIdMock.mockResolvedValue(planRow());
    const preview = await service().previewChangePlan({ planKey: "enterprise" });
    // remaining = Dec 31 00:00 − Dec 18 09:00 = 12d 15h = 12.625 days of 30.
    expect(preview.prorationPreview.periodDays).toBe(30);
    expect(preview.prorationPreview.remainingDays).toBe(12);
    // 299.0000 × (1_090_800_000 / 2_592_000_000) = 125.829166… → the
    // 4-dp half-away-from-zero render of the integer micro math:
    expect(preview.prorationPreview.amount).toBe("125.8292");
    expect(preview.prorationPreview.placeholder).toBe(true);
    expect(preview.targetPriceAmount).toBe("299.0000");
    expect(preview.currencyCode).toBe("SAR");
    expect(preview.placeholderPrice).toBe(true);
  });

  it("a trial_step previews the FULL price (a first paid period is never prorated)", async () => {
    currentSubscriptionRowMock.mockResolvedValue(
      subscriptionRow({ status: "TRIAL", trialEndsAt: "2026-12-25T09:00:00.000Z" }),
    );
    findBillingPlanByKeyMock.mockResolvedValue(
      planRow({ id: ENTERPRISE_ID, key: "enterprise", priceAmount: "299.0000", sortOrder: 3 }),
    );
    findBillingPlanByIdMock.mockResolvedValue(planRow());
    const preview = await service().previewChangePlan({ planKey: "enterprise" });
    expect(preview.direction).toBe("trial_step");
    expect(preview.prorationPreview.amount).toBe("299.0000");
    expect(preview.prorationPreview.periodDays).toBe(0);
  });

  it("the degenerate-period guard renders the honest full price (never a fabricated fraction)", async () => {
    currentSubscriptionRowMock.mockResolvedValue(
      subscriptionRow({ periodStart: "2026-12-31", periodEnd: "2026-12-01" }),
    );
    findBillingPlanByKeyMock.mockResolvedValue(planRow({ priceAmount: "120.0000", sortOrder: 3 }));
    findBillingPlanByIdMock.mockResolvedValue(planRow());
    const preview = await service().previewChangePlan({ planKey: "enterprise" });
    expect(preview.prorationPreview.amount).toBe("120.0000");
  });

  it("an expired period renders the honest zero remaining days (the fraction floors at 0)", async () => {
    currentSubscriptionRowMock.mockResolvedValue(
      subscriptionRow({ periodStart: "2026-10-01", periodEnd: "2026-10-31" }),
    );
    findBillingPlanByKeyMock.mockResolvedValue(planRow({ priceAmount: "100.0000", sortOrder: 3 }));
    findBillingPlanByIdMock.mockResolvedValue(planRow());
    const preview = await service().previewChangePlan({ planKey: "enterprise" });
    expect(preview.prorationPreview.remainingDays).toBe(0);
    expect(preview.prorationPreview.amount).toBe("0.0000");
  });

  it("the periodMonths pass-through: the default 1 + the caller's 6", async () => {
    currentSubscriptionRowMock.mockResolvedValue(subscriptionRow());
    findBillingPlanByKeyMock.mockResolvedValue(planRow({ sortOrder: 3 }));
    findBillingPlanByIdMock.mockResolvedValue(planRow());
    expect((await service().previewChangePlan({ planKey: "enterprise" })).periodMonths).toBe(1);
    expect(
      (await service().previewChangePlan({ planKey: "enterprise", periodMonths: 6 })).periodMonths,
    ).toBe(6);
  });
});

// ---------------------------------------------------------------------------
// (iii) THE BLOCKERS PASS-THROUGH.
// ---------------------------------------------------------------------------

describe("PHASE-065 W-280 (iii) — THE BLOCKERS PASS-THROUGH", () => {
  it("a downgrade carries the SAME §8 blockers read (usage vs the target plan's limits)", async () => {
    currentSubscriptionRowMock.mockResolvedValue(subscriptionRow({ planId: BUSINESS_ID }));
    findBillingPlanByKeyMock.mockResolvedValue(
      planRow({ id: STARTER_ID, key: "starter", sortOrder: 1, limits: { users: 3, branches: 1, warehouses: 2 } }),
    );
    findBillingPlanByIdMock.mockResolvedValue(planRow());
    billingSnapshotMock.mockResolvedValue({
      subscription: null,
      plan: null,
      usage: { users: 7, branches: 1, warehouses: 2 },
    });
    const preview = await service().previewChangePlan({ planKey: "starter" });
    expect(preview.blockers).toEqual([{ limit: "users", usage: 7, limitValue: 3 }]);
  });

  it("every other direction carries the honest EMPTY blockers list (no snapshot read at all)", async () => {
    currentSubscriptionRowMock.mockResolvedValue(subscriptionRow());
    findBillingPlanByKeyMock.mockResolvedValue(
      planRow({ id: ENTERPRISE_ID, key: "enterprise", sortOrder: 3 }),
    );
    findBillingPlanByIdMock.mockResolvedValue(planRow());
    const preview = await service().previewChangePlan({ planKey: "enterprise" });
    expect(preview.direction).toBe("upgrade");
    expect(preview.blockers).toEqual([]);
    expect(billingSnapshotMock).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// (iv) THE PURE-READ LAW.
// ---------------------------------------------------------------------------

describe("PHASE-065 W-280 (iv) — THE PURE-READ LAW", () => {
  it("no billing event, no checkout session, no subscription mutation — the preview informs, the confirm decides", async () => {
    currentSubscriptionRowMock.mockResolvedValue(subscriptionRow());
    findBillingPlanByKeyMock.mockResolvedValue(planRow({ key: "enterprise", sortOrder: 3 }));
    findBillingPlanByIdMock.mockResolvedValue(planRow());
    await service().previewChangePlan({ planKey: "enterprise" });
    expect(recordBillingEventMock).not.toHaveBeenCalled();
    expect(insertSubscriptionInvoiceMock).not.toHaveBeenCalled();
    expect(updateSubscriptionRowMock).not.toHaveBeenCalled();
  });
});
