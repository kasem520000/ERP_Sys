import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * PHASE-067 (W-313 — T-12, D-15): THE BUSINESS COMBINATIONS BOARD'S
 * LAWS (the ifrs-ecl-board test pattern; the W-303/W-304 API surface's
 * own web seat — the plan's own shape "combinations board + worksheet
 * view + posting state"):
 *
 * - THE REGISTER: the IFRS 3 headers render with the consideration
 *   breakdown + the contingent-consideration class + the POSTING STATE
 *   (the row's own status ladder + the engine journal + the 066
 *   goodwill-register landing links).
 * - THE WORKSHEET VIEW: the selection drives the W-303 worksheet read —
 *   the append-only lines with their citations + the
 *   net-identifiable-assets fold + the consideration total + the D-05
 *   REQUIRES_VERIFICATION posture (the posting engine's own feed,
 *   rendered verbatim).
 * - THE READ-ONLY LAW: the board fires GET reads only — never a POST
 *   (the acts live on the api's own guarded routes; this surface never
 *   grows a service lane).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@erp/ui";

import { IfrsCombinationsBoard } from "../../components/ifrs-combinations-board";
import { bffFetch } from "../../lib/client-api";
import type { IfrsCombinationRow, IfrsCombinationWorksheet } from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200, meta: undefined }) as Awaited<ReturnType<typeof bffFetch>>;

const COMBINATION: IfrsCombinationRow = {
  id: "018fa000-0000-7000-8000-0000000000a1",
  code: "BC-2026-001",
  acquirerEntityId: "018fa000-0000-7000-8000-0000000000e1",
  acquireeEntityId: "018fa000-0000-7000-8000-0000000000e2",
  acquisitionDate: "2026-06-30",
  description: "The acquiree's full-business acquisition (the fixture's own header)",
  cashConsideration: "900000.0000",
  equityConsideration: "100000.0000",
  otherConsideration: "0.0000",
  contingentConsiderationFv: "50000.0000",
  contingentClass: "LIABILITY",
  contingentEvidence: "The earn-out agreement §4 (the D-05 citation)",
  currencyCode: "SAR",
  nciPercentageAtAcquisition: "20.000000",
  goodwillMethod: "PARTIAL",
  sourceEvidence: "The acquisition agreement (the D-05 citation)",
  approvedBy: "approver-1",
  approvedAt: "2026-07-02",
  journalId: "018fa000-0000-7000-8000-0000000000j1",
  goodwillRecordId: "018fa000-0000-7000-8000-0000000000g1",
  status: "COMPLETED",
  createdBy: "author-1",
  version: 1,
  createdAt: "2026-06-30T00:00:00Z",
  updatedAt: "2026-07-05T00:00:00Z",
};

const WORKSHEET: IfrsCombinationWorksheet = {
  combination: COMBINATION,
  lines: [
    {
      id: "018fa000-0000-7000-8000-0000000000b1",
      combinationId: COMBINATION.id,
      lineKind: "ORIGINAL",
      reversesLineId: null,
      assetLiabilityType: "ASSET",
      description: "Identifiable intangible (customer relationships)",
      carryingAmount: "120000.0000",
      fairValue: "180000.0000",
      sourceEvidence: "The valuation report VR-11 (the D-05 citation)",
      createdBy: "author-1",
      version: 1,
      createdAt: "2026-07-01T00:00:00Z",
      updatedAt: "2026-07-01T00:00:00Z",
      requiresVerification: false,
    },
    {
      id: "018fa000-0000-7000-8000-0000000000b2",
      combinationId: COMBINATION.id,
      lineKind: "ORIGINAL",
      reversesLineId: null,
      assetLiabilityType: "LIABILITY",
      description: "Legal contingency assumed",
      carryingAmount: "10000.0000",
      fairValue: "20000.0000",
      sourceEvidence: "The legal counsel memo LC-7 (the D-05 citation)",
      createdBy: "author-1",
      version: 1,
      createdAt: "2026-07-01T00:00:00Z",
      updatedAt: "2026-07-01T00:00:00Z",
      requiresVerification: false,
    },
  ],
  totals: {
    assetsFv: "180000.0000",
    liabilitiesFv: "20000.0000",
    netIdentifiableAssets: "160000.0000",
    originalCount: 2,
    reversedCount: 0,
  },
  considerationTotal: "1050000.0000",
  requiresVerification: false,
};

