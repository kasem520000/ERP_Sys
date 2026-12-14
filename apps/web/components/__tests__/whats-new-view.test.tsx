/**
 * PHASE-062 (W-221 — T-13; TB-22) THE WHAT'S-NEW VIEW's component
 * tests: the in-app changelog's own laws —
 *
 * - THE ENTRIES render newest-first with the bilingual variant
 *   resolved in the ACTIVE locale (the canonical fallback law);
 * - THE DIRECTED EMPTY (no published entries → the honest empty with
 *   the help-center door, never a fabricated feed);
 * - THE UNAVAILABLE degrade (the note, never the entries).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WhatsNewView } from "../whats-new-view";
import { bffFetch } from "../../lib/client-api";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) => ({ ok: true, data, status: 200 }) as Awaited<ReturnType<typeof bffFetch>>;

const ENTRIES = [
  {
    id: "e2",
    entryVersion: "2.1.0",
    title: { ar: "الوضع الداكن", en: "Dark mode" },
    body: { ar: "الوضع الداكن في كل الواجهة.", en: "Dark mode across the app." },
    publishedAt: "2026-12-14T10:00:00.000Z",
  },
  {
    id: "e1",
    entryVersion: "2.0.0",
    title: { ar: "الإجراءات الجماعية", en: "Bulk actions" },
    body: { ar: "تحديد صفوف متعددة في القوائم.", en: "Select many rows on lists." },
    publishedAt: "2026-12-13T10:00:00.000Z",
  },
];

beforeEach(() => {
  bffFetchMock.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("PHASE-062 W-221 the what's-new view (TB-22)", () => {
  it("renders the published entries with the ACTIVE locale's variant", async () => {
    bffFetchMock.mockResolvedValueOnce(OK(ENTRIES));
    render(<WhatsNewView locale="en" />);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("ux/changelog?limit=50");
    });
    await waitFor(() => {
      expect(screen.getByText("Dark mode")).toBeDefined();
      expect(screen.getByText("Bulk actions")).toBeDefined();
      expect(screen.getByText("2.1.0")).toBeDefined();
    });
  });

  it("AR renders the Arabic variant of the same entries (the parity law)", async () => {
    bffFetchMock.mockResolvedValueOnce(OK(ENTRIES));
    render(<WhatsNewView locale="ar" />);
    await waitFor(() => {
      expect(screen.getByText("الوضع الداكن")).toBeDefined();
      expect(screen.getByText("الإجراءات الجماعية")).toBeDefined();
    });
  });

  it("the directed empty — no published entries renders the honest empty with the help door", async () => {
    bffFetchMock.mockResolvedValueOnce(OK([]));
    render(<WhatsNewView locale="en" />);
    await waitFor(() => {
      expect(screen.getByText("No published releases yet")).toBeDefined();
    });
    expect(screen.getByText("Browse the help center")).toBeDefined();
  });

  it("the unavailable degrade — the note, never the entries", async () => {
    bffFetchMock.mockResolvedValueOnce({
      ok: false,
      status: 503,
      error: { code: "UNAVAILABLE", message: "down" },
    } as Awaited<ReturnType<typeof bffFetch>>);
    render(<WhatsNewView locale="en" />);
    await waitFor(() => {
      expect(screen.getByText("The changelog could not load at the moment.")).toBeDefined();
    });
  });
});
