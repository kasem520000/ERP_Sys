/**
 * PHASE-053 (W-63 — T-14) THE CASH-FLOW FORECAST BOARD's component
 * tests (the workflow-inbox-board pattern):
 *
 * - THE DOCUMENTS TABLE renders the engine's own figures VERBATIM
 *   (asOf → horizonEnd + the status chips).
 * - THE ASSEMBLE ACT posts the exact body (the never-fabricated-rate
 *   shape: absent fields when empty).
 * - THE FREEZE ACT posts the standing path after the confirm gate.
 * - THE VARIANCE rows render the engine's own arithmetic VERBATIM
 *   (forecast net vs actual net vs the variance).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type {
  ForecastDetailView,
  ForecastRow,
  ForecastVarianceView,
} from "../../lib/api-types";
import { TreasuryForecastsBoard } from "../treasury-forecasts-board";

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

const DRAFT: ForecastRow = {
  id: "fc-1",
  name: "December forecast",
  nameAr: "توقع ديسمبر",
  asOf: "2026-12-01",
  horizonEnd: "2026-12-31",
  baseCurrency: "SAR",
  status: "DRAFT",
  note: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

const FINAL: ForecastRow = { ...DRAFT, id: "fc-2", status: "FINAL" };

const DETAIL: ForecastDetailView = {
  document: DRAFT,
  lines: [],
  buckets: [
    {
      bucketDate: "2026-12-05",
      inflowBase: "1000.0000",
      outflowBase: "400.0000",
      netBase: "600.0000",
      cumulativeBase: "1600.0000",
    },
  ],
  discarded: 2,
  openingBase: "1000.0000",
};

const VARIANCE: ForecastVarianceView = {
  document: FINAL,
  rows: [
    {
      bucketDate: "2026-12-05",
      forecastInflowBase: "1000.0000",
      forecastOutflowBase: "400.0000",
      forecastNetBase: "600.0000",
      actualInBase: "500.0000",
      actualOutBase: "400.0000",
      actualNetBase: "100.0000",
      varianceBase: "-500.0000",
    },
  ],
  totals: {
    forecastNetBase: "600.0000",
    actualNetBase: "100.0000",
    varianceBase: "-500.0000",
    openingBase: "1000.0000",
    forecastCumulativeBase: "1600.0000",
    actualCumulativeBase: "1100.0000",
  },
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-053 W-63 — the cash-flow forecast board", () => {
  it("(a) the documents table renders the engine's own figures VERBATIM", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TreasuryForecastsBoard
          locale="en"
          initialDocuments={[DRAFT, FINAL]}
          documentsError={null}
          canAct
        />
      </ToastProvider>,
    );
    expect(screen.getAllByText("December forecast").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("DRAFT")).toBeTruthy();
    expect(screen.getByText("FINAL")).toBeTruthy();
  });

  it("(b) THE ASSEMBLE ACT posts the exact body (the absent optionals when empty)", async () => {
    bffFetchMock.mockResolvedValueOnce(resultOk(DRAFT)).mockResolvedValue(
      resultOk([DRAFT]) as never,
    );
    render(
      <ToastProvider>
        <TreasuryForecastsBoard
          locale="en"
          initialDocuments={[]}
          documentsError={null}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Assemble forecast" }));
    const textboxes = screen.getAllByRole("textbox");
    // Dialog's accessible textboxes: [name, nameAr, note].
    fireEvent.change(textboxes[0]!, { target: { value: "December forecast" } });
    const dateInputs = screen.getAllByLabelText(/as of|horizon end/i);
    fireEvent.change(dateInputs[0]!, { target: { value: "2026-12-01" } });
    fireEvent.change(dateInputs[1]!, { target: { value: "2026-12-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("treasury/forecasts", {
        method: "POST",
        body: {
          name: "December forecast",
          asOf: "2026-12-01",
          horizonEnd: "2026-12-31",
        },
      });
    });
  });

  it("(c) THE FREEZE ACT posts the standing path after the confirm gate", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    bffFetchMock.mockResolvedValue(resultOk([FINAL]) as never);
    render(
      <ToastProvider>
        <TreasuryForecastsBoard
          locale="en"
          initialDocuments={[DRAFT]}
          documentsError={null}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Finalize" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("treasury/forecasts/fc-1/finalize", {
        method: "POST",
        body: {},
      });
    });
  });

  it("(d) THE DETAIL + THE VARIANCE render the engine's own arithmetic VERBATIM", async () => {
    bffFetchMock.mockResolvedValueOnce(resultOk(DETAIL)).mockResolvedValue(
      resultOk(VARIANCE) as never,
    );
    render(
      <ToastProvider>
        <TreasuryForecastsBoard
          locale="en"
          initialDocuments={[FINAL]}
          documentsError={null}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Detail" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("treasury/forecasts/fc-2");
    });
    await waitFor(() => {
      // The bucket's own net + the opening balance (the fold's walk).
      expect(screen.getAllByText("600.0000").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("1000.0000").length).toBeGreaterThanOrEqual(1);
    });
    // Close the detail dialog first (the modal hides the board behind
    // aria-hidden — the documents' acts are the board's own).
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Variance vs actual" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("treasury/forecasts/fc-2/variance");
    });
    await waitFor(() => {
      expect(screen.getAllByText("-500.0000").length).toBeGreaterThanOrEqual(1);
    });
  });
});
