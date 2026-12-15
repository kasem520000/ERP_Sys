import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bffFetch } from "../../lib/client-api";
import { PRAYER_REFERENCE_CITIES } from "../../lib/prayer-times";
import type { PosOutboxEntry, PosTerminalRow } from "../../lib/api-types";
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
 * PHASE-063 (W-233 — T-03, D-11; CR-33 DF-01): THE PRAYER-TIME HINT
 * CHIP on the DEFERRED-POST plane — the POS offline sync queue (the
 * offline sale that posts later, SYNC_PROTOCOL §7's own deferred-post
 * class; the plan's "the hint chips on the deferred-post +
 * batch-print surfaces" read on this plane). The D-11 law asserted
 * as behavior: the chip renders INSIDE the queue's own card as a
 * passive status block AND the drain ("Sync now") fires
 * byte-identically with it rendered — hints only, nothing blocked or
 * automated.
 */
describe("PHASE-063 W-233 — the prayer-time hint chip on the deferred-post plane (POS offline sync queue)", () => {
  const TERMINALS: readonly PosTerminalRow[] = [
    {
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
    },
  ];

  /** One PENDING_SYNC offline sale — the deferred post itself. */
  const QUEUED_SALE: PosOutboxEntry = {
    clientId: "018f0000-0000-7000-8000-0000000000c1",
    offlineReceiptNo: "OFF-T1-1",
    terminalId: "t1",
    terminalCode: "T1",
    createdAt: "2026-12-15T07:00:00Z",
    status: "PENDING_SYNC",
    kept: false,
    sale: {
      customerId: null,
      orderType: "COUNTER",
      lines: [
        { itemId: "i1", description: "Coffee", descriptionAr: "قهوة", qty: "1", unitPrice: "10.0000" },
      ],
      tenders: [],
    },
  };

  const RIYADH = PRAYER_REFERENCE_CITIES.find((city) => city.countryCode === "SA")!;

  /** The route mock: the shift read returns the documented "200
   * without a data member" (no open shift → null); every other read
   * resolves the loose envelope's ok/data pair. */
  function routeFetch(): void {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.startsWith("pos/terminals/") && path.endsWith("/shift")) {
        return { ok: true, status: 200, data: undefined } as never;
      }
      return { ok: true, status: 200, data: {} } as never;
    });
  }

  function mountCounter(prayerHints?: { city: typeof RIYADH } | null) {
    return render(
      <PosCounter
        locale="ar"
        terminals={TERMINALS}
        items={[]}
        customers={[]}
        cashAccounts={[]}
        recentInvoices={[]}
        initialCheckId={null}
        prayerHints={prayerHints ?? null}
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

  it("renders the hint chip INSIDE the sync-queue card when the sub-flag resolution carries a city", async () => {
    window.localStorage.setItem("pos-outbox", JSON.stringify([QUEUED_SALE]));
    mountCounter({ city: RIYADH });
    // The queue's own card (the deferred-post plane's own surface).
    expect(await screen.findByText("طابور المزامنة (1)")).toBeTruthy();
    expect(await screen.findByText("OFF-T1-1")).toBeTruthy();
    const chip = await screen.findByTestId("prayer-hint-chip");
    expect(chip.getAttribute("data-hint-state")).toBe("ok");
    expect(chip.getAttribute("role")).toBe("status");
    expect(screen.getByText("أوقات الرياض")).toBeTruthy();
    expect(screen.getByText("الصلاة القادمة:")).toBeTruthy();
    await waitFor(() => expect(updateDisplayMock).toHaveBeenCalled());
  });

  it("THE D-11 PROOF: the drain fires WITH the chip rendered — hints only, never blocking", async () => {
    window.localStorage.setItem("pos-outbox", JSON.stringify([QUEUED_SALE]));
    mountCounter({ city: RIYADH });
    expect(await screen.findByTestId("prayer-hint-chip")).toBeTruthy();
    // The drain act ("Sync now") is enabled and posts the offline sale.
    const syncButton = await screen.findByRole("button", { name: "مزامنة الآن" });
    expect((syncButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(syncButton);
    await waitFor(() =>
      expect(bffFetchMock).toHaveBeenCalledWith("pos/sales", {
        method: "POST",
        body: expect.objectContaining({ offlineReceiptNo: "OFF-T1-1" }),
      }),
    );
  });

  it("the flag-OFF floor keeps the queue card byte-identical — NO chip, the drain still fires", async () => {
    window.localStorage.setItem("pos-outbox", JSON.stringify([QUEUED_SALE]));
    mountCounter(null);
    expect(await screen.findByText("طابور المزامنة (1)")).toBeTruthy();
    expect(screen.queryByTestId("prayer-hint-chip")).toBeNull();
    const syncButton = await screen.findByRole("button", { name: "مزامنة الآن" });
    expect((syncButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(syncButton);
    await waitFor(() =>
      expect(bffFetchMock).toHaveBeenCalledWith("pos/sales", {
        method: "POST",
        body: expect.objectContaining({ offlineReceiptNo: "OFF-T1-1" }),
      }),
    );
  });

  it("no deferred posts → no queue card → no chip even with the flag on (the hint rides the plane's own surface)", async () => {
    mountCounter({ city: RIYADH });
    await waitFor(() => expect(updateDisplayMock).toHaveBeenCalled());
    expect(screen.queryByText(/طابور المزامنة/)).toBeNull();
    expect(screen.queryByTestId("prayer-hint-chip")).toBeNull();
  });
});
