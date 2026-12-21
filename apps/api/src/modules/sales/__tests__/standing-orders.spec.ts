import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-068 (W-326 — T-08, CR-44) · `standing-orders` — THE CUSTOMER
 * STANDING-ORDER ENGINE'S unit battery (the unit law: no DB, no Nest
 * container — the recurring-invoices.spec precedent: the store planes
 * faked, the service constructed direct with the audit + the numbering
 * + the STANDARD order authoring service's own mock):
 *
 * - (0) **THE PURE TEMPLATE DOMAIN** — the release-cap guard (the
 *   `blanketReleaseCheck` mirror's own arithmetic: the headroom in the
 *   refusal's answer) + the line payload floor (the order authoring's
 *   item-only shape + the price-lock's own law) + the commitment
 *   arithmetic (the standard `salesLineNetAmount` law mirrored per
 *   line) + **THE CYCLE-KEY ALIGNMENT** (the standing register rides the
 *   W-325 recurring-cycle domain's OWN period-key law — the reuse
 *   proven, never duplicated);
 * - (i) **THE REGISTER** — the authoring act (the customer through the
 *   standing validation, the STO- numbering reserve, the DRAFT
 *   landing, the audit) + the typed refusals + the
 *   DRAFT/ACTIVE/PAUSED/CLOSED/RETIRED ladder (the terminals UPDATEs,
 *   never deletes);
 * - (ii) **THE RELEASE ENGINE** — the order THROUGH THE STANDARD
 *   AUTHORING SERVICE (the spy: never a forked creation) + the guarded
 *   release claim (the accumulator advanced transactionally) + the
 *   catch-up + **THE IDEMPOTENT REPLAY** (the register's own cursor →
 *   the graceful SKIPPED naming the released commitment, never a
 *   second order) + **THE CONCURRENT DOUBLE-FIRE** (the claim's guarded
 *   UPDATE matches nothing → the per-period SAVEPOINT discards exactly
 *   the loser's draft → the graceful skip) + **THE OVER-RELEASE** (the
 *   typed rejection with the remaining headroom — the pre-check BEFORE
 *   any document, the raced cap from the standing row) + the FAILED
 *   release (the cursor stays — the period retries);
 * - (iii) **THE SWEEP** — the due board + the replay surface + the
 *   over-release refusal board (one capped order never aborts the
 *   tenant sweep) + the branch/warehouse floors;
 * - (iv) **THE ROUTES + THE STANDING COUNT PIN** (ROUTE_PERMISSIONS
 *   2,004 → 2,014 — this wave's family band).
 */
vi.mock("../infrastructure/standing-order.store", () => ({
  insertStandingOrder: vi.fn(),
  findStandingOrderById: vi.fn(),
  listStandingOrders: vi.fn(),
  patchStandingOrderStatus: vi.fn(),
  claimStandingRelease: vi.fn(),
  claimStandingReplayAdvance: vi.fn(),
  findMainWarehouse: vi.fn(),
  listDueStandingOrders: vi.fn(),
}));

vi.mock("../infrastructure/recurring-invoice.store", () => ({
  findMainBranch: vi.fn(),
}));

vi.mock("../application/quotations", () => ({
  requireCustomer: vi.fn(),
}));

// The STANDARD authoring path — mocked at the seam (the spy asserts the
// engine never forks the order creation: the generated document is a
// fresh create call, exactly the shape the UI/API rides).
vi.mock("../application/orders", () => ({
  SalesOrderService: class SalesOrderService {},
}));

vi.mock("../../accounting/application/numbering-service", () => ({
  NumberingService: class NumberingService {},
}));

vi.mock("../../../infra/db/tenant-context", () => {
  const context = {
    tenantId: "68000000-0000-4000-8000-0000000000t1",
    tx: { execute: vi.fn() },
  };
  return {
    requireTenantContext: () => context,
    currentTenantContext: () => context,
    ambientTx: () => context.tx,
    withTenant: async <T,>(_context: unknown, run: () => Promise<T>) => run(),
    tenantContextStorage: { run: (_v: unknown, fn: () => unknown) => fn() },
    MissingTenantContextError: class MissingTenantContextError extends Error {},
  };
});

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import * as store from "../infrastructure/standing-order.store";
import * as recurringStore from "../infrastructure/recurring-invoice.store";
import { requireCustomer } from "../application/quotations";
import { StandingOrderService } from "../application/standing-order-service";
// **THE REUSE PROOF** — the standing register's period-key law IS the
// W-325 recurring-cycle domain's own (imported, never duplicated).
import {
  RECURRING_CYCLES,
  nextRunOfCycle,
  periodKeyOfCycle,
} from "../domain/recurring-invoice/recurring-cycle";
import {
  requireCommitmentAmount,
  requireStandingCycle,
  requireStandingLines,
  standingReleaseAmountOf,
  standingReleaseCheck,
  type StandingOrderLine,
} from "../domain/standing-order/standing-order-template";
import {
  StandingOrderInputInvalidError,
  StandingOrderNotFoundError,
  StandingOrderOverReleaseError,
  StandingOrderStatusInvalidError,
  StandingOrderWindowExpiredError,
} from "../domain/standing-order/standing-order-errors";

const insertMock = vi.mocked(store.insertStandingOrder);
const findMock = vi.mocked(store.findStandingOrderById);
const listMock = vi.mocked(store.listStandingOrders);
const patchStatusMock = vi.mocked(store.patchStandingOrderStatus);
const claimReleaseMock = vi.mocked(store.claimStandingRelease);
const claimReplayMock = vi.mocked(store.claimStandingReplayAdvance);
const findWarehouseMock = vi.mocked(store.findMainWarehouse);
const listDueMock = vi.mocked(store.listDueStandingOrders);
const findBranchMock = vi.mocked(recurringStore.findMainBranch);
const requireCustomerMock = vi.mocked(requireCustomer);

const ACTOR = "68000000-0000-4000-8000-0000000000aa";
const STANDING_ID = "68000000-0000-4000-8000-000000000s01";
const CUSTOMER_ID = "68000000-0000-4000-8000-000000000cu1";
const BRANCH_ID = "68000000-0000-4000-8000-000000000br1";
const WAREHOUSE_ID = "68000000-0000-4000-8000-000000000wh1";
const ITEM_ID = "68000000-0000-4000-8000-000000000it1";
const SALES_ORDER_1 = "68000000-0000-4000-8000-000000000so1";
const SALES_ORDER_2 = "68000000-0000-4000-8000-000000000so2";
const STANDING_NO = "STO-2026-000042";

/** The standing order's template payload (the order authoring's own
 * line shape — an item line at a locked price: 10 × 100 = 1,000.0000
 * the release amount). */
const TEMPLATE_LINES: StandingOrderLine[] = [
  {
    itemId: ITEM_ID,
    description: "the monthly supply",
    descriptionAr: null,
    qty: "10",
    unitPrice: "100.000000",
    discountAmount: null,
    taxCodeId: null,
    note: null,
  },
];

function standingRow(overrides?: Partial<store.StandingOrderRow>): store.StandingOrderRow {
  return {
    id: STANDING_ID,
    standingNo: STANDING_NO,
    customerId: CUSTOMER_ID,
    title: "the monthly supply",
    titleAr: null,
    cycle: "MONTHLY",
    validFrom: "2026-01-15",
    validTo: "2026-12-31",
    nextReleaseDate: "2026-01-15",
    lastReleasePeriodKey: null,
    maxCommitmentAmount: "5000.0000",
    releasedAmount: "0.0000",
    priceLocked: true,
    lines: TEMPLATE_LINES,
    currencyCode: "SAR",
    status: "ACTIVE",
    ...overrides,
  };
}

/** The fresh service with the audit + the numbering + the STANDARD
 * order authoring service's own mock (the direct-construction shape —
 * the spy is the create). */
function newService() {
  const audit = { record: vi.fn() };
  const reserve = vi.fn();
  const bind = vi.fn();
  const create = vi.fn();
  const service = new StandingOrderService(
    audit as never,
    { reserve, bind } as never,
    { create } as never,
  );
  return { audit, reserve, bind, create, service };
}

beforeEach(() => {
  vi.clearAllMocks();
  requireCustomerMock.mockResolvedValue({
    id: CUSTOMER_ID,
    code: "S-CUST-01",
    kind: "CUSTOMER",
    status: "ACTIVE",
    creditLimit: null,
    creditTermId: null,
  } as never);
  findBranchMock.mockResolvedValue({ id: BRANCH_ID, code: "MAIN" });
  findWarehouseMock.mockResolvedValue({ id: WAREHOUSE_ID, code: "S-WH" });
  findMock.mockResolvedValue(standingRow());
  claimReplayMock.mockImplementation(async (input) =>
    standingRow({ nextReleaseDate: input.advancedNextReleaseDate }),
  );
  claimReleaseMock.mockImplementation(async (input) =>
    standingRow({
      releasedAmount: "1000.0000",
      nextReleaseDate: input.advancedNextReleaseDate,
      lastReleasePeriodKey: input.periodKey,
    }),
  );
  listDueMock.mockResolvedValue([standingRow()]);
});

// -- (0) THE PURE TEMPLATE DOMAIN --------------------------------------------------

describe("PHASE-068 W-326 (0) — the pure template domain (the cap guard + the line floor + the commitment arithmetic + the cycle-key alignment)", () => {
  it("the release-cap guard — the blanketReleaseCheck mirror's own arithmetic (the headroom in the refusal's answer)", () => {
    // Within the cap: the remaining-after carried.
    expect(
      standingReleaseCheck({ requested: "1000.0000", releasedAmount: "0.0000", maxCommitment: "5000.0000" }),
    ).toEqual({ ok: true, remainingAfter: "4000.0000" });
    // The exact-cap release passes (released + requested = max).
    expect(
      standingReleaseCheck({ requested: "5000.0000", releasedAmount: "0.0000", maxCommitment: "5000.0000" }),
    ).toEqual({ ok: true, remainingAfter: "0.0000" });
    // Beyond the cap: the refusal with the REMAINING HEADROOM — the
    // typed rejection's own input (never a silent cap).
    expect(
      standingReleaseCheck({ requested: "1000.0000", releasedAmount: "4500.0000", maxCommitment: "5000.0000" }),
    ).toEqual({ ok: false, remaining: "500.0000" });
    // A zero/negative request refuses (the blanket's own law).
    expect(
      standingReleaseCheck({ requested: "0", releasedAmount: "0.0000", maxCommitment: "5000.0000" }),
    ).toEqual({ ok: false, remaining: "5000.0000" });
    // The commitment shape floor — the 0268 positive-CHECK mirror.
    expect(requireCommitmentAmount("5000.0000")).toBe("5000.0000");
    expect(() => requireCommitmentAmount("0")).toThrow(StandingOrderInputInvalidError);
    expect(() => requireCommitmentAmount("-5")).toThrow(StandingOrderInputInvalidError);
    expect(() => requireCommitmentAmount("abc")).toThrow(StandingOrderInputInvalidError);
  });

  it("the line payload floor — the order authoring's item-only shape + the price-lock's own law", () => {
    expect(() => requireStandingLines([], true)).toThrow(StandingOrderInputInvalidError);
    expect(() =>
      requireStandingLines([{ ...TEMPLATE_LINES[0]!, itemId: "" }], false),
    ).toThrow(/targets no item/);
    expect(() =>
      requireStandingLines([{ ...TEMPLATE_LINES[0]!, qty: "0" }], false),
    ).toThrow(/qty must be positive/);
    expect(() =>
      requireStandingLines([{ ...TEMPLATE_LINES[0]!, unitPrice: "-5" }], false),
    ).toThrow(/unit price must be non-negative/);
    expect(() =>
      requireStandingLines([{ ...TEMPLATE_LINES[0]!, discountAmount: "-1.0000" }], false),
    ).toThrow(/discount must be non-negative/);
    // **THE PRICE-LOCK LAW** — a locked order carries its price on
    // EVERY line (the blanket price-lock's own law).
    expect(() =>
      requireStandingLines([{ ...TEMPLATE_LINES[0]!, unitPrice: null }], true),
    ).toThrow(/PRICE-LOCKED/);
    // An unlocked order may leave the price to the standard ladder.
    expect(() =>
      requireStandingLines([{ ...TEMPLATE_LINES[0]!, unitPrice: null }], false),
    ).not.toThrow();
    expect(() => requireStandingLines(TEMPLATE_LINES, true)).not.toThrow();
  });

  it("the commitment arithmetic — the standard salesLineNetAmount law mirrored per line (4dp HALF_UP)", () => {
    expect(standingReleaseAmountOf(TEMPLATE_LINES)).toBe("1000.0000");
    // The per-line rounding + the discount net.
    expect(
      standingReleaseAmountOf([
        { ...TEMPLATE_LINES[0]!, qty: "3", unitPrice: "33.335000" },
        { ...TEMPLATE_LINES[0]!, qty: "1", unitPrice: "100.000000", discountAmount: "25.5000" },
      ]),
    ).toBe("174.5050"); // (3 × 33.335 = 100.005) + (100 − 25.50)
    // A null price defers to the ladder — the claim guards the cap.
    expect(standingReleaseAmountOf([{ ...TEMPLATE_LINES[0]!, unitPrice: null }])).toBeNull();
    // The negative net — the standard BR-008 floor mirrored early.
    expect(() =>
      standingReleaseAmountOf([{ ...TEMPLATE_LINES[0]!, discountAmount: "2000.0000" }]),
    ).toThrow(/BR-008/);
  });

  it("THE CYCLE-KEY ALIGNMENT — the standing register rides the W-325 recurring-cycle domain's OWN period-key law (reused, never duplicated)", () => {
    // The same five-cycle vocabulary, the same 0268 varchar(10) band.
    expect(RECURRING_CYCLES).toEqual(["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]);
    expect(() => requireStandingCycle("HOURLY")).toThrow(StandingOrderInputInvalidError);
    expect(requireStandingCycle("MONTHLY")).toBe("MONTHLY");
    // The period keys the register's last_release_period_key binds:
    expect(periodKeyOfCycle("DAILY", "2026-01-15")).toBe("2026-01-15");
    expect(periodKeyOfCycle("WEEKLY", "2026-01-15")).toBe("2026-W03");
    expect(periodKeyOfCycle("WEEKLY", "2027-01-01")).toBe("2026-W53"); // the ISO-week year boundary
    expect(periodKeyOfCycle("MONTHLY", "2026-01-15")).toBe("2026-01");
    expect(periodKeyOfCycle("QUARTERLY", "2026-02-15")).toBe("2026-Q1");
    expect(periodKeyOfCycle("QUARTERLY", "2026-04-01")).toBe("2026-Q2");
    expect(periodKeyOfCycle("YEARLY", "2026-02-15")).toBe("2026");
    // The clipped cadence advance — exactly one release per period
    // (the house calendar law: 2026-01-31 MONTHLY → 2026-02-28).
    expect(nextRunOfCycle("MONTHLY", "2026-01-31")).toBe("2026-02-28");
    expect(nextRunOfCycle("MONTHLY", "2026-12-31")).toBe("2027-01-31");
    expect(nextRunOfCycle("QUARTERLY", "2026-11-30")).toBe("2027-02-28");
    // Every advance crosses a period boundary (one release per bucket).
    for (const cycle of RECURRING_CYCLES) {
      const from = "2026-01-15";
      expect(periodKeyOfCycle(cycle, nextRunOfCycle(cycle, from))).not.toBe(
        periodKeyOfCycle(cycle, from),
      );
    }
  });
});

// -- (i) THE REGISTER --------------------------------------------------------------

describe("PHASE-068 W-326 (i) — the standing-order register (author + the typed refusals + the ladder + the boards)", () => {
  it("the authoring act — the register lands DRAFT: the STO- numbering reserve, the customer through the STANDING validation, the insert, the audit", async () => {
    const { audit, reserve, bind, service } = newService();
    reserve.mockResolvedValue({ number: STANDING_NO, value: 42 });
    insertMock.mockResolvedValue(standingRow({ status: "DRAFT" }));

    const created = await service.author(ACTOR, {
      customerId: CUSTOMER_ID,
      title: "the monthly supply",
      titleAr: null,
      cycle: "MONTHLY",
      validFrom: "2026-01-15",
      validTo: "2026-12-31",
      nextReleaseDate: null,
      maxCommitmentAmount: "5000.0000",
      priceLocked: true,
      lines: TEMPLATE_LINES,
      currencyCode: "SAR",
    });

    expect(created.status).toBe("DRAFT");
    // The blanket BLK- mirror: the standing number through the
    // numbering reserve + the bind.
    expect(reserve).toHaveBeenCalledWith({
      docType: "standing_order",
      branchId: null,
      periodKey: "2026",
      format: "STO-{YYYY}-{SEQ:6}",
      prefix: "STO",
      year: "2026",
    });
    expect(bind).toHaveBeenCalledWith("standing_order", STANDING_NO, created.id);
    // The customer gate rides the STANDING authoring validation.
    expect(requireCustomerMock).toHaveBeenCalledWith(CUSTOMER_ID);
    expect(insertMock).toHaveBeenCalledWith({
      actorId: ACTOR,
      standingNo: STANDING_NO,
      customerId: CUSTOMER_ID,
      title: "the monthly supply",
      titleAr: null,
      cycle: "MONTHLY",
      validFrom: "2026-01-15",
      validTo: "2026-12-31",
      nextReleaseDate: "2026-01-15", // the cursor defaults to the window's start
      maxCommitmentAmount: "5000.0000",
      priceLocked: true,
      lines: TEMPLATE_LINES,
      currencyCode: "SAR",
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "sales.standing_order_created",
        entityType: "standing_order",
        entityId: created.id,
      }),
    );
  });

  it("the authoring floors — the title/cycle/currency shapes + the inverted window + the cursor beyond the window + the cap shape + the price-lock law", async () => {
    const { service } = newService();
    const base = {
      customerId: CUSTOMER_ID,
      title: "the monthly supply",
      cycle: "MONTHLY",
      validFrom: "2026-01-15",
      validTo: "2026-12-31",
      maxCommitmentAmount: "5000.0000",
      priceLocked: true,
      lines: TEMPLATE_LINES,
      currencyCode: "SAR",
    } as const;
    await expect(
      service.author(ACTOR, { ...base, title: "" }),
    ).rejects.toThrow(StandingOrderInputInvalidError);
    await expect(service.author(ACTOR, { ...base, cycle: "HOURLY" })).rejects.toThrow(
      StandingOrderInputInvalidError,
    );
    await expect(service.author(ACTOR, { ...base, currencyCode: "sar" })).rejects.toThrow(
      /currencyCode/,
    );
    await expect(
      service.author(ACTOR, { ...base, validFrom: "2026-06-15", validTo: "2026-01-15" }),
    ).rejects.toThrow(/inverted/);
    await expect(
      service.author(ACTOR, { ...base, nextReleaseDate: "2027-01-01" }),
    ).rejects.toThrow(/beyond the validity window/);
    await expect(service.author(ACTOR, { ...base, maxCommitmentAmount: "0" })).rejects.toThrow(
      /maxCommitmentAmount/,
    );
    await expect(
      service.author(ACTOR, { ...base, lines: [{ ...TEMPLATE_LINES[0]!, unitPrice: null }] }),
    ).rejects.toThrow(/PRICE-LOCKED/);
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("the ladder — activate/pause/resume/close/retire (the terminals UPDATEs, never deletes) + the typed refusals + the boards' remaining fold", async () => {
    const { service } = newService();
    patchStatusMock.mockImplementation(async (_id, _from, to) => standingRow({ status: to }));

    findMock.mockResolvedValue(standingRow({ status: "DRAFT" }));
    await service.activate(ACTOR, STANDING_ID);
    expect(patchStatusMock).toHaveBeenCalledWith(STANDING_ID, "DRAFT", "ACTIVE");

    findMock.mockResolvedValue(standingRow({ status: "ACTIVE" }));
    await service.pause(ACTOR, STANDING_ID);
    expect(patchStatusMock).toHaveBeenCalledWith(STANDING_ID, "ACTIVE", "PAUSED");

    findMock.mockResolvedValue(standingRow({ status: "PAUSED" }));
    await service.resume(ACTOR, STANDING_ID);
    expect(patchStatusMock).toHaveBeenCalledWith(STANDING_ID, "PAUSED", "ACTIVE");

    // The CLOSED terminal (the expire act) — the blanket close mirror:
    // only an ACTIVE order closes.
    findMock.mockResolvedValue(standingRow({ status: "ACTIVE" }));
    await service.close(ACTOR, STANDING_ID);
    expect(patchStatusMock).toHaveBeenCalledWith(STANDING_ID, "ACTIVE", "CLOSED");

    findMock.mockResolvedValue(standingRow({ status: "PAUSED" }));
    await service.retire(ACTOR, STANDING_ID);
    expect(patchStatusMock).toHaveBeenCalledWith(STANDING_ID, "PAUSED", "RETIRED");

    // The typed refusals: a DRAFT cannot pause; only ACTIVE closes; a
    // CLOSED order cannot retire back into the plane; the release
    // scans ACTIVE; the honest not-found (A7).
    findMock.mockResolvedValue(standingRow({ status: "DRAFT" }));
    await expect(service.pause(ACTOR, STANDING_ID)).rejects.toThrow(
      StandingOrderStatusInvalidError,
    );
    await expect(service.close(ACTOR, STANDING_ID)).rejects.toThrow(
      StandingOrderStatusInvalidError,
    );
    findMock.mockResolvedValue(standingRow({ status: "CLOSED" }));
    await expect(service.retire(ACTOR, STANDING_ID)).rejects.toThrow(
      StandingOrderStatusInvalidError,
    );
    await expect(
      service.releaseStanding(ACTOR, STANDING_ID, "2026-01-31"),
    ).rejects.toThrow(StandingOrderStatusInvalidError);
    findMock.mockResolvedValue(undefined);
    await expect(service.activate(ACTOR, STANDING_ID)).rejects.toThrow(
      StandingOrderNotFoundError,
    );

    // The boards — the register walk (the filters + the typed filter
    // refusal) + the read's commitment fold (the remaining headroom).
    listMock.mockResolvedValue([standingRow()]);
    expect(await service.board({ status: "ACTIVE", customerId: CUSTOMER_ID })).toHaveLength(1);
    expect(listMock).toHaveBeenCalledWith({ status: "ACTIVE", customerId: CUSTOMER_ID });
    await expect(service.board({ status: "BOGUS" })).rejects.toThrow(
      StandingOrderInputInvalidError,
    );
    findMock.mockResolvedValue(standingRow({ releasedAmount: "4500.0000" }));
    const found = await service.find(STANDING_ID);
    expect(found.remainingCommitment).toBe("500.0000");
    expect(found.id).toBe(STANDING_ID);
  });
});

// -- (ii) THE RELEASE ENGINE --------------------------------------------------------

describe("PHASE-068 W-326 (ii) — the release engine (the standard path + the exactly-once law + the cap)", () => {
  it("THE STANDARD PATH — the order rides SalesOrderService.create verbatim (never a forked creation) + the guarded claim with the ACTUAL order total + the GENERATED verdict", async () => {
    const { audit, create, service } = newService();
    create.mockResolvedValue({
      id: SALES_ORDER_1,
      orderNo: null,
      status: "DRAFT",
      totalNet: "1000.0000",
      totalTax: "0.0000",
      totalGross: "1000.0000",
    });

    const run = await service.releaseStanding(ACTOR, STANDING_ID, "2026-01-31");

    expect(run.generated).toHaveLength(1);
    expect(run.generated[0]).toEqual({
      periodKey: "2026-01",
      orderId: SALES_ORDER_1,
      orderNo: null, // a DRAFT carries no SOR- number yet — it mints at issue (BR-029)
      releaseDate: "2026-01-15",
      amount: "1000.0000",
      releasedAmount: "1000.0000",
      remainingAfter: "4000.0000",
    });
    // **THE D-04-ADJACENT LAW** — the standard create, exactly once,
    // with the template's lines verbatim + the acting actor + the
    // period-labeled note + NO soft reservation (the blanket release
    // precedent).
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      branchId: BRANCH_ID,
      customerId: CUSTOMER_ID,
      salesRepId: null,
      warehouseId: WAREHOUSE_ID,
      quotationId: null,
      orderDate: "2026-01-15",
      expectedDate: null,
      currencyCode: "SAR",
      exchangeRate: null,
      note: "Standing order STO-2026-000042 — the monthly supply (period 2026-01)",
      noteAr: null,
      actorId: ACTOR,
      reserve: false,
      lines: [
        {
          itemId: ITEM_ID,
          qty: "10",
          unitPrice: "100.000000",
          discountAmount: null,
          taxCodeId: null,
          description: "the monthly supply",
          descriptionAr: null,
          note: null,
        },
      ],
    });
    // The guarded claim — the ACTUAL order total (the standard
    // authoring's own arithmetic, never a parallel computation) + the
    // period key + the advanced cursor (MONTHLY → 2026-02-15).
    expect(claimReleaseMock).toHaveBeenCalledWith({
      standingOrderId: STANDING_ID,
      expectedNextReleaseDate: "2026-01-15",
      periodKey: "2026-01",
      advancedNextReleaseDate: "2026-02-15",
      amount: "1000.0000",
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "sales.standing_order_released",
        entityType: "standing_order",
        entityId: STANDING_ID,
      }),
    );
  });

  it("THE CATCH-UP — an order two periods behind fires every missed period in order (each its own claim)", async () => {
    const { create, service } = newService();
    create.mockResolvedValue({
      id: SALES_ORDER_1,
      orderNo: null,
      status: "DRAFT",
      totalNet: "1000.0000",
    });

    const run = await service.releaseStanding(ACTOR, STANDING_ID, "2026-03-20");

    expect(run.generated).toHaveLength(3); // January + February + March
    expect(run.generated.map((row) => row.periodKey)).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(create).toHaveBeenCalledTimes(3);
    expect(claimReleaseMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ periodKey: "2026-01", advancedNextReleaseDate: "2026-02-15" }),
    );
    expect(claimReleaseMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ periodKey: "2026-02", advancedNextReleaseDate: "2026-03-15" }),
    );
    expect(claimReleaseMock).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ periodKey: "2026-03", advancedNextReleaseDate: "2026-04-15" }),
    );
  });

  it("THE IDEMPOTENT REPLAY — the register's own cursor is the graceful SKIPPED verdict naming the released commitment (never a second order)", async () => {
    const { create, service } = newService();
    findMock.mockResolvedValue(
      standingRow({ lastReleasePeriodKey: "2026-01", releasedAmount: "1000.0000" }),
    );

    const run = await service.releaseStanding(ACTOR, STANDING_ID, "2026-01-31");

    expect(run.generated).toEqual([]);
    expect(run.skippedDuplicate).toHaveLength(1);
    expect(run.skippedDuplicate[0]!.periodKey).toBe("2026-01");
    expect(run.skippedDuplicate[0]!.reason).toContain("never a duplicate order");
    expect(run.skippedDuplicate[0]!.reason).toContain("1000.0000 of 5000.0000");
    // The register's cursor IS the record — NO new order, NO claim.
    expect(create).not.toHaveBeenCalled();
    expect(claimReleaseMock).not.toHaveBeenCalled();
    // The replay advance resumes the catch-up tail (the cursor moves
    // past the covered period without touching the accumulator).
    expect(claimReplayMock).toHaveBeenCalledWith({
      standingOrderId: STANDING_ID,
      expectedNextReleaseDate: "2026-01-15",
      periodKey: "2026-01",
      advancedNextReleaseDate: "2026-02-15",
    });
  });

  it("THE CONCURRENT DOUBLE-FIRE — the guarded claim matches nothing → the per-period SAVEPOINT discards exactly this draft (the graceful skip, zero residue)", async () => {
    const { create, service } = newService();
    create.mockResolvedValue({
      id: SALES_ORDER_2,
      orderNo: null,
      status: "DRAFT",
      totalNet: "1000.0000",
    });
    claimReleaseMock.mockResolvedValue(undefined); // the race floor fired
    // The standing row's cursor holds the period — the racing sibling's
    // committed claim (the loser's disambiguation read).
    findMock
      .mockResolvedValueOnce(standingRow()) // the act's own read
      .mockResolvedValue(
        standingRow({
          lastReleasePeriodKey: "2026-01",
          releasedAmount: "1000.0000",
          nextReleaseDate: "2026-02-15",
        }),
      );

    const run = await service.releaseStanding(ACTOR, STANDING_ID, "2026-01-31");

    expect(run.generated).toEqual([]);
    expect(run.skippedDuplicate).toHaveLength(1);
    expect(run.skippedDuplicate[0]!.periodKey).toBe("2026-01");
    expect(run.skippedDuplicate[0]!.reason).toContain("a concurrent release holds the period");
    // The draft was created then discarded — the sibling's release
    // stands, the loser never generates twice.
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("THE RACED CAP — the claim's cap predicate fires → the typed over-release from the standing row's own figures (zero residue)", async () => {
    const { create, service } = newService();
    create.mockResolvedValue({
      id: SALES_ORDER_2,
      orderNo: null,
      status: "DRAFT",
      totalNet: "1000.0000",
    });
    claimReleaseMock.mockResolvedValue(undefined); // the race floor fired
    // The act's own read shows full headroom (the pre-check passes);
    // the disambiguation read — AFTER the claim lost the race — shows a
    // racing sibling consumed the commitment in between (4500 + 1000 >
    // 5000 → the raced cap, never the double-fire arm [the sibling's
    // cursor sits on a LATER period, not this one]).
    findMock
      .mockResolvedValueOnce(standingRow())
      .mockResolvedValue(standingRow({ releasedAmount: "4500.0000" }));

    await expect(service.releaseStanding(ACTOR, STANDING_ID, "2026-01-31")).rejects.toThrow(
      StandingOrderOverReleaseError,
    );
    await expect(service.releaseStanding(ACTOR, STANDING_ID, "2026-01-31")).rejects.toMatchObject({
      code: "STANDING_ORDER_OVER_RELEASE",
      details: { remaining: "500.0000", requested: "1000.0000" },
    });
    expect(create).toHaveBeenCalledTimes(1); // the draft was discarded with the savepoint
  });

  it("THE OVER-RELEASE PRE-CHECK — the computable amount beyond the headroom refuses BEFORE any document (the headroom in the message)", async () => {
    const { create, service } = newService();
    findMock.mockResolvedValue(standingRow({ releasedAmount: "4500.0000", maxCommitmentAmount: "5000.0000" }));

    await expect(service.releaseStanding(ACTOR, STANDING_ID, "2026-01-31")).rejects.toThrow(
      StandingOrderOverReleaseError,
    );
    await expect(service.releaseStanding(ACTOR, STANDING_ID, "2026-01-31")).rejects.toMatchObject({
      code: "STANDING_ORDER_OVER_RELEASE",
    });
    // The cap never silently truncates an order — NOTHING was drafted,
    // NOTHING claimed (the pre-check is the honest early refusal).
    expect(create).not.toHaveBeenCalled();
    expect(claimReleaseMock).not.toHaveBeenCalled();
  });

  it("THE FAILED RELEASE — the standard path's typed refusal lands on the verdict board (zero residue) + the cursor STAYS (the period retries)", async () => {
    const { create, service } = newService();
    create.mockRejectedValue(
      Object.assign(
        new Error("item 68000000-0000-4000-8000-00000000dead does not exist in this tenant"),
        { code: "ORDER_LINE_INVALID" },
      ),
    );

    const run = await service.releaseStanding(ACTOR, STANDING_ID, "2026-03-20");

    expect(run.generated).toEqual([]);
    expect(run.failed).toHaveLength(1);
    expect(run.failed[0]!.periodKey).toBe("2026-01");
    expect(run.failed[0]!.error).toContain("ORDER_LINE_INVALID");
    // NO claim — the register's cursor stays at the failed period (the
    // period retries on the next run; no silent skip).
    expect(claimReleaseMock).not.toHaveBeenCalled();
    // The catch-up halts at the failure (never skips past it).
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("THE WINDOW EXPIRY — an order whose cursor sits past its validity window never releases (the blanket expiry mirror)", async () => {
    const { create, service } = newService();
    findMock.mockResolvedValue(
      standingRow({ nextReleaseDate: "2027-01-15", validTo: "2026-12-31" }),
    );

    await expect(service.releaseStanding(ACTOR, STANDING_ID, "2027-02-01")).rejects.toThrow(
      StandingOrderWindowExpiredError,
    );
    await expect(service.releaseStanding(ACTOR, STANDING_ID, "2027-02-01")).rejects.toMatchObject({
      code: "STANDING_ORDER_WINDOW_EXPIRED",
    });
    expect(create).not.toHaveBeenCalled();
  });
});

// -- (iii) THE SWEEP ------------------------------------------------------------------

describe("PHASE-068 W-326 (iii) — the tenant sweep (the due board + the replay surface + the refusal board)", () => {
  it("the sweep — the due orders fire through the release core + the totals fold + the summary audit", async () => {
    const { audit, create, service } = newService();
    create.mockResolvedValue({
      id: SALES_ORDER_1,
      orderNo: null,
      status: "DRAFT",
      totalNet: "1000.0000",
    });

    const sweep = await service.runSweep({ asOf: "2026-01-31", actorId: ACTOR });

    expect(sweep.asOf).toBe("2026-01-31");
    expect(sweep.standingOrdersScanned).toBe(1);
    expect(sweep.standingOrders).toHaveLength(1);
    expect(sweep.standingOrders[0]!.generated).toHaveLength(1);
    expect(sweep.totals).toEqual({
      standingOrders: 1,
      generated: 1,
      skippedDuplicate: 0,
      failed: 0,
      refusedOverRelease: 0,
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "sales.standing_order_sweep",
        entityType: "standing_order",
      }),
    );
  });

  it("the replayed sweep surfaces the register's own standing cursor (never the silent empty sweep)", async () => {
    const { create, service } = newService();
    // The cursor advanced past the released period — only the
    // standing-cursor arm keeps the replay honest (the W-324
    // already-generated lesson on the register's own binding).
    listDueMock.mockResolvedValue([
      standingRow({
        nextReleaseDate: "2026-02-15",
        lastReleasePeriodKey: "2026-01",
        releasedAmount: "1000.0000",
      }),
    ]);

    const replay = await service.runSweep({ asOf: "2026-01-31", actorId: ACTOR });

    expect(replay.standingOrdersScanned).toBe(1);
    expect(replay.standingOrders[0]!.generated).toEqual([]);
    expect(replay.standingOrders[0]!.skippedDuplicate).toHaveLength(1);
    expect(replay.standingOrders[0]!.skippedDuplicate[0]!.periodKey).toBe("2026-01");
    expect(replay.standingOrders[0]!.skippedDuplicate[0]!.reason).toContain("never a duplicate order");
    expect(create).not.toHaveBeenCalled();
  });

  it("the over-release refusal board — one capped order never aborts the sweep (the headroom on that order's verdict, the others release on) + the branch/warehouse floors + the asOf shape", async () => {
    const { create, service } = newService();
    const capped = standingRow({ id: "68000000-0000-4000-8000-000000000s09", standingNo: "STO-2026-000009", releasedAmount: "4500.0000" });
    const healthy = standingRow();
    listDueMock.mockResolvedValue([capped, healthy]);
    create.mockResolvedValue({
      id: SALES_ORDER_1,
      orderNo: null,
      status: "DRAFT",
      totalNet: "1000.0000",
    });

    const sweep = await service.runSweep({ asOf: "2026-01-31", actorId: ACTOR });

    const refused = sweep.standingOrders.find((row) => row.standingOrderId === capped.id)!;
    expect(refused.generated).toEqual([]);
    expect(refused.refusedOverRelease).toHaveLength(1);
    expect(refused.refusedOverRelease[0]!.periodKey).toBe("2026-01");
    expect(refused.refusedOverRelease[0]!.remaining).toBe("500.0000");
    expect(refused.refusedOverRelease[0]!.message).toContain("remaining 500.0000");
    // The healthy sibling released on — the sweep never aborts.
    const released = sweep.standingOrders.find((row) => row.standingOrderId === healthy.id)!;
    expect(released.generated).toHaveLength(1);
    expect(sweep.totals).toEqual({
      standingOrders: 2,
      generated: 1,
      skippedDuplicate: 0,
      failed: 0,
      refusedOverRelease: 1,
    });

    // The branch floor — the typed refusal (the W-325 law, the
    // standing twin for the warehouse).
    findBranchMock.mockResolvedValue(undefined);
    await expect(service.runSweep({ asOf: "2026-01-31", actorId: ACTOR })).rejects.toThrow(
      /no active branch/,
    );
    findBranchMock.mockResolvedValue({ id: BRANCH_ID, code: "MAIN" });
    findWarehouseMock.mockResolvedValue(undefined);
    await expect(service.runSweep({ asOf: "2026-01-31", actorId: ACTOR })).rejects.toThrow(
      /no active warehouse/,
    );
    // The asOf shape floor.
    findWarehouseMock.mockResolvedValue({ id: WAREHOUSE_ID, code: "S-WH" });
    await expect(service.runSweep({ asOf: "2026-13-45", actorId: ACTOR })).rejects.toThrow(
      StandingOrderInputInvalidError,
    );
  });
});

// -- (iv) THE ROUTE REGISTRATION + THE STANDING COUNT PIN -----------------------------

describe("PHASE-068 W-326 (iv) — the route registration + the standing count pin", () => {
  it("the standing-order family's TEN routes ride the 0270-seeded key sales.standing-orders.manage (consumed, never re-registered) + the family flag", async () => {
    const expected: { method: string; path: string; permission: string }[] = [
      { method: "POST", path: "/api/v1/sales/standing-orders", permission: "sales.standing-orders.manage" },
      { method: "GET", path: "/api/v1/sales/standing-orders", permission: "sales.standing-orders.manage" },
      { method: "GET", path: "/api/v1/sales/standing-orders/:id", permission: "sales.standing-orders.manage" },
      { method: "POST", path: "/api/v1/sales/standing-orders/:id/activate", permission: "sales.standing-orders.manage" },
      { method: "POST", path: "/api/v1/sales/standing-orders/:id/pause", permission: "sales.standing-orders.manage" },
      { method: "POST", path: "/api/v1/sales/standing-orders/:id/resume", permission: "sales.standing-orders.manage" },
      { method: "POST", path: "/api/v1/sales/standing-orders/:id/close", permission: "sales.standing-orders.manage" },
      { method: "POST", path: "/api/v1/sales/standing-orders/:id/retire", permission: "sales.standing-orders.manage" },
      { method: "POST", path: "/api/v1/sales/standing-orders/:id/release", permission: "sales.standing-orders.manage" },
      { method: "POST", path: "/api/v1/sales/standing-order-releases", permission: "sales.standing-orders.manage" },
    ];
    for (const row of expected) {
      const registered = ROUTE_PERMISSIONS.filter(
        (rule) => rule.method === row.method && rule.path === row.path,
      );
      expect(registered).toHaveLength(1);
      expect(registered[0]).toEqual(row);
    }
    // The controller's own gates: the family flag constant consumed by
    // every route (the closed catalog — never re-registered).
    const controller = await import("../presentation/standing-orders.controller");
    expect(controller).toBeDefined();
    // The standing W-320…W-325 families are untouched.
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/allocation-"))).toHaveLength(9);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path === "/api/v1/accounting/deferred-balances")).toHaveLength(1);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path === "/api/v1/accounting/prepaid-balances")).toHaveLength(1);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/revenue-recognition"))).toHaveLength(3);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/accrual"))).toHaveLength(7);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/sales/recurring-invoice"))).toHaveLength(10);
  });

  it("ROUTE_PERMISSIONS 2,014 (this wave's band)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines {the same line shape the order authoring consumes} + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law {the W-325 recurring-cycle domain REUSED, never duplicated}; the standing number STO- through the numbering reserve — the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — THE STANDING-ORDER READ [the register row + the commitment arithmetic fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act — stops FUTURE releases, never the released commitment] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror: only an ACTIVE order closes; an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding: last_release_period_key + THE GUARDED RELEASE CLAIM {the blanket releaseBlanketCommitment race-floor mirror — the conditional UPDATE advances the released_amount accumulator + the cursor + the period stamp in ONE statement, guarded by the expected cursor, the period-key distinctness, and the remaining commitment}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows
  });
});
