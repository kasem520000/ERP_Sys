import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { ScimTokenRowView } from "../../lib/api-types";
import { ScimTokensBoard } from "../scim-tokens-board";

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
  // jsdom lacks scrollIntoView too — Radix Select scrolls the selected
  // item into view on open (the analytics-compare pattern).
  if (!Element.prototype.scrollIntoView) {
    Object.defineProperty(Element.prototype, "scrollIntoView", { value: () => {}, writable: true, configurable: true });
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const ACTIVE_TOKEN: ScimTokenRowView = {
  id: "5c1a0e0e-0000-4000-8000-000000000001",
  name: "Okta SCIM",
  tokenPrefix: "erp_scim_abc123",
  rotatedFrom: null,
  expiresAt: null,
  lastUsedAt: "2026-12-08T10:30:00.000Z",
  revokedAt: null,
  createdAt: "2026-12-01T08:00:00.000Z",
};

const REVOKED_TOKEN: ScimTokenRowView = {
  ...ACTIVE_TOKEN,
  id: "5c1a0e0e-0000-4000-8000-000000000002",
  name: "Old token",
  tokenPrefix: "erp_scim_ddd999",
  rotatedFrom: "5c1a0e0e-0000-4000-8000-000000000001",
  revokedAt: "2026-12-05T08:00:00.000Z",
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function renderBoard(locale: "ar" | "en"): void {
  render(
    <ToastProvider>
      <ScimTokensBoard
        locale={locale}
        initialTokens={[ACTIVE_TOKEN, REVOKED_TOKEN]}
        tokensError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the SCIM token console", () => {
  it("(a) the register renders VERBATIM (the hashed-at-rest discipline — the prefix is the only display fragment)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    // The token prefixes render mono LTR; the raw material NEVER renders.
    expect(screen.getByText(/erp_scim_abc123/)).toBeTruthy();
    expect(screen.getByText(/erp_scim_ddd999/)).toBeTruthy();
    // The rotation lineage renders the predecessor's id.
    expect(screen.getByText("5c1a0e0e")).toBeTruthy();
    // The honest states.
    expect(screen.getByText("Active")).toBeTruthy();
    expect(screen.getByText("Revoked")).toBeTruthy();
    // The never-expiring state renders its own label.
    expect(screen.getAllByText("Never expires").length).toBeGreaterThan(0);
  });

  it("(b) THE ONE-TIME REVEAL — the issuance shows the raw token EXACTLY ONCE (the sealed-token law)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "Issue token" }));
    const nameInput = await screen.findByLabelText("Name");
    fireEvent.change(nameInput, { target: { value: "Okta SCIM 2" } });
    bffFetchMock.mockResolvedValueOnce(
      resultOk({
        token: ACTIVE_TOKEN,
        rawToken: "erp_scim_newrawtoken_256bits_base64url",
      }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Issue" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("identity/federation/scim/tokens", {
        method: "POST",
        body: { name: "Okta SCIM 2" },
      });
    });
    // THE ONE-TIME REVEAL renders the raw token + the law's wording.
    expect(
      await screen.findByText(/only its SHA-256 hash is stored/),
    ).toBeTruthy();
    expect(screen.getByText(/erp_scim_newrawtoken_256bits_base64url/)).toBeTruthy();
    // Closing the reveal ends the plaintext's life.
    fireEvent.click(screen.getByRole("button", { name: "I saved it" }));
    expect(screen.queryByText(/erp_scim_newrawtoken_256bits_base64url/)).toBeNull();
  });

  it("(c) the typed refusal renders on the issuance (the empty-name floor)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "Issue token" }));
    await screen.findByLabelText("Name");
    fireEvent.click(screen.getByRole("button", { name: "Issue" }));
    expect(await screen.findByText("Invalid input — please check the fields.")).toBeTruthy();
  });

  it("(d) the revoke confirm posts the honest terminal", async () => {
    bffFetchMock.mockResolvedValue(resultOk({ tokens: [] }) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Revoke" }));
    fireEvent.click(actItem);
    expect(await screen.findByText(/frozen evidence/)).toBeTruthy();
    bffFetchMock.mockResolvedValueOnce(resultOk({ revoked: true }) as never);
    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "identity/federation/scim/tokens/5c1a0e0e-0000-4000-8000-000000000001/revoke",
        { method: "POST", body: {} },
      );
    });
  });

  it("(e) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar");
    expect(screen.getByText("نشط")).toBeTruthy();
    expect(screen.getByText("ملغى")).toBeTruthy();
    expect(screen.getByText(/سجل الرموز/)).toBeTruthy();
  });
});