function routeReads(): void {
  bffFetchMock.mockImplementation(async (path: string) => {
    if (path === "ifrs/combinations") return OK([COMBINATION]);
    if (path === `ifrs/combinations/${COMBINATION.id}/worksheet`) return OK(WORKSHEET);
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

describe("PHASE-067 W-313 — the business combinations board (the register + the worksheet view + the posting state)", () => {
  it("renders the acquisition register: the IFRS 3 header with the consideration breakdown + the localized posting state", async () => {
    routeReads();
    render(
      <ToastProvider>
        <IfrsCombinationsBoard locale="ar" />
      </ToastProvider>,
    );
    expect(await screen.findByText("BC-2026-001")).toBeTruthy();
    expect(await screen.findByText("مكتمل القيد")).toBeTruthy();
    expect(screen.getByText("2026-06-30")).toBeTruthy();
    expect(screen.getByText("900000.0000")).toBeTruthy();
    expect(screen.getByText("50000.0000")).toBeTruthy();
  });

  it("the worksheet view — the selection drives the W-303 read and renders the lines with their citations + the fold + the consideration total verbatim", async () => {
    routeReads();
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <IfrsCombinationsBoard locale="ar" />
      </ToastProvider>,
    );
    await user.click(await screen.findByRole("button", { name: "عرض الورقة" }));
    expect(
      await screen.findByText("Identifiable intangible (customer relationships)"),
    ).toBeTruthy();
    expect(screen.getAllByText("The valuation report VR-11 (the D-05 citation)").length).toBe(1);
    expect(screen.getAllByText("180000.0000").length).toBe(2); // the ASSET line + the assets-at-fair-value fold
    expect(screen.getAllByText("160000.0000").length).toBeGreaterThan(0);
    expect(screen.getAllByText("1050000.0000").length).toBeGreaterThan(0);
    await waitFor(() => {
      expect(
        bffFetchMock.mock.calls.filter(
          (call) => call[0] === `ifrs/combinations/${COMBINATION.id}/worksheet`,
        ),
      ).toHaveLength(1);
    });
  });

  it("the D-05 posture — a fully verified worksheet renders the ready notice (the posting engine's own feed gate)", async () => {
    routeReads();
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <IfrsCombinationsBoard locale="ar" />
      </ToastProvider>,
    );
    await user.click(await screen.findByRole("button", { name: "عرض الورقة" }));
    expect(
      await screen.findByText(/التوزيع موثّق بالكامل/),
    ).toBeTruthy();
  });

  it("THE READ-ONLY LAW — the board fires GET reads only, never a POST (the acts live on the api's own guarded routes)", async () => {
    routeReads();
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <IfrsCombinationsBoard locale="ar" />
      </ToastProvider>,
    );
    await user.click(await screen.findByRole("button", { name: "عرض الورقة" }));
    await user.click(screen.getByRole("button", { name: "إخفاء الورقة" }));
    await user.click(screen.getByRole("button", { name: "عرض الورقة" }));
    await waitFor(() => {
      expect(bffFetchMock.mock.calls.filter((call) => call[1]?.method === "POST")).toHaveLength(0);
    });
    expect(
      bffFetchMock.mock.calls.filter((call) => call[0] === "ifrs/combinations").length,
    ).toBeGreaterThan(0);
  });

  it("the localized axes — the ORIGINAL/REVERSAL + ASSET/LIABILITY vocabularies render in Arabic, never the raw enum", async () => {
    routeReads();
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <IfrsCombinationsBoard locale="ar" />
      </ToastProvider>,
    );
    await user.click(await screen.findByRole("button", { name: "عرض الورقة" }));
    expect((await screen.findAllByText("أصلي")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("أصل").length).toBe(1);
    expect(screen.getAllByText("التزام").length).toBe(1);
  });
});
