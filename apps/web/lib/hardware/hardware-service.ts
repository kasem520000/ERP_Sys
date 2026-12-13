/**
 * PHASE-061 (W-200 — T-08+T-09) — the WEB HARDWARE SERVICE: the ESC/POS
 * device plane over WebUSB/WebSerial + the DESKTOP-BRIDGE FALLBACK.
 *
 * THE PLAN'S OWN LETTER (MASTER-PLAN §1 D-08/D-09): the receipt print path
 * PREFERS the browser device (WebUSB printer or WebSerial), FALLS BACK to
 * the bridge's existing `print.printRaw` contract member (capability-gated
 * — the PHASE-021 seam, never extended this wave), and DEGRADES to the
 * standing window.print floor (lib/print-frame.ts — the existing web
 * floor); the drawer kick rides the SAME ESC/POS plane on sale completion
 * (online path); the OFFLINE path kicks locally through the BRIDGE ONLY
 * (the honest boundary recorded); the customer display line rides the
 * serial display profile.
 *
 * HONEST BOUNDARIES (disclosed in the wave's evidence README):
 * - THE BRIDGE HAS NO DISPLAY MEMBER: the 021 contract's print.printRaw
 *   routes the SHELL'S CONFIGURED PRINTER — pushing display bytes through
 *   it would print text on receipt paper. The display is therefore a
 *   WebSerial-plane device (WebView2 exposes Web Serial, so the shell
 *   covers it too); extending the bridge contract belongs to its own
 *   decision, never smuggled into a wave.
 * - THE CONNECTION LIFECYCLE: `requestDevice`/`requestPort` demand a user
 *   gesture and prompt EVERY call, so the panel's connect act (W-202)
 *   RETAINS the opened transport in a module singleton; the counter's hot
 *   path (receipt print · drawer kick · display line) rides the retained
 *   handle and never re-prompts. The panel's TEST actions deliberately
 *   connect FRESH from the profile (an explicit gesture per test — the
 *   operator tests exactly what is configured) and close after the write.
 * - THE PHYSICAL ACKS: this sandbox proves the builders, the routing and
 *   the bridge path headlessly (mock transports); the physical drawer
 *   pulse / printed test receipt / pole-display frame ride the owner's
 *   on-site checklist — the acceptance #6's own honest class.
 *
 * Browser-safety law (mirrors lib/shell/bridge.ts): every navigator access
 * is LAZY (inside functions — never at module top level), so this module
 * imports cleanly in jsdom specs, SSR and the client bundle.
 */
import type { ReceiptPayload } from "@erp/ui/print";

import {
  DEFAULT_DISPLAY_COLUMNS,
  drawerKick,
  renderDisplayFrame,
  renderTestLabelBytes,
  renderTestReceiptBytes,
  type ReceiptWidth,
} from "./escpos-builders";
import { detectBridge } from "../shell/bridge";

// -- the future profile row's client-facing shape (MASTER-PLAN §1 D-11) ---------

export type HardwareDeviceKind = "PRINTER" | "DRAWER" | "DISPLAY" | "SCALE" | "LABEL";
export type HardwareConnection = "WEBUSB" | "WEBSERIAL" | "BRIDGE";

/**
 * The client-side projection of a `pos_hardware_profiles` row (the table
 * lands W-202 — T-12; this wave's service consumes the SHAPE, the panel
 * wires the store). vendor/product ids are NUMBERS here (the profile's
 * hex strings parse at the panel boundary); `drawerPin` is the kick
 * connector pin (the pin map); `displayColumns` defaults to the 2×20 norm.
 */
export interface HardwareDeviceProfile {
  readonly id?: string;
  readonly deviceKind: HardwareDeviceKind;
  readonly connection: HardwareConnection;
  readonly vendorId?: number;
  readonly productId?: number;
  /** WEBSERIAL line rate — printers default 19200, displays 9600. */
  readonly baudRate?: number;
  readonly drawerPin?: 2 | 5;
  readonly displayColumns?: number;
  readonly receiptSize?: "80mm" | "58mm";
  readonly active?: boolean;
}

// -- the structural WebUSB/WebSerial surface (ZERO new @types deps) -------------

