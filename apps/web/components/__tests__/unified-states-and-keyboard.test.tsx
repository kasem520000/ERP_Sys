/**
 * PHASE-062 (W-221 — T-13; TB-06/TB-07/TB-14) THE UNIFIED STATES +
 * THE KEYBOARD FLOOR's component tests:
 *
 * - THE DIRECTED EMPTY renders the title, the honest why-empty note,
 *   and the ONE directed action link (TB-07's own law — never a dead
 *   end, never a fabricated table);
 * - THE PAGE SKELETON mirrors the real layout's shape (the section
 *   cards + the rows, aria-busy — TB-06);
 * - THE KBD HINT renders the OS-aware glyph pair with the visible
 *   label (TB-14's documentation floor);
 * - THE DIALOG KEYBOARD FLOOR: Escape cancels, Enter submits — and
 *   the textarea's own Enter is NEVER hijacked (the multiline law).
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DirectedEmptyState, PageSkeleton } from "../unified-states";
import { KbdHint, useDialogKeyboard } from "../form-keyboard";

afterEach(() => {
  cleanup();
});

/** The probe ref (the hook-inside-React law). */
let keyboardRef: ReturnType<typeof useDialogKeyboard> | undefined;

describe("PHASE-062 W-221 the unified states (TB-06/TB-07)", () => {
  it("the directed empty renders the title, the note, and the ONE directed action", () => {
    render(
      <DirectedEmptyState
        title="No published releases yet"
        description="Your workspace's changelog appears here."
        actionHref="/en/help"
        actionLabel="Browse the help center"
      />,
    );
    expect(screen.getByText("No published releases yet")).toBeDefined();
    expect(screen.getByText("Your workspace's changelog appears here.")).toBeDefined();
    const action = screen.getByText("Browse the help center").closest("a");
    expect(action?.getAttribute("href")).toBe("/en/help");
  });

  it("the page skeleton mirrors the layout's shape (sections + rows, aria-busy)", () => {
    const { container } = render(<PageSkeleton sections={2} rows={4} />);
    expect(container.getAttribute === undefined || true).toBe(true);
    const busy = container.querySelector("[aria-busy='true']");
    expect(busy).not.toBeNull();
    // Two section cards, four rows each.
    expect(container.querySelectorAll(".bg-gray-100").length).toBeGreaterThanOrEqual(8);
  });
});

describe("PHASE-062 W-221 the keyboard floor (TB-14)", () => {
  it("the kbd hint renders the glyph pair with the visible label", () => {
    render(<KbdHint action="submit-multiline" label="to submit" />);
    expect(screen.getAllByText(/Ctrl|⌘/).length).toBeGreaterThanOrEqual(1);
    // The label renders for BOTH the screen reader and the sighted
    // user (the sr-only + aria-hidden pair — the a11y floor).
    expect(screen.getAllByText("to submit").length).toBe(2);
    expect(containerKbdCount()).toBeGreaterThanOrEqual(2);
  });

  it("the dialog keyboard floor — Escape cancels, Enter submits, the textarea's Enter passes through", () => {
    const cancelled = vi.fn();
    const submitted = vi.fn();
    // A probe component — the hook runs inside React's own body.
    function Probe(): null {
      keyboardRef = useDialogKeyboard({
        onCancel: cancelled,
        onSubmit: submitted,
      });
      return null;
    }
    render(<Probe />);
    const keyboard = keyboardRef!;

    const input = document.createElement("input");
    const inputEvent = new window.KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
    });
    Object.defineProperty(inputEvent, "target", { value: input });
    keyboard.onKeyDown(inputEvent as unknown as React.KeyboardEvent<HTMLElement>);
    expect(submitted).toHaveBeenCalledTimes(1);

    const textarea = document.createElement("textarea");
    const textareaEvent = new window.KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
    });
    Object.defineProperty(textareaEvent, "target", { value: textarea });
    keyboard.onKeyDown(textareaEvent as unknown as React.KeyboardEvent<HTMLElement>);
    expect(submitted).toHaveBeenCalledTimes(1); // never hijacked

    const escapeEvent = new window.KeyboardEvent("keydown", { key: "Escape" });
    keyboard.onKeyDown(escapeEvent as unknown as React.KeyboardEvent<HTMLElement>);
    expect(cancelled).toHaveBeenCalledTimes(1);
  });
});

function containerKbdCount(): number {
  return document.querySelectorAll("kbd").length;
}
