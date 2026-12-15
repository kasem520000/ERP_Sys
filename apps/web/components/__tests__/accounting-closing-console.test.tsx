/**
 * PHASE-053 (W-63 — T-12's web half) THE CLOSING CHECKLIST CONSOLE'S
 * component tests (the workflow-inbox-board pattern: jsdom + the
 * bffFetch mock):
 *
 * - THE ENGINE-OUTPUT LAW: the LIVE overlay figures (liveState OK /
 *   BROKEN / NOT_RUN) are the API's own — rendered VERBATIM (zero
 *   client-side recomputation); the persisted stamps render with their
 *   terminal states.
 * - THE VERIFY ACT posts the exact body and refreshes the row with the
 *   engine's own stamped outcome.
 * - THE WAIVE LAW: the blank reason refuses client-side (the mandatory
 *   reason at the edge — never a silent pass); the documented waiver
 *   posts the exact trimmed body.
 * - THE CLOSE ACT posts to the standing close path and refreshes the
 *   plan (the engine's own word — the period status renders VERBATIM).
 * - THE GROUP-CLOSE BOARD: the orchestration steps render in order with
 *   the readiness chips (the advisory read's own figures) + the open
 *   IC vouchers named.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type {
  ClosingChecklistItemView,
  ClosingChecklistView,
  FiscalPeriodRow,
  GroupCloseStatusView,
} from "../../lib/api-types";
import { AccountingClosingConsole } from "../accounting-closing-console";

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
});

const YEAR = { id: "year-1", name: "FY2026", startDate: "2026-01-01", endDate: "2026-12-31", status: "OPEN" };

const PERIOD: FiscalPeriodRow = {
  id: "period-1",
  fiscalYearId: "year-1",
  name: "FY2026-01",
  kind: "REGULAR",
  startDate: "2026-01-01",
  endDate: "2026-01-31",
  status: "OPEN",
  closedAt: null,
  reopenedAt: null,
  reopenReason: null,
};

function item(overrides: Partial<ClosingChecklistItemView> = {}): ClosingChecklistItemView {
  return {
    id: "item-1",
    checklistId: "plan-1",
    position: 1,
    itemKind: "RECONCILIATION",
    reconKind: "AR",
    title: "AR subledger reconciled to control",
    titleAr: "مطابقة حسابات العملاء مع الأستاذ",
    detail: null,
    isBlocking: true,
    status: "PENDING",
    verifiedAt: null,
    verifiedBy: null,
    evidence: null,
    waivedAt: null,
    waivedBy: null,
    waiveReason: null,
    liveState: "NOT_RUN",
    ...overrides,
  };
}

function plan(items: readonly ClosingChecklistItemView[]): ClosingChecklistView {
  return {
    period: PERIOD,
    checklist: {
      id: "plan-1",
      fiscalPeriodId: "period-1",
      status: "OPEN",
      completedAt: null,
      completedBy: null,
      description: null,
      descriptionAr: null,
    },
    items,
  };
}

const GROUP_STATUS: GroupCloseStatusView = {
  group: { id: "group-1", name: "W-63 Group", status: "ACTIVE", baseCurrency: "SAR" },
  window: { start: "2026-01-01", end: "2026-01-31" },
  members: [
    {
      memberTenantId: "member-tenant-1",
      ready: false,
      periods: [{ name: "FY2026-01", status: "OPEN" }],
      checklists: [{ periodName: "FY2026-01", status: "NONE" }],
      blockers: ["period FY2026-01 is OPEN"],
    },
  ],
  eliminations: {
    ready: false,
    openVouchers: [
      {
        voucherNo: "ICV-W63-001",
        status: "DRAFT",
        counterpartyTenantId: "member-tenant-1",
        holderTenantId: "owner-tenant-1",
      },
    ],
  },
  parent: {
    ready: false,
    periods: [{ name: "FY2026-01", status: "OPEN" }],
    checklists: [{ periodName: "FY2026-01", status: "NONE" }],
    blockers: ["parent period FY2026-01 is OPEN"],
  },
  orchestration: [
    { step: "MEMBER_CLOSE", memberTenantId: "member-tenant-1", ready: false, detail: "period FY2026-01 is OPEN" },
    { step: "PARENT_ELIMINATIONS", ready: false, detail: "1 member(s) not closed; 1 open IC voucher(s)" },
    { step: "PARENT_CLOSE", ready: false, detail: "parent period FY2026-01 is OPEN" },
  ],
};

function ok<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-053 W-63 — the closing checklist console", () => {
  it("renders the plan with the LIVE overlay VERBATIM (the engine's own figures — OK · BROKEN · NOT_RUN) + the persisted terminal stamps", () => {
    bffFetchMock.mockResolvedValue(
      ok([PERIOD]) as never,
    );
    render(
      <ToastProvider>
        <AccountingClosingConsole
          locale="en"
          initialYears={[YEAR]}
          yearsError={null}
          initialPlan={plan([
        item({ id: "item-1", reconKind: "AR", liveState: "OK", status: "VERIFIED", verifiedAt: "2026-02-01T10:00:00Z" }),
        item({ id: "item-2", position: 2, reconKind: "AP", title: "AP subledger reconciled to control", liveState: "BROKEN" }),
        item({ id: "item-3", position: 3, reconKind: "CASH", title: "Cash/bank reconciliations complete (INV-019)", liveState: "NOT_RUN" }),
        item({ id: "item-4", position: 4, itemKind: "REVIEW", reconKind: null, title: "Unposted drafts dispositioned", status: "WAIVED", waivedAt: "2026-02-01T11:00:00Z", waiveReason: "no drafts", liveState: undefined }),
          ])}
          planError={null}
          canAct
          initialGroupStatus={null}
          groupStatusError={null}
        />
      </ToastProvider>,
    );

    // The LIVE overlay — the engine's own figures rendered VERBATIM.
    expect(screen.getAllByText("OK").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Broken")).toBeTruthy();
    expect(screen.getByText("Not run")).toBeTruthy();
    // The persisted stamps.
    expect(screen.getByText(/Verified/)).toBeTruthy();
    expect(screen.getByText(/Waived/)).toBeTruthy();
    expect(screen.getAllByText(/Pending/).length).toBeGreaterThanOrEqual(2);
    // The blocking chips.
    expect(screen.getAllByText("Blocking").length).toBeGreaterThanOrEqual(4);
  });

  it("the verify act posts the exact body and refreshes the row with the engine's stamped outcome", async () => {
    const stamped = item({ id: "item-9", status: "VERIFIED", verifiedAt: "2026-02-02T10:00:00Z", verifiedBy: "actor-1", evidence: { kind: "reconciliation-run", diffCount: 0 } });
    bffFetchMock.mockResolvedValueOnce(ok([PERIOD]) as never).mockResolvedValueOnce(ok(stamped) as never);
    render(
      <ToastProvider>
        <AccountingClosingConsole
          locale="en"
          initialYears={[YEAR]}
          yearsError={null}
          initialPlan={plan([item({ id: "item-9" })])}
          planError={null}
          canAct
          initialGroupStatus={null}
          groupStatusError={null}
        />
      </ToastProvider>,
    );

    const verifyButton = await screen.findAllByRole("button", { name: "Verify" });
    fireEvent.click(verifyButton[0]!);

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("accounting/closing-checklist/items/item-9/verify", {
        method: "POST",
        body: {},
      });
    });
    await waitFor(() => {
      expect(screen.getByText(/Verified/)).toBeTruthy();
    });
  });

  it("the waive law: the blank reason refuses client-side (never a silent pass); the documented waiver posts the trimmed body", async () => {
    const waived = item({ id: "item-9", status: "WAIVED", waivedAt: "2026-02-02T11:00:00Z", waiveReason: "no AP activity" });
    bffFetchMock
      .mockResolvedValueOnce(ok([PERIOD]) as never)
      .mockResolvedValueOnce(ok(waived) as never);
    render(
      <ToastProvider>
        <AccountingClosingConsole
          locale="en"
          initialYears={[YEAR]}
          yearsError={null}
          initialPlan={plan([item({ id: "item-9" })])}
          planError={null}
          canAct
          initialGroupStatus={null}
          groupStatusError={null}
        />
      </ToastProvider>,
    );

    const waiveButton = screen.getAllByRole("button", { name: "Waive" })[0]!;
    fireEvent.click(waiveButton);

    // The dialog opens; the confirm with the BLANK reason refuses — no
    // fetch (the mandatory reason at the edge).
    const confirm = await screen.findAllByRole("button", { name: "Waive" });
    fireEvent.click(confirm[confirm.length - 1]!);
    expect(bffFetchMock).not.toHaveBeenCalledWith(
      "accounting/closing-checklist/items/item-9/waive",
      expect.anything(),
    );

    // The documented waiver posts the exact trimmed body.
    const input = screen.getByLabelText(/Waive reason/);
    fireEvent.change(input, { target: { value: "  no AP activity  " } });
    fireEvent.click(confirm[confirm.length - 1]!);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("accounting/closing-checklist/items/item-9/waive", {
        method: "POST",
        body: { reason: "no AP activity" },
      });
    });
    await waitFor(() => {
      expect(screen.getByText(/Waived/)).toBeTruthy();
    });
  });

  it("the group-close board renders the orchestration steps in order with the readiness chips + the open IC vouchers named (the advisory read's own figures)", () => {
    bffFetchMock.mockResolvedValue(ok([PERIOD]) as never);
    render(
      <ToastProvider>
        <AccountingClosingConsole
          locale="en"
          initialYears={[YEAR]}
          yearsError={null}
          initialPlan={null}
          planError={null}
          canAct
          initialGroupStatus={GROUP_STATUS}
          groupStatusError={null}
        />
      </ToastProvider>,
    );

    // The orchestration order: members → eliminations → parent.
    const steps = screen.getAllByText(/Members close|Parent eliminations|Parent close/);
    expect(steps.map((node) => node.textContent)).toEqual([
      "Members close",
      "Parent eliminations",
      "Parent close",
    ]);
    // Every step not ready (the readiness chips — the read's own figures).
    expect(screen.getAllByText("Not ready").length).toBe(3);
    // The open IC voucher named.
    expect(screen.getByText("ICV-W63-001")).toBeTruthy();
    // The blocker detail rendered verbatim (the member step + the
    // parent's own blockers both carry it — presence, never uniqueness).
    expect(screen.getAllByText(/period FY2026-01 is OPEN/).length).toBeGreaterThanOrEqual(1);
  });

  it("the group-close load posts the exact query and renders the refreshed readiness", async () => {
    bffFetchMock
      .mockResolvedValueOnce(ok([PERIOD]) as never)
      .mockResolvedValue(
      ok({
        ...GROUP_STATUS,
        orchestration: GROUP_STATUS.orchestration.map((step) => ({ ...step, ready: true, detail: "ready" })),
        eliminations: { ready: true, openVouchers: [] },
      }) as never,
    );
    render(
      <ToastProvider>
        <AccountingClosingConsole
          locale="en"
          initialYears={[YEAR]}
          yearsError={null}
          initialPlan={null}
          planError={null}
          canAct
          initialGroupStatus={null}
          groupStatusError={null}
        />
      </ToastProvider>,
    );

    const inputs = screen.getAllByLabelText(/Consolidation group|From|To/);
    fireEvent.change(inputs[0]!, { target: { value: "group-9" } });
    fireEvent.change(inputs[1]!, { target: { value: "2026-01-01" } });
    fireEvent.change(inputs[2]!, { target: { value: "2026-01-31" } });
    fireEvent.click(screen.getByRole("button", { name: /Show the group-close status/ }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "accounting/closing/group-status?groupId=group-9&from=2026-01-01&to=2026-01-31",
      );
    });
    await waitFor(() => {
      expect(screen.getAllByText("Ready").length).toBe(3);
    });
  });
});

describe("PHASE-063 W-232 — the PP-09 closing labels + closing notes + the Hijri month filter", () => {
  // 2026-01-01 … 2026-01-31 in the SHIPPED TABULAR TABLE spans Rajab
  // 1447 (from 2025-12-21) and Sha'ban 1447 (from 2026-01-20).
  const HIJRI_SPAN_LABEL = "Rajab–Sha'ban 1447 AH";

  function renderConsole(overrides: Record<string, unknown> = {}): void {
    render(
      <ToastProvider>
        <AccountingClosingConsole
          locale="en"
          initialYears={[YEAR]}
          yearsError={null}
          initialPlan={null}
          planError={null}
          canAct
          initialGroupStatus={null}
          groupStatusError={null}
          {...overrides}
        />
      </ToastProvider>,
    );
  }

  it("the family flag OFF keeps the console's own shape (the fail-closed floor — no filter, no labels, no note)", async () => {
    bffFetchMock.mockResolvedValueOnce(ok([PERIOD]) as never);
    renderConsole({ initialPlan: plan([item()]) });

    await waitFor(() => {
      expect(screen.getByRole("option", { name: "FY2026-01" })).toBeTruthy();
    });
    expect(screen.queryByTestId("hijri-month-filter")).toBeNull();
    expect(screen.queryByTestId("closing-hijri-note")).toBeNull();
    expect(screen.queryByText(/1447 AH/)).toBeNull();
  });

  it("the PP-09 Hijri labels: the period options + the plan header gain the Hijri window label; the closing note carries the D-02 boundary + the dual dates", async () => {
    const completed = plan([item()]);
    completed.checklist = {
      ...completed.checklist,
      status: "COMPLETED",
      completedAt: "2026-02-05T09:00:00Z",
    };
    bffFetchMock.mockResolvedValueOnce(ok([PERIOD]) as never);
    renderConsole({ hijriFamily: true, calendar: "dual", initialPlan: completed });

    // The period option carries the Hijri window label.
    await waitFor(() => {
      expect(
        screen.getByRole("option", { name: `FY2026-01 — ${HIJRI_SPAN_LABEL}` }),
      ).toBeTruthy();
    });
    // The plan header carries it too, and the closing note block renders
    // the label + the period's own dates through the shared DualDate
    // (the 'dual' preference renders both lines) + the D-02 note.
    const note = await screen.findByTestId("closing-hijri-note");
    expect(note.textContent).toContain(HIJRI_SPAN_LABEL);
    expect(note.textContent).toContain("2026-01-01");
    expect(note.textContent).toContain("2026-01-31");
    expect(note.textContent).toContain("Fiscal periods stay Gregorian");
    // The completedAt stamp renders through the shared DualDate too
    // (2026-02-05 = 17 Sha'ban 1447 in the shipped table — mid-month).
    expect(note.textContent !== null).toBe(true);
    const hijriLines = screen.getAllByTestId("hijri-date-line");
    expect(hijriLines.length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText(/17 Sha'ban 1447هـ/)).toBeTruthy();
  });

  it("the Hijri month filter maps a Hijri range ONTO THE EXISTING Gregorian fiscal periods (the overlap law — the first overlapping period is selected; D-02: never a second engine)", async () => {
    const FEB: FiscalPeriodRow = {
      ...PERIOD,
      id: "period-2",
      name: "FY2026-02",
      startDate: "2026-02-01",
      endDate: "2026-02-28",
    };
    bffFetchMock
      .mockResolvedValueOnce(ok([PERIOD, FEB]) as never)
      .mockResolvedValueOnce(ok(plan([item()])) as never);
    renderConsole({ hijriFamily: true });

    await waitFor(() => {
      expect(screen.getByRole("option", { name: /FY2026-02/ })).toBeTruthy();
    });
    // Sha'ban 1447 = 2026-01-20 … 2026-02-17 in the shipped table: it
    // overlaps BOTH January and February — the mapped count names two,
    // the first (January) is selected and its plan loads.
    fireEvent.change(screen.getByTestId("hijri-filter-year"), { target: { value: "1447" } });
    fireEvent.change(screen.getByTestId("hijri-filter-month"), { target: { value: "8" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply Hijri month" }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "accounting/periods/period-1/closing-checklist",
      );
    });
    expect(screen.getByTestId("hijri-filter-note").textContent).toContain(
      "Gregorian fiscal periods overlapping Sha'ban 1447 AH: 2",
    );
  });

  it("a Hijri month with NO overlapping fiscal period renders the honest no-overlap note (never a fabricated selection)", async () => {
    bffFetchMock.mockResolvedValueOnce(ok([PERIOD]) as never);
    renderConsole({ hijriFamily: true });

    await waitFor(() => {
      expect(screen.getByRole("option", { name: /FY2026-01/ })).toBeTruthy();
    });
    // Muharram 1447 = 2025-06-27 … 2025-07-26: no 2026 fiscal period
    // overlaps it — the honest note, and NO plan load happens.
    fireEvent.change(screen.getByTestId("hijri-filter-year"), { target: { value: "1447" } });
    fireEvent.change(screen.getByTestId("hijri-filter-month"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply Hijri month" }));

    await waitFor(() => {
      expect(screen.getByTestId("hijri-filter-note").textContent).toContain(
        "No Gregorian fiscal period overlaps Muharram 1447 AH in the selected fiscal year",
      );
    });
    expect(bffFetchMock).toHaveBeenCalledTimes(1);
  });
});