interface UsbEndpointLike {
  readonly endpointNumber: number;
  readonly direction: "in" | "out";
  readonly type: "bulk" | "interrupt" | "iso";
}
interface UsbAlternateLike {
  readonly endpoints: readonly UsbEndpointLike[];
}
interface UsbInterfaceLike {
  readonly interfaceNumber: number;
  readonly alternates: readonly UsbAlternateLike[];
}
interface UsbConfigurationLike {
  readonly configurationValue: number;
  readonly interfaces: readonly UsbInterfaceLike[];
}
export interface UsbDeviceLike {
  opened: boolean;
  configuration: UsbConfigurationLike | null;
  open(): Promise<void>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  transferOut(endpointNumber: number, data: BufferSource): Promise<unknown>;
  close(): Promise<void>;
}
interface UsbFilterLike {
  readonly vendorId?: number;
  readonly productId?: number;
}
interface UsbApiLike {
  requestDevice(options: { filters: readonly UsbFilterLike[] }): Promise<UsbDeviceLike>;
}

interface SerialWriterLike {
  write(data: BufferSource): Promise<number>;
  releaseLock(): void;
}
export interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readonly writable: { getWriter(): SerialWriterLike } | null;
}
interface SerialFilterLike {
  readonly usbVendorId?: number;
  readonly usbProductId?: number;
}
interface SerialApiLike {
  requestPort(options?: { filters?: readonly SerialFilterLike[] }): Promise<SerialPortLike>;
}

type NavigatorWithHardware = Navigator & {
  usb?: UsbApiLike;
  serial?: SerialApiLike;
};

/** The lazy WebUSB probe — null when the browser has no `navigator.usb`. */
function getUsbApi(): UsbApiLike | null {
  if (typeof navigator === "undefined") return null;
  const api = (navigator as NavigatorWithHardware).usb;
  return api !== undefined && typeof api.requestDevice === "function" ? api : null;
}

/** The lazy WebSerial probe — null when the browser has no `navigator.serial`. */
function getSerialApi(): SerialApiLike | null {
  if (typeof navigator === "undefined") return null;
  const api = (navigator as NavigatorWithHardware).serial;
  return api !== undefined && typeof api.requestPort === "function" ? api : null;
}

// -- capability detection (T-09's own task row) -----------------------------------

export interface HardwareCapabilities {
  /** The page is a secure context (WebUSB/WebSerial require it in Chrome). */
  readonly secureContext: boolean;
  readonly webusb: boolean;
  readonly webserial: boolean;
  readonly bridge: boolean;
  readonly bridgePrint: boolean;
}

/**
 * The browser + shell capability probe (jsdom-safe: absent APIs read as
 * false, never a throw). `bridge`/`bridgePrint` come from the validated
 * `__erpDesktop` (detectBridge — the fail-closed 021 structural check).
 */
export function detectHardwareCapabilities(): HardwareCapabilities {
  const bridge = detectBridge();
  const secureContext =
    typeof window !== "undefined" && typeof window.isSecureContext === "boolean"
      ? window.isSecureContext
      : false;
  return {
    secureContext,
    webusb: getUsbApi() !== null,
    webserial: getSerialApi() !== null,
    bridge: bridge !== null,
    bridgePrint: bridge !== null && bridge.capabilities.print === true,
  };
}

// -- the byte transports -----------------------------------------------------------

export type HardwareTransportKind = "WEBUSB" | "WEBSERIAL" | "BRIDGE";

export interface RawByteTransport {
  readonly kind: HardwareTransportKind;
  /** A human-readable identity for the panel's ack reports. */
  readonly label: string;
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
}

const DEFAULT_PRINTER_BAUD = 19200;
const DEFAULT_DISPLAY_BAUD = 9600;

function defaultBaud(kind: HardwareDeviceKind): number {
  return kind === "DISPLAY" ? DEFAULT_DISPLAY_BAUD : DEFAULT_PRINTER_BAUD;
}

/** Open a WebUSB printer: requestDevice → open → selectConfiguration(1) →
 * claim the first interface carrying a bulk OUT endpoint (the ESC/POS
 * thermal class) — the endpoint number is captured for transferOut. */
