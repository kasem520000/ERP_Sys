import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-063 (W-232 — T-02, D-02; CR-33 DF-01): the calendar picker's
 * LAWS — the per-user preference's STORAGE surface (the PUT
 * ux/preferences self-plane with { calendar }), the saved feedback,
 * the typed refusal, and the honest D-02 render note (the Hijri
 * calendar is a display layer only — the fiscal periods stay
 * Gregorian). The numerals picker's own family, verbatim shape.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";

import { CalendarPicker } from "../../components/calendar-picker";
import { bffFetch } from "../../lib/client-api";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200 }) as Awaited<ReturnType<typeof bffFetch>>;
const FAIL = (status: number) =>
  ({ ok: false, status, error: { code: "X", message: "x" } }) as Awaited<
    ReturnType<typeof bffFetch>
  >;

const labels = {
  title: "التقويم المعروض",
  gregorian: "ميلادي",
  hijri: "هجري",
  dual: "مزدوج",
  saved: "تم حفظ تفضيل التقويم",
  renderNote: "التقويم الهجري طبقة عرض فقط؛ الفترات المحاسبية تبقى ميلادية.",
  groupLabel: "التقويم المعروض",
};

describe("PHASE-063 W-232 the calendar picker", () => {
  beforeEach(() => {
    bffFetchMock.mockReset();
  });
  afterEach(() => cleanup());

  it("renders the THREE options with the aria-pressed state on the stored preference (the column's DEFAULT is 'dual')", () => {
    render(
      React.createElement(CalendarPicker, { initial: "dual", labels }),
    );
    expect(
      screen.getByRole("button", { name: "مزدوج" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen.getByRole("button", { name: "ميلادي" }).getAttribute("aria-pressed"),
    ).toBe("false");
    expect(
      screen.getByRole("button", { name: "هجري" }).getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("choosing an option STORES the preference through the preferences self-plane", async () => {
    bffFetchMock.mockResolvedValueOnce(OK(null));
    const user = userEvent.setup();
    render(React.createElement(CalendarPicker, { initial: "dual", labels }));
    await user.click(screen.getByRole("button", { name: "هجري" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledTimes(1);
    });
    const firstCall = bffFetchMock.mock.calls[0];
    expect(firstCall?.[0]).toBe("ux/preferences");
    expect(firstCall?.[1]).toEqual({
      method: "PUT",
      body: { calendar: "hijri" },
    });
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe("تم حفظ تفضيل التقويم");
    });
  });

  it("surfaces the typed refusal (the self-plane's own honest shape)", async () => {
    bffFetchMock.mockResolvedValueOnce(FAIL(422));
    const user = userEvent.setup();
    render(React.createElement(CalendarPicker, { initial: "gregorian", labels }));
    await user.click(screen.getByRole("button", { name: "مزدوج" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain("422");
    });
  });

  it("carries the honest D-02 boundary note (the Hijri calendar is a display layer only — the fiscal periods stay Gregorian)", () => {
    render(React.createElement(CalendarPicker, { initial: "dual", labels }));
    expect(
      screen.getByText("التقويم الهجري طبقة عرض فقط؛ الفترات المحاسبية تبقى ميلادية."),
    ).toBeTruthy();
  });
});
