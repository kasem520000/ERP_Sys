import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  REFERRAL_CODE_LENGTH,
  REFERRAL_CREDIT_AMOUNT,
  REFERRAL_CREDIT_CURRENCY,
} from "../application/growth-config";
import {
  REFERRAL_CODE_SHAPE,
  ReferralService,
  generateReferralCodeValue,
} from "../application/referral-service";
import {
  ReferralCodeExhaustedError,
  ReferralCodeNotFoundError,
} from "../domain/growth-errors";
import { SubscriptionInvoiceNotFoundError } from "../../tenancy/domain/subscription-errors";

/**
 * PHASE-065 (W-269 — T-02) · `referral-service.spec` — THE REFERRAL
 * ENGINE's unit battery (the unit law: no DB, no Nest container — the
 * bank-match-service.spec + intake-service.spec precedents: the store
 * planes faked, the tenant-context seam mocked as pass-throughs):
 *
 * - (i) THE CODE SHAPE: the unambiguous alphabet (no 0/O/1/I) over the
 *   ^[A-Z0-9]{6,24}$ floor, crypto-seeded, sampled;
 * - (ii) THE UNIQUENESS RETRY: a globally-taken code regenerates (the
 *   pre-GUC definer pre-check) and the bounded attempts surface an
 *   honest exhaustion;
 * - (iii) THE ATTRIBUTION ACT (D-08): the grant row's exact shape (the
 *   PLACEHOLDER config amount + currency, REFERRAL_GRANT, the code, the
 *   attributed tenant, grantedBy SYSTEM) + the redemption increment;
 * - (iv) THE IDEMPOTENT SECOND CALL: the same code × the same
 *   attributed signup returns the EXISTING state — never a second
 *   grant, never a second increment;
 * - (v) THE TYPED REFUSALS: the unknown code (ReferralCodeNotFound —
 *   A7 parity) + the exhausted cap (ReferralCodeExhausted, both the
 *   resolution floor and the increment guard);
 * - (vi) THE BALANCE FOLD (D-07): the SUM's numeric string passes
 *   through VERBATIM (never a JS float, never a recomputation);
 * - (vii) THE APPLICATION ACT (D-07): the negative ledger row (the
 *   full invoice amount, 4dp) + the payment through the EXISTING
 *   settle port (paidVia bound by the caller) + the billing_events
 *   application row; the FULL-COVERAGE reading (a partial balance
 *   preserves the credit); the ZERO-BALANCE no-op; the currency floor;
 *   the not-open no-op; the unknown invoice's typed refusal.
 */

// The mocked seams: the growth store (the registers + the definer
// resolution) + the tenancy billing store (the invoice read + the
// billing-events trail) + the tenant-context helpers (the platform UoW
// and the per-operation tenant scoping run as pass-throughs — the
// intake-service.spec shape).
const tenantContextMock = vi.hoisted(() => {
  const mockTx = { execute: vi.fn() };
  const openedTenantScopes: string[] = [];
  return {
    mockTx,
    openedTenantScopes,
    withPlatformScope: (fn: (tx: unknown) => Promise<unknown>) => fn(mockTx),
    withTenantOnTx: (tenantId: string, _tx: unknown, fn: (tx: unknown) => Promise<unknown>) => {
      openedTenantScopes.push(tenantId);
      return fn(mockTx);
    },
    requireTenantContext: () => ({
      tenantId: "66020000-0000-4000-8000-0000000000aa",
      tx: mockTx,
    }),
  };
});
vi.mock("../../../infra/db/tenant-context", () => tenantContextMock);

vi.mock("../infrastructure/growth.store", () => ({
  listReferralCodes: vi.fn(),
  findReferralCodeByCode: vi.fn(),
  insertReferralCode: vi.fn(),
  incrementRedemption: vi.fn(),
  resolveReferralCodeByCode: vi.fn(),
  insertRewardCreditGrant: vi.fn(),
  insertRewardCreditApplication: vi.fn(),
  findGrantByAttribution: vi.fn(),
  creditBalance: vi.fn(),
  listRewardCredits: vi.fn(),
}));
vi.mock("../../tenancy/infrastructure/billing.store", () => ({
  findInvoiceById: vi.fn(),
  recordBillingEvent: vi.fn(),
}));

import * as growthStore from "../infrastructure/growth.store";
import * as billingStore from "../../tenancy/infrastructure/billing.store";

