import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-063 (W-236 — T-06, DF-02): THE SEASONAL BUDGET MATERIALIZATION'S
 * LAWS — the pack card's budget tab:
 *
 * - THE TEMPLATE READOUT: the pack's own budget-template lines render
 *   (the locked plan — the materialization's own input).
 * - THE NO-LINES FLOOR: a pack without template lines refuses the act
 *   honestly (the api's own typed floor — never a silently empty
 *   budget); the form never renders.
 * - THE MATERIALIZATION: the fiscal-year act POSTs through the
 *   EXISTING budgeting planes; the result renders verbatim (the budget
 *   code + the line count + the year total) + the door into the
 *   EXISTING budget workspace.
 * - THE TYPED REFUSAL: a refused materialization (the out-of-year
 *   SeasonBudgetWindowError class) surfaces the honest error.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { SeasonPackBudget } from "../../components/season-pack-budget";
import { bffFetch } from "../../lib/client-api";
import type { AccountRow, FiscalYearRow, SeasonPackView } from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200, meta: undefined }) as Awaited<ReturnType<typeof bffFetch>>;
const FAIL = (status: number) =>
  ({ ok: false, status, error: { code: "X", message: "x" } }) as Awaited<
    ReturnType<typeof bffFetch>
  >;

const ACCOUNT: AccountRow = {
  id: "018f8000-0000-7000-8000-0000000000a1",
  code: "5100",
  name: "Seasonal expenses",
  nameAr: "مصروفات موسمية",
  type: "EXPENSE",
  parentId: null,
  isPostable: true,
  currencyCode: null,
  status: "ACTIVE",
};

const YEAR: FiscalYearRow = {
  id: "018f8000-0000-7000-8000-0000000000y1",
  name: "FY2026",
  startDate: "2026-01-01",
  endDate: "2026-12-31",
  status: "OPEN",
};

function pack(overrides: Partial<SeasonPackView> = {}): SeasonPackView {
  return {
    id: "018f8000-0000-7000-8000-0000000000p1",
    name: "Ramadan 1447",
    nameAr: "رمضان ١٤٤٧",
    kind: "ramadan",
    windowStart: "2026-02-18",
    windowEnd: "2026-03-19",
    budgetTemplate: {
      lines: [{ accountId: ACCOUNT.id, amount: "40000" }],
    },
    shiftPattern: [null, null, null, null, null, null, null],
    status: "active",
    note: null,
    noteAr: null,
    version: 1,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    profileCount: 1,
    ...overrides,
  };
}

function budget(overrides: { pack?: SeasonPackView; canManage?: boolean } = {}) {
  return render(
    <SeasonPackBudget
      locale="ar"
      pack={overrides.pack ?? pack()}
      accounts={[ACCOUNT]}
      fiscalYears={[YEAR]}
      canManage={overrides.canManage ?? true}
    />,
  );
}

/** The house Radix-select interaction (the statutory-profiles jsdom
 * law: the selects open on focus + Enter — never pointer capture). */
function openSelect(trigger: HTMLElement): void {
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
}

beforeAll(() => {
  // jsdom lacks pointer capture + scrollIntoView — Radix Select
  // needs both (the dsr-board / analytics-compare house pattern).
  if (!Element.prototype.hasPointerCapture) {
    Object.defineProperty(Element.prototype, "hasPointerCapture", {
      value: () => false,
      writable: true,
      configurable: true,
    });
  }
  if (!Element.prototype.setPointerCapture) {
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: () => {}, writable: true, configurable: true });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", { value: () => {}, writable: true, configurable: true });
  }
  if (!Element.prototype.scrollIntoView) {
    Object.defineProperty(Element.prototype, "scrollIntoView", { value: () => {}, writable: true, configurable: true });
  }
});

beforeEach(() => {
  bffFetchMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PHASE-063 W-236 — the seasonal budget materialization (the existing budgeting planes)", () => {
  it("THE TEMPLATE READOUT — the pack's own lines render (the locked plan)", () => {
    budget();
    const template = screen.getByTestId("season-budget-template");
    expect(template.textContent).toContain("5100");
    expect(template.textContent).toContain("مصروفات موسمية");
    expect(template.textContent).toContain("40000");
  });

  it("THE NO-LINES FLOOR — a pack without template lines renders the honest note + NO form", () => {
    budget({ pack: pack({ budgetTemplate: { lines: [] } }) });
    expect(screen.getByText(/القالب بلا أسطر/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "تجسيد الموازنة" })).toBeNull();
  });

  it("THE MATERIALIZATION — the fiscal-year act POSTs + the result renders verbatim + the workspace door", async () => {
    bffFetchMock.mockResolvedValueOnce(
      OK({ budgetId: "b-1", code: "BUD-2026-007", lineCount: 4, yearTotal: "40000.0000" }),
    );
    const user = userEvent.setup();
    budget();
    openSelect(screen.getByRole("combobox", { name: "السنة المالية" }));
    const option = (await screen.findAllByRole("option", { name: /FY2026/ }))[0]!;
    fireEvent.click(option);
    await user.click(screen.getByRole("button", { name: "تجسيد الموازنة" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledTimes(1);
    });
    const [path, init] = bffFetchMock.mock.calls[0]!;
    expect(path).toBe(`localization/season-packs/${pack().id}/budget`);
    const body = (init as { body: Record<string, unknown> }).body;
    expect(body).toEqual({ fiscalYearId: YEAR.id, name: null, note: null });
    const result = await screen.findByTestId("season-budget-result");
    expect(result.textContent).toContain("BUD-2026-007");
    expect(result.textContent).toContain("4");
    expect(result.textContent).toContain("40000.0000");
    // The door into the EXISTING budget workspace (never a parallel
    // budget surface here).
    expect(screen.getByRole("link", { name: "فتح الموازنة" }).getAttribute("href")).toBe(
      "/ar/budgeting/b-1",
    );
  });

  it("THE TYPED REFUSAL — a refused materialization (the out-of-year window) surfaces the honest error", async () => {
    bffFetchMock.mockResolvedValueOnce(FAIL(422));
    const user = userEvent.setup();
    budget();
    openSelect(screen.getByRole("combobox", { name: "السنة المالية" }));
    const option = (await screen.findAllByRole("option", { name: /FY2026/ }))[0]!;
    fireEvent.click(option);
    await user.click(screen.getByRole("button", { name: "تجسيد الموازنة" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("فشلت العملية (422)");
    });
    expect(screen.queryByTestId("season-budget-result")).toBeNull();
  });
});
