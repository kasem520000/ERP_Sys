import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import * as React from "react";

/**
 * PHASE-063 (W-232 — T-02, D-02/D-03; CR-33 DF-01): THE DUAL-CALENDAR
 * RENDERER'S OWN LAWS — the per-user preference rendering (gregorian
 * the current form verbatim · dual both lines · hijri the Hijri line
 * primary), the REQUIRES_VERIFICATION edge marker chip + the
 * official-source link wherever a Hijri date renders (month-boundary
 * days only), and the typed range refusal CAUGHT and rendered
 * honestly (the shipped range + the source — never a fabricated
 * conversion). Rendered with @testing-library/react against jsdom
 * (the numerals-picker precedent).
 */
import { DualDate } from "../../components/dual-date";

function renderDate(
  iso: string | null | undefined,
  calendar: "gregorian" | "hijri" | "dual" | undefined,
  datetime = false,
  locale: "ar" | "en" = "en",
) {
  return render(
    React.createElement(DualDate, { iso, calendar, locale, datetime }),
  );
}

describe("PHASE-063 W-232 the DualDate renderer", () => {
  afterEach(() => cleanup());

  it("(a) the 'gregorian' preference renders the record's own ISO verbatim — no Hijri line (the flag-off floor)", () => {
    renderDate("2026-12-15", "gregorian");
    expect(screen.getByText("2026-12-15")).toBeTruthy();
    expect(screen.queryByTestId("hijri-date-line")).toBeNull();
    expect(screen.queryByTestId("hijri-edge-marker")).toBeNull();
  });

  it("(b) the 'dual' preference renders BOTH lines — the Gregorian date + the Hijri companion (the D-02 DEFAULT)", () => {
    renderDate("2026-12-15", "dual");
    expect(screen.getByText("2026-12-15")).toBeTruthy();
    // 2026-12-15 = 5 Rajab 1448 AH in the SHIPPED TABULAR TABLE (the
    // mirror's own conversion — mid-month, so no marker).
    const hijriLine = screen.getByTestId("hijri-date-line");
    expect(within(hijriLine).getByText(/Rajab 1448هـ/)).toBeTruthy();
    expect(within(hijriLine).getByText("05 Rajab 1448هـ")).toBeTruthy();
    expect(screen.queryByTestId("hijri-edge-marker")).toBeNull();
  });

  it("(c) the 'hijri' preference renders the Hijri line PRIMARY (the Gregorian never lost — the sr-only line)", () => {
    renderDate("2026-12-15", "hijri");
    expect(screen.getByTestId("hijri-date-line")).toBeTruthy();
    expect(screen.queryByTestId("hijri-refusal-note")).toBeNull();
    // The Gregorian record string stays reachable for assistive tech
    // (the sr-only carrier — the record's own string is never lost).
    expect(screen.getByText("2026-12-15")).toBeTruthy();
  });

  it("(d) the AR arm — the canonical Arabic month name renders (the AR-first law)", () => {
    renderDate("2026-12-15", "dual", false, "ar");
    const hijriLine = screen.getByTestId("hijri-date-line");
    expect(within(hijriLine).getByText(/رجب 1448هـ/)).toBeTruthy();
    expect(within(hijriLine).getByText("05 رجب 1448هـ")).toBeTruthy();
  });

  it("(e) a month-boundary day carries the REQUIRES_VERIFICATION chip + the OFFICIAL-SOURCE link (the marker renders wherever a Hijri date renders)", () => {
    // 2021-04-13 = 1 Ramadan 1442 — the cross-verified public anchor,
    // a month's 1st: the edge marker must render.
    renderDate("2021-04-13", "dual");
    expect(screen.getByTestId("hijri-edge-marker").textContent).toContain(
      "Requires verification",
    );
    const source = screen.getByRole("link", { name: "Official source" });
    expect(source.getAttribute("href")).toBe("https://www.ummulqura.org.sa/");
    expect(source.getAttribute("target")).toBe("_blank");
  });

  it("(f) a month's LAST day carries the marker too (both edges — the first and the last day)", () => {
    // 2021-05-12 = 30 Ramadan 1442 in the SHIPPED TABULAR TABLE (the
    // month's last day — the API spec's own pin: the tabular Ramadan
    // 1442 runs 2021-04-13 … 2021-05-12, 30 days; the real-world
    // 29-day span is the documented ±1-day divergence class).
    renderDate("2021-05-12", "dual");
    expect(screen.getByTestId("hijri-edge-marker")).toBeTruthy();
  });

  it("(g) the typed range refusal is CAUGHT and rendered honestly — the shipped range + the official source, never a fabricated conversion", () => {
    renderDate("1900-01-01", "dual");
    // The Gregorian record string still renders (the fiscal floor).
    expect(screen.getByText("1900-01-01")).toBeTruthy();
    const refusal = screen.getByTestId("hijri-refusal-note");
    expect(refusal.textContent).toContain("1921-09-04 … 2077-11-16");
    expect(refusal.textContent).toContain("1340-01-01 … 1500-12-29 AH");
    expect(
      within(refusal).getByRole("link", { name: "Official source" }),
    ).toBeTruthy();
    // NEVER a fabricated Hijri line for the refused date.
    expect(screen.queryByTestId("hijri-date-line")).toBeNull();
  });

  it("(h) a null/empty value renders the honest dash — never a fabricated date", () => {
    const { container } = renderDate(null, "dual");
    expect(container.textContent).toBe("—");
  });

  it("(i) the datetime arm — the Gregorian side renders the house medium date+time form and the Hijri companion rides beside it", () => {
    renderDate("2026-12-15T08:15:00Z", "dual", true);
    // The Gregorian datetime renders through the shared formatDateTime
    // (the medium form in the page locale — the house form, unchanged).
    expect(screen.getByText(/Dec 15, 2026/)).toBeTruthy();
    expect(screen.getByTestId("hijri-date-line")).toBeTruthy();
    // The Hijri companion rides the DATE plane (2026-12-15 = 5 Rajab 1448).
    expect(within(screen.getByTestId("hijri-date-line")).getByText(/Rajab 1448هـ/)).toBeTruthy();
  });
});
