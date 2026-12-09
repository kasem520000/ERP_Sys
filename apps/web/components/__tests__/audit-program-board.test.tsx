import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { AuditRecordRowView } from "../../lib/api-types";
import { AuditProgramBoard } from "../audit-program-board";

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

const PROGRAM: AuditRecordRowView = {
  id: "7a8b9c0d-0000-4000-8000-000000000001",
  recordNo: "IA-2026-000001",
  kind: "PROGRAM",
  parentId: null,
  title: "FY2026 internal audit",
  titleAr: null,
  description: null,
  periodStart: "2026-01-01",
  periodEnd: "2026-12-31",
  programStatus: "PLANNED",
  severity: null,
  findingStatus: null,
  capaRef: null,
  targetDate: null,
  closedAt: null,
  ownerId: null,
  createdAt: "2026-12-09T08:00:00.000Z",
  updatedAt: "2026-12-09T08:00:00.000Z",
  version: 1,
};

const FINDING: AuditRecordRowView = {
  ...PROGRAM,
  id: "7a8b9c0d-0000-4000-8000-000000000002",
  recordNo: "IA-2026-000002",
  kind: "FINDING",
  parentId: "7a8b9c0d-0000-4000-8000-000000000001",
  title: "Segregation gap in AP approvals",
  periodStart: null,
  periodEnd: null,
  programStatus: null,
  severity: "HIGH",
  findingStatus: "OPEN",
  capaRef: "CAPA-2026-007",
  targetDate: "2026-12-31",
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function renderBoard(locale: "ar" | "en"): void {
  render(
    <ToastProvider>
      <AuditProgramBoard
        locale={locale}
        initialRecords={[PROGRAM, FINDING]}
        recordsError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the internal-audit board", () => {
  it("(a) the one register renders VERBATIM (the DATA-SLOT law — the record numbers, the CAPA refs, the kind-aware ladders)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    expect(screen.getByText("IA-2026-000001")).toBeTruthy();
    expect(screen.getByText("IA-2026-000002")).toBeTruthy();
    expect(screen.getAllByText("PROGRAM").length).toBeGreaterThan(0);
    expect(screen.getAllByText("FINDING").length).toBeGreaterThan(0);
    expect(screen.getByText("CAPA-2026-007")).toBeTruthy();
    expect(screen.getByText("HIGH")).toBeTruthy();
    // The kind-aware ladders: PLANNED (program) + OPEN (finding).
    expect(screen.getByText("Planned")).toBeTruthy();
    expect(screen.getByText("Open")).toBeTruthy();
  });

  it("(b) the create dialog posts the program with the ordered period pair", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New record" }));
    const titleInput = await screen.findByLabelText("Title");
    fireEvent.change(titleInput, { target: { value: "FY2027 internal audit" } });
    fireEvent.change(screen.getByLabelText("Period start"), { target: { value: "2027-01-01" } });
    fireEvent.change(screen.getByLabelText("Period end"), { target: { value: "2027-12-31" } });
    bffFetchMock.mockResolvedValueOnce(resultOk(PROGRAM) as never);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("governance/audit", {
        method: "POST",
        body: {
          kind: "PROGRAM",
          title: "FY2027 internal audit",
          periodStart: "2027-01-01",
          periodEnd: "2027-12-31",
        },
      });
    });
  });

  it("(c) the typed refusal renders (the ordered-pair floor — periodStart without periodEnd)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New record" }));
    const titleInput = await screen.findByLabelText("Title");
    fireEvent.change(titleInput, { target: { value: "Broken program" } });
    fireEvent.change(screen.getByLabelText("Period start"), { target: { value: "2027-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(
      await screen.findByText(
        "The program period is an ordered pair — the end date is required with the start.",
      ),
    ).toBeTruthy();
  });

  it("(d) the status ladder act posts the kind-aware transition", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[1]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() =>
      screen.getByRole("menuitem", { name: "Change status" }),
    );
    fireEvent.click(actItem);
    // The dialog opens with the finding's CURRENT ladder state (OPEN) —
    // the deliberate act posts the kind-aware transition.
    expect(await screen.findByText(/kind-aware ladder/)).toBeTruthy();
    bffFetchMock.mockResolvedValueOnce(
      resultOk({ ...FINDING, findingStatus: "IN_PROGRESS" }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "governance/audit/7a8b9c0d-0000-4000-8000-000000000002/status",
        { method: "POST", body: { status: "OPEN" } },
      );
    });
  });

  it("(e) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar");
    expect(screen.getByText("مخطط")).toBeTruthy();
    expect(screen.getByText("مفتوحة")).toBeTruthy();
    expect(screen.getByText(/السجل الموحد/)).toBeTruthy();
  });
});
