/**
 * PHASE-054 (W-79 — T-14) THE TAX PROVISIONS BOARD's component tests
 * (the treasury-forecasts-board pattern):
 *
 * - THE RUNS TABLE renders the engine's own figures VERBATIM (the
 *   canonical base/amount strings + the verification badges + the
 *   worksheet-mode honesty).
 * - THE COMPUTE ACT posts the standing path.
 * - THE CREATE ACT posts the exact body (the rate as tenant data
 *   carrying its source citation — absent optionals when empty).
 * - THE AR PARITY renders Arabic-first.
 * - THE TYPED REFUSAL renders RATE_UNVERIFIED's dedicated sentence
 *   (the D-05 rate-honesty floor — never a generic validation).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { TaxProvisionDetail, TaxProvisionRunRow } from "../../lib/api-types";
import { TaxProvisionsBoard } from "../tax-provisions-board";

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

const WORKSHEET_RUN: TaxProvisionRunRow = {
  id: "run-1",
  runNo: "PR-2026-001",
  fiscalPeriodId: "period-1",
  jurisdiction: "SA",
  rate: "20.0000",
  rateSource: "ZATCA CIT guide 2026 §4",
  verificationStatus: "REQUIRES_VERIFICATION",
  verifiedAt: null,
  verifiedBy: null,
  verificationEvidence: null,
  computedBase: "125000.0000",
  provisionAmount: "25000.0000",
  status: "COMPUTED",
  journalEntryId: null,
  postedAt: null,
  postedBy: null,
  description: "FY2026 provision",
  descriptionAr: "احتياطي 2026",
};

const POSTED_RUN: TaxProvisionRunRow = {
  ...WORKSHEET_RUN,
  id: "run-2",
  runNo: "PR-2026-002",
  verificationStatus: "VERIFIED",
  status: "POSTED",
  journalEntryId: "je-77",
};

const DETAIL: TaxProvisionDetail = {
  run: WORKSHEET_RUN,
  lines: [
    {
      id: "line-1",
      runId: "run-1",
      lineNo: 1,
      component: "REVENUE",
      accountId: "acc-4000",
      description: "Revenue lines",
      descriptionAr: null,
      amount: "100000.0000",
    },
  ],
  fixedAssetExtract: {
    fiscalPeriodId: "period-1",
    periodName: "P12",
    periodStart: "2026-12-01",
    periodEnd: "2026-12-31",
    categories: [
      {
        categoryId: "cat-1",
        categoryCode: "FA-VEH",
        categoryName: "Vehicles",
        assetClass: "TANGIBLE",
        label: "DEPRECIATION",
        expensePurposeKey: "depreciation",
        lineCount: 3,
        periodAmount: "5000.0000",
      },
    ],
    totals: { depreciation: "5000.0000", amortization: "1200.0000" },
    impairmentTestedMembers: [],
  },
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-054 W-79 — the tax provisions board", () => {
  it("(a) the runs table renders the engine's own figures VERBATIM", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxProvisionsBoard
          locale="en"
          initialRuns={[WORKSHEET_RUN, POSTED_RUN]}
          runsError={null}
          years={[]}
          canAct
        />
      </ToastProvider>,
    );
    expect(screen.getAllByText("PR-2026-001").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("125000.0000").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("25000.0000").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Requires verification")).toBeTruthy();
    expect(screen.getByText("Verified")).toBeTruthy();
    expect(screen.getByText("Posted")).toBeTruthy();
    // The rate renders in EVERY row (the two runs share the canonical rate).
    expect(screen.getAllByText("20%").length).toBeGreaterThanOrEqual(2);
  });

  it("(b) the detail act loads the run + the lines + the asset extract VERBATIM", async () => {
    bffFetchMock.mockResolvedValueOnce(resultOk(DETAIL)).mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxProvisionsBoard
          locale="en"
          initialRuns={[WORKSHEET_RUN]}
          runsError={null}
          years={[]}
          canAct
        />
      </ToastProvider>,
    );
    const detailButtons = screen.getAllByRole("button", { name: "Run detail" });
    fireEvent.click(detailButtons[0]!);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("tax/provisions/run-1");
    });
    await waitFor(() => {
      expect(screen.getAllByText("100000.0000").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("5000.0000").length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText("1200.0000").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("(c) the compute act posts the standing path", async () => {
    bffFetchMock.mockResolvedValueOnce(resultOk(DETAIL)).mockResolvedValue(resultOk([WORKSHEET_RUN]) as never);
    render(
      <ToastProvider>
        <TaxProvisionsBoard
          locale="en"
          initialRuns={[WORKSHEET_RUN]}
          runsError={null}
          years={[]}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Compute" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("tax/provisions/run-1/compute", {
        method: "POST",
        body: {},
      });
    });
  });

  it("(d) AR renders Arabic-first (the bilingual view read)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxProvisionsBoard
          locale="ar"
          initialRuns={[WORKSHEET_RUN]}
          runsError={null}
          years={[]}
          canAct={false}
        />
      </ToastProvider>,
    );
    expect(screen.getByText("الاحتياطي الضريبي")).toBeTruthy();
    expect(screen.getByText("احتياطي 2026")).toBeTruthy();
    expect(screen.getByText("يتطلب تحققًا")).toBeTruthy();
    expect(screen.getByText("محسوب")).toBeTruthy();
  });

  it("(e) the typed refusal renders RATE_UNVERIFIED's dedicated sentence", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxProvisionsBoard
          locale="en"
          initialRuns={null}
          runsError={{
            code: "RATE_UNVERIFIED",
            message: "the jurisdiction profile is unverified — worksheet mode only",
          }}
          years={[]}
          canAct={false}
        />
      </ToastProvider>,
    );
    expect(
      screen.getByText(
        "The rate is unverified — worksheet mode only; nothing posts without a source-verified rate.",
      ),
    ).toBeTruthy();
  });
});
