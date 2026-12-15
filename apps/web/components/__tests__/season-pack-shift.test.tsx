import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-063 (W-236 — T-06, DF-02): THE SEASONAL SHIFT PATTERN'S LAWS —
 * the pack card's shift tab (the pattern authoring + the apply plane):
 *
 * - THE PATTERN READOUT: the 7 slots render in the 045 engine's own
 *   ISO order (Monday…Sunday), each the shift template's own label or
 *   the rostered day off.
 * - THE UN-AUTHORED FLOOR: the shipped all-days-off DEFAULT pattern
 *   (never authored) renders the honest note and the apply stays
 *   refused client-side too (the api's own typed SeasonShiftPatternError
 *   — the seam's floor, never a whole window of guessed day-off
 *   cells).
 * - THE IN-STATE AUTHORING: a PURE shiftPattern patch PATCHes the pack
 *   (the only non-draft edit the frozen machine admits — the roster's
 *   live working config).
 * - THE APPLY: the employee act POSTs the 045 engine's own payload;
 *   the engine's own stats render verbatim (cells written · MANUAL
 *   preserved · window days).
 * - THE ARCHIVED FLOOR: an archived pack's pattern is read-only (the
 *   honest note, no authoring, no apply).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { SeasonPackShift } from "../../components/season-pack-shift";
import { bffFetch } from "../../lib/client-api";
import type {
  EmployeeListRow,
  HrShiftRow,
  SeasonPackView,
} from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200, meta: undefined }) as Awaited<ReturnType<typeof bffFetch>>;
const FAIL = (status: number) =>
  ({ ok: false, status, error: { code: "X", message: "x" } }) as Awaited<
    ReturnType<typeof bffFetch>
  >;

const SHIFT: HrShiftRow = {
  id: "018f8000-0000-7000-8000-0000000000s1",
  code: "RAM-SHIFT",
  name: "Ramadan shift",
  nameAr: "مناوبة رمضان",
  startTime: "10:00",
  endTime: "18:00",
  graceMinutes: 10,
  breakMinutes: 30,
  isNight: false,
  active: true,
  note: null,
  noteAr: null,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
};

const EMPLOYEE: EmployeeListRow = {
  id: "018f8000-0000-7000-8000-0000000000e1",
  code: "EMP-1",
  name: "Ahmed Ali",
  nameAr: "أحمد علي",
  nationalIdMasked: null,
  hireDate: "2026-01-01",
  terminationDate: null,
  terminationReason: null,
  contractType: "FULL_TIME",
  basicSalary: "5000.0000",
  salaryStructureId: null,
  branchId: null,
  costCenterId: null,
  projectId: null,
  bankMasked: { name: null, ibanTail: null, accountTail: null },
  status: "ACTIVE",
  note: null,
  noteAr: null,
  createdAt: "2026-12-01T00:00:00Z",
} as unknown as EmployeeListRow;

function pack(overrides: Partial<SeasonPackView> = {}): SeasonPackView {
  return {
    id: "018f8000-0000-7000-8000-0000000000p1",
    name: "Ramadan 1447",
    nameAr: "رمضان ١٤٤٧",
    kind: "ramadan",
    windowStart: "2026-02-18",
    windowEnd: "2026-03-19",
    budgetTemplate: { lines: [] },
    // An AUTHORED pattern: Monday…Friday on the shift, the weekend off.
    shiftPattern: [
      SHIFT.id,
      SHIFT.id,
      SHIFT.id,
      SHIFT.id,
      SHIFT.id,
      null,
      null,
    ],
    status: "active",
    note: null,
    noteAr: null,
    version: 1,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    profileCount: 1,
    ...overrides,
  };
}

function shift(overrides: { pack?: SeasonPackView; canManage?: boolean } = {}) {
  return render(
    <SeasonPackShift
      locale="ar"
      pack={overrides.pack ?? pack()}
      shiftTemplates={[SHIFT]}
      employees={[EMPLOYEE]}
      canManage={overrides.canManage ?? true}
    />,
  );
}

/** The house Radix-select interaction (the statutory-profiles jsdom
 * law: the selects open on focus + Enter — never pointer capture). */
function openSelect(trigger: HTMLElement): void {
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
}

beforeAll(() => {
  // jsdom lacks pointer capture + scrollIntoView — Radix Select
  // needs both (the dsr-board / analytics-compare house pattern).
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
  if (!Element.prototype.scrollIntoView) {
    Object.defineProperty(Element.prototype, "scrollIntoView", { value: () => {}, writable: true, configurable: true });
  }
});

