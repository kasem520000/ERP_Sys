/**
 * PHASE-058 (W-147 — T-14, D-21) THE SSO CONFIGURATION BOARD's component
 * tests (the payment-webhook-console pattern):
 *
 * - THE REGISTER renders VERBATIM (the DATA-SLOT law — the config numbers,
 *   the protocols, the verified domains render as recorded).
 * - THE CREATE DIALOG posts the protocol-payload XOR (the SAML metadata
 *   import) and prepends the new row.
 * - THE TYPED REFUSAL renders on the create (the metadata-required floor).
 * - THE LADDER ACT (the test-this-configuration button) posts to the
 *   act suffix and replaces the row.
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { SsoConfigRowView } from "../../lib/api-types";
import { SsoConfigsBoard } from "../sso-configs-board";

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

const DRAFT_SAML: SsoConfigRowView = {
  id: "c1a1e0e0-0000-4000-8000-000000000001",
  configNo: "SSO-2026-000001",
  name: "Corp IdP",
  nameAr: null,
  protocol: "SAML",
  status: "DRAFT",
  oidcDiscoveryUrl: null,
  oidcClientId: null,
  attributeMapping: {},
  jitRules: {},
  verifiedDomains: ["corp.example", "example.com"],
  displayOrder: 10,
  hasSealedSecret: true,
  createdAt: "2026-12-09T08:00:00.000Z",
  updatedAt: "2026-12-09T08:00:00.000Z",
  version: 1,
};

const ACTIVE_OIDC: SsoConfigRowView = {
  ...DRAFT_SAML,
  id: "c1a1e0e0-0000-4000-8000-000000000002",
  configNo: "SSO-2026-000002",
  name: "Okta",
  protocol: "OIDC",
  status: "ACTIVE",
  oidcDiscoveryUrl: "https://okta.example/.well-known/openid-configuration",
  oidcClientId: "client-abc",
  verifiedDomains: ["okta.example"],
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function renderBoard(locale: "ar" | "en", rows: readonly SsoConfigRowView[]): void {
  render(
    <ToastProvider>
      <SsoConfigsBoard
        locale={locale}
        initialConfigs={rows}
        configsError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the SSO configuration board", () => {
  it("(a) the register renders VERBATIM (the DATA-SLOT law)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", [DRAFT_SAML, ACTIVE_OIDC]);
    // The config numbers + the protocols render as the contract surface.
    expect(screen.getByText("SSO-2026-000001")).toBeTruthy();
    expect(screen.getByText("SSO-2026-000002")).toBeTruthy();
    expect(screen.getAllByText("SAML").length).toBeGreaterThan(0);
    expect(screen.getAllByText("OIDC").length).toBeGreaterThan(0);
    // The verified domains render mono LTR as recorded.
    expect(screen.getByText("corp.example, example.com")).toBeTruthy();
    expect(screen.getByText("okta.example")).toBeTruthy();
    // The ladder states.
    expect(screen.getByText("Draft")).toBeTruthy();
    expect(screen.getByText("Active")).toBeTruthy();
  });

  it("(b) the create dialog posts the SAML metadata import and prepends the row", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", []);
    fireEvent.click(screen.getByRole("button", { name: "New configuration" }));
    const nameInput = await screen.findByLabelText("Name");
    fireEvent.change(nameInput, { target: { value: "Corp IdP" } });
    // The protocol defaults to SAML; paste the metadata.
    const metadataInput = screen.getByLabelText("IdP metadata XML");
    fireEvent.change(metadataInput, { target: { value: "<EntityDescriptor>…</EntityDescriptor>" } });
    bffFetchMock.mockResolvedValueOnce(resultOk(DRAFT_SAML) as never);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("identity/federation/sso", {
        method: "POST",
        body: {
          name: "Corp IdP",
          protocol: "SAML",
          samlMetadata: "<EntityDescriptor>…</EntityDescriptor>",
        },
      });
    });
    await waitFor(() => {
      expect(screen.getByText("SSO-2026-000001")).toBeTruthy();
    });
  });

  it("(c) the typed refusal renders on the create (the SAML metadata floor)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", []);
    fireEvent.click(screen.getByRole("button", { name: "New configuration" }));
    const nameInput = await screen.findByLabelText("Name");
    fireEvent.change(nameInput, { target: { value: "Corp IdP" } });
    // SAML selected but the metadata left empty.
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(
      await screen.findByText("A SAML configuration requires the IdP metadata XML."),
    ).toBeTruthy();
  });

  it("(d) the ladder act (the test-this-configuration button) posts to the act suffix", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", [DRAFT_SAML]);
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() =>
      screen.getByRole("menuitem", { name: "Test configuration" }),
    );
    fireEvent.click(actItem);
    // The confirm dialog renders the deliberate-act body.
    expect(await screen.findByText(/The harness binds against the real provider/)).toBeTruthy();
    bffFetchMock.mockResolvedValueOnce(
      resultOk({ ...DRAFT_SAML, status: "VERIFIED" }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "identity/federation/sso/c1a1e0e0-0000-4000-8000-000000000001/test",
        { method: "POST", body: {} },
      );
    });
    await waitFor(() => {
      expect(screen.getByText("Verified")).toBeTruthy();
    });
  });

  it("(e) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar", [DRAFT_SAML, ACTIVE_OIDC]);
    expect(screen.getByText("مسودة")).toBeTruthy();
    expect(screen.getByText("نشط")).toBeTruthy();
    expect(screen.getByText(/سجل مزودي الهوية/)).toBeTruthy();
  });
});
