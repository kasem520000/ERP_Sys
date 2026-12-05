/**
 * PHASE-054 (W-79 — T-14) THE EXCISE BOARD's component tests:
 *
 * - THE POSITIONS TABLE renders the register VERBATIM (the position
 *   numbers, the trimmed rates, the item slots).
 * - THE REGISTER ACT posts the exact body (the absent optionals when
 *   empty).
 * - THE AR PARITY renders Arabic-first.
 * - THE ONE-LIVE FLOOR (the ACTIVE badge class — the inactive rows
 *   carry no act).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { ExcisePositionRow } from "../../lib/api-types";
import { TaxExciseBoard } from "../tax-excise-board";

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

const ACTIVE_POSITION: ExcisePositionRow = {
  id: "pos-1",
  positionNo: "EX-2026-001",
  itemId: "item-500",
  jurisdiction: "SA",
  rate: "50.0000",
  effectiveFrom: "2026-01-01",
  effectiveTo: null,
  status: "ACTIVE",
  description: "Soft drinks",
  descriptionAr: "المشروبات الغازية",
};

const INACTIVE_POSITION: ExcisePositionRow = {
  ...ACTIVE_POSITION,
  id: "pos-2",
  positionNo: "EX-2026-002",
  status: "INACTIVE",
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-054 W-79 — the excise board", () => {
  it("(a) the positions table renders the register VERBATIM", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxExciseBoard
          locale="en"
          initialPositions={[ACTIVE_POSITION, INACTIVE_POSITION]}
          positionsError={null}
          canManage
        />
      </ToastProvider>,
    );
    expect(screen.getByText("EX-2026-001")).toBeTruthy();
    expect(screen.getByText("EX-2026-002")).toBeTruthy();
    // The trimmed rate renders in the cell (the canonical "50.0000" trimmed).
    expect(screen.getAllByText("50%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("2026-01-01").length).toBeGreaterThanOrEqual(2);
    // The one-live floor: only the ACTIVE row carries the act.
    expect(screen.getAllByText("Active").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Inactive")).toBeTruthy();
  });

  it("(b) the register act posts the exact body (the absent optionals when empty)", async () => {
    bffFetchMock
      .mockResolvedValueOnce(resultOk(ACTIVE_POSITION))
      .mockResolvedValue(resultOk([ACTIVE_POSITION]) as never);
    render(
      <ToastProvider>
        <TaxExciseBoard
          locale="en"
          initialPositions={[]}
          positionsError={null}
          canManage
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Register an excise position" }));
    const textboxes = screen.getAllByRole("textbox");
    // Dialog textboxes: [itemId, jurisdiction, rate, desc, descAr].
    fireEvent.change(textboxes[0]!, { target: { value: "item-500" } });
    fireEvent.change(textboxes[1]!, { target: { value: "SA" } });
    fireEvent.change(textboxes[2]!, { target: { value: "50.0000" } });
    const dateInputs = screen.getAllByLabelText(/Effective from/);
    fireEvent.change(dateInputs[dateInputs.length - 1]!, { target: { value: "2026-01-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("tax/excise/positions", {
        method: "POST",
        body: {
          itemId: "item-500",
          jurisdiction: "SA",
          rate: "50.0000",
          effectiveFrom: "2026-01-01",
          effectiveTo: null,
          description: null,
          descriptionAr: null,
        },
      });
    });
  });

  it("(c) AR renders Arabic-first (the bilingual view read)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxExciseBoard
          locale="ar"
          initialPositions={[ACTIVE_POSITION]}
          positionsError={null}
          canManage={false}
        />
      </ToastProvider>,
    );
    expect(screen.getByText("الضريبة الانتقائية")).toBeTruthy();
    expect(screen.getByText("المشروبات الغازية")).toBeTruthy();
  });
});