beforeEach(() => {
  bffFetchMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PHASE-063 W-236 — the seasonal shift pattern (the 045 roster engine's apply plane)", () => {
  it("THE PATTERN READOUT — the 7 slots render in the engine's own ISO order (the shift + the day off)", () => {
    shift();
    const readout = screen.getByTestId("season-shift-readout");
    expect(readout.textContent).toContain("الاثنين");
    expect(readout.textContent).toContain("الأحد");
    expect(readout.textContent).toContain("RAM-SHIFT");
    expect(readout.textContent).toContain("مناوبة رمضان");
    expect(screen.getByTestId("season-shift-slot-5").textContent).toContain("يوم راحة");
    expect(screen.getByTestId("season-shift-slot-6").textContent).toContain("يوم راحة");
    // The authored pattern is NOT the un-authored floor.
    expect(screen.queryByText(/النمط غير مؤلَّف/)).toBeNull();
  });

  it("THE UN-AUTHORED FLOOR — the all-days-off default renders the note + the apply stays refused (the seam's own floor)", () => {
    shift({ pack: pack({ shiftPattern: [null, null, null, null, null, null, null] }) });
    expect(screen.getByText(/النمط غير مؤلَّف/)).toBeTruthy();
    const apply = screen.getByRole("button", { name: "تطبيق النمط" });
    expect((apply as HTMLButtonElement).disabled).toBe(true);
  });

  it("THE IN-STATE AUTHORING — a PURE shiftPattern patch PATCHes the pack (the only non-draft edit the frozen machine admits)", async () => {
    bffFetchMock.mockResolvedValueOnce(OK(pack()));
    const user = userEvent.setup();
    shift();
    // Author Monday on the shift (the edit's own act) — the slot's
    // select carries the weekday label.
    openSelect(screen.getByRole("combobox", { name: "الثلاثاء" }));
    const option = (await screen.findAllByRole("option", { name: /RAM-SHIFT/ }))[0]!;
    fireEvent.click(option);
    await user.click(screen.getByRole("button", { name: "حفظ النمط" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledTimes(1);
    });
    const [path, init] = bffFetchMock.mock.calls[0]!;
    expect(path).toBe(`localization/season-packs/${pack().id}`);
    expect(init).toEqual({
      method: "PATCH",
      // bffFetch stringifies the body itself — the component passes the
      // raw object (the client-api seam's own law).
      body: {
        shiftPattern: [SHIFT.id, SHIFT.id, SHIFT.id, SHIFT.id, SHIFT.id, null, null],
      },
    });
  });

  it("THE APPLY — the employee act POSTs the engine's own payload + the stats render verbatim", async () => {
    bffFetchMock.mockResolvedValueOnce(
      OK({ cellsWritten: 30, manualPreserved: 1, days: 30 }),
    );
    const user = userEvent.setup();
    shift();
    await user.click(screen.getByRole("checkbox", { name: /EMP-1/ }));
    await user.click(screen.getByRole("button", { name: "تطبيق النمط" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledTimes(1);
    });
    const [path, init] = bffFetchMock.mock.calls[0]!;
    expect(path).toBe(`localization/season-packs/${pack().id}/shift-pattern`);
    const body = (init as { body: Record<string, unknown> }).body;
    expect(body).toEqual({ employeeIds: [EMPLOYEE.id] });
    const result = await screen.findByTestId("season-shift-result");
    expect(result.textContent).toContain("30");
    // The engine's own MANUAL-preservation stat rides the result.
    expect(result.textContent).toContain("خلايا محفوظة (يدوية)");
  });

  it("THE TYPED REFUSAL — a refused apply surfaces the honest error, never a guessed roster", async () => {
    bffFetchMock.mockResolvedValueOnce(FAIL(403));
    const user = userEvent.setup();
    shift();
    await user.click(screen.getByRole("checkbox", { name: /EMP-1/ }));
    await user.click(screen.getByRole("button", { name: "تطبيق النمط" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("فشلت العملية (403)");
    });
    expect(screen.queryByTestId("season-shift-result")).toBeNull();
  });

  it("THE ARCHIVED FLOOR — an archived pack's pattern is read-only (the note, no authoring, no apply)", () => {
    shift({ pack: pack({ status: "archived" }) });
    expect(screen.getByText(/الحزمة مؤرشفة — النمط للعرض فقط/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "حفظ النمط" })).toBeNull();
    expect(screen.queryByRole("button", { name: "تطبيق النمط" })).toBeNull();
  });
});
