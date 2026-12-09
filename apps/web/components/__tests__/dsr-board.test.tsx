import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { DsrRowView } from "../../lib/api-types";
import { DsrBoard } from "../dsr-board";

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

const ACCESS_REQUEST: DsrRowView = {
  id: "a1c3e0e0-0000-4000-8000-000000000001",
  requestNo: "DSR-2026-000001",
  subjectType: "PARTNER_CONTACT",
  subjectRef: "b2d4f6a8-0000-4000-8000-0000000000aa",
  subjectEmail: "subject@example.com",
  requestType: "ACCESS",
  status: "VERIFIED",
  identityVerified: true,
  legalHold: false,
  receivedAt: "2026-12-01T08:00:00.000Z",
  verifiedAt: "2026-12-02T08:00:00.000Z",
  dueAt: "2026-12-31T08:00:00.000Z",
  fulfilledAt: null,
  handlerId: null,
  exportArtifact: null,
  anonymizationEvidence: null,
  notes: null,
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-02T08:00:00.000Z",
  version: 2,
};

const ERASE_HELD: DsrRowView = {
  ...ACCESS_REQUEST,
  id: "a1c3e0e0-0000-4000-8000-000000000002",
  requestNo: "DSR-2026-000002",
  requestType: "ERASE",
  status: "IN_PROGRESS",
  legalHold: true,
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function renderBoard(locale: "ar" | "en"): void {
  render(
    <ToastProvider>
      <DsrBoard
        locale={locale}
        initialRequests={[ACCESS_REQUEST, ERASE_HELD]}
        requestsError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the DSR board", () => {
  it("(a) the register renders VERBATIM (the DATA-SLOT law — the request numbers, the subject refs' 8-char prefixes, the SLA clocks)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    expect(screen.getByText("DSR-2026-000001")).toBeTruthy();
    expect(screen.getByText("DSR-2026-000002")).toBeTruthy();
    expect(screen.getAllByText("b2d4f6a8").length).toBeGreaterThan(0);
    expect(screen.getAllByText("ACCESS").length).toBeGreaterThan(0);
    expect(screen.getAllByText("ERASE").length).toBeGreaterThan(0);
    // The ladder + the legal-hold badge render as recorded.
    expect(screen.getByText("Verified")).toBeTruthy();
    expect(screen.getByText("In progress")).toBeTruthy();
    expect(screen.getByText("Legal hold")).toBeTruthy();
  });

  it("(b) the intake dialog posts the request and prepends the row", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New request" }));
    const refInput = await screen.findByLabelText("Subject id");
    fireEvent.change(refInput, { target: { value: "b2d4f6a8-0000-4000-8000-0000000000aa" } });
    bffFetchMock.mockResolvedValueOnce(
      resultOk({ ...ACCESS_REQUEST, id: "a1c3e0e0-0000-4000-8000-0000000000ff", requestNo: "DSR-2026-000003" }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("governance/dsr", {
        method: "POST",
        body: {
          subjectType: "PARTNER_CONTACT",
          subjectRef: "b2d4f6a8-0000-4000-8000-0000000000aa",
          requestType: "ACCESS",
        },
      });
    });
    await waitFor(() => {
      expect(screen.getByText("DSR-2026-000003")).toBeTruthy();
    });
  });

  it("(c) THE INV-042 ARM — the ERASE fulfill confirm carries the ledger-preserving wording", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid"))
      .getAllByRole("button", { name: "row actions" })[1]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Fulfill" }));
    fireEvent.click(actItem);
    // The deliberate-act body names the law: anonymization, never a hard
    // delete of journal-bearing records.
    expect(
      await screen.findByText(/journal-bearing records stay posted and balanced/),
    ).toBeTruthy();
  });

  it("(d) the typed refusal renders on the intake (the subject-ref floor)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "New request" }));
    await screen.findByLabelText("Subject id");
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(
      await screen.findByText("The subject id must be a UUID."),
    ).toBeTruthy();
  });

  it("(e) the legal-hold confirm posts the reason-recorded act", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid"))
      .getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Set legal hold" }));
    fireEvent.click(actItem);
    expect(await screen.findByText(/supreme/)).toBeTruthy();
    fireEvent.change(await screen.findByLabelText("Reason"), {
      target: { value: "litigation hold 2026-14" },
    });
    bffFetchMock.mockResolvedValueOnce(
      resultOk({ ...ACCESS_REQUEST, legalHold: true }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "governance/dsr/a1c3e0e0-0000-4000-8000-000000000001/legal-hold",
        { method: "POST", body: { reason: "litigation hold 2026-14" } },
      );
    });
  });

  it("(f) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar");
    expect(screen.getByText("موثّق")).toBeTruthy();
    expect(screen.getByText("قيد التنفيذ")).toBeTruthy();
    expect(screen.getByText("إيقاف قانوني")).toBeTruthy();
    expect(screen.getByText(/إخفاء الهوية مع الحفاظ على القيود/)).toBeTruthy();
  });
});
