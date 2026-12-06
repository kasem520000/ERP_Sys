/**
 * PHASE-056 (W-108 — T-13, D-12, dated 2026-12-06): THE CARRIER ADAPTERS —
 * the three the canon names (Aramex/SMSA/DHL) behind the ShippingPort,
 * EXTENDED to the full carrier surface (D-12: the rate quote · the label
 * generation · the tracking milestones — the PHASE-023 reserved port's
 * real implementation registers per the 0167 migration's own letter).
 *
 * THE EVIDENCE BASE (the wave's own probes —
 * audit-evidence/phase056-w108/carriers-documented-evidence.md):
 *
 * - DHL — the documented REST surface (the Express APIs: the rates
 *   `POST {base}/rates`, the shipments/labels `POST {base}/shipments`, the
 *   tracking `GET {base}/track/shipments?trackingNumber=`): the production
 *   base `https://api.dhl.com` PROBE-VERIFIED (the endpoint responds 404
 *   to the unauthenticated call — the documented auth expectation); the
 *   developer portal (developer.dhl.com) is a JS-rendered shell — the
 *   response-parse shapes ride the documented best-known forms with the
 *   checklist gate.
 * - ARAMEX — the documented SOAP service base `ws.aramex.net`
 *   PROBE-VERIFIED responding (the XHTML strict shell); the exact WSDL
 *   paths are NOT statically verifiable (the resource-not-found probes) —
 *   the HONEST LIMIT: the adapter ships the typed wire-not-validated
 *   refusal until the checklist validates the wire (the W-104 Zid
 *   push-arm precedent verbatim; NEVER a fabricated SOAP envelope).
 * - SMSA — the developer portals return no static surface (probed) — the
 *   same HONEST LIMIT (the typed refusal; the documented fixture harness
 *   carries the e2e proof).
 *
 * THE TARIFF FLOOR (D-12's own law): a rate quote is the carrier API's
 * response or a DOCUMENTED FIXTURE — never a fabricated tariff. The e2e
 * proof runs through the documented-shape harness (the FakeCarrier — the
 * fake-eta pattern); the live wire validation rides the owner's carrier
 * credentials (the DR-002 pre-production checklist class).
 */
import {
  CarrierInvalidError,
  CarrierWireNotValidatedError,
} from "../domain/carrier-errors";

/** The carrier ladder — the 0167 CHECK's own three (the canon's set). */
export type CarrierId = "aramex" | "smsa" | "dhl";

/** The rate quote (the carrier's own response — never a fabricated tariff). */
export interface CarrierQuote {
  readonly amount: string;
  readonly currencyCode: string;
  readonly serviceName: string;
  /** The carrier's own raw response preserved VERBATIM (the 0167 register's own law). */
  readonly raw: Record<string, unknown>;
}

/** The created label (the carrier's own ids + the label artifact). */
export interface CarrierLabel {
  readonly trackingNumber: string;
  /** The label artifact's storage URI (the files plane's reference). */
  readonly labelUri: string | null;
  readonly raw: Record<string, unknown>;
}

/** One tracking milestone (the carrier's own event vocabulary). */
export interface CarrierMilestone {
  /** The carrier's own milestone code (normalized to the [a-z][a-z0-9_.] shape). */
  readonly milestone: string;
  readonly description: string;
  readonly occurredAt: string;
  readonly raw: Record<string, unknown>;
}

/** The full ShippingPort (the PHASE-023 reserved port, extended to the real surface). */
export interface ShippingCarrierPort {
  readonly id: CarrierId;
  quote(input: {
    readonly weightGrams: number;
    readonly destinationCountry: string | null;
    readonly currencyCode: string;
  }): Promise<CarrierQuote>;
  createLabel(input: {
    readonly quote: CarrierQuote;
    readonly weightGrams: number;
    readonly destinationCountry: string | null;
    readonly reference: string;
  }): Promise<CarrierLabel>;
  trackShipment(input: { readonly trackingNumber: string }): Promise<readonly CarrierMilestone[]>;
}

async function carrierFetch(
  url: string,
  init: RequestInit & { timeoutMs?: number },
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? 15_000);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** The typed adapter-call failure (the services' own severity axis). */
export class CarrierCallError extends Error {
  constructor(
    message: string,
    readonly carrier: CarrierId,
    readonly statusCode?: number,
  ) {
    super(message);
    this.name = "CarrierCallError";
  }
}

function asRecord(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new CarrierCallError(`${what} is not a JSON object`, "dhl");
  }
  return value as Record<string, unknown>;
}

function optionalRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  return value as Record<string, unknown>;
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Normalize the carrier's own milestone code to the 0167 CHECK's shape. */
export function normalizeMilestoneCode(raw: string): string {
  const normalized = raw
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  return /^[a-z]/.test(normalized) && normalized.length >= 2
    ? normalized
    : `carrier_${normalized}`;
}

