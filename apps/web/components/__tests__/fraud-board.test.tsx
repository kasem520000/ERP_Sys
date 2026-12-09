import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { FraudCaseRowView, FraudRuleRowView } from "../../lib/api-types";
import { FraudBoard } from "../fraud-board";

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

const RULE: FraudRuleRowView = {
  id: "1e2f3a4b-0000-4000-8000-000000000001",
  ruleNo: "FR-2026-000001",
  name: "Round-figure GL entries",
  nameAr: null,
  kind: "THRESHOLD",
  target: "GL",
  params: { threshold: 100000, windowHours: 24 },
  scheduleCron: "0 */4 * * *",
  severity: "HIGH",
  active: true,
  lastFiredAt: null,
  lastEvaluatedAt: null,
  createdAt: "2026-12-09T08:00:00.000Z",
  updatedAt: "2026-12-09T08:00:00.000Z",
  version: 1,
};

const CASE: FraudCaseRowView = {
  id: "2f3a4b5c-0000-4000-8000-000000000002",
  caseNo: "FC-2026-000001",
  ruleId: "1e2f3a4b-0000-4000-8000-000000000001",
  subjectType: "USER",
  subjectRef: "3a4b5c6d-0000-4000-8000-0000000000cc",
  summary: "Nine round-figure entries under one user",
  detail: {},
  status: "OPEN",
  disposition: null,
  assignedTo: null,
  openedAt: "2026-12-08T04:15:00.000Z",
  closedAt: null,
  createdAt: "2026-12-08T04:15:00.000Z",
  updatedAt: "2026-12-08T04:15:00.000Z",
  version: 1,
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function renderBoard(locale: "ar" | "en"): void {
  render(
    <ToastProvider>
      <FraudBoard
        locale={locale}
        initialRules={[RULE]}
        initialCases={[CASE]}
        boardError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the fraud console", () => {
  it("(a) the rules register renders VERBATIM (the deterministic params — the 064 fence)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    expect(screen.getByText("FR-2026-000001")).toBeTruthy();
    expect(screen.getByText("Round-figure GL entries")).toBeTruthy();
    expect(screen.getByText("THRESHOLD")).toBeTruthy();
    expect(screen.getByText("GL")).toBeTruthy();
    expect(screen.getByText("HIGH")).toBeTruthy();
    // The heuristic params render as the recorded JSON.
    expect(screen.getByText(/"threshold":100000/)).toBeTruthy();
    expect(screen.getByText(/"windowHours":24/)).toBeTruthy();
    expect(screen.getByText("Active")).toBeTruthy();
  });

  it("(b) the cases tab renders the investigation queue VERBATIM", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    // The radix tab activation (the eosb-board pattern: mouseDown).
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Cases" }));
    expect(await screen.findByText("FC-2026-000001")).toBeTruthy();
    expect(screen.getByText("Nine round-figure entries under one user")).toBeTruthy();
    expect(screen.getByText("OPEN")).toBeTruthy();
    expect(screen.getByText("USER")).toBeTruthy();
    expect(screen.getByText("3a4b5c6d")).toBeTruthy();
  });

  it("(c) the rule create posts the deterministic heuristic", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New rule" }));
    const nameInput = await screen.findByLabelText("Name");
    fireEvent.change(nameInput, { target: { value: "Off-hours postings" } });
    bffFetchMock.mockResolvedValueOnce(resultOk(RULE) as never);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("governance/fraud/rules", {
        method: "POST",
        body: {
          name: "Off-hours postings",
          kind: "THRESHOLD",
          target: "GL",
          params: {},
          scheduleCron: "0 */4 * * *",
          severity: "MEDIUM",
        },
      });
    });
  });

  it("(d) the typed refusal renders on the create (the params-JSON floor)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New rule" }));
    const nameInput = await screen.findByLabelText("Name");
    fireEvent.change(nameInput, { target: { value: "Off-hours postings" } });
    const paramsArea = screen.getByLabelText(/Heuristic params/);
    fireEvent.change(paramsArea, { target: { value: "{not json" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(
      await screen.findByText("The params must be a valid JSON object."),
    ).toBeTruthy();
  });

  it("(e) THE EVALUATION ARM — the manual evaluate rides the SAME server-side evaluation", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Evaluate now" }));
    fireEvent.click(actItem);
    expect(
      await screen.findByText(/SAME server-side evaluation/),
    ).toBeTruthy();
    bffFetchMock.mockResolvedValueOnce(resultOk({ cases: 0 }) as never);
    bffFetchMock.mockResolvedValueOnce(resultOk([RULE]) as never);
    bffFetchMock.mockResolvedValueOnce(resultOk([CASE]) as never);
    fireEvent.click(screen.getByRole("button", { name: "Evaluate" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "governance/fraud/rules/1e2f3a4b-0000-4000-8000-000000000001/evaluate",
        { method: "POST", body: {} },
      );
    });
  });

  it("(f) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar");
    expect(screen.getByText("نشطة")).toBeTruthy();
    expect(screen.getByText(/القواعد الحتمية/)).toBeTruthy();
  });
});
