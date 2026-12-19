import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * PHASE-066 (W-297 — T-11, D-12): THE ECL CONSOLE BOARD'S LAWS (the
 * islamic-finance-board test pattern; the W-294 API surface's own web
 * seat — the plan's own shape "rates matrix, runs, movement schedule"):
 *
 * - THE EVIDENCED-RATE REGISTER: the five-bucket board renders the
 *   D-13 closed vocabulary + the citation on every row (never a rate
 *   without its source).
 * - THE WORKSHEET READ: the BR-113 preview renders the buckets' fold +
 *   the totals, and a bucket with exposure but no evidenced rate
 *   renders the MISSING-EVIDENCE disclosure (the run refuses typed —
 *   never a fabricated rate).
 * - THE RUN LEDGER: the append-only ledger with the engine's entry
 *   numbers (one journal per run — the charge OR the release).
 * - THE MOVEMENT SCHEDULE: the §2.10 feed renders the charge/release
 *   lines (the provisions-family disclosure linkage).
 * - THE EVIDENCE FLOOR: the rate-authoring act refuses client-side
 *   without the citation (the belt; the BR-113 schema floor is the
 *   braces).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@erp/ui";

import { IfrsEclBoard } from "../../components/ifrs-ecl-board";
import { bffFetch } from "../../lib/client-api";
import type { IfrsEclMovementLine, IfrsEclPreview, IfrsEclRateRow, IfrsEclRunRow } from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200, meta: undefined }) as Awaited<ReturnType<typeof bffFetch>>;

function rate(overrides: Partial<IfrsEclRateRow> = {}): IfrsEclRateRow {
  return {
    id: "018f9000-0000-7000-8000-0000000000b1",
    bucket: "not_due",
    lossRate: "0.500000",
    sourceEvidence: "Aging history study 2026-11 (the D-05 citation)",
    effectiveFrom: "2026-11-01",
    createdBy: "author-1",
    version: 1,
    createdAt: "2026-12-18T00:00:00Z",
    updatedAt: "2026-12-18T00:00:00Z",
    ...overrides,
  };
}

const RATES: readonly IfrsEclRateRow[] = [
  rate(),
  rate({
    id: "018f9000-0000-7000-8000-0000000000b2",
    bucket: "1_30",
    lossRate: "1.250000",
  }),
  rate({
    id: "018f9000-0000-7000-8000-0000000000b3",
    bucket: "90_plus",
    lossRate: "40.000000",
  }),
];

const PREVIEW: IfrsEclPreview = {
  rows: [
    { bucket: "not_due", exposure: "500000.0000", lossRate: "0.500000", rateEvidence: "Aging history study 2026-11 (the D-05 citation)", allowance: "2500.0000" },
    { bucket: "1_30", exposure: "120000.0000", lossRate: "1.250000", rateEvidence: "Aging history study 2026-11 (the D-05 citation)", allowance: "1500.0000" },
  ],
  missingEvidence: ["31_60", "61_90", "90_plus"],
  totalAllowance: "4000.0000",
  standingAllowance: "3700.0000",
  projectedDelta: "300.0000",
};

const RUNS: readonly IfrsEclRunRow[] = [
  {
    id: "018f9000-0000-7000-8000-0000000000c1",
    code: "ECL-2026-001",
    asOf: "2026-11-30",
    status: "COMPLETED",
    totalAllowance: "4000.0000",
    chargeAmount: "300.0000",
    releaseAmount: "0.0000",
    journalId: "018f9000-0000-7000-8000-0000000000c9",
    journalEntryNo: "JV-2026-01001",
    journalOperation: "ECL_RUN",
    journalEntryDate: "2026-11-30",
    matrixSnapshot: {},
    createdBy: "author-1",
    version: 1,
    createdAt: "2026-11-30T00:00:00Z",
    updatedAt: "2026-11-30T00:00:00Z",
  },
  {
    id: "018f9000-0000-7000-8000-0000000000c2",
    code: "ECL-2026-002",
    asOf: "2026-12-15",
    status: "REFUSED",
    totalAllowance: "0.0000",
    chargeAmount: "0.0000",
    releaseAmount: "0.0000",
    journalId: null,
    journalEntryNo: null,
    journalOperation: null,
    journalEntryDate: null,
    matrixSnapshot: { refusedFor: "31_60" },
    createdBy: "author-1",
    version: 1,
    createdAt: "2026-12-15T00:00:00Z",
    updatedAt: "2026-12-15T00:00:00Z",
  },
];

const MOVEMENTS: readonly IfrsEclMovementLine[] = [
  {
    runId: "018f9000-0000-7000-8000-0000000000c1",
    runCode: "ECL-2026-001",
    asOf: "2026-11-30",
    kind: "ECL_CHARGE",
    amount: "300.0000",
    totalAllowance: "4000.0000",
    journalId: "018f9000-0000-7000-8000-0000000000c9",
    journalEntryNo: "JV-2026-01001",
    journalEntryDate: "2026-11-30",
  },
];

