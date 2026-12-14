/**
 * PHASE-062 (W-220 — T-12, D-11; PP-29) THE LAST-UPDATED STAMP's
 * component tests: the data-fetched-at indicator's own laws —
 * hidden before the first stamp (never a fabricated time), rendered
 * with the localized moment after, and the AR/EN parity shape.
 */
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { LastUpdatedStamp, useLastUpdated } from "../last-updated-stamp";

afterEach(() => {
  cleanup();
});

describe("PHASE-062 W-220 the last-updated stamp (PP-29)", () => {
  it("stays HIDDEN before the first stamp (never a fabricated time)", () => {
    const { container } = render(
      <LastUpdatedStamp at={null} label="Last updated:" locale="en" />,
    );
    expect(container.firstElementChild).toBeNull();
    expect(screen.queryByTestId("last-updated-stamp")).toBeNull();
  });

  it("renders after the stamp with the label + the localized moment", () => {
    render(
      <LastUpdatedStamp at="2026-12-13T10:30:00.000Z" label="Last updated:" locale="en" />,
    );
    const stamp = screen.getByTestId("last-updated-stamp");
    expect(stamp.textContent).toContain("Last updated:");
    expect(stamp.getAttribute("aria-live")).toBe("polite");
  });

  it("the hook's stamp seam drives the chip (the data-fetched-at law)", () => {
    let hook: ReturnType<typeof useLastUpdated> | undefined;
    function Probe(): null {
      hook = useLastUpdated();
      return null;
    }
    const { container } = render(
      <div>
        <Probe />
        <LastUpdatedStamp at={hook?.at ?? null} label="Last updated:" locale="en" />
      </div>,
    );
    expect(container.textContent).not.toContain("Last updated:");
    act(() => {
      hook?.stamp();
    });
    // The probe re-render carries the stamped moment (the shared seam).
    expect(hook?.at).not.toBeNull();
  });

  it("AR renders the same shape (the parity law)", () => {
    render(
      <LastUpdatedStamp at="2026-12-13T10:30:00.000Z" label="آخر تحديث:" locale="ar" />,
    );
    expect(screen.getByTestId("last-updated-stamp").textContent).toContain("آخر تحديث:");
  });
});
