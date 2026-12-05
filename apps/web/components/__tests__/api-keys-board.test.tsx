/**
 * PHASE-055 (W-91 — T-11, D-15) THE API-KEY MANAGER BOARD's component
 * tests (the tax-stamp-board pattern):
 *
 * - THE REGISTER TABLE renders the register VERBATIM (the DATA-SLOT law —
 *   the display prefix, the tier, the scopes count, the status ladder).
 * - THE ISSUE ACT posts the exact body (the privilege floor's own set)
 *   and the SHOW-ONCE reveal appears (INV-040 — the raw key exists
 *   exactly once on the response's face).
 * - THE TYPED REFUSAL renders with payload (the privilege floor named in
 *   the error's wording — API_SCOPE_PRIVILEGE_FLOOR).
 * - THE USAGE PANEL renders the engine's figures VERBATIM (the W-85
 *   counters' own DATA-SLOT read — never a client-side recomputation).
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { ApiKeyRegisterRow } from "../../lib/api-types";
import { ApiKeysBoard } from "../api-keys-board";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const bffFetchMock = vi.mocked(bffFetch);

beforeAll(() => {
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
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const ACTIVE_KEY: ApiKeyRegisterRow = {
  id: "key-1",
  keyNo: "AK-00001",
  keyPrefix: "erp_live_9fAb",
  name: "Zapier integration",
  nameAr: "تكامل Zapier",
  scopes: ["partners.read", "invoices.read"],
  rateLimitTier: "BUSINESS",
  expiresAt: null,
  lastUsedAt: null,
  status: "ACTIVE",
  revokedAt: null,
  revokedBy: null,
  rotatedTo: null,
  description: null,
  descriptionAr: null,
  createdAt: "2026-12-05T10:00:00.000Z",
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function resultError(
  code: string,
  message: string,
): { ok: false; status: number; error: { code: string; message: string }; retryAfterSeconds?: number } {
  return { ok: false, status: 422, error: { code, message }, retryAfterSeconds: undefined };
}

describe("PHASE-055 W-91 — the API-key manager board", () => {
  it("(a) the register table renders the register VERBATIM (the DATA-SLOT law)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <ApiKeysBoard
          locale="en"
          initialKeys={[ACTIVE_KEY]}
          keysError={null}
          canManage
          canRotate
          canManageScopes
          canManageAllowlists
          canViewUsage
          sessionPermissions={["partners.read", "invoices.read"]}
        />
      </ToastProvider>,
    );
    expect(screen.getByText("AK-00001")).toBeTruthy();
    expect(screen.getByText("Zapier integration")).toBeTruthy();
    expect(screen.getByText("erp_live_9fAb")).toBeTruthy();
    expect(screen.getByText("Business")).toBeTruthy();
    // The scopes count renders the register's own count (2), never a
    // client-side re-derivation.
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText("Active")).toBeTruthy();
  });

  it("(b) the issue act posts the exact body and the SHOW-ONCE reveal appears (INV-040)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <ApiKeysBoard
          locale="en"
          initialKeys={[]}
          keysError={null}
          canManage
          canRotate
          canManageScopes
          canManageAllowlists
          canViewUsage
          sessionPermissions={["partners.read", "invoices.read"]}
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Issue a key" }));
    const textboxes = screen.getAllByRole("textbox");
    // Dialog textboxes: [name, nameAr, description, descriptionAr, expiresAt].
    fireEvent.change(textboxes[0]!, { target: { value: "Warehouse sync" } });
    fireEvent.change(textboxes[4]!, { target: { value: "2027-12-31T23:59:59Z" } });
    // The scope picker: the privilege floor's own set (the available list
    // is sorted — invoices.read first).
    const checkboxes = screen.getAllByRole("checkbox");
    fireEvent.click(checkboxes[0]!);
    fireEvent.click(checkboxes[1]!);

    bffFetchMock.mockResolvedValueOnce(
      resultOk({
        rawKey: "erp_live_RAWKEYSHOWONCE001",
        key: {
          ...ACTIVE_KEY,
          id: "key-2",
          keyNo: "AK-00002",
          name: "Warehouse sync",
        },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Issue" }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("platform/api-keys", {
        method: "POST",
        body: {
          name: "Warehouse sync",
          scopes: ["invoices.read", "partners.read"],
          rateLimitTier: "BUSINESS",
          expiresAt: "2027-12-31T23:59:59Z",
        },
      });
    });
    // THE SHOW-ONCE REVEAL — the raw key's only surface.
    await waitFor(() => {
      expect(screen.getByText("erp_live_RAWKEYSHOWONCE001")).toBeTruthy();
    });
    expect(
      screen.getByText("Store the key now — it will never be shown again"),
    ).toBeTruthy();
  });

  it("(c) the typed refusal renders with payload (the privilege floor named in the wording)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <ApiKeysBoard
          locale="en"
          initialKeys={[]}
          keysError={null}
          canManage
          canRotate
          canManageScopes
          canManageAllowlists
          canViewUsage
          sessionPermissions={["partners.read"]}
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Issue a key" }));
    const textboxes = screen.getAllByRole("textbox");
    fireEvent.change(textboxes[0]!, { target: { value: "Too broad" } });
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);

    bffFetchMock.mockResolvedValueOnce(
      resultError(
        "API_SCOPE_PRIVILEGE_FLOOR",
        "scope invoices.read exceeds the issuing principal's own permissions",
      ) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Issue" }));
    await waitFor(() => {
      expect(
        screen.getByText("The scope exceeds the issuing principal's own permissions."),
      ).toBeTruthy();
    });
  });

  it("(d) the usage panel renders the engine's figures VERBATIM (the counters' DATA-SLOT read)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <ApiKeysBoard
          locale="en"
          initialKeys={[ACTIVE_KEY]}
          keysError={null}
          canManage
          canRotate
          canManageScopes
          canManageAllowlists
          canViewUsage
          sessionPermissions={["partners.read"]}
        />
      </ToastProvider>,
    );
    // Open the row-actions kebab (the keyboard path opens it in jsdom —
    // the trade-shipments precedent) and pick the usage panel. The usage
    // mock is armed BEFORE the click — openUsage's await rides it.
    bffFetchMock.mockResolvedValueOnce(
      resultOk({
        keyId: "key-1",
        tier: "BUSINESS",
        limits: { perMinute: 300, perHour: 5000 },
        windows: [
          { windowStart: "2026-12-05T10:07:00.000Z", windowSeconds: 60, callCount: 42 },
          { windowStart: "2026-12-05T10:00:00.000Z", windowSeconds: 3600, callCount: 511 },
        ],
      }),
    );
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const usageItem = await waitFor(() => screen.getByRole("menuitem", { name: "Usage" }));
    fireEvent.click(usageItem);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("platform/api-keys/key-1/usage");
    });
    // The engine's figures render VERBATIM — never a recomputed sum.
    await waitFor(() => {
      expect(screen.getByText("300")).toBeTruthy();
      expect(screen.getByText("5000")).toBeTruthy();
      expect(screen.getByText("42")).toBeTruthy();
      expect(screen.getByText("511")).toBeTruthy();
    });
  });

  it("(e) the AR parity renders Arabic-first", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <ApiKeysBoard
          locale="ar"
          initialKeys={[ACTIVE_KEY]}
          keysError={null}
          canManage
          canRotate
          canManageScopes
          canManageAllowlists
          canViewUsage
          sessionPermissions={["partners.read"]}
        />
      </ToastProvider>,
    );
    // The bilingual row renders the Arabic name (localizedName's law).
    expect(screen.getByText("تكامل Zapier")).toBeTruthy();
    expect(screen.getByText("الأعمال")).toBeTruthy();
    expect(screen.getByText("نشط")).toBeTruthy();
    expect(screen.getByText("مفاتيح الـ API")).toBeTruthy();
  });
});
