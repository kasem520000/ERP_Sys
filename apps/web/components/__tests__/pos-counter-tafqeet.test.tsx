import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bffFetch } from "../../lib/client-api";
import type { CashAccountRow, ItemRow, PosTerminalRow } from "../../lib/api-types";
import { PosCounter } from "../pos-counter";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("../../lib/hardware/hardware-service", () => ({
  asReceiptPayload: vi.fn(),
  kickDrawer: vi.fn(),
  kickDrawerThroughBridge: vi.fn(),
  printReceiptThroughHardware: vi.fn(),
  updateDisplay: vi.fn().mockResolvedValue(undefined),
  widthFromTemplate: vi.fn().mockReturnValue(48),
}));

vi.mock("../../lib/hardware/escpos-builders", () => ({
  renderReceiptBytes: vi.fn().mockReturnValue(new Uint8Array([0x1b, 0x40])),
}));

vi.mock("../../lib/print-frame", () => ({
  printHtmlDocument: vi.fn(),
}));

import { updateDisplay } from "../../lib/hardware/hardware-service";

const bffFetchMock = vi.mocked(bffFetch);
const updateDisplayMock = vi.mocked(updateDisplay);

/**
 * PHASE-063 (W-235 — T-05, DF-03): THE POS TOTALS' AMOUNT-IN-WORDS LINE
 * — the counter's live cart total narrated through the client mirror of
 * the W-234 platform (the mirror law: the browser-computed total has no
 * server document yet, so the words come from the verbatim mirror and
 * can never disagree with what the API narrates on the same sale's
 * receipt). The asserted laws:
 *
 * - THE FLAG GATE: localization.tafqeet (the page's
 *   resolveTafqeetSurface read passed as a prop) — an unflagged tenant
 *   renders NO line (the counter stays byte-identical to its pre-W-235
 *   form).
 * - THE FAIL-CLOSED FLOOR: an unmapped terminal currency (USD) renders
 *   NO line — never a guessed unit — and the cart itself never breaks.
 * - THE REVIEW RIDER: the honest pending notice rides while the W-234
 *   sign-off record is PENDING.
 * - A DISPLAY LINE, NEVER A WALL: the cart, the pay act, and the sale
 *   all run identically with the line rendered or not.
 */

const TERMINAL: PosTerminalRow = {
  id: "t1",
  code: "T1",
  name: "Counter 1",
  nameAr: "كاشير ١",
  branchId: "b1",
  deviceId: null,
  cashAccountId: "c1",
  warehouseId: null,
  receiptSize: "80mm",
  status: "ACTIVE",
  quickKeys: null,
  lastSeenAt: null,
  activatedAt: "2026-12-01T00:00:00Z",
  deactivatedAt: null,
  offlineSeq: 0,
};

function cashAccount(currencyCode: string): CashAccountRow {
  return {
    id: "c1",
    name: "Main cash",
    nameAr: "الصندوق الرئيسي",
    type: "CASH",
    accountId: "a1",
    accountCode: "1010",
    branchId: null,
    currencyCode,
    status: "ACTIVE",
    openedAt: "2026-12-01T00:00:00Z",
    closedAt: null,
    closeReason: null,
    balance: "0.0000",
    movementCount: 0,
  } as CashAccountRow;
}

/** One sellable item at 6.0400 — qty 1 renders the total 6.0400 →
 * «ستة ريالات وأربع هللات» (the step-1 receipt spec's own row). */
const ITEM: ItemRow = {
  id: "i1",
  sku: "SKU-1",
  name: "Coffee",
  nameAr: "قهوة",
  kind: "GOODS",
  uomId: "u1",
  categoryId: null,
  taxCodeId: null,
  costingMethod: "WEIGHTED_AVG",
  trackBatch: false,
  trackSerial: false,
  trackImei: false,
  hasExpiry: false,
  reorderLevel: null,
  reorderQty: null,
  basePrice: "6.0400",
  status: "ACTIVE",
  deletedAt: null,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  version: 1,
} as unknown as ItemRow;

/** The route mock: the shift read returns the documented "200 without
 * a data member" (no open shift → null); every other read resolves the
 * loose envelope's ok/data pair. */
function routeFetch(): void {
  bffFetchMock.mockImplementation(async (path: string) => {
    if (path.startsWith("pos/terminals/") && path.endsWith("/shift")) {
      return { ok: true, status: 200, data: undefined } as never;
    }
    return { ok: true, status: 200, data: {} } as never;
  });
}

function mountCounter(tafqeetEnabled?: boolean, currencyCode = "SAR") {
  return render(
    <PosCounter
      locale="ar"
      terminals={[TERMINAL]}
      items={[ITEM]}
      customers={[]}
      cashAccounts={[cashAccount(currencyCode)]}
      recentInvoices={[]}
      initialCheckId={null}
      prayerHints={null}
      tafqeetEnabled={tafqeetEnabled}
    />,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  routeFetch();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PHASE-063 W-235 — the POS totals' Tafqeet line (the on-screen counter surface)", () => {
  it("renders the cart total's narration + the pending notice under the total for a flagged tenant", async () => {
    mountCounter(true);
    // Add the item to the cart (the item grid's own button — the AR
    // locale renders the item's Arabic name, so the SKU is the
    // locale-independent selector).
    fireEvent.click(await screen.findByRole("button", { name: /SKU-1/ }));
    const line = await screen.findByTestId("pos-tafqeet-line");
    expect(line.textContent).toContain("المبلغ كتابةً");
    expect(line.textContent).toContain("ستة ريالات وأربع هللات");
    expect(line.textContent).toContain("بانتظار المراجعة اللغوية");
    // The total itself still renders (the cart never breaks).
    expect(screen.getAllByText("6.04").length).toBeGreaterThan(0);
    await waitFor(() => expect(updateDisplayMock).toHaveBeenCalled());
  });

  it("keeps the counter byte-identical for a tenant without the flag (the off-switch)", async () => {
    mountCounter(false);
    fireEvent.click(await screen.findByRole("button", { name: /SKU-1/ }));
    expect(screen.queryByTestId("pos-tafqeet-line")).toBeNull();
    // The cart itself is untouched.
    expect(screen.getAllByText("6.04").length).toBeGreaterThan(0);
  });

  it("degrades honestly on an unmapped terminal currency — NO line, the cart never breaks", async () => {
    // USD is outside the shipped nine-code map: the mirror's typed
    // refusal is the absent line (never a guessed unit).
    mountCounter(true, "USD");
    fireEvent.click(await screen.findByRole("button", { name: /SKU-1/ }));
    expect(screen.queryByTestId("pos-tafqeet-line")).toBeNull();
    expect(screen.getAllByText("6.04").length).toBeGreaterThan(0);
  });

  it("an empty cart renders NO line even with the flag on (the line rides the totals surface)", async () => {
    mountCounter(true);
    await waitFor(() => expect(updateDisplayMock).toHaveBeenCalled());
    expect(screen.queryByTestId("pos-tafqeet-line")).toBeNull();
  });

  it("A DISPLAY LINE, NEVER A WALL: the pay act opens identically with the line rendered", async () => {
    mountCounter(true);
    fireEvent.click(await screen.findByRole("button", { name: /SKU-1/ }));
    expect(await screen.findByTestId("pos-tafqeet-line")).toBeTruthy();
    const payButton = await screen.findByRole("button", { name: "دفع" });
    expect((payButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(payButton);
    // The tender dialog opens (the sale flow runs identically).
    expect(await screen.findByText("الدفع")).toBeTruthy();
  });
});