async function openUsbTransport(profile: HardwareDeviceProfile): Promise<RawByteTransport> {
  const usb = getUsbApi();
  if (usb === null) {
    throw new Error("WebUSB is not available in this browser (navigator.usb absent)");
  }
  const filters: UsbFilterLike[] =
    profile.vendorId === undefined
      ? []
      : profile.productId === undefined
        ? [{ vendorId: profile.vendorId }]
        : [{ vendorId: profile.vendorId, productId: profile.productId }];
  const device = await usb.requestDevice({ filters });
  await device.open();
  if (device.configuration === null) {
    await device.selectConfiguration(1);
  }
  let endpoint: number | null = null;
  let ifaceNumber: number | null = null;
  for (const iface of device.configuration?.interfaces ?? []) {
    for (const alternate of iface.alternates) {
      const candidate = alternate.endpoints.find((e) => e.direction === "out" && e.type === "bulk");
      if (candidate !== undefined) {
        endpoint = candidate.endpointNumber;
        ifaceNumber = iface.interfaceNumber;
        break;
      }
    }
    if (endpoint !== null) break;
  }
  if (endpoint === null || ifaceNumber === null) {
    await device.close();
    throw new Error("the selected USB device exposes no bulk OUT endpoint (not an ESC/POS printer?)");
  }
  await device.claimInterface(ifaceNumber);
  return {
    kind: "WEBUSB",
    label: `WebUSB endpoint ${endpoint} (vendorId=${profile.vendorId ?? "any"})`,
    write: (data) =>
      device
        .transferOut(
          endpoint as number,
          // TS 5.9: `new Uint8Array(arrayLike)` lands on the ArrayBuffer
          // variant — the BufferSource the WebUSB seam demands.
          new Uint8Array(data),
        )
        .then(() => undefined),
    close: () => device.close().then(() => undefined),
  };
}

/** Open a WebSerial port (printer or pole display): requestPort → open at
 * the profile's baud → per-write writer (lock taken and released around
 * each write — the retained port stays open across acts). */
async function openSerialTransport(profile: HardwareDeviceProfile): Promise<RawByteTransport> {
  const serial = getSerialApi();
  if (serial === null) {
    throw new Error("WebSerial is not available in this browser (navigator.serial absent)");
  }
  const filters: SerialFilterLike[] =
    profile.vendorId === undefined
      ? []
      : profile.productId === undefined
        ? [{ usbVendorId: profile.vendorId }]
        : [{ usbVendorId: profile.vendorId, usbProductId: profile.productId }];
  const port = await serial.requestPort(filters.length > 0 ? { filters } : undefined);
  const baudRate = profile.baudRate ?? defaultBaud(profile.deviceKind);
  await port.open({ baudRate });
  if (port.writable === null) {
    await port.close();
    throw new Error("the serial port opened without a writable stream");
  }
  const writable = port.writable;
  return {
    kind: "WEBSERIAL",
    label: `WebSerial ${baudRate} baud (vendorId=${profile.vendorId ?? "any"})`,
    write: async (data) => {
      const writer = writable.getWriter();
      try {
        // the ArrayBuffer variant — the BufferSource the writer seam demands.
        await writer.write(new Uint8Array(data));
      } finally {
        writer.releaseLock();
      }
    },
    close: async () => {
      try {
        await port.close();
      } catch {
        // A close on an already-closed port is a no-op for the caller —
        // the retained-handle lifecycle never re-throws at teardown.
      }
    },
  };
}

/** The BRIDGE transport: routes raw bytes to the shell's configured
 * printer through the 021 `print.printRaw` contract member. NOT closable
 * (the bridge belongs to the shell, never to an act). */
function openBridgeTransport(): RawByteTransport {
  const bridge = detectBridge();
  if (bridge === null || bridge.capabilities.print !== true) {
    throw new Error("the desktop bridge is absent or its print capability is off");
  }
  return {
    kind: "BRIDGE",
    label: `DesktopBridge printRaw v${bridge.version}`,
    write: (data) => bridge.print.printRaw(data).then(() => undefined),
    close: () => Promise.resolve(),
  };
}

/** Open a transport from a profile by its configured connection kind. */
export async function openTransport(profile: HardwareDeviceProfile): Promise<RawByteTransport> {
  if (profile.connection === "WEBUSB") return openUsbTransport(profile);
  if (profile.connection === "WEBSERIAL") return openSerialTransport(profile);
  return openBridgeTransport();
}

// -- the retained-connection singletons (the panel's connect act, W-202) ---------

let retainedPrinter: RawByteTransport | null = null;
let retainedPrinterLabel = "";
let retainedDisplay: RawByteTransport | null = null;
let retainedDisplayLabel = "";
let retainedDisplayColumns = DEFAULT_DISPLAY_COLUMNS;

