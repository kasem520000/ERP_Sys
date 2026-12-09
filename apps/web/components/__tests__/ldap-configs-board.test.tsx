import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { LdapConfigRowView } from "../../lib/api-types";
import { LdapConfigsBoard } from "../ldap-configs-board";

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

const DRAFT_PROFILE: LdapConfigRowView = {
  id: "e2b2f0f0-0000-4000-8000-000000000001",
  configNo: "LDAP-2026-000001",
  name: "Corp directory",
  nameAr: null,
  host: "ldap.corp.example",
  port: 636,
  useLdaps: true,
  bindDn: "cn=erp,ou=services,dc=corp,dc=example",
  searchBase: "ou=people,dc=corp,dc=example",
  userFilter: "(objectClass=inetOrgPerson)",
  groupFilters: [],
  groupRoleMap: {},
  attributeMap: {},
  syncCron: "0 */4 * * *",
  status: "DRAFT",
  lastSyncAt: null,
  lastSyncStatus: null,
  lastSyncError: null,
  hasSealedCredentials: true,
  createdAt: "2026-12-09T08:00:00.000Z",
  updatedAt: "2026-12-09T08:00:00.000Z",
  version: 1,
};

const FAILED_PROFILE: LdapConfigRowView = {
  ...DRAFT_PROFILE,
  id: "e2b2f0f0-0000-4000-8000-000000000002",
  configNo: "LDAP-2026-000002",
  name: "Backup directory",
  host: "ldap2.corp.example",
  bindDn: "cn=erp2,ou=services,dc=corp,dc=example",
  status: "ACTIVE",
  lastSyncAt: "2026-12-09T05:15:00.000Z",
  lastSyncStatus: "FAILED",
  lastSyncError: "connect ECONNREFUSED 10.0.0.9:636",
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function renderBoard(locale: "ar" | "en"): void {
  render(
    <ToastProvider>
      <LdapConfigsBoard
        locale={locale}
        initialConfigs={[DRAFT_PROFILE, FAILED_PROFILE]}
        configsError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the LDAP connector board", () => {
  it("(a) the register renders VERBATIM (the DATA-SLOT law — the DNs, filters, cron render mono; the honest sync state rides the failed row)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    // The config numbers + the connection URIs render as recorded.
    expect(screen.getByText("LDAP-2026-000001")).toBeTruthy();
    expect(screen.getByText("LDAP-2026-000002")).toBeTruthy();
    expect(screen.getByText("ldaps://ldap.corp.example:636")).toBeTruthy();
    expect(screen.getByText("ldaps://ldap2.corp.example:636")).toBeTruthy();
    // The bind DN renders mono LTR VERBATIM.
    expect(screen.getByText("cn=erp,ou=services,dc=corp,dc=example")).toBeTruthy();
    // The honest sync state: the FAILED row's own badge renders (the
    // never-synced DRAFT row carries no badge — its own honest state).
    expect(screen.getByText("Sync failed")).toBeTruthy();
    // The ladder states.
    expect(screen.getByText("Draft")).toBeTruthy();
    expect(screen.getByText("Active")).toBeTruthy();
  });

  it("(b) the create dialog posts the profile (the credentials sealed at the service)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New profile" }));
    const nameInput = await screen.findByLabelText("Name");
    fireEvent.change(nameInput, { target: { value: "Corp directory" } });
    fireEvent.change(screen.getByLabelText("Host"), { target: { value: "ldap.corp.example" } });
    fireEvent.change(screen.getByLabelText("Port"), { target: { value: "636" } });
    fireEvent.change(screen.getByLabelText("Bind DN"), {
      target: { value: "cn=erp,ou=services,dc=corp,dc=example" },
    });
    fireEvent.change(screen.getByLabelText("Bind password"), { target: { value: "s3cret" } });
    fireEvent.change(screen.getByLabelText("Search base"), {
      target: { value: "ou=people,dc=corp,dc=example" },
    });
    fireEvent.change(screen.getByLabelText("User filter"), {
      target: { value: "(objectClass=inetOrgPerson)" },
    });
    bffFetchMock.mockResolvedValueOnce(resultOk(DRAFT_PROFILE) as never);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("identity/federation/ldap", {
        method: "POST",
        body: {
          name: "Corp directory",
          host: "ldap.corp.example",
          port: 636,
          useLdaps: false,
          bindDn: "cn=erp,ou=services,dc=corp,dc=example",
          bindPassword: "s3cret",
          searchBase: "ou=people,dc=corp,dc=example",
          userFilter: "(objectClass=inetOrgPerson)",
          syncCron: "0 */4 * * *",
        },
      });
    });
  });

  it("(c) the typed refusal renders on the create (the missing floors)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New profile" }));
    await screen.findByLabelText("Name");
    // All the required fields left empty.
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Invalid input — please check the fields.")).toBeTruthy();
  });

  it("(d) THE RUN-NOW SYNC posts to the server-side act (the server-side-only law)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebabs = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" });
    kebabs[1]!.focus();
    fireEvent.keyDown(kebabs[1]!, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Sync now" }));
    fireEvent.click(actItem);
    expect(
      await screen.findByText(/SAME server-side implementation/),
    ).toBeTruthy();
    bffFetchMock.mockResolvedValueOnce(resultOk(FAILED_PROFILE) as never);
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "identity/federation/ldap/e2b2f0f0-0000-4000-8000-000000000002/sync",
        { method: "POST", body: {} },
      );
    });
  });

  it("(e) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar");
    expect(screen.getByText("مسودة")).toBeTruthy();
    expect(screen.getByText("نشط")).toBeTruthy();
    expect(screen.getByText("فشلت المزامنة")).toBeTruthy();
    expect(screen.getByText(/تعمل في الخادم فقط/)).toBeTruthy();
  });
});
