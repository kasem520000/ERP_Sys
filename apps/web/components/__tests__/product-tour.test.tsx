/**
 * PHASE-062 (W-221 — T-13; TB-16) THE PRODUCT TOUR's component tests:
 * the spotlight engine's own laws —
 *
 * - THE AUTO-START: a never-dismissed tour opens; a dismissed tour
 *   (done OR skipped) never re-opens by itself (the persistence);
 * - THE STEP ENGINE: Next advances, Back returns, the progress counter
 *   renders VERBATIM;
 * - THE KEYBOARD FLOOR: Escape skips (the skipped state persists),
 *   Enter on the last step completes (the done state persists);
 * - THE DEGRADE FLOOR: a missing target renders the centered card —
 *   the tour never crashes on layout (jsdom's zero-rect world IS the
 *   proof surface here).
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ProductTour, tourState } from "../product-tour";

const STEPS = [
  { title: "Welcome step", body: "The intro." },
  { target: "nav", title: "The nav step", body: "The navigation." },
  { title: "The last step", body: "The close." },
];

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("PHASE-062 W-221 the product tour engine (TB-16)", () => {
  it("auto-starts for a never-dismissed tour and advances through the steps", async () => {
    render(<ProductTour locale="en" tourKey="probe" steps={STEPS} />);
    expect(await screen.findByText("Welcome step")).toBeDefined();
    expect(screen.getByText("Step 1 of 3")).toBeDefined();

    await act(async () => {
      fireEvent.click(screen.getByText("Next"));
    });
    expect(screen.getByText("The nav step")).toBeDefined();
    expect(screen.getByText("Step 2 of 3")).toBeDefined();

    // Back returns (the honest navigation).
    await act(async () => {
      fireEvent.click(screen.getByText("Back"));
    });
    expect(screen.getByText("Welcome step")).toBeDefined();
  });

  it("a dismissed tour never re-opens (the persistence law — done OR skipped)", async () => {
    const { unmount } = render(<ProductTour locale="en" tourKey="probe" steps={STEPS} />);
    expect(await screen.findByText("Welcome step")).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByText("Skip the tour"));
    });
    expect(screen.queryByText("Welcome step")).toBeNull();
    unmount();
    expect(tourState("probe")).toBe("skipped");

    // The re-mount honors the dismissal — never a second auto-start.
    render(<ProductTour locale="en" tourKey="probe" steps={STEPS} />);
    expect(screen.queryByText("Welcome step")).toBeNull();
  });

  it("THE KEYBOARD FLOOR — Escape skips, Enter on the last step completes", async () => {
    render(<ProductTour locale="en" tourKey="probe" steps={STEPS} />);
    expect(await screen.findByText("Welcome step")).toBeDefined();
    const card = screen.getByRole("document");
    await act(async () => {
      fireEvent.keyDown(card, { key: "Escape" });
    });
    expect(screen.queryByText("Welcome step")).toBeNull();
    expect(tourState("probe")).toBe("skipped");

    window.localStorage.clear();
    cleanup();
    render(<ProductTour locale="en" tourKey="probe2" steps={STEPS} />);
    expect(await screen.findByText("Welcome step")).toBeDefined();
    const card2 = screen.getByRole("document");
    await act(async () => {
      fireEvent.keyDown(card2, { key: "Enter" });
    });
    expect(screen.getByText("The nav step")).toBeDefined();
    const card3 = screen.getByRole("document");
    await act(async () => {
      fireEvent.keyDown(card3, { key: "Enter" });
    });
    const card4 = screen.getByRole("document");
    await act(async () => {
      fireEvent.keyDown(card4, { key: "Enter" });
    });
    expect(screen.queryByText("The last step")).toBeNull();
    expect(tourState("probe2")).toBe("done");
  });

  it("the dialog owns the a11y shape (role=dialog aria-modal + the label)", async () => {
    render(<ProductTour locale="en" tourKey="probe" steps={STEPS} />);
    expect(await screen.findByRole("dialog", { name: "Welcome step" })).toBeDefined();
  });

  it("AR renders the same engine in Arabic (the parity law)", async () => {
    render(<ProductTour locale="ar" tourKey="probe" steps={STEPS} />);
    expect(await screen.findByText("خطوة 1 من 3")).toBeDefined();
    expect(screen.getByText("التالي")).toBeDefined();
  });
});