const resolveReferralCodeByCodeMock = vi.mocked(growthStore.resolveReferralCodeByCode);
const insertReferralCodeMock = vi.mocked(growthStore.insertReferralCode);
const insertRewardCreditGrantMock = vi.mocked(growthStore.insertRewardCreditGrant);
const insertRewardCreditApplicationMock = vi.mocked(growthStore.insertRewardCreditApplication);
const findGrantByAttributionMock = vi.mocked(growthStore.findGrantByAttribution);
const incrementRedemptionMock = vi.mocked(growthStore.incrementRedemption);
const creditBalanceMock = vi.mocked(growthStore.creditBalance);
const listReferralCodesMock = vi.mocked(growthStore.listReferralCodes);
const listRewardCreditsMock = vi.mocked(growthStore.listRewardCredits);
const findInvoiceByIdMock = vi.mocked(billingStore.findInvoiceById);
const recordBillingEventMock = vi.mocked(billingStore.recordBillingEvent);

const REFERRER = "66020000-0000-4000-8000-0000000000aa";
const SIGNUP = "66020000-0000-4000-8000-0000000000bb";
const CODE_ROW_ID = "66020000-0000-4000-8000-0000000000c1";
const CODE = "LOOP269";

function resolvedCode(overrides?: Partial<growthStore.ReferralCodeResolution>): growthStore.ReferralCodeResolution {
  return {
    id: CODE_ROW_ID,
    tenantId: REFERRER,
    code: CODE,
    status: "ACTIVE",
    maxRedemptions: null,
    redemptionCount: 0,
    ...overrides,
  };
}

const INVOICE = {
  id: "66020000-0000-4000-8000-0000000000d1",
  tenantId: REFERRER,
  subscriptionId: "66020000-0000-4000-8000-0000000000d0",
  number: "BI-2026-0042",
  planKey: "business",
  periodStart: "2026-12-17",
  periodEnd: "2027-01-16",
  amount: "25.0000",
  currencyCode: REFERRAL_CREDIT_CURRENCY,
  status: "OPEN",
  source: "checkout",
  providerRef: "cs_sbx_loop",
  dueDate: "2026-12-24",
  paidAt: null,
  paidVia: null,
  paidReference: null,
  recordedBy: null,
  reason: null,
  placeholderPrice: true,
} as const;

describe("PHASE-065 W-269 (i) — the code generation shape", () => {
  it("every sampled code matches ^[A-Z0-9]{6,24}$ with the unambiguous alphabet (no 0/O/1/I)", () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generateReferralCodeValue();
      expect(code).toMatch(REFERRAL_CODE_SHAPE);
      expect(code).toHaveLength(REFERRAL_CODE_LENGTH);
      expect(code).not.toMatch(/[01OI]/);
    }
    // The alphabet itself carries no confusable member (the config floor).
    expect("23456789ABCDEFGHJKLMNPQRSTUVWXYZ").not.toMatch(/[01OI]/);
  });
});

