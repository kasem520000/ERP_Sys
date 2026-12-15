import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import * as React from "react";

/**
 * PHASE-063 (W-232 — T-02, D-03): THE UMM AL-QURA INFO PANEL'S LAWS —
 * the settings surface renders the ummAlQuraCalendarInfo() payload
 * verbatim: the shipped range (Hijri + Gregorian + the counts), the
 * fully disclosed provenance (the tabular approximation + its
 * REQUIRES_VERIFICATION status chip), the official source link, and
 * the month-boundary edge policy — every honesty mechanism the phase
 * doc mandates, rendered (never narrated).
 */
import { HijriCalendarInfoPanel } from "../../components/hijri-calendar-info-panel";

describe("PHASE-063 W-232 the Umm al-Qura info panel (the settings/help disclosure surface)", () => {
  afterEach(() => cleanup());

  it("renders the shipped range with the year/month/day counts (the payload's own numbers)", () => {
    render(React.createElement(HijriCalendarInfoPanel, { locale: "en" }));
    const range = screen.getByTestId("hijri-info-range");
    expect(range.textContent).toContain("1340-01-01 … 1500-12-29 AH");
    expect(range.textContent).toContain("1921-09-04 … 2077-11-16 CE");
    expect(range.textContent).toContain("161");
    expect(range.textContent).toContain("1,932");
    expect(range.textContent).toContain("57,053");
  });

  it("renders the REQUIRES_VERIFICATION status chip + the provenance disclosure (the tabular approximation, stated as what it is)", () => {
    render(React.createElement(HijriCalendarInfoPanel, { locale: "en" }));
    const status = screen.getByTestId("hijri-info-status");
    expect(status.textContent).toContain("Requires verification");
    const provenance = screen.getByTestId("hijri-info-provenance");
    expect(provenance.textContent).toContain("tabular");
    expect(provenance.textContent).toContain("not a copy of the KACST publication");
  });

  it("renders the official source link (the authority by its own name, the register-discipline note on the title)", () => {
    render(React.createElement(HijriCalendarInfoPanel, { locale: "en" }));
    const source = screen.getByTestId("hijri-info-source");
    const link = within(source).getByRole("link");
    expect(link.getAttribute("href")).toBe("https://www.ummulqura.org.sa/");
    expect(link.textContent).toContain("Umm al-Qura");
    expect(link.getAttribute("title")).toContain(
      "research baseline flagged for confirmation",
    );
  });

  it("renders the month-boundary edge policy (the marker + the range refusal)", () => {
    render(React.createElement(HijriCalendarInfoPanel, { locale: "en" }));
    const policy = screen.getByTestId("hijri-info-edge-policy");
    expect(policy.textContent).toContain("REQUIRES_VERIFICATION marker");
    expect(policy.textContent).toContain("never guessed");
  });

  it("the AR arm — the panel renders by its own Arabic words (the AR-first law)", () => {
    render(React.createElement(HijriCalendarInfoPanel, { locale: "ar" }));
    expect(screen.getByText("تقويم أم القرى")).toBeTruthy();
    expect(screen.getByText("يتطلب التحقق")).toBeTruthy();
    const provenance = screen.getByTestId("hijri-info-provenance");
    expect(provenance.textContent).toContain("الجدولي");
    const source = screen.getByTestId("hijri-info-source");
    expect(within(source).getByRole("link").textContent).toContain("أم القرى");
  });
});
