import { describe, expect, it } from "vitest";

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import {
  IslamicFinanceInvalidError,
  IslamicFinanceNotFoundError,
  IslamicFinanceSodError,
  IslamicFinanceStateError,
} from "../domain/localization-errors";
import {
  ISLAMIC_FINANCE_CONTRACT_STATUSES,
  ISLAMIC_FINANCE_CONTRACT_TRANSITIONS,
  ISLAMIC_FINANCE_FEATURE_FLAG,
  ISLAMIC_FINANCE_INSTALLMENT_STATUSES,
  ISLAMIC_FINANCE_MANAGE_KEY,
  ISLAMIC_FINANCE_MAX_INSTALLMENTS,
  ISLAMIC_FINANCE_POST_KEY,
  ISLAMIC_FINANCE_PRODUCT_STATUSES,
  ISLAMIC_FINANCE_STRUCTURES,
  addMonthsClamped,
  deriveInstallmentSchedule,
  g79RecognitionLegs,
  isIsoDate,
} from "../domain/islamic-finance";
import {
  islamicFinanceAmountsFloor,
  islamicFinanceInstallmentCountFloor,
  islamicFinanceNameFloor,
  islamicFinanceStartDateFloor,
  islamicFinanceStructureFloor,
} from "../application/islamic-finance-service";

/**
 * PHASE-063 (W-238 — T-08): THE ISLAMIC FINANCE DOMAIN SUITE — the
 * pure arms of the murabaha/tawarruq pack:
 *
 * - (1) THE SHAPE FLOORS: the two structures, the three lifecycles
 *   (the product board · the contract machine whose ONLY draft →
 *   active entry is the POSTING ACT · the installment register), the
 *   family's flag + the two SoD keys;
 * - (2) THE VALIDATION FLOORS: the typed refusals (names, money,
 *   amounts, count, dates — never a guessed instrument);
 * - (3) THE SCHEDULE LAW (G-79's own arithmetic): the murabaha
 *   identity per installment (total = cost + markup), the
 *   Decimal-exact split with the REMAINDER ON THE LAST (Σ shares =
 *   the contract's amount to the cent, never a rounding drift), the
 *   month-anniversary due dates with day clamping;
 * - (4) THE RECOGNITION LEGS (the posting template's own shape):
 *   receivable = cost + markup, Σ debit = Σ credit;
 * - (5) THE REGISTRY ROWS: this wave's 12 route rows in
 *   ROUTE_PERMISSIONS — the authoring plane on the manage key, the
 *   two financial acts on the SoD poster key;
 * - (6) THE SoD ERROR SHAPE: the refusal's own law (creator ≠
 *   poster — the phase doc's own letter in the typed payload).
 */