describe("PHASE-065 W-269 (ii) — the uniqueness retry", () => {
  let service: ReferralService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ReferralService();
  });

  it("a globally-taken candidate regenerates; the free one inserts", async () => {
    resolveReferralCodeByCodeMock
      .mockResolvedValueOnce(resolvedCode()) // the first candidate is taken
      .mockResolvedValueOnce(undefined); // the second is free
    insertReferralCodeMock.mockResolvedValue({
      id: CODE_ROW_ID,
      tenantId: REFERRER,
      code: "FREE269A",
      label: "console",
      status: "ACTIVE",
      maxRedemptions: null,
      redemptionCount: 0,
      createdAt: "2026-12-17T00:00:00.000Z",
    });
    const row = await service.generateCode({ tenantId: REFERRER, label: "console" });
    expect(row.code).toBe("FREE269A");
    expect(resolveReferralCodeByCodeMock).toHaveBeenCalledTimes(2);
    expect(insertReferralCodeMock).toHaveBeenCalledTimes(1);
    // The insert ran under the TARGET tenant's per-operation scope (the
    // withTenantOnTx pattern — the registration service's own
    // cross-plane shape).
    expect(tenantContextMock.openedTenantScopes).toEqual([REFERRER]);
  });

  it("the bounded attempts surface an honest exhaustion (never an infinite loop)", async () => {
    resolveReferralCodeByCodeMock.mockResolvedValue(resolvedCode());
    await expect(
      service.generateCode({ tenantId: REFERRER }),
    ).rejects.toThrow(/exhausted its bounded attempts/);
    expect(insertReferralCodeMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-065 W-269 (iii) — THE ATTRIBUTION ACT (D-08)", () => {
  let service: ReferralService;

  beforeEach(() => {
    vi.clearAllMocks();
    tenantContextMock.openedTenantScopes.length = 0;
    service = new ReferralService();
  });

  it("grants ONE positive ledger row to the referrer with the exact source shape + increments the redemption", async () => {
    resolveReferralCodeByCodeMock.mockResolvedValue(resolvedCode({ redemptionCount: 2 }));
    findGrantByAttributionMock.mockResolvedValue(undefined);
    insertRewardCreditGrantMock.mockResolvedValue({
      id: "66020000-0000-4000-8000-0000000000e1",
      tenantId: REFERRER,
      amount: REFERRAL_CREDIT_AMOUNT,
      currencyCode: REFERRAL_CREDIT_CURRENCY,
      sourceType: "REFERRAL_GRANT",
      sourceReferralCode: CODE,
      attributedTenantId: SIGNUP,
      appliedInvoiceId: null,
      grantedBy: "SYSTEM",
      note: "referral signup attribution",
      createdAt: "2026-12-17T00:00:00.000Z",
    });
    incrementRedemptionMock.mockResolvedValue(resolvedCode({ redemptionCount: 3 }) as never);

    const outcome = await service.attributeSignup({
      referralCode: CODE,
      newTenantId: SIGNUP,
    });

    expect(outcome.granted).toBe(true);
    expect(outcome.referrerTenantId).toBe(REFERRER);
    expect(outcome.attributedTenantId).toBe(SIGNUP);
    expect(outcome.amount).toBe(REFERRAL_CREDIT_AMOUNT);
    // THE GRANT ROW SHAPE: +PLACEHOLDER amount, the credit currency, the
    // REFERRAL_GRANT source type, the code, the attributed tenant, the
    // SYSTEM actor.
    expect(insertRewardCreditGrantMock).toHaveBeenCalledWith({
      amount: REFERRAL_CREDIT_AMOUNT,
      currencyCode: REFERRAL_CREDIT_CURRENCY,
      sourceReferralCode: CODE,
      attributedTenantId: SIGNUP,
      grantedBy: "SYSTEM",
      note: "referral signup attribution",
    });
    expect(incrementRedemptionMock).toHaveBeenCalledWith(CODE_ROW_ID);
    // The write entered the REFERRER's tenant plane (the withTenantOnTx
    // cross-plane pattern — the grant belongs to the referrer, never the
    // signup).
    expect(tenantContextMock.openedTenantScopes).toEqual([REFERRER]);
  });

  it("(iv) THE IDEMPOTENT SECOND CALL: the same code × signup returns the EXISTING state — no second grant, no second increment", async () => {
    resolveReferralCodeByCodeMock.mockResolvedValue(resolvedCode());
    findGrantByAttributionMock.mockResolvedValue({
      id: "66020000-0000-4000-8000-0000000000e1",
      tenantId: REFERRER,
      amount: REFERRAL_CREDIT_AMOUNT,
      currencyCode: REFERRAL_CREDIT_CURRENCY,
      sourceType: "REFERRAL_GRANT",
      sourceReferralCode: CODE,
      attributedTenantId: SIGNUP,
      appliedInvoiceId: null,
      grantedBy: "SYSTEM",
      note: "referral signup attribution",
      createdAt: "2026-12-17T00:00:00.000Z",
    });

    const outcome = await service.attributeSignup({
      referralCode: CODE,
      newTenantId: SIGNUP,
    });

    expect(outcome.granted).toBe(false);
    expect(outcome.ledgerRowId).toBe("66020000-0000-4000-8000-0000000000e1");
    expect(insertRewardCreditGrantMock).not.toHaveBeenCalled();
    expect(incrementRedemptionMock).not.toHaveBeenCalled();
  });

  it("(v) an unknown code refuses typed (ReferralCodeNotFoundError — A7 parity)", async () => {
    resolveReferralCodeByCodeMock.mockResolvedValue(undefined);
    await expect(
      service.attributeSignup({ referralCode: "NOPE269Z", newTenantId: SIGNUP }),
    ).rejects.toBeInstanceOf(ReferralCodeNotFoundError);
    expect(insertRewardCreditGrantMock).not.toHaveBeenCalled();
  });

  it("(v) a maxed code refuses typed at the resolution floor (ReferralCodeExhaustedError)", async () => {
    resolveReferralCodeByCodeMock.mockResolvedValue(
      resolvedCode({ maxRedemptions: 3, redemptionCount: 3 }),
    );
    await expect(
      service.attributeSignup({ referralCode: CODE, newTenantId: SIGNUP }),
    ).rejects.toBeInstanceOf(ReferralCodeExhaustedError);
    expect(insertRewardCreditGrantMock).not.toHaveBeenCalled();
  });

  it("(v) a concurrent exhaustion surfaces the typed refusal at the increment guard", async () => {
    resolveReferralCodeByCodeMock.mockResolvedValue(
      resolvedCode({ maxRedemptions: 3, redemptionCount: 2 }),
    );
    findGrantByAttributionMock.mockResolvedValue(undefined);
    insertRewardCreditGrantMock.mockResolvedValue({
      id: "66020000-0000-4000-8000-0000000000e1",
      tenantId: REFERRER,
      amount: REFERRAL_CREDIT_AMOUNT,
      currencyCode: REFERRAL_CREDIT_CURRENCY,
      sourceType: "REFERRAL_GRANT",
      sourceReferralCode: CODE,
      attributedTenantId: SIGNUP,
      appliedInvoiceId: null,
      grantedBy: "SYSTEM",
      note: null,
      createdAt: "2026-12-17T00:00:00.000Z",
    });
    // The cap guard refused the bump (a concurrent redemption won the
    // last slot) — the honest typed verdict, never a silent over-grant.
    incrementRedemptionMock.mockResolvedValue(undefined);
    await expect(
      service.attributeSignup({ referralCode: CODE, newTenantId: SIGNUP }),
    ).rejects.toBeInstanceOf(ReferralCodeExhaustedError);
  });
});

describe("PHASE-065 W-269 (vi) — THE BALANCE FOLD (D-07)", () => {
  it("the SUM's canonical numeric string passes through VERBATIM (never a float, never a recomputation)", async () => {
    creditBalanceMock.mockResolvedValue("40.0000");
    const service = new ReferralService();
    const balance = await service.balance();
    expect(balance).toEqual({ amount: "40.0000", currencyCode: REFERRAL_CREDIT_CURRENCY });
    expect(typeof balance.amount).toBe("string");
  });

  it("the tenant summary composes the code board + the fold + the bounded history", async () => {
    listReferralCodesMock.mockResolvedValue([
      {
        id: CODE_ROW_ID,
        tenantId: REFERRER,
        code: CODE,
        label: null,
        status: "ACTIVE",
        maxRedemptions: null,
        redemptionCount: 1,
        createdAt: "2026-12-17T00:00:00.000Z",
      },
    ]);
    creditBalanceMock.mockResolvedValue("25.0000");
    listRewardCreditsMock.mockResolvedValue([]);
    const service = new ReferralService();
    const summary = await service.tenantSummary();
    expect(summary.codes).toHaveLength(1);
    expect(summary.balance.amount).toBe("25.0000");
    expect(listReferralCodesMock).toHaveBeenCalledWith("ACTIVE");
    expect(listRewardCreditsMock).toHaveBeenCalledWith(50);
  });
});

describe("PHASE-065 W-269 (vii) — THE APPLICATION ACT (D-07)", () => {
  let service: ReferralService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ReferralService();
  });

  it("applies the FULL invoice through the EXISTING settle port: the negative ledger row first, then the payment, then the billing-events trail", async () => {
    findInvoiceByIdMock.mockResolvedValue({ ...INVOICE });
    creditBalanceMock.mockResolvedValue("25.0000");
    insertRewardCreditApplicationMock.mockResolvedValue({
      id: "66020000-0000-4000-8000-0000000000f1",
      tenantId: REFERRER,
      amount: "-25.0000",
      currencyCode: REFERRAL_CREDIT_CURRENCY,
      sourceType: "INVOICE_APPLICATION",
      sourceReferralCode: null,
      attributedTenantId: null,
      appliedInvoiceId: INVOICE.id,
      grantedBy: null,
      note: "reward credit applied to subscription invoice",
      createdAt: "2026-12-17T00:00:00.000Z",
    });
    const settle = vi.fn().mockResolvedValue({ subscriptionId: "sub-1", status: "ACTIVE" });

    const outcome = await service.applyToInvoice({
      invoiceId: INVOICE.id,
      actor: null,
      settle,
    });

    expect(outcome).toEqual({
      applied: true,
      invoiceNumber: INVOICE.number,
      appliedAmount: "25.0000",
      ledgerRowId: "66020000-0000-4000-8000-0000000000f1",
    });
    // 1) THE NEGATIVE LEDGER ROW: the full invoice amount, 4dp, the
    //    credit currency, the applied invoice pair.
    expect(insertRewardCreditApplicationMock).toHaveBeenCalledWith({
      amount: "-25.0000",
      currencyCode: REFERRAL_CREDIT_CURRENCY,
      appliedInvoiceId: INVOICE.id,
      note: "reward credit applied to subscription invoice",
    });
    // 2) THE PAYMENT through the EXISTING path — paidReference = the
    //    ledger row id (the application trail's anchor).
    expect(settle).toHaveBeenCalledWith(
      expect.objectContaining({ id: INVOICE.id }),
      "66020000-0000-4000-8000-0000000000f1",
      null,
    );
    // 3) THE BILLING_EVENTS application row (the existing append-only
    //    trail's own shape, idempotency-keyed by the ledger row).
    expect(recordBillingEventMock).toHaveBeenCalledWith({
      type: "reward_credit.applied",
      payload: {
        invoice: INVOICE.number,
        appliedAmount: "25.0000",
        ledgerRow: "66020000-0000-4000-8000-0000000000f1",
        currency: REFERRAL_CREDIT_CURRENCY,
      },
      idempotencyKey: "reward_credit:66020000-0000-4000-8000-0000000000f1",
    });
  });

  it("THE ZERO-BALANCE NO-OP: zero overhead — no ledger row, no payment, no event", async () => {
    findInvoiceByIdMock.mockResolvedValue({ ...INVOICE });
    creditBalanceMock.mockResolvedValue("0");
    const settle = vi.fn();
    const outcome = await service.applyToInvoice({ invoiceId: INVOICE.id, actor: null, settle });
    expect(outcome.applied).toBe(false);
    expect(outcome.skipReason).toBe("zero-balance");
    expect(outcome.appliedAmount).toBe("0.0000");
    expect(settle).not.toHaveBeenCalled();
    expect(insertRewardCreditApplicationMock).not.toHaveBeenCalled();
    expect(recordBillingEventMock).not.toHaveBeenCalled();
  });

  it("THE FULL-COVERAGE READING: a partial balance preserves the credit (the engine settles invoices whole)", async () => {
    findInvoiceByIdMock.mockResolvedValue({ ...INVOICE, amount: "50.0000" });
    creditBalanceMock.mockResolvedValue("25.0000");
    const settle = vi.fn();
    const outcome = await service.applyToInvoice({ invoiceId: INVOICE.id, actor: null, settle });
    expect(outcome.applied).toBe(false);
    expect(outcome.skipReason).toBe("insufficient-balance");
    expect(settle).not.toHaveBeenCalled();
    expect(insertRewardCreditApplicationMock).not.toHaveBeenCalled();
  });

  it("THE CURRENCY FLOOR: a mismatched invoice currency never converts (the PLACEHOLDER currency disclosure)", async () => {
    findInvoiceByIdMock.mockResolvedValue({ ...INVOICE, currencyCode: "SAR" });
    creditBalanceMock.mockResolvedValue("25.0000");
    const settle = vi.fn();
    const outcome = await service.applyToInvoice({ invoiceId: INVOICE.id, actor: null, settle });
    expect(outcome.applied).toBe(false);
    expect(outcome.skipReason).toBe("currency-mismatch");
    expect(settle).not.toHaveBeenCalled();
  });

  it("a not-OPEN invoice is an honest no-op (the engine records invoices whole)", async () => {
    findInvoiceByIdMock.mockResolvedValue({ ...INVOICE, status: "PAID" });
    creditBalanceMock.mockResolvedValue("25.0000");
    const settle = vi.fn();
    const outcome = await service.applyToInvoice({ invoiceId: INVOICE.id, actor: null, settle });
    expect(outcome.skipReason).toBe("invoice-not-open");
    expect(settle).not.toHaveBeenCalled();
  });

  it("an unknown invoice refuses typed (the tenancy billing domain's own class)", async () => {
    findInvoiceByIdMock.mockResolvedValue(undefined);
    await expect(
      service.applyToInvoice({ invoiceId: INVOICE.id, actor: null, settle: vi.fn() }),
    ).rejects.toBeInstanceOf(SubscriptionInvoiceNotFoundError);
  });
});
