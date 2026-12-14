/**
 * PHASE-062 (W-221 — T-13; TB-15) THE FIRST-TEN-MINUTES CHECKLIST's
 * component tests:
 *
 * - THE TRIO LOADS the caller's own state and renders the three acts
 *   verbatim with the directed links on the PENDING acts only;
 * - THE DONE ACTS render their stamps and never a link (the trio's
 *   own law: a done act never re-nags);
 * - THE ALL-DONE fold — completedAt renders the celebratory one-liner
 *   with the dismiss affordance, never the list;
 * - THE HONEST DEGRADE — an unreachable register renders the note,
 *   never a fabricated trio.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OnboardingChecklistCard } from "../onboarding-checklist-card";
import { bffFetch } from "../../lib/client-api";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) => ({ ok: true, data, status: 200 }) as Awaited<ReturnType<typeof bffFetch>>;
const FAIL = { ok: false as const, status: 503, error: { code: "UNAVAILABLE", message: "down" } };

const ZERO = {
  itemCreated: false,
  itemCompletedAt: null,
  invoicePosted: false,
  invoiceCompletedAt: null,
  reportRun: false,
  reportCompletedAt: null,
  completedAt: null,
};

beforeEach(() => {
  bffFetchMock.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("PHASE-062 W-221 the first-ten-minutes checklist (TB-15)", () => {
  it("loads the caller's own trio and renders the three acts with the directed links", async () => {
    bffFetchMock.mockResolvedValueOnce(OK(ZERO));
    render(<OnboardingChecklistCard locale="en" />);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("ux/onboarding/checklist");
    });
    await waitFor(() => {
      expect(screen.getByText("Create your first item")).toBeDefined();
      expect(screen.getByText("Post your first invoice")).toBeDefined();
      expect(screen.getByText("Run your first report")).toBeDefined();
    });
    // The directed links (TB-07 — every pending act opens its surface).
    const links = screen.getAllByText("Start");
    expect(links).toHaveLength(3);
    expect(screen.queryByText("Step {n} of {total}")).toBeNull();
  });

  it("the DONE acts render their stamps, never a link", async () => {
    bffFetchMock.mockResolvedValueOnce(
      OK({
        ...ZERO,
        itemCreated: true,
        itemCompletedAt: "2026-12-14T09:00:00.000Z",
      }),
    );
    render(<OnboardingChecklistCard locale="en" />);
    await waitFor(() => {
      expect(screen.getByText("Post your first invoice")).toBeDefined();
    });
    const links = screen.queryAllByText("Start");
    expect(links).toHaveLength(2);
  });

  it("the ALL-DONE fold renders the celebratory one-liner with the dismiss affordance, never the list", async () => {
    bffFetchMock.mockResolvedValueOnce(
      OK({
        itemCreated: true,
        itemCompletedAt: "2026-12-14T09:00:00.000Z",
        invoicePosted: true,
        invoiceCompletedAt: "2026-12-14T09:05:00.000Z",
        reportRun: true,
        reportCompletedAt: "2026-12-14T09:10:00.000Z",
        completedAt: "2026-12-14T09:10:00.000Z",
      }),
    );
    render(<OnboardingChecklistCard locale="en" />);
    await waitFor(() => {
      expect(screen.getByText("Your first ten minutes are complete — well done!")).toBeDefined();
    });
    expect(screen.queryByText("Create your first item")).toBeNull();
    expect(screen.getByText("Hide")).toBeDefined();
  });

  it("the honest degrade — an unreachable register renders the note, never a fabricated trio", async () => {
    bffFetchMock.mockResolvedValueOnce(FAIL);
    render(<OnboardingChecklistCard locale="en" />);
    await waitFor(() => {
      expect(
        screen.getByText("The checklist could not load at the moment — you can continue and come back."),
      ).toBeDefined();
    });
    expect(screen.queryByText("Create your first item")).toBeNull();
  });
});