/** The retained printer transport (the counter's hot path), or null. */
export function printerTransport(): RawByteTransport | null {
  return retainedPrinter;
}

/** The retained display transport, or null. */
export function displayTransport(): RawByteTransport | null {
  return retainedDisplay;
}

/**
 * Retain a printer for the counter's hot path (the panel's connect act):
 * opens per the profile and KEEPS the handle (the next requestDevice
 * would re-prompt — the browser's own gesture law). A previously retained
 * printer is closed first (exactly one retained printer at a time).
 */
export async function retainPrinter(profile: HardwareDeviceProfile): Promise<HardwareActResult> {
  await closePrinter();
  try {
    const transport = await openTransport(profile);
    retainedPrinter = transport;
    retainedPrinterLabel = transport.label;
    return { ok: true, transport: transport.kind, detail: transport.label };
  } catch (cause) {
    return { ok: false, reason: "OPEN_FAILED", detail: String(cause) };
  }
}

/** Retain the pole display (the serial profile — the bridge has no
 * display member, so a BRIDGE connection kind refuses typed). */
export async function retainDisplay(profile: HardwareDeviceProfile): Promise<HardwareActResult> {
  await closeDisplay();
  if (profile.connection === "BRIDGE") {
    return {
      ok: false,
      reason: "NOT_SUPPORTED",
      detail: "the bridge contract has no display member — the display rides WebSerial only",
    };
  }
  try {
    const transport = await openTransport(profile);
    retainedDisplay = transport;
    retainedDisplayLabel = transport.label;
    retainedDisplayColumns = profile.displayColumns ?? DEFAULT_DISPLAY_COLUMNS;
    return { ok: true, transport: transport.kind, detail: transport.label };
  } catch (cause) {
    return { ok: false, reason: "OPEN_FAILED", detail: String(cause) };
  }
}

/** Close the retained printer (panel's disconnect act) — never throws. */
export async function closePrinter(): Promise<void> {
  const transport = retainedPrinter;
  retainedPrinter = null;
  retainedPrinterLabel = "";
  if (transport !== null) {
    await transport.close().catch(() => undefined);
  }
}

/** Close the retained display — never throws. */
export async function closeDisplay(): Promise<void> {
  const transport = retainedDisplay;
  retainedDisplay = null;
  retainedDisplayLabel = "";
  retainedDisplayColumns = DEFAULT_DISPLAY_COLUMNS;
  if (transport !== null) {
    await transport.close().catch(() => undefined);
  }
}

/** The specs' reset: closes both singletons (no act state leaks between
 * test cases; the vitest suite is the only consumer). */
export async function resetHardwareForTests(): Promise<void> {
  await closePrinter();
  await closeDisplay();
}

// -- the typed act results -----------------------------------------------------------

export type HardwareActResult =
  | { readonly ok: true; readonly transport: HardwareTransportKind; readonly detail: string }
  | {
      readonly ok: false;
      readonly reason: "NOT_SUPPORTED" | "NOT_CONNECTED" | "OPEN_FAILED" | "WRITE_FAILED";
      readonly detail?: string;
    };

// -- the acts ------------------------------------------------------------------------

/**
 * THE RECEIPT PRINT PATH (D-08's letter): the bytes go to the RETAINED
 * printer, else the BRIDGE (its print capability), else the caller takes
 * the window.print floor — the returned marker, never a throw.
 */
export async function printReceiptThroughHardware(bytes: Uint8Array): Promise<"DEVICE" | "BRIDGE" | "WINDOW_PRINT"> {
  if (retainedPrinter !== null) {
    try {
      await retainedPrinter.write(bytes);
      return "DEVICE";
    } catch {
      // fall through to the bridge — a failed retained device never
      // blocks the receipt (the standing degradation ladder).
    }
  }
  const bridge = detectBridge();
  if (bridge !== null && bridge.capabilities.print === true) {
    try {
      await bridge.print.printRaw(bytes);
      return "BRIDGE";
    } catch {
      // fall through to the window.print floor.
    }
  }
  return "WINDOW_PRINT";
}

/**
 * THE DRAWER KICK on sale completion (the ONLINE path, D-09): the `ESC p`
 * pulse rides the SAME retained ESC/POS plane, else the bridge, else the
 * typed NOT_CONNECTED refusal — a hardware miss NEVER throws into the
 * sale flow (the sale already posted; the kick is best-effort by design).
 */
