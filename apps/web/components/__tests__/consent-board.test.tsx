import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { ConsentRowView } from "../../lib/api-types";
import { ConsentBoard } from "../consent-board";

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

const GRANTED: ConsentRowView = {
  id: "c4e6b2b2-0000-4000-8000-000000000001",
  partnerContactId: "d5f7c3c3-0000-4000-8000-0000000000bb",
  partnerId: null,
  contactName: "Ahmad",
  contactEmail: "ahmad@example.com",
  contactPhone: null,
  purpose: "marketing_newsletter",
  channel: "EMAIL",
  grantedAt: "2026-12-01T08:00:00.000Z",
  withdrawnAt: null,
  evidenceSource: "web_form_2026_11",
  notes: null,
  createdAt: "2026-12-01T08:00:00.000Z",
  updatedAt: "2026-12-01T08:00:00.000Z",
  version: 1,
};

const WITHDRAWN: ConsentRowView = {
  ...GRANTED,
  id: "c4e6b2b2-0000-4000-8000-000000000002",
  purpose: "sms_promos",
  channel: "SMS",
  withdrawnAt: "2026-12-05T08:00:00.000Z",
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function renderBoard(locale: "ar" | "en"): void {
  render(
    <ToastProvider>
      <ConsentBoard
        locale={locale}
        initialRecords={[GRANTED, WITHDRAWN]}
        recordsError={null}
        canManage
      />
    </ToastProvider>,
  );
}

describe("PHASE-058 W-147 — the consent board", () => {
  it("(a) the register renders VERBATIM (the purpose × channel matrix — the purposes are lowercase identifiers, mono LTR)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    expect(screen.getByText("marketing_newsletter")).toBeTruthy();
    expect(screen.getByText("sms_promos")).toBeTruthy();
    expect(screen.getAllByText("EMAIL").length).toBeGreaterThan(0);
    expect(screen.getAllByText("SMS").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Ahmad").length).toBeGreaterThan(0);
    // The evidence source renders VERBATIM.
    expect(screen.getAllByText("web_form_2026_11").length).toBeGreaterThan(0);
    // The honest states (the withdrawn badge; the column header shares
    // the string — the badge is one of the matches).
    expect(screen.getByText("Active")).toBeTruthy();
    expect(screen.getAllByText("Withdrawn").length).toBeGreaterThan(1);
  });

  it("(b) the grant dialog posts the evidenced grant (the GDPR demonstrability law)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "Record grant" }));
    const contactInput = await screen.findByLabelText("Partner contact id");
    fireEvent.change(contactInput, { target: { value: "d5f7c3c3-0000-4000-8000-0000000000bb" } });
    fireEvent.change(screen.getByLabelText("Purpose"), { target: { value: "marketing_newsletter" } });
    fireEvent.change(screen.getByLabelText("Evidence source"), {
      target: { value: "web_form_2026_12" },
    });
    bffFetchMock.mockResolvedValueOnce(resultOk(GRANTED) as never);
    bffFetchMock.mockResolvedValueOnce(resultOk([GRANTED]) as never);
    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("governance/consent", {
        method: "POST",
        body: {
          partnerContactId: "d5f7c3c3-0000-4000-8000-0000000000bb",
          purpose: "marketing_newsletter",
          channel: "EMAIL",
          evidenceSource: "web_form_2026_12",
        },
      });
    });
  });

  it("(c) the typed refusal renders on the grant (the evidence floor)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "Record grant" }));
    await screen.findByLabelText("Partner contact id");
    fireEvent.click(screen.getByRole("button", { name: "Record" }));
    expect(
      await screen.findByText(
        "The contact id must be a UUID, the purpose lowercase snake_case, and the evidence source present.",
      ),
    ).toBeTruthy();
  });

  it("(d) THE FROZEN-EVIDENCE ARM — the withdrawal confirm names the stamp, never a delete", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const actItem = await waitFor(() => screen.getByRole("menuitem", { name: "Withdraw" }));
    fireEvent.click(actItem);
    expect(
      await screen.findByText(/withdrawn_at stamps the row, never a delete/),
    ).toBeTruthy();
    bffFetchMock.mockResolvedValueOnce(
      resultOk({ ...GRANTED, withdrawnAt: "2026-12-09T08:00:00.000Z" }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Withdraw" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "governance/consent/c4e6b2b2-0000-4000-8000-000000000001/withdraw",
        { method: "POST", body: {} },
      );
    });
  });

  it("(e) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar");
    expect(screen.getByText("سارية")).toBeTruthy();
    expect(screen.getByText("مسحوبة")).toBeTruthy();
    expect(screen.getByText(/مصفوفة الغرض × القناة/)).toBeTruthy();
  });
});
