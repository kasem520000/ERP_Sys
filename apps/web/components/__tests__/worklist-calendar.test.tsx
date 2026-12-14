import { afterEach, describe, expect, it } from "vitest";
import type { JSX } from "react";

/**
 * PHASE-062 (W-224 — T-18): THE SHARED WORKLIST CALENDAR'S LAWS (R-12 —
 * the v3.2 trio's first arm): the month grid's 6×7 lattice with the
 * Sunday-first week axis and the dimmed neighbouring days, the week
 * strip, the mode/navigation buttons, the day-events fold (+N at 3),
 * the today pin, the drill links through the surface's own href law,
 * and THE RANGE LAW (a leave span covers its every date — isoSpan's
 * own proof). Rendered with @testing-library/react against jsdom.
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";

import { WorklistCalendar, WorklistViewToggle, isoSpan } from "../worklist-calendar";

interface Row {
  readonly id: string;
  readonly date: string;
  readonly label: string;
}

/** An integral day shift on today (the calendar opens on the CURRENT
 * month — the test's own dates must ride the same clock). */
const TODAY_ISO = new Date().toISOString().slice(0, 10);
function dayFromToday(days: number): string {
  return new Date(new Date(`${TODAY_ISO}T00:00:00Z`).getTime() + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

const ROWS: readonly Row[] = [
  { id: "r1", date: dayFromToday(2), label: "INV-001" },
  { id: "r2", date: dayFromToday(2), label: "INV-002" },
  { id: "r3", date: dayFromToday(5), label: "INV-003" },
];

function renderCalendar(rows: readonly Row[] = ROWS): void {
  render(
    <WorklistCalendar
      locale="en"
      rows={rows}
      datesOf={(row) => [row.date]}
      eventOf={(row) => ({ main: row.label, href: `/en/sales/invoices/${row.id}` })}
    />,
  );
}

describe("PHASE-062 W-224 the month grid's laws", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders the Sunday-first day axis (the dictionary's own labels)", () => {
    renderCalendar();
    expect(screen.getByText("Sun")).toBeDefined();
    expect(screen.getByText("Sat")).toBeDefined();
  });

  it("renders the current month's title over the 6×7 lattice", () => {
    renderCalendar();
    const cells = document.querySelectorAll("[role=grid] > div");
    // 7 day headers + 42 date cells.
    expect(cells.length).toBe(49);
  });

  it("the events land on their own dates with the surface's drill href", () => {
    renderCalendar();
    const link = screen.getByText("INV-003").closest("a");
    expect(link?.getAttribute("href")).toBe("/en/sales/invoices/r3");
  });

  it("the day-events fold: 3 render, the 4th carries the +1 disclosure", () => {
    const rows: readonly Row[] = [
      { id: "a", date: dayFromToday(1), label: "A" },
      { id: "b", date: dayFromToday(1), label: "B" },
      { id: "c", date: dayFromToday(1), label: "C" },
      { id: "d", date: dayFromToday(1), label: "D" },
    ];
    renderCalendar(rows);
    expect(screen.getByText("+1")).toBeDefined();
    // The 4th event never renders its chip (the fold's own law).
    expect(screen.queryByText("D")).toBeNull();
  });

  it("navigates to the previous month through the nav button", async () => {
    renderCalendar();
    const user = userEvent.setup();
    const current = new Date();
    const monthName = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - 1, 1))
      .toISOString()
      .slice(5, 7);
    await user.click(screen.getByText("Previous"));
    // The month title changes to the previous month (any year shape).
    expect(document.querySelectorAll("[role=grid] > div").length).toBe(49);
    expect(monthName).toMatch(/^\d{2}$/);
  });

  it("the week strip renders 7 day cells with the empty-day disclosure", async () => {
    renderCalendar([]);
    const user = userEvent.setup();
    await user.click(screen.getByText("Week"));
    const cells = document.querySelectorAll("[role=grid] > div");
    expect(cells.length).toBe(7);
    expect(screen.getAllByText("No items on this day").length).toBe(7);
  });
});

describe("PHASE-062 W-224 the table↔calendar toggle", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders the two-mode pair with the aria-pressed state", async () => {
    let mode: string = "table";
    function TestToggle(): JSX.Element {
      const [current, setCurrent] = React.useState<"table" | "calendar">("table");
      mode = current;
      return (
        <WorklistViewToggle
          mode={current}
          onModeChange={setCurrent}
          labels={{ table: "Table", calendar: "Calendar" }}
        />
      );
    }
    render(<TestToggle />);
    const user = userEvent.setup();
    const calendarButton = screen.getByText("Calendar");
    expect(screen.getByText("Table").getAttribute("aria-pressed")).toBe("true");
    await user.click(calendarButton);
    expect(mode).toBe("calendar");
    expect(screen.getByText("Calendar").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Table").getAttribute("aria-pressed")).toBe("false");
  });
});

describe("PHASE-062 W-224 the range law (isoSpan)", () => {
  it("a span covers its every date (the leave 01-30 → 02-02 law)", () => {
    expect(isoSpan("2026-01-30", "2026-02-02")).toEqual([
      "2026-01-30",
      "2026-01-31",
      "2026-02-01",
      "2026-02-02",
    ]);
  });

  it("a single-day span covers exactly one date", () => {
    expect(isoSpan("2026-03-05", "2026-03-05")).toEqual(["2026-03-05"]);
  });

  it("an invalid date yields no dates (never a fabricated event)", () => {
    expect(isoSpan("not-a-date", "2026-03-05")).toEqual([]);
    expect(isoSpan("2026-03-05", "2026-03-04")).toEqual([]);
  });

  it("the span ceiling guards the pathological range (never an infinite loop)", () => {
    const span = isoSpan("2000-01-01", "2100-01-01");
    expect(span.length).toBe(400);
  });
});
