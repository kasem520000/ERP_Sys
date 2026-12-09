import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { RetentionPolicyRowView } from "../../lib/api-types";
import { RetentionBoard } from "../retention-board";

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

const ANON_POLICY: RetentionPolicyRowView = {
  id: "f3d5a1a1-0000-4000-8000-000000000001",
  policyNo: "RP-2026-000001",
  entityClass: "partner_contact",
  periodMonths: 36,
  action: "ANONYMIZE",
  legalHold: false,
  active: true,
  lastRunAt: null,
  lastRunCounts: null,
  lastDryRunAt: null,
  lastDryRunCounts: null,
  notes: null,
  createdAt: "2026-12-09T08:00:00.000Z",
  updatedAt: "2026-12-09T08:00:00.000Z",
  version: 1,
};

const HELD_POLICY: RetentionPolicyRowView = {
  ...ANON_POLICY,
  id: "f3d5a1a1-0000-4000-8000-000000000002",
  policyNo: "RP-2026-000002",
  entityClass: "employee",
  periodMonths: 84,
  legalHold: true,
  active: false,
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function renderBoard(locale: "ar" | "en"): void {
  render(
    <ToastProvider>
      <RetentionBoard
        locale={locale}
        initialPolicies={[ANON_POLICY, HELD_POLICY]}
        policiesError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the retention board", () => {
  it("(a) the register renders VERBATIM (the periods + the entity classes as recorded)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    expect(screen.getByText("RP-2026-000001")).toBeTruthy();
    expect(screen.getByText("RP-2026-000002")).toBeTruthy();
    expect(screen.getAllByText("partner_contact").length).toBeGreaterThan(0);
    expect(screen.getAllByText("employee").length).toBeGreaterThan(0);
    expect(screen.getByText("36 months")).toBeTruthy();
    expect(screen.getByText("84 months")).toBeTruthy();
    expect(screen.getAllByText("ANONYMIZE").length).toBeGreaterThan(0);
    // The states + the legal-hold badge.
    expect(screen.getByText("Active")).toBeTruthy();
    expect(screen.getByText("Suspended")).toBeTruthy();
    expect(screen.getByText("Legal hold")).toBeTruthy();
  });

  it("(b) the dry-run preview renders the sweep's own honest counts VERBATIM", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Dry run" }));
    bffFetchMock.mockResolvedValueOnce(
      resultOk({
        policy: ANON_POLICY,
        counts: { eligible: 12, heldSkipped: 3, anonymized: 0 },
      }) as never,
    );
    fireEvent.click(actItem);
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/zero client-side recomputation/),
    ).toBeTruthy();
    expect(within(dialog).getByText(/"eligible": 12/)).toBeTruthy();
    expect(within(dialog).getByText(/"heldSkipped": 3/)).toBeTruthy();
  });

  it("(c) THE INV-042 ARM — the create dialog's action hint carries the ledger-preserving law", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New policy" }));
    await screen.findByLabelText("Period (months)");
    expect(
      screen.getByText("INV-042: journal-bearing records are anonymized, never hard-deleted."),
    ).toBeTruthy();
    // The ANONYMIZE label names the law in its own text (the select's
    // own display when chosen; the label asserted through the closed
    // control's registered options is radix-internal — the hint + the
    // label constant are the contract surface here).
  });

  it("(d) the run confirm posts the run act", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Run now" }));
    fireEvent.click(actItem);
    expect(await screen.findByText(/legal hold blocks it/)).toBeTruthy();
    bffFetchMock.mockResolvedValueOnce(
      resultOk({ policy: { ...ANON_POLICY, lastRunAt: "2026-12-09T10:00:00.000Z" }, counts: { anonymized: 12 } }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "governance/retention/f3d5a1a1-0000-4000-8000-000000000001/run",
        { method: "POST", body: {} },
      );
    });
  });

  it("(e) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar");
    expect(screen.getByText("نشطة")).toBeTruthy();
    expect(screen.getByText("موقوفة")).toBeTruthy();
    expect(screen.getByText("36 شهراً")).toBeTruthy();
    expect(screen.getByText("84 شهراً")).toBeTruthy();
    expect(screen.getByText(/الإيقاف القانوني له الأولوية/)).toBeTruthy();
  });
});
