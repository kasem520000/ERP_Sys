import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { AuthorityRuleRowView } from "../../lib/api-types";
import { AuthorityBoard } from "../authority-board";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const bffFetchMock = vi.mocked(bffFetch);

beforeAll(() => {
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
  // jsdom lacks scrollIntoView too — Radix Select scrolls the selected
  // item into view on open (the analytics-compare pattern).
  if (!Element.prototype.scrollIntoView) {
    Object.defineProperty(Element.prototype, "scrollIntoView", { value: () => {}, writable: true, configurable: true });
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const CEILING_RULE: AuthorityRuleRowView = {
  id: "8a9b0c1d-0000-4000-8000-000000000001",
  ruleNo: "SA-2026-000001",
  roleKey: "sales_manager",
  documentType: "sales_contract",
  amountCeiling: "500000.00",
  currency: "SAR",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  delegation: null,
  sourcePolicyRef: "BR-034/sc",
  active: true,
  notes: null,
  createdAt: "2026-12-09T08:00:00.000Z",
  updatedAt: "2026-12-09T08:00:00.000Z",
  version: 1,
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function renderBoard(locale: "ar" | "en"): void {
  render(
    <ToastProvider>
      <AuthorityBoard
        locale={locale}
        initialRules={[CEILING_RULE]}
        rulesError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the signing-authority board", () => {
  it("(a) the matrix renders VERBATIM (the ceiling as the wire's numeric string — never a float)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    expect(screen.getByText("SA-2026-000001")).toBeTruthy();
    expect(screen.getByText("sales_manager")).toBeTruthy();
    expect(screen.getByText("sales_contract")).toBeTruthy();
    expect(screen.getByText("500000.00 SAR")).toBeTruthy();
    expect(screen.getByText(/2026-01-01 → ∞/)).toBeTruthy();
    expect(screen.getByText("Active")).toBeTruthy();
  });

  it("(b) THE EVALUATION ARM — the verdict renders VERBATIM (the API's own response)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "Evaluate authority" }));
    expect((await screen.findAllByText(/queryable read/)).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("Role key"), {
      target: { value: "sales_manager" },
    });
    fireEvent.change(screen.getByLabelText("Document type"), {
      target: { value: "sales_contract" },
    });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "250000.00" } });
    bffFetchMock.mockResolvedValueOnce(
      resultOk({
        outcome: "PASS",
        ruleNo: "SA-2026-000001",
        ceiling: "500000.00",
        currency: "SAR",
      }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Evaluate" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("governance/authority/evaluate", {
        method: "POST",
        body: { roleKey: "sales_manager", documentType: "sales_contract", amount: "250000.00" },
      });
    });
    // The verdict + the checked rule render VERBATIM.
    expect(await screen.findByText("PASS")).toBeTruthy();
    expect(screen.getAllByText("SA-2026-000001").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/500000\.00 SAR/).length).toBeGreaterThan(0);
  });

  it("(c) the typed refusal renders on the create (the role-key floor)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New rule" }));
    await screen.findByLabelText("Role key");
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Invalid input — please check the fields.")).toBeTruthy();
  });

  it("(d) the delegation set posts the future-dated window", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Set delegation" }));
    fireEvent.click(actItem);
    expect(
      await screen.findByText(/strictly future-dated, auto-expiring/),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Delegatee role"), {
      target: { value: "sales_supervisor" },
    });
    fireEvent.change(screen.getByLabelText("Delegation expiry"), {
      target: { value: "2027-06-30T00:00:00.000Z" },
    });
    bffFetchMock.mockResolvedValueOnce(resultOk(CEILING_RULE) as never);
    fireEvent.click(screen.getByRole("button", { name: "Set" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "governance/authority/rules/8a9b0c1d-0000-4000-8000-000000000001/delegation",
        {
          method: "POST",
          body: {
            delegatorRole: "sales_manager",
            delegateeRole: "sales_supervisor",
            scope: "*",
            expiresAt: "2027-06-30T00:00:00.000Z",
          },
        },
      );
    });
  });

  it("(e) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar");
    expect(screen.getByText("نشطة")).toBeTruthy();
    expect(screen.getByText(/من يوقّع ماذا/)).toBeTruthy();
  });
});
