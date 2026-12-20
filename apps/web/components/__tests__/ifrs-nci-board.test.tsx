import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * PHASE-067 (W-313 — T-12, D-15): THE NCI OWNERSHIP BOARD'S LAWS (the
 * ifrs-ecl-board test pattern; the W-310 API surface's own web seat —
 * the plan's own shape "NCI ownership"):
 *
 * - THE OWNERSHIP REGISTER: the 034 machinery's own group_entities
 *   register read through the ownership plane — the ownership
 *   percentage + the formalized NCI + the D-05 evidence + the honest
 *   NULL state (not formalized yet is a real state, never a guessed
 *   split).
 * - THE PARTIAL-GOODWILL CONSISTENCY PROBE: the verdicts listed, never
 *   fabricated (the computed goodwill + the 066 register's own gross +
 *   the ownership verdicts — all localized).
 * - THE READ-ONLY LAW: GET reads only, never a POST.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { ToastProvider } from "@erp/ui";

import { IfrsNciBoard } from "../../components/ifrs-nci-board";
import { bffFetch } from "../../lib/client-api";
import type { IfrsNciConsistencyRow, IfrsNciOwnershipRow } from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200, meta: undefined }) as Awaited<ReturnType<typeof bffFetch>>;

const OWNERSHIP: readonly IfrsNciOwnershipRow[] = [
  {
    id: "018fb000-0000-7000-8000-0000000000a1",
    groupId: "018fb000-0000-7000-8000-0000000000c1",
    groupName: "مجموعة المثال القابضة",
    groupBaseCurrency: "SAR",
    memberTenantId: "018fb000-0000-7000-8000-0000000000t1",
    memberName: "الشركة التابعة الجزئية",
    ownershipPercent: "80.000000",
    nciPercentage: "20.000000",
    ownershipEvidence: "The share register extract 2026 (the D-05 citation)",
    ownershipFormalizedAt: "2026-01-15",
    includeFrom: "2026-01-01",
    status: "ACTIVE",
    note: "The partial member",
    noteAr: "العضو الجزئي",
    version: 1,
    createdAt: "2026-01-15T00:00:00Z",
    updatedAt: "2026-01-15T00:00:00Z",
  },
  {
    id: "018fb000-0000-7000-8000-0000000000a2",
    groupId: "018fb000-0000-7000-8000-0000000000c1",
    groupName: "مجموعة المثال القابضة",
    groupBaseCurrency: "SAR",
    memberTenantId: "018fb000-0000-7000-8000-0000000000t2",
    memberName: "عضو غير مهيكل",
    ownershipPercent: "100.000000",
    nciPercentage: null,
    ownershipEvidence: null,
    ownershipFormalizedAt: null,
    includeFrom: null,
    status: "ACTIVE",
    note: null,
    noteAr: null,
    version: 1,
    createdAt: "2026-01-15T00:00:00Z",
    updatedAt: "2026-01-15T00:00:00Z",
  },
];

const CONSISTENCY: readonly IfrsNciConsistencyRow[] = [
  {
    combinationId: "018fb000-0000-7000-8000-0000000000b1",
    code: "BC-2026-001",
    acquisitionDate: "2026-06-30",
    acquireeEntityId: "018fb000-0000-7000-8000-0000000000e2",
    arm: "PARTIAL",
    nciAtAcquisition: "20.000000",
    computedGoodwill: "890000.0000",
    computedNciShare: "160000.0000",
    registerGoodwill: "890000.0000",
    goodwillVerdict: "CONSISTENT",
    acquiree: {
      ownershipPercent: "80.000000",
      nciPercentage: "20.000000",
      formalized: true,
    },
    ownershipVerdict: "CONSISTENT",
  },
];

function routeReads(): void {
  bffFetchMock.mockImplementation(async (path: string) => {
    if (path === "ifrs/nci/group-entities") return OK(OWNERSHIP);
    if (path === "ifrs/nci/goodwill-consistency") return OK(CONSISTENCY);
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

describe("PHASE-067 W-313 — the NCI ownership board (the ownership register + the partial-goodwill consistency probe)", () => {
  it("renders the ownership register: the group entities with their ownership percentages + the D-05 evidence", async () => {
    routeReads();
    render(
      <ToastProvider>
        <IfrsNciBoard locale="ar" />
      </ToastProvider>,
    );
    expect(await screen.findByText("الشركة التابعة الجزئية")).toBeTruthy();
    expect(screen.getAllByText("80.000000").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("The share register extract 2026 (the D-05 citation)").length,
    ).toBe(1);
  });

  it("THE HONEST NULL STATE — an un-formalized member renders its honest placeholder, never a guessed split", async () => {
    routeReads();
    render(
      <ToastProvider>
        <IfrsNciBoard locale="ar" />
      </ToastProvider>,
    );
    expect(await screen.findByText("غير مهيكل بعد")).toBeTruthy();
  });

  it("the partial-goodwill consistency probe — the verdicts listed and localized, never fabricated", async () => {
    routeReads();
    render(
      <ToastProvider>
        <IfrsNciBoard locale="ar" />
      </ToastProvider>,
    );
    expect(await screen.findByText("BC-2026-001")).toBeTruthy();
    expect((await screen.findAllByText("مطابق")).length).toBe(2); // the goodwill verdict + the ownership verdict
    expect(screen.getAllByText("890000.0000").length).toBe(2); // computed + register
    expect(screen.getAllByText("جزئي").length).toBe(1);
  });

  it("THE READ-ONLY LAW — the board fires the two GET reads only, never a POST", async () => {
    routeReads();
    render(
      <ToastProvider>
        <IfrsNciBoard locale="ar" />
      </ToastProvider>,
    );
    expect(await screen.findByText("BC-2026-001")).toBeTruthy();
    await waitFor(() => {
      expect(
        bffFetchMock.mock.calls.filter((call) => call[1]?.method === "POST"),
      ).toHaveLength(0);
    });
    expect(
      bffFetchMock.mock.calls.filter((call) => call[0] === "ifrs/nci/group-entities"),
    ).toHaveLength(1);
    expect(
      bffFetchMock.mock.calls.filter((call) => call[0] === "ifrs/nci/goodwill-consistency"),
    ).toHaveLength(1);
  });

  it("the notes render — the honest-null law + the 034-machinery reading note (the family's own disclosure floors)", async () => {
    routeReads();
    render(
      <ToastProvider>
        <IfrsNciBoard locale="ar" />
      </ToastProvider>,
    );
    expect(
      await screen.findByText(/الخالي غير المهيكل حالة صادقة/),
    ).toBeTruthy();
    expect(screen.getByText(/ماكينة 034/)).toBeTruthy();
  });
});
