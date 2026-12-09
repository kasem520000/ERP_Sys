import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { SignatureRequestRowView } from "../../lib/api-types";
import { SignatureBoard } from "../signature-board";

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

const REQUEST: SignatureRequestRowView = {
  id: "6d7e8f9a-0000-4000-8000-000000000001",
  requestNo: "SG-2026-000001",
  docType: "DOCUMENT",
  docRef: "7e8f9a0b-0000-4000-8000-0000000000ee",
  docLabel: "Q4 consolidated statements",
  documentHash: "a".repeat(64),
  signerType: "USER",
  signerUserId: "8f9a0b1c-0000-4000-8000-0000000000ff",
  signerPartnerContactId: null,
  signerName: "Layla Odeh",
  signerEmail: "layla@example.com",
  status: "SENT",
  authorityRuleNo: "SA-2026-000001",
  authorityCheckedAt: "2026-12-09T08:00:00.000Z",
  authorityOutcome: "PASS",
  expiresAt: "2026-12-30T08:00:00.000Z",
  completedAt: null,
  notes: null,
  createdAt: "2026-12-09T08:00:00.000Z",
  updatedAt: "2026-12-09T08:00:00.000Z",
  version: 1,
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function renderBoard(locale: "ar" | "en"): void {
  render(
    <ToastProvider>
      <SignatureBoard
        locale={locale}
        initialRequests={[REQUEST]}
        requestsError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the e-signature board", () => {
  it("(a) the register renders VERBATIM (the hash prefix + the authority record)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    expect(screen.getByText("SG-2026-000001")).toBeTruthy();
    expect(screen.getByText("Q4 consolidated statements")).toBeTruthy();
    expect(screen.getByText(/^a{16}…$/)).toBeTruthy();
    expect(screen.getByText("Layla Odeh")).toBeTruthy();
    // The authority record (the W-146 binding's own evidence).
    expect(screen.getByText("PASS")).toBeTruthy();
    expect(screen.getByText("SA-2026-000001")).toBeTruthy();
    expect(screen.getByText("SENT")).toBeTruthy();
  });

  it("(b) THE APPEND-ONLY VIEWER renders the events ledger VERBATIM (no edit, no delete)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "View events" }));
    bffFetchMock.mockResolvedValueOnce(
      resultOk({
        ...REQUEST,
        events: [
          {
            id: "ev-1",
            requestId: REQUEST.id,
            eventKind: "SENT",
            ip: "10.0.0.1",
            userAgent: null,
            hashVerified: true,
            note: "delivered to signer",
            createdAt: "2026-12-09T08:05:00.000Z",
          },
        ],
      }) as never,
    );
    fireEvent.click(actItem);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("SENT")).toBeTruthy();
    expect(within(dialog).getByText("Hash verified")).toBeTruthy();
    expect(within(dialog).getByText("delivered to signer")).toBeTruthy();
    // The append-evidence law: the viewer offers the close button ALONE —
    // no edit, no delete, no resend (the dialog's own chrome excepted).
    for (const button of within(dialog).getAllByRole("button")) {
      const name = button.textContent ?? "";
      expect(/edit|delete|resend|revoke|remove/i.test(name)).toBe(false);
    }
  });

  it("(c) THE SIGN ACT carries the current hash (the mutation-invalidates-visibly law)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Sign" }));
    fireEvent.click(actItem);
    expect(
      await screen.findByText(/mutation from the request's hash invalidates visibly/),
    ).toBeTruthy();
    bffFetchMock.mockResolvedValueOnce(
      resultOk({ ...REQUEST, status: "SIGNED", completedAt: "2026-12-09T09:00:00.000Z" }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "governance/signatures/6d7e8f9a-0000-4000-8000-000000000001/sign",
        { method: "POST", body: { currentHash: "a".repeat(64) } },
      );
    });
  });

  it("(d) the typed refusal renders on the sign (the 64-hex floor)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Sign" }));
    fireEvent.click(actItem);
    await screen.findByText(/mutation from the request's hash/);
    const hashInput = screen.getByLabelText("Current document hash");
    fireEvent.change(hashInput, { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(
      await screen.findByText("The current hash must be exactly 64 hex chars."),
    ).toBeTruthy();
  });

  it("(e) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar");
    expect(screen.getByText(/سجل الطلبات مع سلسلة التجزئة/)).toBeTruthy();
  });
});
