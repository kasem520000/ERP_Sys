/**
 * PHASE-062 (W-221 — T-13; TB-17/UX-03) THE HELP CENTER's component
 * tests: the searchable topic registry's own laws —
 *
 * - THE REGISTRY renders the full list with the directed deep links
 *   (every topic opens its surface — TB-07's law);
 * - THE LOCALE-AWARE SEARCH narrows by the ACTIVE dictionary text
 *   (the query hits title/body in the active locale);
 * - THE NO-RESULTS directed empty (the reset door + the
 *   report-a-problem hint, never a dead end);
 * - THE REGISTRY ITSELF (help-topics): every id unique, every key
 *   present in BOTH dictionaries (the parity law's own floor).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { dictionaries } from "../../i18n/dictionaries";
import { HELP_TOPICS, filterHelpTopics } from "../help-topics";
import { HelpCenterView } from "../help-center-view";

afterEach(() => {
  cleanup();
});

describe("PHASE-062 W-221 the help topics registry (the one source)", () => {
  it("every topic id is unique", () => {
    const ids = HELP_TOPICS.map((topic) => topic.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every topic's keys exist in BOTH dictionaries (the parity floor)", () => {
    for (const topic of HELP_TOPICS) {
      expect(typeof dictionaries.en[topic.titleKey]).toBe("string");
      expect(typeof dictionaries.en[topic.bodyKey]).toBe("string");
      expect(typeof dictionaries.ar[topic.titleKey]).toBe("string");
      expect(typeof dictionaries.ar[topic.bodyKey]).toBe("string");
    }
  });

  it("the search narrows by the ACTIVE locale's text (a broad query hits nothing it should not)", () => {
    const narrowed = filterHelpTopics(HELP_TOPICS, dictionaries.en, "dark");
    expect(narrowed.length).toBeGreaterThan(0);
    expect(narrowed.every((t) => t.id === "theme" || t.tags.includes("dark"))).toBe(true);
    // The Arabic query narrows the SAME registry through its own text.
    const arabic = filterHelpTopics(HELP_TOPICS, dictionaries.ar, "الوضع الداكن");
    expect(arabic.length).toBeGreaterThan(0);
  });

  it("the empty query returns the full registry", () => {
    expect(filterHelpTopics(HELP_TOPICS, dictionaries.en, "")).toHaveLength(HELP_TOPICS.length);
  });
});

describe("PHASE-062 W-221 the help center view (TB-17/UX-03)", () => {
  it("renders the full registry with the directed deep links", async () => {
    render(<HelpCenterView locale="en" />);
    await waitFor(() => {
      expect(screen.getByText("Navigation & shortcuts")).toBeDefined();
    });
    const links = screen.getAllByText("Open");
    expect(links).toHaveLength(HELP_TOPICS.length);
  });

  it("the search narrows the rendered list", async () => {
    render(<HelpCenterView locale="en" />);
    await waitFor(() => {
      expect(screen.getByText("Navigation & shortcuts")).toBeDefined();
    });
    const search = document.getElementById("help-search") as HTMLInputElement | null;
    expect(search).not.toBeNull();
    if (search !== null) {
      // The Input's onValueChange rides React's change event.
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
      setter?.call(search, "payslip");
      search.dispatchEvent(new window.Event("input", { bubbles: true }));
      await waitFor(() => {
        expect(screen.getByText("Printing & templates")).toBeDefined();
        expect(screen.queryByText("Navigation & shortcuts")).toBeNull();
      });
    }
  });

  it("the no-results state is the directed empty, never a dead end", async () => {
    render(<HelpCenterView locale="en" />);
    const search = document.getElementById("help-search") as HTMLInputElement | null;
    expect(search).not.toBeNull();
    if (search !== null) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
      setter?.call(search, "zzzz-no-such-topic");
      search.dispatchEvent(new window.Event("input", { bubbles: true }));
      await waitFor(() => {
        expect(screen.getByText("No matching topics")).toBeDefined();
      });
      expect(screen.getByText("Reset the search")).toBeDefined();
    }
  });
});