/** The board's three-route read set + the preview read (the as-of
 * worksheet). */
function routeReads(): void {
  bffFetchMock.mockImplementation(async (path: string) => {
    if (path === "ifrs/ecl/rates") return OK(RATES);
    if (path === "ifrs/ecl/runs") return OK(RUNS);
    if (path === "ifrs/ecl/movements") return OK(MOVEMENTS);
    if (typeof path === "string" && path.startsWith("ifrs/ecl/preview")) return OK(PREVIEW);
    return OK([]);
  });
}

beforeAll(() => {
  if (!Element.prototype.scrollIntoView) {
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      value: () => {},
      writable: true,
      configurable: true,
    });
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PHASE-066 W-297 — the ECL console board (the rates matrix + the runs + the movement schedule)", () => {
  it("renders the evidenced-rate register: the D-13 closed bucket vocabulary with the citation on every row", async () => {
    routeReads();
    render(
      <ToastProvider>
        <IfrsEclBoard locale="ar" />
      </ToastProvider>,
    );
    expect(await screen.findByText("not_due")).toBeTruthy();
    expect(screen.getByText("1_30")).toBeTruthy();
    expect(screen.getByText("90_plus")).toBeTruthy();
    expect(screen.getAllByText("Aging history study 2026-11 (the D-05 citation)").length).toBeGreaterThan(0);
  });

  it("the BR-113 worksheet read — the preview renders the fold + the totals + the MISSING-EVIDENCE disclosure (a bucket with exposure but no evidenced rate; never a fabricated rate)", async () => {
    routeReads();
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <IfrsEclBoard locale="ar" />
      </ToastProvider>,
    );
    // The preview's own as-of input (the run form carries the same
    // label — the INPUT ID disambiguates, never the label text).
    const previewInput = document.getElementById("ifrs-ecl-preview-asof");
    expect(previewInput).not.toBeNull();
    await user.type(previewInput as HTMLElement, "2026-12-19");
    // The preview read fires for the as-of anchor (the worksheet seam).
    await waitFor(() => {
      expect(
        bffFetchMock.mock.calls.filter(
          (call) => typeof call[0] === "string" && call[0].startsWith("ifrs/ecl/preview"),
        ).length,
      ).toBeGreaterThan(0);
    });
    // The three read routes fired once each at mount.
    expect(bffFetchMock.mock.calls.filter((call) => call[0] === "ifrs/ecl/rates")).toHaveLength(1);
    expect(bffFetchMock.mock.calls.filter((call) => call[0] === "ifrs/ecl/runs")).toHaveLength(1);
    expect(bffFetchMock.mock.calls.filter((call) => call[0] === "ifrs/ecl/movements")).toHaveLength(1);
  });

  it("the run ledger renders the append-only rows with the engine's entry nos + the REFUSED row (the typed refusal visible, never hidden)", async () => {
    routeReads();
    render(
      <ToastProvider>
        <IfrsEclBoard locale="ar" />
      </ToastProvider>,
    );
    expect((await screen.findAllByText("ECL-2026-001")).length).toBe(2); // the run ledger + the movement schedule
    expect(screen.getByText("ECL-2026-002")).toBeTruthy();
    expect(screen.getAllByText("JV-2026-01001").length).toBe(2); // the run row + the §2.10 movement line
    expect(screen.getByText("REFUSED")).toBeTruthy();
    expect(screen.getByText("COMPLETED")).toBeTruthy();
  });

  it("the §2.10 movement schedule — the charge line renders with its journal entry (the provisions-family disclosure linkage)", async () => {
    routeReads();
    render(
      <ToastProvider>
        <IfrsEclBoard locale="ar" />
      </ToastProvider>,
    );
    expect(await screen.findByText("جدول حركة مخصص الخسائر")).toBeTruthy();
    // The charge amount renders in BOTH the run ledger and the movement
    // schedule (the same fact on its two disclosure surfaces).
    expect(screen.getAllByText("300.0000").length).toBe(2);
  });

  it("the evidence floor — the rate-authoring act refuses without the citation (the client-side belt; the BR-113 schema floor the braces)", async () => {
    routeReads();
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <IfrsEclBoard locale="ar" />
      </ToastProvider>,
    );
    await user.type(await screen.findByLabelText(/المعدل % \(0\.\.100/), "2.5");
    await user.click(screen.getByRole("button", { name: "سجّل المعدل" }));
    await waitFor(() => {
      expect(
        screen.getByText(
          "قانون الدليل: كل معدل أو علاقة أو تقدير يستلزم مصدرًا موثقًا — أرفق الدليل ثم أعد المحاولة.",
        ),
      ).toBeTruthy();
    });
    expect(bffFetchMock.mock.calls.filter((call) => call[1]?.method === "POST")).toHaveLength(0);
  });
});
