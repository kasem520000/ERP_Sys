/**
 * PHASE-057 (W-127 — T-12; D-10) THE SAVED-VIEWS PANEL's component specs
 * (the acceptance #6 "at least three list surfaces" arm's own face):
 *
 * - THE PER-USER ISOLATION read renders (own + explicitly shared rows;
 *   the own/shared badges);
 * - THE APPLY ACT ONLY WRITES THE URL (D-10: router.push carries the
 *   saved params — the panel never touches a board's own state);
 * - THE SAVE ACT posts the current URL filter set with the explicit
 *   share flag;
 * - THE HONEST HIDE: a 403 (the feature flag) renders NO panel;
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { SavedViewRowView } from "../../lib/api-types";
import { SavedViewsPanel, savedViewParams } from "../saved-views-panel";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: pushMock }),
}));

const bffFetchMock = vi.mocked(bffFetch);

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  pushMock.mockClear();
});

function ok<T>(data: T): { ok: true; data: T; status: number } {
  return { ok: true, data, status: 200 };
}

const SESSION = {
  user: { id: "5f5f5f5f-0000-4000-8000-00000000005f", email: "a@t", fullName: "A", locale: "ar" },
  activeTenantId: "57575757-5757-5757-5757-575757575757",
  memberships: [],
  permissions: [],
};

const OWN_VIEW: SavedViewRowView = {
  id: "11111111-1111-4111-8111-111111111115",
  userId: SESSION.user.id,
  surfaceKey: "audit.review",
  name: "Logins only",
  filters: { action: "user.login", limit: "200" },
  shared: false,
  columns: {},
  sort: [],
  isDefault: false,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  version: 1,
};

const SHARED_VIEW: SavedViewRowView = {
  id: "11111111-1111-4111-8111-111111111116",
  userId: "5f5f5f5f-0000-4000-8000-00000000006f",
  surfaceKey: "audit.review",
  name: "Team watch",
  filters: { action: "permission.denied", limit: "100" },
  shared: true,
  columns: {},
  sort: [],
  isDefault: false,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  version: 1,
};

describe("PHASE-057 W-127 — the saved-views panel (the list surfaces)", () => {
  it("THE UNTRUSTED-ROW NARROWING: only the string-valued entries join the applied URL params", () => {
    expect(
      savedViewParams({ action: "user.login", limit: "200", junk: 42, nested: { x: 1 }, skip: null }),
    ).toEqual({ action: "user.login", limit: "200" });
  });

  it("renders the register (the own + the explicitly shared rows — the per-user isolation read)", async () => {
    bffFetchMock.mockResolvedValueOnce(
      ok({ views: [OWN_VIEW, SHARED_VIEW] }) as never,
    );
    render(
      <ToastProvider>
        <SavedViewsPanel
          locale="en"
          surfaceKey="audit.review"
          basePath="/audit"
          currentParams={{ limit: "200" }}
          session={SESSION}
        />
      </ToastProvider>,
    );
    expect(await screen.findByText("Logins only")).toBeTruthy();
    expect(screen.getByText("Team watch")).toBeTruthy();
    expect(screen.getByText("Yours")).toBeTruthy();
    expect(screen.getByText("Shared")).toBeTruthy();
    expect(bffFetchMock).toHaveBeenCalledWith(
      "analytics/views?surfaceKey=audit.review",
    );
  });

  it("THE APPLY ACT ONLY WRITES THE URL (D-10: router.push carries the saved params — never the board)", async () => {
    bffFetchMock.mockResolvedValueOnce(ok({ views: [OWN_VIEW] }) as never);
    render(
      <ToastProvider>
        <SavedViewsPanel
          locale="en"
          surfaceKey="audit.review"
          basePath="/audit"
          currentParams={{ limit: "200" }}
          session={SESSION}
        />
      </ToastProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Apply" }));
    expect(pushMock).toHaveBeenCalledWith(
      "/en/audit?action=user.login&limit=200",
    );
  });

  it("THE SAVE ACT posts the current URL filter set with the explicit share flag", async () => {
    bffFetchMock.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (init?.method === "POST") {
        return ok(OWN_VIEW);
      }
      void path;
      return ok({ views: [] });
    });
    render(
      <ToastProvider>
        <SavedViewsPanel
          locale="en"
          surfaceKey="audit.review"
          basePath="/audit"
          currentParams={{ action: "user.login", limit: "200" }}
          session={SESSION}
        />
      </ToastProvider>,
    );
    fireEvent.change(await screen.findByLabelText("View name"), {
      target: { value: "Logins only" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Save the view" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("analytics/views", {
        method: "POST",
        body: JSON.stringify({
          surfaceKey: "audit.review",
          name: "Logins only",
          filters: { action: "user.login", limit: "200" },
          shared: true,
        }),
      });
    });
  });

  it("THE HONEST HIDE: a 403 (the feature flag / the plane's gates) renders NO panel", async () => {
    bffFetchMock.mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: { code: "FORBIDDEN", message: "forbidden" },
    } as never);
    const { container } = render(
      <ToastProvider>
        <SavedViewsPanel
          locale="en"
          surfaceKey="audit.review"
          basePath="/audit"
          currentParams={{ limit: "200" }}
          session={SESSION}
        />
      </ToastProvider>,
    );
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalled();
    });
    expect(container.querySelector("section")).toBeNull();
  });

  it("THE AR PARITY renders Arabic-first", async () => {
    bffFetchMock.mockResolvedValueOnce(ok({ views: [OWN_VIEW] }) as never);
    render(
      <ToastProvider>
        <SavedViewsPanel
          locale="ar"
          surfaceKey="audit.review"
          basePath="/audit"
          currentParams={{ limit: "200" }}
          session={SESSION}
        />
      </ToastProvider>,
    );
    expect(await screen.findByText("المشاهدات المحفوظة")).toBeTruthy();
    expect(screen.getByText("لكم")).toBeTruthy();
    expect(screen.getByRole("button", { name: "تطبيق" })).toBeTruthy();
  });
});
