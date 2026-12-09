import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { BoardResolutionRowView } from "../../lib/api-types";
import { ResolutionsBoard } from "../resolutions-board";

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

const ADOPTED: BoardResolutionRowView = {
  id: "9b0c1d2e-0000-4000-8000-000000000001",
  resolutionNo: "BR-2026-000001",
  meetingDate: "2026-11-15",
  title: "FY2027 dividend policy",
  titleAr: "سياسة توزيعات 2027",
  resolutionText: "The board resolves to distribute 30% of net profit.",
  resolutionTextAr: "يقر المجلس بتوزيع 30% من صافي الربح.",
  effectiveDate: "2027-01-01",
  status: "ADOPTED",
  attachments: [],
  authorizedTransactions: [],
  amendments: [
    {
      at: "2026-11-20T10:00:00.000Z",
      by: "0c1d2e3f-0000-4000-8000-0000000000aa",
      text: "The percentage is raised to 35%.",
    },
  ],
  notes: null,
  createdAt: "2026-11-15T08:00:00.000Z",
  updatedAt: "2026-11-20T10:00:00.000Z",
  version: 2,
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function renderBoard(locale: "ar" | "en"): void {
  render(
    <ToastProvider>
      <ResolutionsBoard
        locale={locale}
        initialResolutions={[ADOPTED]}
        resolutionsError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the board-resolutions board", () => {
  it("(a) the register renders VERBATIM (the dates + the amendment count)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    expect(screen.getByText("BR-2026-000001")).toBeTruthy();
    expect(screen.getByText("FY2027 dividend policy")).toBeTruthy();
    expect(screen.getByText("2026-11-15")).toBeTruthy();
    expect(screen.getByText("2027-01-01")).toBeTruthy();
    expect(screen.getByText("1")).toBeTruthy();
    expect(screen.getByText("Adopted")).toBeTruthy();
  });

  it("(b) THE TEXT VIEWER renders the bilingual text AS RECORDED", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "View text" }));
    fireEvent.click(actItem);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("The board resolves to distribute 30% of net profit.")).toBeTruthy();
    expect(within(dialog).getByText("يقر المجلس بتوزيع 30% من صافي الربح.")).toBeTruthy();
    expect(within(dialog).getByText("سياسة توزيعات 2027")).toBeTruthy();
  });

  it("(c) THE APPEND-ONLY AMENDMENT ARM — the history viewer renders the COMPLETE ledger", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() =>
      screen.getByRole("menuitem", { name: "Amendment history" }),
    );
    fireEvent.click(actItem);
    const dialog = await screen.findByRole("dialog");
    // The recorded entry renders VERBATIM: the sequence badge, the author's
    // id prefix, the amendment text.
    expect(within(dialog).getByText("#1")).toBeTruthy();
    expect(within(dialog).getByText("0c1d2e3f")).toBeTruthy();
    expect(within(dialog).getByText("The percentage is raised to 35%.")).toBeTruthy();
  });

  it("(d) the amend dialog posts the additive act", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Amend" }));
    fireEvent.click(actItem);
    expect(
      await screen.findByText(/ADDS its entry to the history — never a rewrite/),
    ).toBeTruthy();
    fireEvent.change(await screen.findByLabelText("Amendment text"), {
      target: { value: "The percentage is raised to 35%." },
    });
    bffFetchMock.mockResolvedValueOnce(resultOk(ADOPTED) as never);
    fireEvent.click(screen.getByRole("button", { name: "Add amendment" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "governance/resolutions/9b0c1d2e-0000-4000-8000-000000000001/amend",
        { method: "POST", body: { text: "The percentage is raised to 35%." } },
      );
    });
  });

  it("(e) the typed refusal renders on the create (the ordered-dates floor)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New resolution" }));
    fireEvent.change(await screen.findByLabelText("Meeting date"), {
      target: { value: "2027-01-15" },
    });
    fireEvent.change(screen.getByLabelText("Effective date"), {
      target: { value: "2027-01-01" },
    });
    fireEvent.change(screen.getByLabelText("Title (EN)"), { target: { value: "Policy" } });
    fireEvent.change(screen.getByLabelText("Resolution text (EN)"), {
      target: { value: "Some text" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(
      await screen.findByText("The effective date cannot be before the meeting date."),
    ).toBeTruthy();
  });

  it("(f) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar");
    expect(screen.getByText("معتمد")).toBeTruthy();
    expect(screen.getByText(/سجل ثنائي اللغة/)).toBeTruthy();
  });
});
