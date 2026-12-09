import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { ContractObligationRowView } from "../../lib/api-types";
import { ContractObligationsBoard } from "../contract-obligations-board";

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

const RECURRING: ContractObligationRowView = {
  id: "0d1e2f3a-0000-4000-8000-000000000001",
  obligationNo: "CO-2026-000001",
  contractFamily: "SERVICE",
  contractRef: "1e2f3a4b-0000-4000-8000-000000000011",
  counterpartyRef: "2f3a4b5c-0000-4000-8000-000000000022",
  duty: "Quarterly SLA report delivery",
  dutyAr: null,
  dueRule: { kind: "RECURRING", everyDays: 90, next: "2027-01-15" },
  penaltyExposure: "150000.00",
  penaltyCurrency: "SAR",
  evidenceRef: "contract-2026-118",
  status: "ACTIVE",
  nextDueAt: "2027-01-15T00:00:00.000Z",
  lastAlertAt: null,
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
      <ContractObligationsBoard
        locale={locale}
        initialObligations={[RECURRING]}
        obligationsError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the contract-obligations board", () => {
  it("(a) the register renders VERBATIM (the closed due/recurrence shape + the penalty pair as the wire's numeric strings)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    expect(screen.getByText("CO-2026-000001")).toBeTruthy();
    expect(screen.getByText("SERVICE")).toBeTruthy();
    expect(screen.getByText("Quarterly SLA report delivery")).toBeTruthy();
    // The closed due/recurrence shape renders as the recorded JSON.
    expect(
      screen.getByText('{"kind":"RECURRING","everyDays":90,"next":"2027-01-15"}'),
    ).toBeTruthy();
    expect(screen.getByText("150000.00 SAR")).toBeTruthy();
    expect(screen.getByText("contract-2026-118")).toBeTruthy();
    expect(screen.getByText("Active")).toBeTruthy();
  });

  it("(b) the create posts the closed due/recurrence shape", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New obligation" }));
    fireEvent.change(await screen.findByLabelText("Contract id"), {
      target: { value: "1e2f3a4b-0000-4000-8000-000000000011" },
    });
    fireEvent.change(screen.getByLabelText("Counterparty id"), {
      target: { value: "2f3a4b5c-0000-4000-8000-000000000022" },
    });
    fireEvent.change(screen.getByLabelText("Duty"), {
      target: { value: "Quarterly SLA report delivery" },
    });
    fireEvent.change(screen.getByLabelText(/Due rule/), {
      target: { value: '{"kind":"ONE_OFF","due":"2027-01-15"}' },
    });
    fireEvent.change(screen.getByLabelText("Penalty exposure"), {
      target: { value: "150000.00" },
    });
    bffFetchMock.mockResolvedValueOnce(resultOk(RECURRING) as never);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("governance/contracts", {
        method: "POST",
        body: {
          contractFamily: "SERVICE",
          contractRef: "1e2f3a4b-0000-4000-8000-000000000011",
          counterpartyRef: "2f3a4b5c-0000-4000-8000-000000000022",
          duty: "Quarterly SLA report delivery",
          dueRule: { kind: "ONE_OFF", due: "2027-01-15" },
          penaltyExposure: "150000.00",
          penaltyCurrency: "SAR",
        },
      });
    });
  });

  it("(c) the typed refusal renders on the create (the malformed due rule)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New obligation" }));
    fireEvent.change(await screen.findByLabelText("Contract id"), {
      target: { value: "1e2f3a4b-0000-4000-8000-000000000011" },
    });
    fireEvent.change(screen.getByLabelText("Counterparty id"), {
      target: { value: "2f3a4b5c-0000-4000-8000-000000000022" },
    });
    fireEvent.change(screen.getByLabelText("Duty"), { target: { value: "Duty" } });
    fireEvent.change(screen.getByLabelText(/Due rule/), {
      target: { value: "{not json" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(
      await screen.findByText("The due rule must be a valid JSON object."),
    ).toBeTruthy();
  });

  it("(d) the status ladder act posts the transition", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() =>
      screen.getByRole("menuitem", { name: "Change status" }),
    );
    fireEvent.click(actItem);
    expect(await screen.findByText(/ACTIVE → FULFILLED/)).toBeTruthy();
    bffFetchMock.mockResolvedValueOnce(
      resultOk({ ...RECURRING, status: "FULFILLED" }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "governance/contracts/0d1e2f3a-0000-4000-8000-000000000001/status",
        { method: "POST", body: { status: "ACTIVE" } },
      );
    });
  });

  it("(e) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar");
    expect(screen.getByText("نشط")).toBeTruthy();
    expect(screen.getByText(/سجل الالتزامات/)).toBeTruthy();
  });
});
