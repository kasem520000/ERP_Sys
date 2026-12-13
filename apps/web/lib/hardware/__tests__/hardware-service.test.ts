/**
 * PHASE-061 (W-200 — T-08/T-09) — the hardware service's specs: the
 * capability probe, the WebUSB/WebSerial transports (mocked at the
 * navigator seam — the structural types the service declares), the
 * bridge fallback (the validated `__erpDesktop` injection, cleaned up
 * after every case), the retained-connection lifecycle, the acts'
 * routing law (retained device → bridge → the typed refusals), and the
 * W-202 panel's test actions. THE HONEST CLASS: this sandbox proves the
 * builders + the routing headlessly; the physical drawer pulse / printed
 * test receipt / pole-display frame ride the owner's on-site checklist.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  asReceiptPayload,
  closeDisplay,
  closePrinter,
  detectHardwareCapabilities,
  kickDrawer,
  kickDrawerThroughBridge,
  openTransport,
  printReceiptThroughHardware,
  retainDisplay,
  retainPrinter,
  resetHardwareForTests,
  runTestDisplay,
  runTestDrawerKick,
  runTestPrint,
  updateDisplay,
  widthFromTemplate,
  type HardwareDeviceProfile,
  type SerialPortLike,
  type UsbDeviceLike,
} from "../hardware-service";
import { drawerKick } from "../escpos-builders";

// -- the WebUSB mock ---------------------------------------------------------------

interface UsbMock {
  readonly device: UsbDeviceLike;
  readonly transfers: Uint8Array[];
  readonly requestOptions: { filters: readonly { vendorId?: number; productId?: number }[] }[];
}

function fakeUsbApi(vendorId = 0x04b8, productId = 0x0e03): UsbMock {
  const transfers: Uint8Array[] = [];
  const requestOptions: { filters: readonly { vendorId?: number; productId?: number }[] }[] = [];
  const device: UsbDeviceLike = {
    opened: false,
    configuration: {
      configurationValue: 1,
      interfaces: [
        {
          interfaceNumber: 1,
          alternates: [
            {
              endpoints: [
                { endpointNumber: 2, direction: "out" as const, type: "bulk" as const },
                { endpointNumber: 1, direction: "in" as const, type: "bulk" as const },
              ],
            },
          ],
        },
      ],
    },
    async open(): Promise<void> {
      this.opened = true;
    },
    async selectConfiguration(): Promise<void> {},
    async claimInterface(): Promise<void> {},
    async transferOut(_endpointNumber: number, data: BufferSource): Promise<unknown> {
      transfers.push(data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data as ArrayBuffer));
      return { status: "ok" };
    },
    async close(): Promise<void> {
      this.opened = false;
    },
  };
  const api = {
    requestDevice(options: { filters: readonly { vendorId?: number; productId?: number }[] }) {
      requestOptions.push(options);
      return Promise.resolve(device);
    },
  };
  Object.defineProperty(navigator, "usb", { value: api, configurable: true });
  void vendorId;
  void productId;
  return { device, transfers, requestOptions };
}

// -- the WebSerial mock ------------------------------------------------------------

interface SerialMock {
  readonly port: SerialPortLike;
  readonly writes: Uint8Array[];
  readonly openedWith: { baudRate: number }[];
}

function fakeSerialApi(): SerialMock {
  const writes: Uint8Array[] = [];
  const openedWith: { baudRate: number }[] = [];
  const writer = {
    write(data: BufferSource): Promise<number> {
      writes.push(data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data as ArrayBuffer));
      return Promise.resolve(data instanceof Uint8Array ? data.byteLength : (data as ArrayBuffer).byteLength);
    },
    releaseLock(): void {},
  };
  const port: SerialPortLike = {
    open(options: { baudRate: number }): Promise<void> {
      openedWith.push(options);
      return Promise.resolve();
    },
    close(): Promise<void> {
      return Promise.resolve();
    },
    writable: { getWriter: () => writer },
  };
  const api = {
    requestPort(options?: { filters?: readonly unknown[] }) {
      void options;
      return Promise.resolve(port);
    },
  };
  Object.defineProperty(navigator, "serial", { value: api, configurable: true });
  return { port, writes, openedWith };
}

// -- the bridge mock ---------------------------------------------------------------

function injectBridge(print: boolean): { printRawCalls: Uint8Array[] } {
  const printRawCalls: Uint8Array[] = [];
  const bridge = {
    version: "1.11.0",
    capabilities: {
      keychain: true,
      sqlite: true,
      http: true,
      updater: true,
      print,
      webview2Probe: true,
    },
    keychain: {
      get: () => Promise.resolve(null),
      set: () => Promise.resolve(),
      delete: () => Promise.resolve(),
    },
    sql: { execute: () => Promise.resolve(), query: () => Promise.resolve([]) },
    http: { request: () => Promise.resolve({ status: 200, body: "" }) },
    updater: { checkNow: () => Promise.resolve({}), install: () => Promise.resolve() },
    system: {
      webview2Version: () => Promise.resolve(null),
      osInfo: () => Promise.resolve({}),
    },
    print: {
      printRaw: (bytes: number[] | Uint8Array) => {
        printRawCalls.push(new Uint8Array(bytes));
        return Promise.resolve();
      },
      printHtml: () => Promise.resolve(),
    },
    connectivity: { onChange: () => () => {}, isOnline: () => true },
  };
  (globalThis as { __erpDesktop?: unknown }).__erpDesktop = bridge;
  return { printRawCalls };
}

// -- profiles ----------------------------------------------------------------------

const printerUsbProfile: HardwareDeviceProfile = {
  id: "profile-1",
  deviceKind: "PRINTER",
  connection: "WEBUSB",
  vendorId: 0x04b8,
  productId: 0x0e03,
  receiptSize: "80mm",
};

const displaySerialProfile: HardwareDeviceProfile = {
  id: "display-1",
  deviceKind: "DISPLAY",
  connection: "WEBSERIAL",
  vendorId: 0x0416,
  displayColumns: 20,
};

beforeEach(async () => {
  await resetHardwareForTests();
});

afterEach(async () => {
  delete (navigator as unknown as Record<string, unknown>).usb;
  delete (navigator as unknown as Record<string, unknown>).serial;
  delete (globalThis as { __erpDesktop?: unknown }).__erpDesktop;
  await resetHardwareForTests();
});

describe("detectHardwareCapabilities (the T-09 capability probe)", () => {
  it("a bare jsdom reports no webusb/webserial/bridge (booleans, never a throw)", () => {
    const capabilities = detectHardwareCapabilities();
    expect(capabilities.webusb).toBe(false);
    expect(capabilities.webserial).toBe(false);
    expect(capabilities.bridge).toBe(false);
    expect(capabilities.bridgePrint).toBe(false);
    expect(typeof capabilities.secureContext).toBe("boolean");
  });

  it("the injected APIs + a validated bridge light the matching flags", () => {
    fakeUsbApi();
    fakeSerialApi();
    injectBridge(true);
    const capabilities = detectHardwareCapabilities();
    expect(capabilities.webusb).toBe(true);
    expect(capabilities.webserial).toBe(true);
    expect(capabilities.bridge).toBe(true);
    expect(capabilities.bridgePrint).toBe(true);
  });

  it("a bridge with the print capability OFF reports bridgePrint=false (fail-closed)", () => {
    injectBridge(false);
    const capabilities = detectHardwareCapabilities();
    expect(capabilities.bridge).toBe(true);
    expect(capabilities.bridgePrint).toBe(false);
  });
});

describe("openTransport — the WebUSB printer path", () => {
  it("requests the device with the profile's vendor/product filter, claims the bulk-OUT interface, and writes bytes", async () => {
    const usb = fakeUsbApi();
    const transport = await openTransport(printerUsbProfile);
    expect(transport.kind).toBe("WEBUSB");
    expect(usb.requestOptions).toEqual([{ filters: [{ vendorId: 0x04b8, productId: 0x0e03 }] }]);
    await transport.write(new Uint8Array([0x1b, 0x40]));
    expect(usb.transfers).toHaveLength(1);
    const [transfer] = usb.transfers;
    if (transfer === undefined) {
      throw new Error("the WebUSB transfer was not recorded");
    }
    expect(Array.from(transfer)).toEqual([0x1b, 0x40]);
    await transport.close();
    expect(usb.device.opened).toBe(false);
  });

  it("a profile without vendorId requests with NO filter (the operator's picker shows all)", async () => {
    const usb = fakeUsbApi();
    await openTransport({ ...printerUsbProfile, vendorId: undefined, productId: undefined });
    expect(usb.requestOptions).toEqual([{ filters: [] }]);
  });
});

describe("openTransport — the WebSerial path (printer + pole display)", () => {
  it("opens at the profile baud and writes through a per-write writer lock", async () => {
    const serial = fakeSerialApi();
    const transport = await openTransport({
      deviceKind: "PRINTER",
      connection: "WEBSERIAL",
      vendorId: 0x04b8,
      baudRate: 38400,
    });
    expect(transport.kind).toBe("WEBSERIAL");
    expect(serial.openedWith).toEqual([{ baudRate: 38400 }]);
    await transport.write(new Uint8Array([0x0c]));
    expect(serial.writes).toHaveLength(1);
    await transport.close();
  });

  it("the default baud is 19200 for printers and 9600 for displays", async () => {
    const serial = fakeSerialApi();
    await openTransport({ deviceKind: "PRINTER", connection: "WEBSERIAL" });
    await openTransport(displaySerialProfile);
    expect(serial.openedWith).toEqual([{ baudRate: 19200 }, { baudRate: 9600 }]);
  });
});

describe("openTransport — the BRIDGE path", () => {
  it("routes bytes to printRaw (the 021 contract member, never an open)", async () => {
    const { printRawCalls } = injectBridge(true);
    const transport = await openTransport({ deviceKind: "PRINTER", connection: "BRIDGE" });
    expect(transport.kind).toBe("BRIDGE");
    await transport.write(drawerKick(2));
    expect(printRawCalls).toHaveLength(1);
    const [call] = printRawCalls;
    if (call === undefined) {
      throw new Error("printRaw was not called");
    }
    expect(Array.from(call)).toEqual(Array.from(drawerKick(2)));
  });

  it("refuses typed when the bridge is absent", async () => {
    await expect(openTransport({ deviceKind: "PRINTER", connection: "BRIDGE" })).rejects.toThrow(/bridge/);
  });
});

describe("the retained-connection lifecycle (the panel's connect act, W-202)", () => {
  it("retainPrinter keeps ONE handle; closePrinter releases it", async () => {
    const usb = fakeUsbApi();
    const result = await retainPrinter(printerUsbProfile);
    expect(result.ok).toBe(true);
    await kickDrawer(2);
    expect(usb.transfers).toHaveLength(1);
    await closePrinter();
    const after = await kickDrawer(2);
    expect(after).toMatchObject({ ok: false, reason: "NOT_CONNECTED" });
  });

  it("a fresh retain closes the previous retained printer first", async () => {
    const first = fakeUsbApi();
    await retainPrinter(printerUsbProfile);
    const second = fakeUsbApi();
    await retainPrinter({ ...printerUsbProfile, id: "profile-2" });
    expect(first.device.opened).toBe(false);
    await kickDrawer(2);
    expect(second.transfers).toHaveLength(1);
    expect(first.transfers).toHaveLength(0);
  });

  it("retainDisplay refuses a BRIDGE connection typed (the contract has no display member)", async () => {
    const result = await retainDisplay({ deviceKind: "DISPLAY", connection: "BRIDGE" });
    expect(result).toMatchObject({ ok: false, reason: "NOT_SUPPORTED" });
  });
});

describe("printReceiptThroughHardware (the D-08 degradation ladder)", () => {
  it("the retained printer takes the bytes (DEVICE)", async () => {
    const usb = fakeUsbApi();
    await retainPrinter(printerUsbProfile);
    const path = await printReceiptThroughHardware(new Uint8Array([0x1b, 0x40]));
    expect(path).toBe("DEVICE");
    expect(usb.transfers).toHaveLength(1);
  });

  it("without a retained device the bridge takes them (BRIDGE)", async () => {
    const { printRawCalls } = injectBridge(true);
    const path = await printReceiptThroughHardware(new Uint8Array([0x1b, 0x40]));
    expect(path).toBe("BRIDGE");
    expect(printRawCalls).toHaveLength(1);
  });

  it("neither plane → the WINDOW_PRINT marker (the standing web floor)", async () => {
    const path = await printReceiptThroughHardware(new Uint8Array([0x1b, 0x40]));
    expect(path).toBe("WINDOW_PRINT");
  });

  it("a retained device that FAILS falls through to the bridge, never to a lost receipt", async () => {
    const transfers: Uint8Array[] = [];
    Object.defineProperty(navigator, "usb", {
      configurable: true,
      value: {
        requestDevice: () =>
          Promise.resolve({
            opened: false,
            configuration: {
              configurationValue: 1,
              interfaces: [
                {
                  interfaceNumber: 1,
                  alternates: [{ endpoints: [{ endpointNumber: 2, direction: "out", type: "bulk" }] }],
                },
              ],
            },
            open: () => Promise.resolve(),
            selectConfiguration: () => Promise.resolve(),
            claimInterface: () => Promise.resolve(),
            transferOut: () => Promise.reject(new Error("device unplugged")),
            close: () => Promise.resolve(),
          } satisfies UsbDeviceLike),
      },
    });
    await retainPrinter(printerUsbProfile);
    const { printRawCalls } = injectBridge(true);
    const path = await printReceiptThroughHardware(new Uint8Array([0x1b, 0x40]));
    expect(path).toBe("BRIDGE");
    expect(printRawCalls).toHaveLength(1);
    expect(transfers).toHaveLength(0);
  });
});

describe("kickDrawer (the ONLINE completion act)", () => {
  it("writes the ESC p pulse to the retained printer", async () => {
    const usb = fakeUsbApi();
    await retainPrinter(printerUsbProfile);
    const result = await kickDrawer(5);
    expect(result).toMatchObject({ ok: true, transport: "WEBUSB" });
    expect(usb.transfers).toHaveLength(1);
    const [transfer] = usb.transfers;
    if (transfer === undefined) {
      throw new Error("the WebUSB transfer was not recorded");
    }
    expect(Array.from(transfer)).toEqual(Array.from(drawerKick(5)));
  });

  it("without a retained printer the bridge kicks through the shell's configured printer", async () => {
    const { printRawCalls } = injectBridge(true);
    const result = await kickDrawer();
    expect(result).toMatchObject({ ok: true, transport: "BRIDGE" });
    expect(printRawCalls).toHaveLength(1);
    const [call] = printRawCalls;
    if (call === undefined) {
      throw new Error("printRaw was not called");
    }
    expect(call[0]).toBe(0x1b);
    expect(call[1]).toBe(0x70);
  });

  it("no plane at all → the typed NOT_CONNECTED refusal (never a throw into the sale)", async () => {
    const result = await kickDrawer();
    expect(result).toMatchObject({ ok: false, reason: "NOT_CONNECTED" });
  });
});

describe("kickDrawerThroughBridge (the OFFLINE boundary — bridge ONLY)", () => {
  it("kicks through the bridge even when a browser device is retained", async () => {
    const usb = fakeUsbApi();
    await retainPrinter(printerUsbProfile);
    const { printRawCalls } = injectBridge(true);
    const result = await kickDrawerThroughBridge();
    expect(result).toMatchObject({ ok: true, transport: "BRIDGE" });
    expect(printRawCalls).toHaveLength(1);
    expect(usb.transfers).toHaveLength(0); // the retained device is NEVER the offline act's counterparty
  });

  it("a browser without the shell refuses typed (offline POS requires the shell)", async () => {
    const result = await kickDrawerThroughBridge();
    expect(result).toMatchObject({ ok: false, reason: "NOT_CONNECTED" });
  });
});

describe("updateDisplay (the customer display line)", () => {
  it("without a retained display the typed NOT_CONNECTED refusal is the no-op floor", async () => {
    const result = await updateDisplay({ line1: "TOTAL: 1.00 SAR", line2: "" });
    expect(result).toMatchObject({ ok: false, reason: "NOT_CONNECTED" });
  });

  it("the retained serial display receives the clear + two exact-width rows", async () => {
    const serial = fakeSerialApi();
    await retainDisplay(displaySerialProfile);
    const result = await updateDisplay({ line1: "TOTAL: 12.50 SAR", line2: "x2 Coffee" });
    expect(result).toMatchObject({ ok: true, transport: "WEBSERIAL" });
    expect(serial.writes).toHaveLength(1);
    const [frame] = serial.writes;
    if (frame === undefined) {
      throw new Error("the display frame was not recorded");
    }
    expect(frame[0]).toBe(0x0c); // the clear byte leads the frame
    const text = new TextDecoder().decode(frame.slice(1));
    expect(text).toBe("TOTAL: 12.50 SAR".padEnd(20, " ") + "x2 Coffee".padEnd(20, " "));
  });

  it("closeDisplay releases the retained display", async () => {
    fakeSerialApi();
    await retainDisplay(displaySerialProfile);
    await closeDisplay();
    const result = await updateDisplay({ line1: "A", line2: "B" });
    expect(result).toMatchObject({ ok: false, reason: "NOT_CONNECTED" });
  });
});

describe("the W-202 panel test actions (typed ack reports)", () => {
  it("runTestPrint builds the standing bilingual test receipt, writes it, and closes the fresh transport", async () => {
    const usb = fakeUsbApi();
    const report = await runTestPrint(printerUsbProfile, "ar");
    expect(report.ok).toBe(true);
    expect(report.transport).toBe("WEBUSB");
    expect(report.bytes).toBeGreaterThan(0);
    expect(usb.transfers).toHaveLength(1);
    expect(usb.device.opened).toBe(false); // fresh connect → write → close
  });

  it("runTestPrint reports the typed failure when no plane exists (transport NONE + detail)", async () => {
    const report = await runTestPrint(printerUsbProfile, "en");
    expect(report.ok).toBe(false);
    expect(report.transport).toBe("NONE");
    expect(report.bytes).toBeGreaterThan(0); // the bytes still built — the deterministic proof
    expect(report.detail.length).toBeGreaterThan(0);
  });

  it("runTestDrawerKick pulses through the profile's connection", async () => {
    const { printRawCalls } = injectBridge(true);
    const report = await runTestDrawerKick({ deviceKind: "DRAWER", connection: "BRIDGE", drawerPin: 5 });
    expect(report.ok).toBe(true);
    expect(report.transport).toBe("BRIDGE");
    expect(report.bytes).toBe(5); // ESC p m t1 t2
    const [call] = printRawCalls;
    if (call === undefined) {
      throw new Error("printRaw was not called");
    }
    expect(Array.from(call)).toEqual(Array.from(drawerKick(5)));
  });

  it("runTestDisplay refuses a BRIDGE display profile typed (no display member in the contract)", async () => {
    const report = await runTestDisplay({ deviceKind: "DISPLAY", connection: "BRIDGE" });
    expect(report.ok).toBe(false);
    expect(report.transport).toBe("NONE");
    expect(report.detail).toContain("WebSerial only");
  });

  it("runTestDisplay writes the specimen frame over the display's serial profile", async () => {
    const serial = fakeSerialApi();
    const report = await runTestDisplay(displaySerialProfile);
    expect(report.ok).toBe(true);
    expect(report.transport).toBe("WEBSERIAL");
    expect(serial.writes).toHaveLength(1);
    const [frame] = serial.writes;
    if (frame === undefined) {
      throw new Error("the display frame was not recorded");
    }
    expect(frame[0]).toBe(0x0c);
  });
});

describe("asReceiptPayload (the structural guard — fail-closed to the window.print floor)", () => {
  const valid = {
    template: "receipt-80",
    locale: "ar",
    merchantName: "متجر",
    docNo: "POS-1",
    items: [{ name: "قهوة", qty: "2", price: "1.5000", total: "3.0000" }],
    totals: [{ label: "الإجمالي", amount: "6.04" }],
    paymentMethod: "نقداً",
  };

  it("passes a well-formed payload through (the SAME contract the HTML path consumes)", () => {
    expect(asReceiptPayload(valid)).not.toBeNull();
    expect(asReceiptPayload(valid)?.docNo).toBe("POS-1");
  });

  it("refuses null/undefined/non-object candidates", () => {
    expect(asReceiptPayload(null)).toBeNull();
    expect(asReceiptPayload(undefined)).toBeNull();
    expect(asReceiptPayload("nope" as unknown as Record<string, unknown>)).toBeNull();
  });

  it("refuses an unknown template or locale", () => {
    expect(asReceiptPayload({ ...valid, template: "receipt-a4" })).toBeNull();
    expect(asReceiptPayload({ ...valid, locale: "fr" })).toBeNull();
  });

  it("refuses a malformed item or total row (never a half receipt on thermal paper)", () => {
    expect(asReceiptPayload({ ...valid, items: [{ name: "x", qty: 2 }] })).toBeNull();
    expect(asReceiptPayload({ ...valid, totals: [{ label: "t" }] })).toBeNull();
    expect(asReceiptPayload({ ...valid, items: "no" })).toBeNull();
  });

  it("the width mapping follows the template marker", () => {
    expect(widthFromTemplate("receipt-80")).toBe(80);
    expect(widthFromTemplate("receipt-58")).toBe(58);
  });
});