export async function kickDrawer(pin: 2 | 5 = 2): Promise<HardwareActResult> {
  const bytes = drawerKick(pin);
  if (retainedPrinter !== null) {
    try {
      await retainedPrinter.write(bytes);
      return { ok: true, transport: retainedPrinter.kind, detail: retainedPrinterLabel };
    } catch (cause) {
      return { ok: false, reason: "WRITE_FAILED", detail: String(cause) };
    }
  }
  const bridge = detectBridge();
  if (bridge !== null && bridge.capabilities.print === true) {
    try {
      await bridge.print.printRaw(bytes);
      return { ok: true, transport: "BRIDGE", detail: `DesktopBridge printRaw v${bridge.version}` };
    } catch (cause) {
      return { ok: false, reason: "WRITE_FAILED", detail: String(cause) };
    }
  }
  return { ok: false, reason: "NOT_CONNECTED" };
}

/**
 * THE OFFLINE DRAWER KICK (the plan's honest boundary): an offline sale
 * completes in the shell's context — the kick rides the BRIDGE ONLY, never
 * the retained browser device (the online hardware session's device is
 * not the offline sale's counterparty; a silent cross-session kick would
 * be a boundary lie). A browser without a shell reads NOT_CONNECTED
 * (offline POS requires the shell anyway — the 021 floor).
 */
export async function kickDrawerThroughBridge(pin: 2 | 5 = 2): Promise<HardwareActResult> {
  const bridge = detectBridge();
  if (bridge === null || bridge.capabilities.print !== true) {
    return { ok: false, reason: "NOT_CONNECTED" };
  }
  try {
    await bridge.print.printRaw(drawerKick(pin));
    return { ok: true, transport: "BRIDGE", detail: `DesktopBridge printRaw v${bridge.version}` };
  } catch (cause) {
    return { ok: false, reason: "WRITE_FAILED", detail: String(cause) };
  }
}

/**
 * THE CUSTOMER DISPLAY LINE (D-09): the running total + the last line on
 * the retained serial display (the clear + two-row frame rewrites the
 * whole display — no stale half-frame). THE HONEST BOUNDARY: the 2×20
 * ASCII pole display renders the LATIN plane (no Arabic shaping on the
 * hardware — the Arabic surface is the printed receipt + the web UI).
 */
export async function updateDisplay(content: {
  readonly line1: string;
  readonly line2: string;
}): Promise<HardwareActResult> {
  if (retainedDisplay === null) {
    return { ok: false, reason: "NOT_CONNECTED" };
  }
  try {
    await retainedDisplay.write(
      renderDisplayFrame(content, { columns: retainedDisplayColumns }),
    );
    return { ok: true, transport: retainedDisplay.kind, detail: retainedDisplayLabel };
  } catch (cause) {
    return { ok: false, reason: "WRITE_FAILED", detail: String(cause) };
  }
}

// -- the test actions (the W-202 panel's acts, proven by this wave's specs) ---------

export interface HardwareTestReport {
  readonly act: "test-print" | "test-drawer" | "test-display";
  readonly ok: boolean;
  readonly transport: HardwareTransportKind | "NONE";
  /** The built byte count — the deterministic proof alongside the ack. */
  readonly bytes: number;
  readonly detail: string;
}

/** The width mapping from the payload's template marker. */
export function widthFromTemplate(template: "receipt-80" | "receipt-58"): ReceiptWidth {
  return template === "receipt-58" ? 58 : 80;
}

/**
 * The structural guard for a server-rendered receipt payload
 * (`PosReceiptRender.payload` is `Record<string, unknown>` at the BFF
 * seam): validates the fields the raw builder consumes — fail-closed to
 * null, and the caller takes the window.print floor (a half-shaped
 * payload NEVER prints a half receipt).
 */