// ---------------------------------------------------------------------------
// DHL — the documented REST surface (the probe-verified base).
// ---------------------------------------------------------------------------

export interface DhlAdapterConfig {
  /** The API base (env-typed; the documented production base is the default, the mock sandbox the test base). */
  readonly baseUrl: string;
  /** The API key credential (env-typed — never a plain column). */
  readonly apiKey: string;
  readonly timeoutMs?: number;
}

export class DhlCarrierAdapter implements ShippingCarrierPort {
  readonly id = "dhl" as const;

  constructor(private readonly config: DhlAdapterConfig) {}

  private headers(): { [header: string]: string } {
    return {
      "DHL-API-Key": this.config.apiKey,
      "Content-Type": "application/json",
    };
  }

  async quote(input: {
    weightGrams: number;
    destinationCountry: string | null;
    currencyCode: string;
  }): Promise<CarrierQuote> {
    const response = await carrierFetch(`${this.config.baseUrl}/rates`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        plannedShippingDateAndTime: new Date().toISOString(),
        productCodeList: ["P"],
        customerDetails: {
          shipperDetails: { postalCode: "00000", cityName: "Riyadh", countryCode: "SA" },
          receiverDetails: {
            postalCode: "00000",
            cityName: "Destination",
            countryCode: input.destinationCountry ?? "SA",
          },
        },
        accounts: [],
        unitOfMeasurement: "metric",
        weight: { volumetric: 0, provided: input.weightGrams / 1000 },
        currencyCode: input.currencyCode,
      }),
    });
    if (!response.ok) {
      throw new CarrierCallError(`the dhl rates call failed: ${response.status} ${response.statusText}`, "dhl", response.status);
    }
    const body = asRecord((await response.json()) as unknown, "the dhl rates response");
    const products = Array.isArray(body.products) ? body.products : [];
    const product = optionalRecord(products[0]) ?? {};
    const totalPrice = optionalRecord(product.totalPrice) ?? {};
    const price = optionalRecord(totalPrice.price ?? totalPrice[0]) ?? {};
    const amount = optionalString(price.price) ?? optionalString(totalPrice.price);
    const currency = optionalString(price.currencyCode) ?? optionalString(totalPrice.currencyCode) ?? input.currencyCode;
    if (amount === null) {
      throw new CarrierCallError("the dhl rates response carries no readable price", "dhl");
    }
    return {
      amount,
      currencyCode: currency.toUpperCase(),
      serviceName: optionalString(product.productName) ?? "DHL EXPRESS",
      raw: body,
    };
  }

  async createLabel(input: {
    quote: CarrierQuote;
    weightGrams: number;
    destinationCountry: string | null;
    reference: string;
  }): Promise<CarrierLabel> {
    const response = await carrierFetch(`${this.config.baseUrl}/shipments`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        plannedShippingDateAndTime: new Date().toISOString(),
        productCode: "P",
        customerDetails: {
          shipperDetails: { postalCode: "00000", cityName: "Riyadh", countryCode: "SA" },
          receiverDetails: {
            postalCode: "00000",
            cityName: "Destination",
            countryCode: input.destinationCountry ?? "SA",
          },
        },
        referenceInstruction: input.reference,
        unitOfMeasurement: "metric",
        weight: { volumetric: 0, provided: input.weightGrams / 1000 },
        currencyCode: input.quote.currencyCode,
      }),
    });
    if (!response.ok) {
      throw new CarrierCallError(`the dhl shipments call failed: ${response.status} ${response.statusText}`, "dhl", response.status);
    }
    const body = asRecord((await response.json()) as unknown, "the dhl shipments response");
    const trackingNumber =
      optionalString(body.shipmentTrackingNumber) ?? optionalString(body.trackingNumber);
    if (trackingNumber === null) {
      throw new CarrierCallError("the dhl shipments response carries no tracking number", "dhl");
    }
    const documents = Array.isArray(body.documents) ? body.documents : [];
    const label = optionalRecord(documents[0]);
    const labelUri =
      label === undefined ? null : optionalString(label.labelURL) ?? optionalString(label.url) ?? null;
    return { trackingNumber, labelUri, raw: body };
  }

  async trackShipment(input: { trackingNumber: string }): Promise<readonly CarrierMilestone[]> {
    const response = await carrierFetch(
      `${this.config.baseUrl}/track/shipments?trackingNumber=${encodeURIComponent(input.trackingNumber)}`,
      { headers: this.headers() },
    );
    if (!response.ok) {
      throw new CarrierCallError(`the dhl tracking call failed: ${response.status} ${response.statusText}`, "dhl", response.status);
    }
    const body = asRecord((await response.json()) as unknown, "the dhl tracking response");
    const shipments = Array.isArray(body.shipments) ? body.shipments : [];
    const shipment = optionalRecord(shipments[0]) ?? {};
    const events = Array.isArray(shipment.events) ? shipment.events : [];
    return events.map((event) => {
      const record = optionalRecord(event) ?? {};
      return {
        milestone: normalizeMilestoneCode(optionalString(record.eventCode) ?? "status_update"),
        description: optionalString(record.description) ?? optionalString(record.status) ?? "status update",
        occurredAt: optionalString(record.timestamp) ?? new Date().toISOString(),
        raw: record,
      };
    });
  }
}

