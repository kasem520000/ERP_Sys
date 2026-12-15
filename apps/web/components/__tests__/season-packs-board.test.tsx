import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-063 (W-236 — T-06, DF-02): THE SEASON PACKS BOARD'S LAWS — the
 * seasonal register's own management surface:
 *
 * - THE LIFECYCLE ACTION GATING (the frozen machine, rendered): a DRAFT
 *   pack offers ACTIVATE only; an ACTIVE pack offers ARCHIVE only; an
 *   ARCHIVED pack offers nothing (no way back — the board never renders
 *   a move the api's own SEASON_TRANSITIONS would refuse).
 * - THE PERMISSION FLOOR: an unpermissioned session (canManage false)
 *   renders NO act buttons — the absent affordance, never the
 *   enforcement (the api's RequirePermissions stays the real floor).
 * - THE HONEST REFRESH: every successful move re-reads the register
 *   through the SAME seam (the row's state is the api's own, never a
 *   local guess).
 * - THE FILTER LAW: a filter change re-runs the SAME filter set against
 *   the api (kind/status on the query) — never a client-side guess.
 * - THE 062 LIST FRAMEWORK: the column chooser composes (a hidden
 *   column leaves the table — the FD-02 hidden/order law).
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@erp/ui";

import { SeasonPacksBoard } from "../../components/season-packs-board";
import { bffFetch } from "../../lib/client-api";
import type { SeasonPackView } from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200, meta: undefined }) as Awaited<ReturnType<typeof bffFetch>>;
const FAIL = (status: number) =>
  ({ ok: false, status, error: { code: "X", message: "x" } }) as Awaited<
    ReturnType<typeof bffFetch>
  >;

function pack(overrides: Partial<SeasonPackView> = {}): SeasonPackView {
  return {
    id: "018f8000-0000-7000-8000-0000000000p1",
    name: "Ramadan 1447",
    nameAr: "رمضان ١٤٤٧",
    kind: "ramadan",
    windowStart: "2026-02-18",
    windowEnd: "2026-03-19",
    budgetTemplate: { lines: [] },
    shiftPattern: [null, null, null, null, null, null, null],
    status: "draft",
    note: null,
    noteAr: null,
    version: 1,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    profileCount: 2,
    ...overrides,
  };
}

const PACKS: readonly SeasonPackView[] = [
  pack(),
  pack({
    id: "018f8000-0000-7000-8000-0000000000p2",
    name: "Hajj 1447",
    kind: "hajj",
    windowStart: "2026-05-27",
    windowEnd: "2026-06-08",
    status: "active",
    profileCount: 5,
  }),
  pack({
    id: "018f8000-0000-7000-8000-0000000000p3",
    name: "Eid 1446",
    kind: "eid",
    windowStart: "2026-03-20",
    windowEnd: "2026-03-22",
    status: "archived",
    profileCount: 0,
  }),
];

/** The default read set: the saved-views read degrades (the plain
 * table) — the board's own 062-framework honest floor. */
function plainRoute(): void {
  bffFetchMock.mockImplementation(async () => FAIL(403));
}

function board(overrides: { packs?: readonly SeasonPackView[]; canManage?: boolean } = {}) {
  return render(
    <ToastProvider>
      <SeasonPacksBoard
        locale="ar"
        initialPacks={overrides.packs ?? PACKS}
        calendar="gregorian"
        canManage={overrides.canManage ?? true}
        accounts={[]}
        shiftTemplates={[]}
        sessionUserId="user-1"
      />
    </ToastProvider>,
  );
}

beforeAll(() => {
  // jsdom lacks pointer capture + scrollIntoView — Radix Select
  // needs both (the dsr-board / analytics-compare house pattern).
  if (!Element.prototype.hasPointerCapture) {
    Object.defineProperty(Element.prototype, "hasPointerCapture", {
      value: () => false,
      writable: true,
      configurable: true,
    });
  }
  if (!Element.prototype.setPointerCapture) {
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: () => {}, writable: true, configurable: true });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", { value: () => {}, writable: true, configurable: true });
  }
  if (!Element.prototype.scrollIntoView) {
    Object.defineProperty(Element.prototype, "scrollIntoView", { value: () => {}, writable: true, configurable: true });
  }
});

