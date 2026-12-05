/**
 * PHASE-054 (W-79 — T-14) THE EQUITY & EPS BOARD's component tests:
 *
 * - THE MOVEMENTS TABLE renders the register VERBATIM (the signed
 *   quantities + the kinds' badges + the source refs).
 * - THE EPS COMPUTATION renders the engine's own figures VERBATIM
 *   (the weighted-average shares + the net income + the basic EPS).
 * - THE CLEAN OMISSION (the empty register is omitted honestly —
 *   never a zero-share guess).
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { EquityShareMovementRow, EpsResultRow } from "../../lib/api-types";
import { TaxEquityBoard } from "../tax-equity-board";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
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
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.spyOn(window, "confirm").mockRestore();
});

const ISSUE_MOVEMENT: EquityShareMovementRow = {
  id: "mov-1",
  movementNo: "SM-2026-001",
  movementDate: "2026-01-15",
  movementKind: "ISSUE",
  quantity: "1000000.0000",
  consideration: "5000000.0000",
  currencyCode: "SAR",
  sourceRef: "BOARD-MINUTE-2026-01",
  description: "Founding share issue",
  descriptionAr: "إصدار التأسيس",
  createdBy: null,
  createdAt: "2026-01-15T00:00:00.000Z",
  updatedAt: "2026-01-15T00:00:00.000Z",
  version: 1,
};

const BUYBACK_MOVEMENT: EquityShareMovementRow = {
  id: "mov-2",
  movementNo: "SM-2026-002",
  movementDate: "2026-06-30",
  movementKind: "BUYBACK",
  quantity: "-100000.0000",
  consideration: "800000.0000",
  currencyCode: "SAR",
  sourceRef: "BOARD-MINUTE-2026-06",
  description: null,
  descriptionAr: null,
  createdBy: null,
  createdAt: "2026-06-30T00:00:00.000Z",
  updatedAt: "2026-06-30T00:00:00.000Z",
  version: 1,
};

const EPS_RESULT: EpsResultRow = {
  computed: true,
  dateFrom: "2026-01-01",
  dateTo: "2026-12-31",
  days: 365,
  openingShares: "1000000.0000",
  weightedAverageShares: "950000.0000",
  netIncome: "4750000.0000",
  basicEps: "5.0000",
  diluted: null,
  dilutedOmissionReason: "PHASE-067_INSTRUMENTS_INTERFACE",
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-054 W-79 — the equity & EPS board", () => {
  it("(a) the movements table renders the register VERBATIM (the signed quantities ride the kind)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxEquityBoard
          locale="en"
          initialMovements={[ISSUE_MOVEMENT, BUYBACK_MOVEMENT]}
          movementsError={null}
          canAct
        />
      </ToastProvider>,
    );
    expect(screen.getByText("SM-2026-001")).toBeTruthy();
    expect(screen.getByText("SM-2026-002")).toBeTruthy();
    expect(screen.getByText("1000000.0000")).toBeTruthy();
    expect(screen.getByText("-100000.0000")).toBeTruthy();
    expect(screen.getByText("Issue")).toBeTruthy();
    expect(screen.getByText("Buyback")).toBeTruthy();
    expect(screen.getByText("BOARD-MINUTE-2026-01")).toBeTruthy();
  });

  it("(b) the EPS computation renders the engine's own figures VERBATIM", async () => {
    bffFetchMock.mockResolvedValue(resultOk(EPS_RESULT) as never);
    render(
      <ToastProvider>
        <TaxEquityBoard
          locale="en"
          initialMovements={[ISSUE_MOVEMENT]}
          movementsError={null}
          canAct={false}
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Compute EPS" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "tax/equity/eps?fromDate=2026-01-01&toDate=2026-12-31",
      );
    });
    await waitFor(() => {
      expect(screen.getAllByText("950000.0000").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("4750000.0000").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("5.0000").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("365").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("(c) the clean omission renders the empty register's honest sentence (never a zero-share guess)", async () => {
    bffFetchMock.mockResolvedValue(
      resultOk({
        computed: false,
        reason: "SHARE_REGISTER_EMPTY",
        dateFrom: "2026-01-01",
        dateTo: "2026-12-31",
        days: 365,
        openingShares: "0.0000",
        weightedAverageShares: "0.0000",
        netIncome: "0.0000",
        basicEps: "0.0000",
        diluted: null,
        dilutedOmissionReason: "PHASE-067_INSTRUMENTS_INTERFACE",
      }) as never,
    );
    render(
      <ToastProvider>
        <TaxEquityBoard
          locale="en"
          initialMovements={[]}
          movementsError={null}
          canAct={false}
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Compute EPS" }));
    await waitFor(() => {
      expect(
        screen.getByText(
          "Omitted — the share register is empty; shares are never guessed at zero",
        ),
      ).toBeTruthy();
    });
  });

  it("(d) AR renders Arabic-first (the bilingual view read)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxEquityBoard
          locale="ar"
          initialMovements={[ISSUE_MOVEMENT]}
          movementsError={null}
          canAct={false}
        />
      </ToastProvider>,
    );
    expect(screen.getByText("رأس المال وربح السهم")).toBeTruthy();
    expect(screen.getByText("إصدار التأسيس")).toBeTruthy();
    expect(screen.getByText("إصدار")).toBeTruthy();
    expect(screen.getByText("ربحية السهم (IAS 33)")).toBeTruthy();
  });
});
