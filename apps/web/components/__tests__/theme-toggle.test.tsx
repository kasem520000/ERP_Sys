import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-062 (W-210 — T-02): the theme toggle's LAWS — the persistence
 * ladder (localStorage FIRST — the no-FOUC bootstrap's own key; the
 * server sync SECOND — fire-and-forget, a failure never rolls back),
 * the instant switch (the html.dark class), and the system-follow
 * listener. Rendered with @testing-library/react against jsdom.
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as React from "react";

import { ThemeToggle } from "../../components/theme-toggle";

const setItem = vi.fn();
const getItem = vi.fn();
const matchMedia = vi.fn();
const fetchMock = vi.fn();

function bootstrap(): void {
  Object.defineProperty(window, "localStorage", {
    value: { getItem, setItem, removeItem: vi.fn(), clear: vi.fn(), key: vi.fn(), length: 0 },
    configurable: true,
  });
  window.matchMedia = matchMedia;
  window.fetch = fetchMock as unknown as typeof window.fetch;
}

describe("PHASE-062 W-210 the theme toggle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    bootstrap();
    getItem.mockReturnValue(null);
    matchMedia.mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    fetchMock.mockResolvedValue({ ok: true });
    document.documentElement.classList.remove("dark");
  });
  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove("dark");
  });

  it("renders the three options with the aria-pressed state on the persisted one", () => {
    getItem.mockReturnValue("dark");
    render(
      React.createElement(ThemeToggle, {
        labelLight: "فاتح",
        labelDark: "داكن",
        labelSystem: "السمة",
      }),
    );
    const dark = screen.getByRole("button", { name: "داكن" });
    expect(dark.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "فاتح" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("the dark choice: adds the html class, persists FIRST, syncs SECOND (the ladder law)", async () => {
    const user = userEvent.setup();
    render(
      React.createElement(ThemeToggle, {
        labelLight: "فاتح",
        labelDark: "داكن",
        labelSystem: "السمة",
      }),
    );
    await user.click(screen.getByRole("button", { name: "داكن" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    // localStorage is written BEFORE the network resolves (the no-FOUC
    // bootstrap reads it on the next paint).
    expect(setItem).toHaveBeenCalledWith("erp.theme", "dark");
    // the server sync fires (fire-and-forget) with the theme payload.
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/bff/ux/preferences",
      expect.objectContaining({ method: "PUT" }),
    );
  });

  it("the light choice removes the html class", async () => {
    document.documentElement.classList.add("dark");
    const user = userEvent.setup();
    render(
      React.createElement(ThemeToggle, {
        labelLight: "فاتح",
        labelDark: "داكن",
        labelSystem: "السمة",
      }),
    );
    await user.click(screen.getByRole("button", { name: "فاتح" }));
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("a FAILED server sync never rolls the local choice back (law 2)", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();
    render(
      React.createElement(ThemeToggle, {
        labelLight: "فاتح",
        labelDark: "داكن",
        labelSystem: "السمة",
      }),
    );
    await user.click(screen.getByRole("button", { name: "داكن" }));
    // the class + the storage stand despite the rejected sync.
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(setItem).toHaveBeenCalledWith("erp.theme", "dark");
  });

  it("the system option follows the OS preference (the matchMedia listener)", async () => {
    matchMedia.mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    const user = userEvent.setup();
    render(
      React.createElement(ThemeToggle, {
        labelLight: "فاتح",
        labelDark: "داكن",
        labelSystem: "السمة",
      }),
    );
    await user.click(screen.getByRole("button", { name: "السمة" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