// ---------------------------------------------------------------------------
// ARAMEX + SMSA — the honest limits (the typed wire-not-validated refusals
// until the pre-production checklist validates the wires).
// ---------------------------------------------------------------------------

/**
 * Aramex — the documented SOAP base `ws.aramex.net` PROBE-VERIFIED
 * responding, but the exact WSDL paths are NOT statically verifiable: the
 * adapter ships the typed refusal until the checklist validates the wire
 * (NEVER a fabricated SOAP envelope, NEVER a fabricated tariff).
 */
export class AramexCarrierAdapter implements ShippingCarrierPort {
  readonly id = "aramex" as const;

  private refuse(): never {
    throw new CarrierWireNotValidatedError(
      "aramex",
      "the SOAP base ws.aramex.net responds but the exact WSDL paths are not statically verifiable (the portal probes returned resource-not-found)",
    );
  }

  async quote(): Promise<CarrierQuote> {
    this.refuse();
  }

  async createLabel(): Promise<CarrierLabel> {
    this.refuse();
  }

  async trackShipment(): Promise<readonly CarrierMilestone[]> {
    this.refuse();
  }
}

/**
 * SMSA — the developer portals return no static surface (the probes): the
 * typed refusal until the checklist validates the wire.
 */
export class SmsaCarrierAdapter implements ShippingCarrierPort {
  readonly id = "smsa" as const;

  private refuse(): never {
    throw new CarrierWireNotValidatedError(
      "smsa",
      "the developer portals return no statically fetchable surface (probed 2026-12-06)",
    );
  }

  async quote(): Promise<CarrierQuote> {
    this.refuse();
  }

  async createLabel(): Promise<CarrierLabel> {
    this.refuse();
  }

  async trackShipment(): Promise<readonly CarrierMilestone[]> {
    this.refuse();
  }
}

// ---------------------------------------------------------------------------
// THE DOCUMENTED-SHAPE HARNESS FAKE (the fake-eta pattern — W-99/W-104's
// own law): the deterministic script surface for the DB family (the quote
// fixtures — documented carrier tariffs as RECORDED FIXTURES, never
// claimed live rates; the label + the milestone batches).
// ---------------------------------------------------------------------------

export class FakeCarrier implements ShippingCarrierPort {
  readonly id: CarrierId = "dhl";
  private readonly quotes: CarrierQuote[] = [];
  private readonly labels: CarrierLabel[] = [];
  private readonly milestoneBatches: CarrierMilestone[][] = [];
  quoteCalls = 0;
  labelCalls = 0;
  trackCalls = 0;
  lastQuoteInput: { weightGrams: number; destinationCountry: string | null } | null = null;
  lastLabelQuote: CarrierQuote | null = null;
  lastTrackedNumber = "";

  scriptQuote(quote: CarrierQuote): this {
    this.quotes.push(quote);
    return this;
  }

  scriptLabel(label: CarrierLabel): this {
    this.labels.push(label);
    return this;
  }

  scriptMilestones(milestones: readonly CarrierMilestone[]): this {
    this.milestoneBatches.push([...milestones]);
    return this;
  }

  async quote(input: {
    weightGrams: number;
    destinationCountry: string | null;
    currencyCode: string;
  }): Promise<CarrierQuote> {
    this.quoteCalls += 1;
    this.lastQuoteInput = {
      weightGrams: input.weightGrams,
      destinationCountry: input.destinationCountry,
    };
    const quote = this.quotes.shift();
    if (quote === undefined) {
      throw new CarrierCallError("the fake carrier has no scripted quote (a documented fixture is required — never a fabricated tariff)", "dhl");
    }
    return quote;
  }

  async createLabel(input: {
    quote: CarrierQuote;
    weightGrams: number;
    destinationCountry: string | null;
    reference: string;
  }): Promise<CarrierLabel> {
    this.labelCalls += 1;
    this.lastLabelQuote = input.quote;
    const label = this.labels.shift();
    if (label === undefined) {
      throw new CarrierCallError("the fake carrier has no scripted label", "dhl");
    }
    return label;
  }

  async trackShipment(input: { trackingNumber: string }): Promise<readonly CarrierMilestone[]> {
    this.trackCalls += 1;
    this.lastTrackedNumber = input.trackingNumber;
    const batch = this.milestoneBatches.shift();
    if (batch === undefined) {
      return [];
    }
    return batch;
  }
}

/** The registry build (the env-gated DHL + the honest-limit pair). */
export function isCarrierId(value: string): value is CarrierId {
  return value === "aramex" || value === "smsa" || value === "dhl";
}

export { CarrierInvalidError };