beforeEach(() => {
  bffFetchMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

/** The house Radix-select interaction (the statutory-profiles jsdom
 * law: the selects open on focus + Enter — never pointer capture). */
function openSelect(trigger: HTMLElement): void {
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
}

describe("PHASE-063 W-236 — the season packs board (the seasonal register)", () => {
  it("renders the register's own rows — name, kind, the DualDate window, the status, the profile count", () => {
    plainRoute();
    board();
    expect(screen.getByTestId("season-pack-row-018f8000-0000-7000-8000-0000000000p1")).toBeTruthy();
    const draftRow = screen.getByTestId("season-pack-row-018f8000-0000-7000-8000-0000000000p1");
    expect(draftRow.textContent).toContain("Ramadan 1447");
    expect(draftRow.textContent).toContain("رمضان");
    expect(draftRow.textContent).toContain("مسودة");
    expect(draftRow.textContent).toContain("2026-02-18");
    expect(draftRow.textContent).toContain("2");
    expect(screen.getByTestId("season-pack-row-018f8000-0000-7000-8000-0000000000p2").textContent).toContain(
      "نشطة",
    );
  });

  it("THE LIFECYCLE ACTION GATING — draft offers ACTIVATE only, active offers ARCHIVE only, archived offers NOTHING", () => {
    plainRoute();
    board();
    const draftId = "018f8000-0000-7000-8000-0000000000p1";
    const activeId = "018f8000-0000-7000-8000-0000000000p2";
    const archivedId = "018f8000-0000-7000-8000-0000000000p3";
    expect(screen.getByTestId(`season-pack-activate-${draftId}`)).toBeTruthy();
    expect(screen.queryByTestId(`season-pack-archive-${draftId}`)).toBeNull();
    expect(screen.getByTestId(`season-pack-archive-${activeId}`)).toBeTruthy();
    expect(screen.queryByTestId(`season-pack-activate-${activeId}`)).toBeNull();
    // The frozen machine's terminal state renders NO move — there is no
    // way back.
    expect(screen.queryByTestId(`season-pack-activate-${archivedId}`)).toBeNull();
    expect(screen.queryByTestId(`season-pack-archive-${archivedId}`)).toBeNull();
  });

  it("THE PERMISSION FLOOR — an unpermissioned session renders NO act buttons (the absent affordance, never the enforcement)", () => {
    plainRoute();
    board({ canManage: false });
    for (const id of PACKS.map((row) => row.id)) {
      expect(screen.queryByTestId(`season-pack-activate-${id}`)).toBeNull();
      expect(screen.queryByTestId(`season-pack-archive-${id}`)).toBeNull();
    }
  });

  it("THE HONEST REFRESH — an accepted activate confirm POSTs the audited move + re-reads the register", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.startsWith("analytics/views")) {
        return OK({ views: [] }) as never;
      }
      if (path.endsWith("/activate")) {
        return OK(pack()) as never;
      }
      return OK(PACKS) as never;
    });
    const user = userEvent.setup();
    board();
    await user.click(
      screen.getByTestId("season-pack-activate-018f8000-0000-7000-8000-0000000000p1"),
    );
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledTimes(3);
    });
    const activateCall = bffFetchMock.mock.calls.find(
      (entry) => typeof entry[0] === "string" && (entry[0] as string).endsWith("/activate"),
    );
    expect(activateCall?.[0]).toBe(
      "localization/season-packs/018f8000-0000-7000-8000-0000000000p1/activate",
    );
    expect(activateCall?.[1]).toEqual({ method: "POST" });
    // The refreshed register read (the honest refresh — the same seam).
    expect(
      bffFetchMock.mock.calls.some(
        (entry) => entry[0] === "localization/season-packs" && entry[1] === undefined,
      ),
    ).toBe(true);
  });

  it("a cancelled confirm NEVER posts the move", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    plainRoute();
    board();
    await user.click(
      screen.getByTestId("season-pack-activate-018f8000-0000-7000-8000-0000000000p1"),
    );
    expect(confirmSpy).toHaveBeenCalled();
    expect(bffFetchMock).toHaveBeenCalledTimes(1); // the saved-views degrade read only
  });

  it("THE FILTER LAW — a kind-filter change re-runs the SAME filter set against the api", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.startsWith("analytics/views")) {
        return OK({ views: [] }) as never;
      }
      return OK(PACKS) as never;
    });
    board();
    // The board's own kind filter (the form's own kind select carries
    // the same label — the filter renders first in the toolbar).
    const triggers = screen.getAllByRole("combobox", { name: "نوع الموسم" });
    openSelect(triggers[0]!);
    const option = (await screen.findAllByRole("option", { name: "رمضان" }))[0]!;
    fireEvent.click(option);
    await waitFor(() => {
      const call = bffFetchMock.mock.calls.find(
        (entry) =>
          typeof entry[0] === "string" && (entry[0] as string).startsWith("localization/season-packs?"),
      );
      expect(call).toBeDefined();
      expect(call?.[0]).toBe("localization/season-packs?kind=ramadan");
    });
  });

  it("THE 062 LIST FRAMEWORK — the column chooser's hidden law (a hidden column leaves the table)", async () => {
    plainRoute();
    const user = userEvent.setup();
    board();
    // The chooser's own toggle (the wrapper carries the testid — the
    // button inside is the toggle).
    await user.click(within(screen.getByTestId("column-chooser")).getByRole("button"));
    // Hide the kind column — one of five visible (the one-column floor
    // never triggers).
    await user.click(screen.getByRole("checkbox", { name: /إخفاء النوع/ }));
    const draftRow = screen.getByTestId("season-pack-row-018f8000-0000-7000-8000-0000000000p1");
    expect(draftRow.textContent).not.toContain("رمضان");
    expect(draftRow.textContent).toContain("Ramadan 1447");
  });
});
