import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-063 (W-236 — T-06, DF-02): THE SEASON PACK CREATE FORM'S LAWS —
 * the seasonal register's own authoring editor:
 *
 * - THE DERIVATION READOUT (the Umm al-Qura single source): the kind +
 *   AH read renders the derived Gregorian window through the DUAL-DATE
 *   discipline + the REQUIRES_VERIFICATION disclosure VERBATIM (the
 *   payload's own note — the tabular approximation can diverge near
 *   month boundaries); applying it only fills the two inputs.
 * - THE CUSTOM FLOOR: a custom-kind window is NEVER derived (the
 *   domain's own law — the owner types it); the honest note renders.
 * - THE REFUSAL: a failed derivation read surfaces the honest error —
 *   never a fabricated window.
 * - THE PAYLOAD LAW: the create act posts the pack's own shape — the
 *   budget template lines + the 7-entry pattern (a day-off slot
 *   carries null, the 045 applyRotation contract verbatim).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { SeasonPackForm } from "../../components/season-pack-form";
import { bffFetch } from "../../lib/client-api";
import type { SeasonWindowSuggestion } from "../../lib/api-types";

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

/** Ramadan 1447 AH — the Umm al-Qura tabular table's own derived window
 * (the step-1 domain suite's pinned row). */
const RAMADAN_1447: SeasonWindowSuggestion = {
  kind: "ramadan",
  ah: 1447,
  startIso: "2026-02-18",
  endIso: "2026-03-19",
  lengthDays: 30,
  source: "umm-alqura-tabular",
  hijriMonth: { ah: 1447, month: 9, nameEn: "Ramadan", nameAr: "رمضان" },
  requiresVerification: true,
  noteEn:
    "Derived from the shipped Umm al-Qura tabular table (hijriMonthBounds) — a tabular approximation that can diverge from official moon-sighting announcements near month boundaries; verify against the official source before locking the window.",
  noteAr:
    "مشتق من جدول أم القرى الجدولي المشحون (hijriMonthBounds) — تقديرٌ جدولي قد يختلف عن إعلانات رؤية الهلال الرسمية قرب حدود الشهور؛ تحقّق من المصدر الرسمي قبل تثبيت النافذة.",
};

function form() {
  return render(
    <SeasonPackForm locale="ar" calendar="dual" accounts={[]} shiftTemplates={[]} />,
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

describe("PHASE-063 W-236 — the season pack create form (the authoring editor)", () => {
  it("THE DERIVATION READOUT — the derived window renders with the REQUIRES_VERIFICATION disclosure + the Hijri month + the length", async () => {
    bffFetchMock.mockResolvedValueOnce(OK(RAMADAN_1447));
    const user = userEvent.setup();
    form();
    await user.click(screen.getByRole("button", { name: "اشتقاق النافذة" }));
    const suggestion = await screen.findByTestId("season-window-suggestion");
    expect(suggestion.textContent).toContain("2026-02-18");
    expect(suggestion.textContent).toContain("2026-03-19");
    expect(suggestion.textContent).toContain("30 يوماً");
    expect(suggestion.textContent).toContain("رمضان");
    // The disclosure rides VERBATIM (the payload's own AR note).
    expect(screen.getByTestId("season-window-disclosure").textContent).toContain(
      "تقديرٌ جدولي قد يختلف عن إعلانات رؤية الهلال الرسمية",
    );
    expect(screen.getByTestId("season-window-verification").textContent).toContain(
      "يتطلب التحقق",
    );
  });

  it("APPLYING the derived window fills the two window inputs (the owner stays the author)", async () => {
    bffFetchMock.mockResolvedValueOnce(OK(RAMADAN_1447));
    const user = userEvent.setup();
    form();
    await user.click(screen.getByRole("button", { name: "اشتقاق النافذة" }));
    await user.click(
      await screen.findByRole("button", { name: "تطبيق النافذة المشتقة" }),
    );
    expect(
      (screen.getByTestId("season-pack-window-start") as HTMLInputElement).value,
    ).toBe("2026-02-18");
    expect(
      (screen.getByTestId("season-pack-window-end") as HTMLInputElement).value,
    ).toBe("2026-03-19");
  });

  it("THE CUSTOM FLOOR — a custom-kind window is never derived (the honest note, no readout)", async () => {
    form();
    openSelect(screen.getByRole("combobox", { name: "نوع الموسم" }));
    const option = (await screen.findAllByRole("option", { name: "مخصص" }))[0]!;
    fireEvent.click(option);
    expect(screen.getByText(/النافذة المخصصة لا تُشتق أبداً/)).toBeTruthy();
    expect(screen.queryByTestId("season-window-suggestion")).toBeNull();
    expect(screen.queryByRole("button", { name: "اشتقاق النافذة" })).toBeNull();
    expect(bffFetchMock).not.toHaveBeenCalled();
  });

  it("THE REFUSAL — a failed derivation read surfaces the honest error, never a fabricated window", async () => {
    bffFetchMock.mockResolvedValueOnce(FAIL(400));
    const user = userEvent.setup();
    form();
    await user.click(screen.getByRole("button", { name: "اشتقاق النافذة" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("تعذّر اشتقاق النافذة");
    });
    expect(screen.queryByTestId("season-window-suggestion")).toBeNull();
  });

  it("THE PAYLOAD LAW — the create act posts the pack's own shape (the template lines + the 7-entry pattern with null day-off slots)", async () => {
    bffFetchMock.mockResolvedValueOnce(
      OK({
        id: "p-new",
        name: "رمضان ١٤٤٧",
        nameAr: null,
        kind: "ramadan",
        windowStart: "2026-02-18",
        windowEnd: "2026-03-19",
        budgetTemplate: { lines: [] },
        shiftPattern: [null, null, null, null, null, null, null],
        status: "draft",
        note: null,
        noteAr: null,
        version: 1,
        createdAt: "2026-12-15T00:00:00Z",
        updatedAt: "2026-12-15T00:00:00Z",
        profileCount: 0,
      }),
    );
    const user = userEvent.setup();
    form();
    // The required field's label carries the star — the regex is the
    // honest selector.
    await user.type(screen.getByLabelText(/الاسم \(إنجليزي\)/), "Ramadan 1447");
    await user.type(screen.getByLabelText(/الاسم \(عربي\)/), "رمضان ١٤٤٧");
    // The window inputs (the raw date inputs — the house form law).
    fireEvent.change(screen.getByTestId("season-pack-window-start"), {
      target: { value: "2026-02-18" },
    });
    fireEvent.change(screen.getByTestId("season-pack-window-end"), {
      target: { value: "2026-03-19" },
    });
    // One template line (the manual-id fallback — the accounts picker
    // register was unavailable): account a-1, amount 40000.
    const accountInput = screen.getAllByLabelText("الحساب")[0]!;
    await user.type(accountInput, "a-1");
    const amountInput = screen.getAllByLabelText("المبلغ")[0]!;
    await user.type(amountInput, "40000");
    await user.click(screen.getByRole("button", { name: "إنشاء الحزمة" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledTimes(1);
    });
    const [path, init] = bffFetchMock.mock.calls[0]!;
    expect(path).toBe("localization/season-packs");
    const body = (init as { body: Record<string, unknown> }).body;
    expect(body).toMatchObject({
      name: "Ramadan 1447",
      nameAr: "رمضان ١٤٤٧",
      kind: "ramadan",
      windowStart: "2026-02-18",
      windowEnd: "2026-03-19",
      budgetTemplate: { lines: [{ accountId: "a-1", amount: "40000" }] },
      shiftPattern: [null, null, null, null, null, null, null],
    });
    expect(screen.getByRole("status").textContent).toContain("تم إنشاء الحزمة (مسودة)");
  });
});
