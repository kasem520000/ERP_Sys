import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { SodRuleRowView } from "../../lib/api-types";
import { SodBoard } from "../sod-board";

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

const RULE_WITH_EXCEPTION: SodRuleRowView = {
  id: "4b5c6d7e-0000-4000-8000-000000000001",
  ruleNo: "SD-2026-000001",
  name: "AP approve + pay",
  nameAr: null,
  roleA: "ap_approver",
  roleB: "treasury_payer",
  severity: "BLOCKING",
  description: "The same member must not approve and pay the same invoice.",
  compensatingControl: null,
  exceptions: [
    {
      approverId: "5c6d7e8f-0000-4000-8000-0000000000dd",
      reason: "Year-end coverage — CFO-approved",
      expiresAt: "2026-12-31",
    },
  ],
  active: true,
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
      <SodBoard
        locale={locale}
        initialRules={[RULE_WITH_EXCEPTION]}
        rulesError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the SoD board", () => {
  it("(a) the matrix renders VERBATIM (the role pair + the exception count as recorded)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    expect(screen.getByText("SD-2026-000001")).toBeTruthy();
    expect(screen.getByText("ap_approver × treasury_payer")).toBeTruthy();
    expect(screen.getByText("BLOCKING")).toBeTruthy();
    expect(screen.getByText("1")).toBeTruthy();
    expect(screen.getByText("Active")).toBeTruthy();
  });

  it("(b) THE EXCEPTION VIEWER renders the recorded entries VERBATIM (the approver, the reason, the expiry)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "View exceptions" }));
    fireEvent.click(actItem);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("5c6d7e8f")).toBeTruthy();
    expect(within(dialog).getByText("Year-end coverage — CFO-approved")).toBeTruthy();
    expect(within(dialog).getByText(/2026-12-31/)).toBeTruthy();
  });

  it("(c) the exception grant posts the approver/reason/expiry record (the time-boxed law)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Grant exception" }));
    fireEvent.click(actItem);
    expect(await screen.findByText(/time-boxed grant, never a rule edit/)).toBeTruthy();
    fireEvent.change(await screen.findByLabelText("Approver id"), {
      target: { value: "5c6d7e8f-0000-4000-8000-0000000000dd" },
    });
    fireEvent.change(await screen.findByLabelText("Reason"), {
      target: { value: "Audit coverage" },
    });
    fireEvent.change(await screen.findByLabelText("Expiry date"), {
      target: { value: "2026-12-31" },
    });
    bffFetchMock.mockResolvedValueOnce(resultOk(RULE_WITH_EXCEPTION) as never);
    fireEvent.click(screen.getByRole("button", { name: "Grant" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "governance/sod/rules/4b5c6d7e-0000-4000-8000-000000000001/exceptions",
        {
          method: "POST",
          body: {
            approverId: "5c6d7e8f-0000-4000-8000-0000000000dd",
            reason: "Audit coverage",
            expiresAt: "2026-12-31",
          },
        },
      );
    });
  });

  it("(d) the typed refusal renders on the exception (the floors)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Grant exception" }));
    fireEvent.click(actItem);
    await screen.findByText(/time-boxed grant/);
    fireEvent.click(screen.getByRole("button", { name: "Grant" }));
    expect(
      await screen.findByText(
        "The approver id must be a UUID, the reason present, and the expiry a valid date.",
      ),
    ).toBeTruthy();
  });

  it("(e) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar");
    expect(screen.getByText("نشطة")).toBeTruthy();
    expect(screen.getByText(/سجلات مؤقتة/)).toBeTruthy();
  });
});