describe("PHASE-063 W-238 — (1) the shape floors", () => {
  it("the structures + the three lifecycles + the family's flag and SoD keys", () => {
    expect([...ISLAMIC_FINANCE_STRUCTURES]).toEqual(["murabaha", "tawarruq"]);
    expect([...ISLAMIC_FINANCE_PRODUCT_STATUSES]).toEqual(["active", "retired"]);
    expect([...ISLAMIC_FINANCE_CONTRACT_STATUSES]).toEqual([
      "draft",
      "active",
      "completed",
      "cancelled",
    ]);
    expect([...ISLAMIC_FINANCE_INSTALLMENT_STATUSES]).toEqual([
      "scheduled",
      "due",
      "paid",
      "waived",
      "cancelled",
    ]);
    // The frozen machine: the posting act is the ONLY draft → active
    // entry; the settle act the only active → completed entry; the
    // draft abort the only cancellation.
    expect(ISLAMIC_FINANCE_CONTRACT_TRANSITIONS.draft).toEqual(["active", "cancelled"]);
    expect(ISLAMIC_FINANCE_CONTRACT_TRANSITIONS.active).toEqual(["completed"]);
    expect(ISLAMIC_FINANCE_CONTRACT_TRANSITIONS.completed).toEqual([]);
    expect(ISLAMIC_FINANCE_CONTRACT_TRANSITIONS.cancelled).toEqual([]);
    // The family flag + the two SoD keys ride W-230's closed catalog
    // (consumed, never re-registered).
    expect(ISLAMIC_FINANCE_FEATURE_FLAG).toBe("localization.islamic_finance");
    expect(ISLAMIC_FINANCE_MANAGE_KEY).toBe("localization.islamic-finance.manage");
    expect(ISLAMIC_FINANCE_POST_KEY).toBe("localization.islamic-finance.post");
    expect(ISLAMIC_FINANCE_MAX_INSTALLMENTS).toBe(480);
  });

  it("the validation floors — the typed refusals", () => {
    expect(() => islamicFinanceNameFloor("", "name")).toThrow(IslamicFinanceInvalidError);
    expect(() => islamicFinanceNameFloor("x".repeat(201), "name")).toThrow(
      IslamicFinanceInvalidError,
    );
    expect(() => islamicFinanceStructureFloor("riba")).toThrow(IslamicFinanceInvalidError);
    expect(() => islamicFinanceStructureFloor("murabaha")).not.toThrow();
    // Money: non-negative, ≤ 4dp (ADR-0009).
    expect(() => islamicFinanceAmountsFloor("-1", "5")).toThrow(IslamicFinanceInvalidError);
    expect(() => islamicFinanceAmountsFloor("10.12345", "5")).toThrow(IslamicFinanceInvalidError);
    expect(() => islamicFinanceAmountsFloor("0", "0")).toThrow(IslamicFinanceInvalidError);
    expect(() => islamicFinanceAmountsFloor("100000.0000", "15000.0000")).not.toThrow();
    expect(() => islamicFinanceAmountsFloor("0", "15000.0000")).not.toThrow();
    // The count bound (the 0230 CHECK re-expressed).
    expect(() => islamicFinanceInstallmentCountFloor(0)).toThrow(IslamicFinanceInvalidError);
    expect(() => islamicFinanceInstallmentCountFloor(481)).toThrow(IslamicFinanceInvalidError);
    expect(() => islamicFinanceInstallmentCountFloor(480)).not.toThrow();
    // The commencement date.
    expect(() => islamicFinanceStartDateFloor("2026-02-30")).toThrow(IslamicFinanceInvalidError);
    expect(() => islamicFinanceStartDateFloor("2026-1-05")).toThrow(IslamicFinanceInvalidError);
    expect(() => islamicFinanceStartDateFloor("2026-01-31")).not.toThrow();
    expect(isIsoDate("2026-01-31")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
  });
});

describe("PHASE-063 W-238 — (2) the schedule law (G-79's own arithmetic)", () => {
  it("the murabaha identity per installment + the Decimal-exact split with the remainder on the last (never a rounding drift)", () => {
    const schedule = deriveInstallmentSchedule({
      structure: "murabaha",
      costAmount: "100000.0000",
      markupAmount: "15000.0000",
      installmentCount: 6,
      startDate: "2026-01-15",
    });
    expect(schedule).toHaveLength(6);
    // The 115,000/6 split: 5 × 19,166.6667 + the remainder — Σ = the
    // contract's cost + markup EXACTLY (the house discipline).
    const costSum = schedule.reduce((sum, row) => sum + Number.parseFloat(row.costAmount), 0);
    const markupSum = schedule.reduce((sum, row) => sum + Number.parseFloat(row.markupAmount), 0);
    const totalSum = schedule.reduce((sum, row) => sum + Number.parseFloat(row.totalAmount), 0);
    expect(costSum).toBeCloseTo(100_000, 10);
    expect(markupSum).toBeCloseTo(15_000, 10);
    expect(totalSum).toBeCloseTo(115_000, 10);
    // The last installment carries the exact remainder.
    expect(schedule[5]!.costAmount).toBe("16666.6665");
    expect(schedule[5]!.totalAmount).toBe("19166.6665");
    // THE MURABAHA IDENTITY at every installment (the 0230 CHECK's
    // own floor): total = cost + markup.
    for (const row of schedule) {
      expect(
        Number.parseFloat(row.costAmount) + Number.parseFloat(row.markupAmount),
      ).toBeCloseTo(Number.parseFloat(row.totalAmount), 10);
      expect(row.seqNo).toBeGreaterThan(0);
    }
    // The seq order + the month-anniversary due dates.
    expect(schedule.map((row) => row.seqNo)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(schedule[0]!.dueDate).toBe("2026-02-15");
    expect(schedule[5]!.dueDate).toBe("2026-07-15");
  });

  it("the even split lands flat; the odd split never drifts; the zero-markup instrument carries the identity too", () => {
    const even = deriveInstallmentSchedule({
      structure: "tawarruq",
      costAmount: "90000.0000",
      markupAmount: "9000.0000",
      installmentCount: 3,
      startDate: "2026-03-01",
    });
    expect(even.map((row) => row.totalAmount)).toEqual([
      "33000.0000",
      "33000.0000",
      "33000.0000",
    ]);
    // The odd 100/7 split: Σ = 100 EXACTLY via the remainder law.
    const odd = deriveInstallmentSchedule({
      structure: "murabaha",
      costAmount: "100.0000",
      markupAmount: "0.0000",
      installmentCount: 7,
      startDate: "2026-01-01",
    });
    const oddSum = odd.reduce((sum, row) => sum + Number.parseFloat(row.totalAmount), 0);
    expect(oddSum).toBeCloseTo(100, 10);
    expect(odd[0]!.totalAmount).toBe("14.2857");
    expect(odd[6]!.totalAmount).toBe("14.2858");
    // A zero-markup instrument (cost-only murabaha) still carries the
    // identity at every installment.
    for (const row of odd) {
      expect(row.markupAmount).toBe("0.0000");
      expect(row.totalAmount).toBe(row.costAmount);
    }
  });

  it("the month-anniversary due dates clamp (a 31st commencement never rolls into the next month)", () => {
    expect(addMonthsClamped("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsClamped("2026-01-31", 2)).toBe("2026-03-31");
    expect(addMonthsClamped("2024-01-29", 1)).toBe("2024-02-29"); // the leap year
    expect(addMonthsClamped("2026-08-31", 6)).toBe("2027-02-28");
    expect(addMonthsClamped("2026-12-15", 3)).toBe("2027-03-15");
    const schedule = deriveInstallmentSchedule({
      structure: "murabaha",
      costAmount: "5000.0000",
      markupAmount: "500.0000",
      installmentCount: 3,
      startDate: "2026-01-31",
    });
    expect(schedule.map((row) => row.dueDate)).toEqual([
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
    // The bound refusal (the 0230 CHECK re-expressed at the seam).
    expect(() =>
      deriveInstallmentSchedule({
        structure: "murabaha",
        costAmount: "1.0000",
        markupAmount: "0.0000",
        installmentCount: 0,
        startDate: "2026-01-01",
      }),
    ).toThrow();
  });
});

describe("PHASE-063 W-238 — (3) the recognition legs (the G-79 posting template)", () => {
  it("receivable = cost + fixed markup; Σ debit = Σ credit by construction", () => {
    const legs = g79RecognitionLegs({ costAmount: "100000.0000", markupAmount: "15000.0000" });
    expect(legs.receivableAmount).toBe("115000.0000");
    expect(legs.costAmount).toBe("100000.0000");
    expect(legs.profitAmount).toBe("15000.0000");
    expect(legs.receivableAmount).toBe(
      (Number.parseFloat(legs.costAmount) + Number.parseFloat(legs.profitAmount)).toFixed(4),
    );
    // The zero-markup edge (a cost-only instrument): the profit leg
    // is omitted at the service (never a zero line the engine
    // refuses) — the legs still balance.
    const zero = g79RecognitionLegs({ costAmount: "750.0000", markupAmount: "0.0000" });
    expect(zero.receivableAmount).toBe("750.0000");
    expect(zero.profitAmount).toBe("0.0000");
    expect(zero.receivableAmount).toBe(zero.costAmount);
  });
});

describe("PHASE-063 W-238 — (4) the registry rows (this wave's own route ledger)", () => {
  it("ROUTE_PERMISSIONS carries the twelve islamic-finance rows — the authoring plane on manage, the two financial acts on the SoD poster key", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) =>
      rule.path.startsWith("/api/v1/localization/islamic-finance/"),
    );
    // PHASE-063 (W-238): 1,754 → 1,766 — the product board (POST/GET/
    // GET:id/PATCH:id + retire) + the contract register (author/GET/
    // GET:id/post/cancel) + the schedule (GET installments + settle).
    // TEN rows ride localization.islamic-finance.manage (the
    // authoring plane — "never the posting act"); the TWO financial
    // acts ride the SoD poster key localization.islamic-finance.post.
    expect(rows).toHaveLength(12);
    expect(new Set(rows.map((rule) => rule.permission))).toEqual(
      new Set(["localization.islamic-finance.manage", "localization.islamic-finance.post"]),
    );
    expect(rows.filter((rule) => rule.permission === "localization.islamic-finance.post")).toEqual(
      [
        {
          method: "POST",
          path: "/api/v1/localization/islamic-finance/contracts/:id/post",
          permission: "localization.islamic-finance.post",
        },
        {
          method: "POST",
          path: "/api/v1/localization/islamic-finance/contracts/:id/installments/:seqNo/settle",
          permission: "localization.islamic-finance.post",
        },
      ],
    );
    expect(rows.map((rule) => `${rule.method} ${rule.path}`)).toEqual([
      "POST /api/v1/localization/islamic-finance/products",
      "GET /api/v1/localization/islamic-finance/products",
      "GET /api/v1/localization/islamic-finance/products/:id",
      "PATCH /api/v1/localization/islamic-finance/products/:id",
      "POST /api/v1/localization/islamic-finance/products/:id/retire",
      "POST /api/v1/localization/islamic-finance/contracts",
      "GET /api/v1/localization/islamic-finance/contracts",
      "GET /api/v1/localization/islamic-finance/contracts/:id",
      "POST /api/v1/localization/islamic-finance/contracts/:id/post",
      "POST /api/v1/localization/islamic-finance/contracts/:id/cancel",
      "GET /api/v1/localization/islamic-finance/contracts/:id/installments",
      "POST /api/v1/localization/islamic-finance/contracts/:id/installments/:seqNo/settle",
    ]);
  });
});

describe("PHASE-063 W-238 — (5) the typed error shapes (the SoD law's own voice)", () => {
  it("the SoD refusal carries the phase doc's own law; the not-found + state floors are 404/state-shaped", () => {
    const sod = new IslamicFinanceSodError({
      contractId: "67676767-0000-4000-8000-0000000000c1",
      createdBy: "67676767-0000-4000-8000-0000000000a1",
      actorId: "67676767-0000-4000-8000-0000000000a1",
    });
    expect(sod.code).toBe("ISLAMIC_FINANCE_SOD_REFUSED");
    expect(sod.message).toContain("separation of duties");
    expect(sod.message).toContain("the creator never posts what they authored");
    const notFound = new IslamicFinanceNotFoundError("contract", "x");
    expect(notFound.code).toBe("ISLAMIC_FINANCE_NOT_FOUND");
    expect(notFound.message).toContain("contract not found");
    const state = new IslamicFinanceStateError({
      contractId: "c1",
      from: "active",
      to: "cancelled",
    });
    expect(state.code).toBe("ISLAMIC_FINANCE_STATE_INVALID");
    expect(state.message).toContain("reversals-only undo law");
  });
});