export function asReceiptPayload(candidate: Record<string, unknown> | null | undefined): ReceiptPayload | null {
  if (candidate === null || typeof candidate !== "object") return null;
  const template = candidate.template;
  if (template !== "receipt-80" && template !== "receipt-58") return null;
  const locale = candidate.locale;
  if (locale !== "ar" && locale !== "en") return null;
  if (typeof candidate.merchantName !== "string" || candidate.merchantName === "") return null;
  if (typeof candidate.docNo !== "string" || candidate.docNo === "") return null;
  if (typeof candidate.paymentMethod !== "string") return null;
  if (!Array.isArray(candidate.items)) return null;
  for (const item of candidate.items) {
    if (item === null || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    if (
      typeof row.name !== "string" ||
      typeof row.qty !== "string" ||
      typeof row.price !== "string" ||
      typeof row.total !== "string"
    ) {
      return null;
    }
  }
  if (!Array.isArray(candidate.totals)) return null;
  for (const total of candidate.totals) {
    if (total === null || typeof total !== "object") return null;
    const row = total as Record<string, unknown>;
    if (typeof row.label !== "string" || typeof row.amount !== "string") return null;
  }
  return candidate as unknown as ReceiptPayload;
}

/**
 * The test-print act: builds the standing bilingual test receipt (80/58mm
 * per the profile's receiptSize), connects FRESH from the profile (the
 * operator's explicit gesture — requestDevice prompts per test), writes,
 * closes, and reports the ack + the built byte count.
 */
export async function runTestPrint(
  profile: HardwareDeviceProfile,
  locale: "ar" | "en" = "ar",
): Promise<HardwareTestReport> {
  // PHASE-061 (W-202 — T-11, D-10): the LABEL device kind rides the SAME
  // raw-bytes path with its own standing specimen (the honest split: the
  // hardware here, the template design in 062).
  const bytes =
    profile.deviceKind === "LABEL"
      ? renderTestLabelBytes({ locale })
      : renderTestReceiptBytes({
          width: profile.receiptSize === "58mm" ? 58 : 80,
          locale,
        });
  let transport: RawByteTransport;
  try {
    transport = await openTransport(profile);
  } catch (cause) {
    return { act: "test-print", ok: false, transport: "NONE", bytes: bytes.length, detail: String(cause) };
  }
  try {
    await transport.write(bytes);
    return { act: "test-print", ok: true, transport: transport.kind, bytes: bytes.length, detail: transport.label };
  } catch (cause) {
    return { act: "test-print", ok: false, transport: transport.kind, bytes: bytes.length, detail: String(cause) };
  } finally {
    await transport.close().catch(() => undefined);
  }
}

/** The drawer-kick test act: the `ESC p` pulse through the profile's
 * connection (a dedicated drawer profile's own transport, or the
 * printer's kick connector when the profile is the printer). */
export async function runTestDrawerKick(profile: HardwareDeviceProfile): Promise<HardwareTestReport> {
  const bytes = drawerKick(profile.drawerPin ?? 2);
  let transport: RawByteTransport;
  try {
    transport = await openTransport(profile);
  } catch (cause) {
    return { act: "test-drawer", ok: false, transport: "NONE", bytes: bytes.length, detail: String(cause) };
  }
  try {
    await transport.write(bytes);
    return { act: "test-drawer", ok: true, transport: transport.kind, bytes: bytes.length, detail: transport.label };
  } catch (cause) {
    return { act: "test-drawer", ok: false, transport: transport.kind, bytes: bytes.length, detail: String(cause) };
  } finally {
    await transport.close().catch(() => undefined);
  }
}

/** The display test act: a fixed two-row frame through the display's
 * serial profile — the operator reads the rendered specimen on the pole. */
export async function runTestDisplay(profile: HardwareDeviceProfile): Promise<HardwareTestReport> {
  if (profile.connection === "BRIDGE") {
    return {
      act: "test-display",
      ok: false,
      transport: "NONE",
      bytes: 0,
      detail: "the bridge contract has no display member — the display rides WebSerial only",
    };
  }
  const bytes = renderDisplayFrame(
    { line1: "DISPLAY TEST", line2: "1234567890123456789" },
    { columns: profile.displayColumns ?? DEFAULT_DISPLAY_COLUMNS },
  );
  let transport: RawByteTransport;
  try {
    transport = await openTransport(profile);
  } catch (cause) {
    return { act: "test-display", ok: false, transport: "NONE", bytes: bytes.length, detail: String(cause) };
  }
  try {
    await transport.write(bytes);
    return { act: "test-display", ok: true, transport: transport.kind, bytes: bytes.length, detail: transport.label };
  } catch (cause) {
    return { act: "test-display", ok: false, transport: transport.kind, bytes: bytes.length, detail: String(cause) };
  } finally {
    await transport.close().catch(() => undefined);
  }
}
