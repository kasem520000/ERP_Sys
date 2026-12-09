import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { RiskEntryRowView } from "../../lib/api-types";
import { RiskBoard } from "../risk-board";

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

const OPEN_RISK: RiskEntryRowView = {
  id: "9c0d1e2f-0000-4000-8000-000000000001",
  riskNo: "RK-2026-000001",
  category: "financial_reporting",
  title: "Manual journal postings unreviewed",
  titleAr: null,
  description: null,
  likelihood: 3,
  impact: 4,
  mitigation: null,
  treatment: "MITIGATE",
  ownerId: null,
  reviewCycleDays: 90,
  nextReviewAt: "2027-03-09T08:00:00.000Z",
  status: "OPEN",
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
      <RiskBoard
        locale={locale}
        initialEntries={[OPEN_RISK]}
        entriesError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the risk register board", () => {
  it("(a) the register renders VERBATIM (the axes render as recorded — never a client-side score)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    expect(screen.getByText("RK-2026-000001")).toBeTruthy();
    expect(screen.getByText("financial_reporting")).toBeTruthy();
    expect(screen.getByText("Manual journal postings unreviewed")).toBeTruthy();
    expect(screen.getByText("MITIGATE")).toBeTruthy();
    // The axes: the table cells render 3 and 4 as standalone values.
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.getByText("Open")).toBeTruthy();
  });

  it("(b) the create dialog posts the risk with the 1..5 axes + the cycle", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New risk" }));
    const categoryInput = await screen.findByLabelText("Category");
    fireEvent.change(categoryInput, { target: { value: "financial_reporting" } });
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "FX exposure unmonitored" },
    });
    bffFetchMock.mockResolvedValueOnce(resultOk(OPEN_RISK) as never);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("governance/risk", {
        method: "POST",
        body: {
          category: "financial_reporting",
          title: "FX exposure unmonitored",
          likelihood: 3,
          impact: 3,
          treatment: "MITIGATE",
          reviewCycleDays: 90,
        },
      });
    });
  });

  it("(c) the typed refusal renders on the create (the category floor)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New risk" }));
    await screen.findByLabelText("Category");
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Invalid input — please check the fields.")).toBeTruthy();
  });

  it("(d) the review act posts the cycle stamp", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Mark reviewed" }));
    fireEvent.click(actItem);
    expect(await screen.findByText(/schedules the next cycle/)).toBeTruthy();
    bffFetchMock.mockResolvedValueOnce(
      resultOk({ ...OPEN_RISK, nextReviewAt: "2027-06-09T08:00:00.000Z" }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "governance/risk/9c0d1e2f-0000-4000-8000-000000000001/review",
        { method: "POST", body: {} },
      );
    });
  });

  it("(e) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar");
    expect(screen.getByText("مفتوح")).toBeTruthy();
    expect(screen.getByText(/دون إعادة حساب في المتصفح/)).toBeTruthy();
  });
});
