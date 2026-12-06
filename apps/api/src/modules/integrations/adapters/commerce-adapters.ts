/**
 * PHASE-056 (W-104 — T-09, D-10, dated 2026-12-06): THE COMMERCE PLATFORM
 * ADAPTERS — the four the canon names (Salla/Zid/Shopify/WooCommerce)
 * speaking the PHASE-023 commerce-port (pullOrders/pushPrice/pushStock —
 * the port implemented, never redesigned) + the OAuth surfaces (the
 * documented code exchange + the refresh) + the connection-health probe
 * (the REAL last-call outcome — never a fabricated healthy face).
 *
 * THE EVIDENCE BASE (the wave's own probe set —
 * audit-evidence/phase056-w104/README.md, the D-06 documented-evidence
 * discipline):
 *
 * - SALLA — the OAuth token endpoint `POST {oauth}/oauth2/token` (the RFC
 *   6749 form: grant_type/client_id/client_secret/code/redirect_uri —
 *   PROBE-VERIFIED: the endpoint refuses a malformed exchange with the
 *   RFC's own error shape) + the orders surface
 *   `GET {api}/admin/v2/orders` (PROBE-VERIFIED: the endpoint demands the
 *   API key — "please provide a valid API Key"). The docs portal
 *   (docs.salla.dev) is a JS-rendered shell: the product push paths ride
 *   the documented best-known shapes against the env-configured base, the
 *   exact wire validation in the DR-002-class pre-production checklist
 *   (the honest-limit record — the HyperPay/PayTabs precedent verbatim).
 * - ZID — the docs portal (docs.zid.sa) is an apidog JS-rendered shell
 *   disclosing the base `https://api.zid.sa/`: the adapter rides the
 *   env-configured bases with the documented RFC 6749 authorization-code
 *   shapes; the exact order/product wire paths ride the pre-production
 *   checklist (the placeholder-port law — no fabricated endpoint is
 *   hard-committed as verified).
 * - SHOPIFY — the documented OAuth code exchange
 *   `POST https://{shop}/admin/oauth/access_token` ({client_id,
 *   client_secret, code} → {access_token, scope} — the offline access
 *   shape: no refresh token, no expiry) + the documented Admin REST
 *   surface `GET/PUT /admin/api/{version}/orders.json`/`products.json`/
 *   `variants/{id}.json` (the order resource's own documented shape:
 *   total_price/currency/line_items[{sku, quantity, price}] — the docs
 *   page fetched whole as the wave's evidence).
 * - WOOCOMMERCE — the documented REST API
 *   `GET {storeUrl}/wp-json/wc/v3/orders` with HTTP Basic
 *   (consumer_key:consumer_secret — the docs' own auth letter) + the
 *   documented products surface (`GET /products?sku=` ·
 *   `PUT /products/{id}` — the order/product schemas documented verbatim
 *   in the fetched docs). The consumer keys are ADMIN-CREATED in the
 *   store (the documented key shape: no OAuth exchange exists — the keys
 *   arrive at connect, never through a fabricated exchange).
 *
 * THE HONESTY FLOOR (D-10/D-06): the e2e proof for this wave runs against
 * the documented-shape harness (the fake adapter — the fake-eta pattern);
 * the LIVE sandbox validation rides the owner's account credentials (the
 * DR-002 pre-production checklist class). No card data, no fabricated
 * tariffs, no fabricated endpoints-as-verified.
 */
import type { ChannelOrder, CommerceChannelPort } from "../../sales/adapters/commerce/commerce-port";
import {
  type CommercePlatform,
  type OAuthTokenGrant,
  parseShopifyGrant,
  parseStandardOAuthGrant,
} from "../domain/commerce-oauth";

/** The connection-health probe's honest outcome (D-10's law). */
export interface CommerceHealthOutcome {
  readonly ok: boolean;
  readonly statusCode?: number;
  /** An auth failure flips the connection TOKEN_EXPIRED (the 0166 ladder). */
  readonly authFailure: boolean;
  readonly error?: string;
}

/** The fulfillment write-back's honest outcome (never a fabricated success). */
export interface FulfillmentWriteResult {
  readonly accepted: boolean;
  /** The honest-limit reason when the wire is not checklist-validated. */
  readonly reason?: string;
}

/** The one-connection adapter surface (the port + the OAuth + the health). */
export interface CommerceAdapter {
  readonly platform: CommercePlatform;
  /** The documented OAuth code exchange (refuses typed on woocommerce — the keys are admin-created). */
  exchangeCode(input: {
    readonly code: string;
    readonly redirectUri: string;
    readonly storeUrl: string | null;
  }): Promise<OAuthTokenGrant>;
  /** The documented refresh grant (absent where the platform's tokens do not expire — the honest per-platform reading). */
  readonly refreshTokens?:
    | ((input: { readonly refreshToken: string; readonly storeUrl: string | null }) => Promise<OAuthTokenGrant>)
    | undefined;
  /** The health probe — a REAL call to the platform's orders surface (per_page=1 / limit=1). */
  probeHealth(input: {
    readonly accessToken: string;
    readonly storeUrl: string | null;
  }): Promise<CommerceHealthOutcome>;
  /** The PHASE-023 port arm for one connection's unsealed credential. */
  channelPortFor(input: {
    readonly accessToken: string;
    readonly storeUrl: string | null;
  }): CommerceChannelPort;
  /**
   * THE FULFILLMENT WRITE-BACK (W-106 — T-11): the platform's own
   * documented fulfillment surface. The honest limit: a platform whose
   * write-back wire is not statically verifiable returns accepted=false
   * with its reason — NEVER a fabricated success.
   */
  writeFulfillment(input: {
    readonly accessToken: string;
    readonly storeUrl: string | null;
    readonly channelOrderId: string;
    readonly trackingNumber: string | null;
  }): Promise<FulfillmentWriteResult>;
}

async function adapterFetch(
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

/** The typed adapter-call failure (the health floor's own severity axis). */
export class CommerceAdapterCallError extends Error {
  constructor(
    message: string,
    readonly platform: CommercePlatform,
    readonly statusCode?: number,
  ) {
    super(message);
    this.name = "CommerceAdapterCallError";
  }
}

function bearer(accessToken: string): { [header: string]: string } {
  return { Authorization: `Bearer ${accessToken}` };
}

function basic(key: string, secret: string): { [header: string]: string } {
  return { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` };
}

async function readErrorDetail(response: Response): Promise<string> {
  const text = await response.text().catch(() => "");
  if (text.length > 0) {
    return `${response.status} ${text.slice(0, 200)}`;
  }
  return `${response.status} ${response.statusText}`;
}

// -- the order-shape mappers (pure — the unit ledger's own subjects) ----------

function asRecord(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new CommerceAdapterCallError(`${what} is not a JSON object`, "salla");
  }
  return value as Record<string, unknown>;
}

function optionalRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  return value as Record<string, unknown>;
}

function stringOf(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function numberString(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value.toString();
  }
  return stringOf(value);
}

function optionalNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.length > 0 && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function customerNameOf(parts: readonly (string | null)[]): string | null {
  const name = parts.filter((part): part is string => part !== null).join(" ").trim();
  return name.length > 0 ? name : null;
}

/**
 * Map a documented Salla order object (the admin/v2 shape —
 * id/date/amount{total, currency}/items[{sku, quantity, amounts{price_without_tax
 * | price}}]/customer{first_name, last_name}) onto the port's ChannelOrder.
 * The exact item-subshape validation rides the pre-production checklist
 * (the docs portal is a JS-rendered shell — the honest-limit record).
 */
export function mapSallaOrder(raw: unknown): ChannelOrder {
  const order = asRecord(raw, "the salla order");
  const amount = optionalRecord(order.amount) ?? {};
  const total = numberString(amount.total) ?? numberString(order.total);
  if (total === null) {
    throw new CommerceAdapterCallError("the salla order carries no readable total", "salla");
  }
  const currency =
    stringOf(amount.currency) ?? stringOf(amount.currency_code) ?? stringOf(order.currency);
  if (currency === null) {
    throw new CommerceAdapterCallError("the salla order carries no readable currency", "salla");
  }
  const rawDate = stringOf(order.date);
  const rawItems = Array.isArray(order.items) ? order.items : [];
  const customer = optionalRecord(order.customer) ?? {};
  return {
    channelOrderId: String(order.id ?? order.reference_id ?? ""),
    orderDate: rawDate ?? new Date(0).toISOString(),
    currencyCode: currency.toUpperCase(),
    total,
    items: rawItems.map((item) => {
      const record = asRecord(item, "the salla order item");
      const amounts = optionalRecord(record.amounts) ?? {};
      const unitPrice =
        numberString(amounts.price_without_tax) ?? numberString(amounts.price) ?? "0";
      return {
        sku: stringOf(record.sku) ?? "",
        qty: optionalNumber(record.quantity) ?? 0,
        unitPrice,
      };
    }),
    customerName: customerNameOf([
      stringOf(customer.first_name),
      stringOf(customer.last_name),
    ]),
    raw: order,
  };
}

/**
 * Map a documented Zid order object (id/created_at/total{amount, currency}/
 * order_lines[{sku, quantity, unit_price}]) onto the port's ChannelOrder —
 * the env-configured wire's documented shape; the exact wire validation
 * rides the pre-production checklist (the docs shell honest limit).
 */
export function mapZidOrder(raw: unknown): ChannelOrder {
  const order = asRecord(raw, "the zid order");
  const totalRecord = optionalRecord(order.total) ?? {};
  const total = numberString(totalRecord.amount) ?? numberString(order.total);
  if (total === null) {
    throw new CommerceAdapterCallError("the zid order carries no readable total", "zid");
  }
  const currency = stringOf(totalRecord.currency) ?? stringOf(order.currency);
  if (currency === null) {
    throw new CommerceAdapterCallError("the zid order carries no readable currency", "zid");
  }
  const rawLines = Array.isArray(order.order_lines) ? order.order_lines : [];
  return {
    channelOrderId: String(order.id ?? order.reference_id ?? ""),
    orderDate: stringOf(order.created_at) ?? new Date(0).toISOString(),
    currencyCode: currency.toUpperCase(),
    total,
    items: rawLines.map((line) => {
      const record = asRecord(line, "the zid order line");
      return {
        sku: stringOf(record.sku) ?? "",
        qty: optionalNumber(record.quantity) ?? 0,
        unitPrice: numberString(record.unit_price) ?? "0",
      };
    }),
    customerName: stringOf(order.customer_name),
    raw: order,
  };
}

/**
 * Map a documented Shopify order resource (order_number/created_at/
 * total_price/currency/line_items[{sku, quantity, price}]/customer{…})
 * onto the port's ChannelOrder (the admin REST documented shape — the
 * docs page fetched whole as the wave's evidence).
 */
export function mapShopifyOrder(raw: unknown): ChannelOrder {
  const order = asRecord(raw, "the shopify order");
  const total = numberString(order.total_price);
  if (total === null) {
    throw new CommerceAdapterCallError("the shopify order carries no readable total_price", "shopify");
  }
  const currency = stringOf(order.currency);
  if (currency === null) {
    throw new CommerceAdapterCallError("the shopify order carries no readable currency", "shopify");
  }
  const rawItems = Array.isArray(order.line_items) ? order.line_items : [];
  const customer = optionalRecord(order.customer) ?? {};
  return {
    channelOrderId: String(order.order_number ?? order.id ?? ""),
    orderDate: stringOf(order.created_at) ?? new Date(0).toISOString(),
    currencyCode: currency.toUpperCase(),
    total,
    items: rawItems.map((item) => {
      const record = asRecord(item, "the shopify order line item");
      return {
        sku: stringOf(record.sku) ?? "",
        qty: optionalNumber(record.quantity) ?? 0,
        unitPrice: numberString(record.price) ?? "0",
      };
    }),
    customerName: customerNameOf([
      stringOf(customer.first_name),
      stringOf(customer.last_name),
    ]),
    raw: order,
  };
}

/**
 * Map a documented WooCommerce order resource (number/date_created/
 * currency/total/line_items[{sku, quantity, price}]/billing{first_name,
 * last_name}) onto the port's ChannelOrder (the fetched docs' own schema).
 */
export function mapWooCommerceOrder(raw: unknown): ChannelOrder {
  const order = asRecord(raw, "the woocommerce order");
  const total = numberString(order.total);
  if (total === null) {
    throw new CommerceAdapterCallError("the woocommerce order carries no readable total", "woocommerce");
  }
  const currency = stringOf(order.currency);
  if (currency === null) {
    throw new CommerceAdapterCallError("the woocommerce order carries no readable currency", "woocommerce");
  }
  const rawItems = Array.isArray(order.line_items) ? order.line_items : [];
  const billing = optionalRecord(order.billing) ?? {};
  return {
    channelOrderId: String(order.number ?? order.id ?? ""),
    orderDate: stringOf(order.date_created) ?? new Date(0).toISOString(),
    currencyCode: currency.toUpperCase(),
    total,
    items: rawItems.map((item) => {
      const record = asRecord(item, "the woocommerce line item");
      return {
        sku: stringOf(record.sku) ?? "",
        qty: optionalNumber(record.quantity) ?? 0,
        unitPrice: numberString(record.price) ?? "0",
      };
    }),
    customerName: customerNameOf([
      stringOf(billing.first_name),
      stringOf(billing.last_name),
    ]),
    raw: order,
  };
}

// -- the OAuth form helper (RFC 6749 — Salla/Zid) ------------------------------

async function postOAuthForm(
  url: string,
  form: Readonly<Record<string, string>>,
  platform: CommercePlatform,
): Promise<unknown> {
  const body = new URLSearchParams(form);
  const response = await adapterFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) {
    throw new CommerceAdapterCallError(`the ${platform} token call failed: ${await readErrorDetail(response)}`, platform, response.status);
  }
  return response.json() as Promise<unknown>;
}

// -- the adapters ---------------------------------------------------------------

export interface CommerceAdapterConfig {
  /** The OAuth token endpoint base (Salla/Zid — env-typed). */
  readonly oauthBaseUrl: string;
  /** The API base (env-typed). */
  readonly apiBaseUrl: string;
  /** The OAuth app's client credential (env-typed — never a plain column). */
  readonly clientId: string;
  readonly clientSecret: string;
  /** The idempotent request timeout (ms). */
  readonly timeoutMs?: number;
}

/** Salla — the probe-verified OAuth + orders surfaces behind env-typed bases. */
export class SallaCommerceAdapter implements CommerceAdapter {
  readonly platform = "salla" as const;

  constructor(private readonly config: CommerceAdapterConfig) {}

  async exchangeCode(input: { code: string; redirectUri: string; storeUrl: string | null }): Promise<OAuthTokenGrant> {
    const body = await postOAuthForm(`${this.config.oauthBaseUrl}/oauth2/token`, {
      grant_type: "authorization_code",
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      code: input.code,
      redirect_uri: input.redirectUri,
    }, this.platform);
    return parseStandardOAuthGrant(body);
  }

  async refreshTokens(input: { refreshToken: string; storeUrl: string | null }): Promise<OAuthTokenGrant> {
    const body = await postOAuthForm(`${this.config.oauthBaseUrl}/oauth2/token`, {
      grant_type: "refresh_token",
      refresh_token: input.refreshToken,
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
    }, this.platform);
    return parseStandardOAuthGrant(body);
  }

  async probeHealth(input: { accessToken: string; storeUrl: string | null }): Promise<CommerceHealthOutcome> {
    const response = await adapterFetch(
      `${this.config.apiBaseUrl}/admin/v2/orders?per_page=1&page=1`,
      { headers: bearer(input.accessToken) },
    );
    if (response.ok) {
      return { ok: true, statusCode: response.status, authFailure: false };
    }
    return {
      ok: false,
      statusCode: response.status,
      authFailure: response.status === 401 || response.status === 403,
      error: await readErrorDetail(response),
    };
  }

  // The fulfillment write-back — the docs portal is a JS-rendered shell
  // (the W-104 evidence): the exact shipment wire rides the pre-production
  // checklist; the adapter NEVER fabricates a success (the honest limit —
  // accepted=false with the reason, the W-104 Zid push-arm precedent).
  async writeFulfillment(_input: {
    readonly accessToken: string;
    readonly storeUrl: string | null;
    readonly channelOrderId: string;
    readonly trackingNumber: string | null;
  }): Promise<FulfillmentWriteResult> {
    void _input;
    return {
      accepted: false,
      reason:
        "the salla fulfillment wire rides the pre-production checklist (the docs portal is a JS-rendered shell — never a fabricated success)",
    };
  }

  channelPortFor(input: { accessToken: string; storeUrl: string | null }): CommerceChannelPort {
    const api = this.config.apiBaseUrl;
    const token = input.accessToken;
    const headers = bearer(token);
    return {
      id: `salla:${this.config.apiBaseUrl}`,
      pullOrders: async (cursor: unknown) => {
        const page = typeof cursor === "number" ? cursor : 1;
        const response = await adapterFetch(
          `${api}/admin/v2/orders?per_page=50&page=${page}`,
          { headers },
        );
        if (!response.ok) {
          throw new CommerceAdapterCallError(`the salla orders pull failed: ${await readErrorDetail(response)}`, "salla", response.status);
        }
        const body = asRecord((await response.json()) as unknown, "the salla orders response");
        const rawOrders = Array.isArray(body.data) ? body.data : [];
        const orders = rawOrders.map((order) => mapSallaOrder(order));
        // The documented pagination surface: per_page=50, the next page's
        // cursor is page + 1 while the page carries a full batch.
        const hasMore = rawOrders.length >= 50;
        return { orders, nextCursor: page + 1, hasMore };
      },
      pushPrice: async (list) => {
        let accepted = 0;
        for (const item of list) {
          // The documented product search-by-SKU + update surfaces (the
          // docs shell honest limit: the exact wire validation rides the
          // pre-production checklist).
          const search = await adapterFetch(
            `${api}/admin/v2/products?per_page=1&search=${encodeURIComponent(item.sku)}`,
            { headers },
          );
          if (!search.ok) {
            continue;
          }
          const body = asRecord((await search.json()) as unknown, "the salla products search");
          const candidates = Array.isArray(body.data) ? body.data : [];
          const match = candidates
            .map((product) => optionalRecord(product))
            .find((product) => product !== undefined && stringOf(product.sku) === item.sku);
          if (match === undefined || match.id === undefined) {
            continue;
          }
          const update = await adapterFetch(`${api}/admin/v2/products/${String(match.id)}`, {
            method: "PUT",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ price: item.price }),
          });
          if (update.ok) {
            accepted += 1;
          }
        }
        return { accepted };
      },
      pushStock: async (levels) => {
        let accepted = 0;
        for (const level of levels) {
          const search = await adapterFetch(
            `${api}/admin/v2/products?per_page=1&search=${encodeURIComponent(level.sku)}`,
            { headers },
          );
          if (!search.ok) {
            continue;
          }
          const body = asRecord((await search.json()) as unknown, "the salla products search");
          const candidates = Array.isArray(body.data) ? body.data : [];
          const match = candidates
            .map((product) => optionalRecord(product))
            .find((product) => product !== undefined && stringOf(product.sku) === level.sku);
          if (match === undefined || match.id === undefined) {
            continue;
          }
          const update = await adapterFetch(`${api}/admin/v2/products/${String(match.id)}`, {
            method: "PUT",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ quantity: level.qty }),
          });
          if (update.ok) {
            accepted += 1;
          }
        }
        return { accepted };
      },
    };
  }
}

/** Zid — the env-configured bases (the docs shell honest limit), the documented RFC 6749 shapes. */
export class ZidCommerceAdapter implements CommerceAdapter {
  readonly platform = "zid" as const;

  constructor(private readonly config: CommerceAdapterConfig) {}

  async exchangeCode(input: { code: string; redirectUri: string; storeUrl: string | null }): Promise<OAuthTokenGrant> {
    const body = await postOAuthForm(`${this.config.oauthBaseUrl}/oauth2/token`, {
      grant_type: "authorization_code",
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      code: input.code,
      redirect_uri: input.redirectUri,
    }, this.platform);
    return parseStandardOAuthGrant(body);
  }

  async refreshTokens(input: { refreshToken: string; storeUrl: string | null }): Promise<OAuthTokenGrant> {
    const body = await postOAuthForm(`${this.config.oauthBaseUrl}/oauth2/token`, {
      grant_type: "refresh_token",
      refresh_token: input.refreshToken,
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
    }, this.platform);
    return parseStandardOAuthGrant(body);
  }

  async probeHealth(input: { accessToken: string; storeUrl: string | null }): Promise<CommerceHealthOutcome> {
    const response = await adapterFetch(
      `${this.config.apiBaseUrl}/v1/orders?per_page=1&page=1`,
      { headers: bearer(input.accessToken) },
    );
    if (response.ok) {
      return { ok: true, statusCode: response.status, authFailure: false };
    }
    return {
      ok: false,
      statusCode: response.status,
      authFailure: response.status === 401 || response.status === 403,
      error: await readErrorDetail(response),
    };
  }

  // The fulfillment write-back — the same docs-shell honest limit as the
  // push arms (accepted=false with the reason, never a fabricated success).
  async writeFulfillment(_input: {
    readonly accessToken: string;
    readonly storeUrl: string | null;
    readonly channelOrderId: string;
    readonly trackingNumber: string | null;
  }): Promise<FulfillmentWriteResult> {
    void _input;
    return {
      accepted: false,
      reason:
        "the zid fulfillment wire rides the pre-production checklist (the docs portal is a JS-rendered shell — never a fabricated success)",
    };
  }

  channelPortFor(input: { accessToken: string; storeUrl: string | null }): CommerceChannelPort {
    const api = this.config.apiBaseUrl;
    const headers = bearer(input.accessToken);
    return {
      id: `zid:${api}`,
      pullOrders: async (cursor: unknown) => {
        const page = typeof cursor === "number" ? cursor : 1;
        const response = await adapterFetch(
          `${api}/v1/orders?per_page=50&page=${page}`,
          { headers },
        );
        if (!response.ok) {
          throw new CommerceAdapterCallError(`the zid orders pull failed: ${await readErrorDetail(response)}`, "zid", response.status);
        }
        const body = asRecord((await response.json()) as unknown, "the zid orders response");
        const rawOrders = Array.isArray(body.data) ? body.data : [];
        const orders = rawOrders.map((order) => mapZidOrder(order));
        const hasMore = rawOrders.length >= 50;
        return { orders, nextCursor: page + 1, hasMore };
      },
      pushPrice: async (list) => {
        // The push surfaces ride the pre-production checklist (the docs
        // shell honest limit): the adapter carries NO fabricated verified
        // product endpoint — the push job (W-106) records zero accepted
        // until the checklist validates the wire.
        void list;
        void headers;
        return { accepted: 0 };
      },
      pushStock: async (levels) => {
        void levels;
        void headers;
        return { accepted: 0 };
      },
    };
  }
}

export interface ShopifyAdapterConfig {
  /** The Admin REST API version (env-typed — e.g. "2025-01"). */
  readonly apiVersion: string;
  /** The OAuth app's client credential (env-typed). */
  readonly clientId: string;
  readonly clientSecret: string;
  readonly timeoutMs?: number;
}

/** Shopify — the documented OAuth exchange on the SHOP's own domain + the documented Admin REST surface. */
export class ShopifyCommerceAdapter implements CommerceAdapter {
  readonly platform = "shopify" as const;

  constructor(private readonly config: ShopifyAdapterConfig) {}

  private shopOrigin(storeUrl: string): string {
    // The store's own https origin (the 0166 floor): strip the trailing
    // slash — the Admin REST paths append under /admin/api/{version}.
    return storeUrl.replace(/\/+$/, "");
  }

  async exchangeCode(input: { code: string; redirectUri: string; storeUrl: string | null }): Promise<OAuthTokenGrant> {
    if (input.storeUrl === null) {
      throw new CommerceAdapterCallError("the shopify exchange requires the shop's own https store URL", "shopify");
    }
    const response = await adapterFetch(`${this.shopOrigin(input.storeUrl)}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        code: input.code,
      }),
    });
    if (!response.ok) {
      throw new CommerceAdapterCallError(`the shopify token call failed: ${await readErrorDetail(response)}`, "shopify", response.status);
    }
    return parseShopifyGrant(await response.json());
  }

  // The documented offline access tokens do not expire — no refresh grant
  // exists (the re-connect path is a fresh code exchange). refreshTokens
  // stays ABSENT on this adapter (the honest per-platform reading).

  async probeHealth(input: { accessToken: string; storeUrl: string | null }): Promise<CommerceHealthOutcome> {
    if (input.storeUrl === null) {
      return { ok: false, authFailure: false, error: "the shopify probe requires the shop's own https store URL" };
    }
    const response = await adapterFetch(
      `${this.shopOrigin(input.storeUrl)}/admin/api/${this.config.apiVersion}/orders.json?limit=1`,
      { headers: bearer(input.accessToken) },
    );
    if (response.ok) {
      return { ok: true, statusCode: response.status, authFailure: false };
    }
    return {
      ok: false,
      statusCode: response.status,
      authFailure: response.status === 401 || response.status === 403,
      error: await readErrorDetail(response),
    };
  }

  // The fulfillment write-back — the documented two-step (the fetched
  // fulfillment resource page): resolve the order's OPEN fulfillment orders
  // (GET /orders/{id}/fulfillment_orders.json), then post the fulfillment
  // (POST /admin/api/{version}/fulfillments.json with
  // line_items_by_fulfillment_order + tracking_info + notify_customer — the
  // documented shape verbatim).
  async writeFulfillment(input: {
    readonly accessToken: string;
    readonly storeUrl: string | null;
    readonly channelOrderId: string;
    readonly trackingNumber: string | null;
  }): Promise<FulfillmentWriteResult> {
    if (input.storeUrl === null) {
      return { accepted: false, reason: "the shopify write-back requires the shop's own https store URL" };
    }
    const origin = input.storeUrl.replace(/\/+$/, "");
    const base = `${origin}/admin/api/${this.config.apiVersion}`;
    const headers = bearer(input.accessToken);
    const foResponse = await adapterFetch(
      `${base}/orders/${encodeURIComponent(input.channelOrderId)}/fulfillment_orders.json`,
      { headers },
    );
    if (!foResponse.ok) {
      return {
        accepted: false,
        reason: `the order's fulfillment orders could not be read: ${await readErrorDetail(foResponse)}`,
      };
    }
    const body = asRecord((await foResponse.json()) as unknown, "the fulfillment orders response");
    const orders = Array.isArray(body.fulfillment_orders) ? body.fulfillment_orders : [];
    const open = orders
      .map((order) => optionalRecord(order))
      .find((order) => order !== undefined && (order.status === null || order.status === undefined || String(order.status) === "open"));
    if (open === undefined || open.id === undefined) {
      return { accepted: false, reason: "the order carries no open fulfillment order (already fulfilled?)" };
    }
    const fulfillment: Record<string, unknown> = {
      line_items_by_fulfillment_order: [{ fulfillment_order_id: open.id }],
      notify_customer: true,
    };
    if (input.trackingNumber !== null) {
      fulfillment["tracking_info"] = { number: input.trackingNumber };
    }
    const response = await adapterFetch(`${base}/fulfillments.json`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ fulfillment }),
    });
    if (!response.ok) {
      return { accepted: false, reason: `the fulfillment POST failed: ${await readErrorDetail(response)}` };
    }
    return { accepted: true };
  }

  channelPortFor(input: { accessToken: string; storeUrl: string | null }): CommerceChannelPort {
    if (input.storeUrl === null) {
      throw new CommerceAdapterCallError("the shopify channel requires the shop's own https store URL", "shopify");
    }
    const origin = this.shopOrigin(input.storeUrl);
    const base = `${origin}/admin/api/${this.config.apiVersion}`;
    const headers = bearer(input.accessToken);
    return {
      id: `shopify:${origin}`,
      pullOrders: async (cursor: unknown) => {
        const page = typeof cursor === "number" ? cursor : 1;
        const response = await adapterFetch(`${base}/orders.json?limit=50&page=${page}`, { headers });
        if (!response.ok) {
          throw new CommerceAdapterCallError(`the shopify orders pull failed: ${await readErrorDetail(response)}`, "shopify", response.status);
        }
        const body = asRecord((await response.json()) as unknown, "the shopify orders response");
        const rawOrders = Array.isArray(body.orders) ? body.orders : [];
        const orders = rawOrders.map((order) => mapShopifyOrder(order));
        const hasMore = rawOrders.length >= 50;
        return { orders, nextCursor: page + 1, hasMore };
      },
      pushPrice: async (list) => {
        let accepted = 0;
        for (const item of list) {
          // The documented product list + variant update surfaces: resolve
          // the SKU through the products list (variants[].sku), update the
          // variant's price (PUT /variants/{id}.json — the documented
          // product-update shape).
          const search = await adapterFetch(`${base}/products.json?limit=250`, { headers });
          if (!search.ok) {
            continue;
          }
          const body = asRecord((await search.json()) as unknown, "the shopify products response");
          const products = Array.isArray(body.products) ? body.products : [];
          const variantId = products
            .flatMap((product) => {
              const record = optionalRecord(product);
              const variants = record === undefined ? [] : Array.isArray(record.variants) ? record.variants : [];
              return variants.map((variant) => optionalRecord(variant));
            })
            .find((variant) => variant !== undefined && stringOf(variant.sku) === item.sku);
          if (variantId === undefined || variantId.id === undefined) {
            continue;
          }
          const update = await adapterFetch(`${base}/variants/${String(variantId.id)}.json`, {
            method: "PUT",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ variant: { id: variantId.id, price: item.price } }),
          });
          if (update.ok) {
            accepted += 1;
          }
        }
        return { accepted };
      },
      pushStock: async (levels) => {
        let accepted = 0;
        for (const level of levels) {
          const search = await adapterFetch(`${base}/products.json?limit=250`, { headers });
          if (!search.ok) {
            continue;
          }
          const body = asRecord((await search.json()) as unknown, "the shopify products response");
          const products = Array.isArray(body.products) ? body.products : [];
          const variantId = products
            .flatMap((product) => {
              const record = optionalRecord(product);
              const variants = record === undefined ? [] : Array.isArray(record.variants) ? record.variants : [];
              return variants.map((variant) => optionalRecord(variant));
            })
            .find((variant) => variant !== undefined && stringOf(variant.sku) === level.sku);
          if (variantId === undefined || variantId.id === undefined) {
            continue;
          }
          const update = await adapterFetch(`${base}/variants/${String(variantId.id)}.json`, {
            method: "PUT",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ variant: { id: variantId.id, inventory_quantity: level.qty } }),
          });
          if (update.ok) {
            accepted += 1;
          }
        }
        return { accepted };
      },
    };
  }
}

/** WooCommerce — the documented REST API with the ADMIN-CREATED consumer keys (no OAuth exchange exists). */
export class WooCommerceCommerceAdapter implements CommerceAdapter {
  readonly platform = "woocommerce" as const;

  constructor(private readonly timeoutMs?: number) {}

  // The consumer keys are ADMIN-CREATED in the store (the documented key
  // shape — docs: "Generate API key" in the store admin): there is NO
  // exchange to speak. exchangeCode refuses typed (the connect input
  // carries the keys directly).

  async exchangeCode(_input: { code: string; redirectUri: string; storeUrl: string | null }): Promise<OAuthTokenGrant> {
    void _input;
    throw new CommerceAdapterCallError(
      "woocommerce consumer keys are admin-created in the store — pass them at connect (no OAuth exchange exists)",
      "woocommerce",
    );
  }

  // The admin-created keys do not expire — no refresh grant exists (the
  // documented key shape). refreshTokens stays ABSENT.

  async probeHealth(input: { accessToken: string; storeUrl: string | null }): Promise<CommerceHealthOutcome> {
    if (input.storeUrl === null) {
      return { ok: false, authFailure: false, error: "the woocommerce probe requires the store's own https store URL" };
    }
    const [key, secret] = WooCommerceCommerceAdapter.splitKeyPair(input.accessToken);
    const origin = input.storeUrl.replace(/\/+$/, "");
    const response = await adapterFetch(`${origin}/wp-json/wc/v3/orders?per_page=1&page=1`, {
      headers: basic(key, secret),
      timeoutMs: this.timeoutMs,
    });
    if (response.ok) {
      return { ok: true, statusCode: response.status, authFailure: false };
    }
    return {
      ok: false,
      statusCode: response.status,
      authFailure: response.status === 401 || response.status === 403,
      error: await readErrorDetail(response),
    };
  }

  /** The sealed credential's own pair shape: "consumerKey:consumerSecret". */
  static keyPair(consumerKey: string, consumerSecret: string): string {
    return `${consumerKey}:${consumerSecret}`;
  }

  static splitKeyPair(sealed: string): [string, string] {
    const separator = sealed.indexOf(":");
    if (separator <= 0 || separator >= sealed.length - 1) {
      throw new CommerceAdapterCallError("the woocommerce credential pair is malformed", "woocommerce");
    }
    return [sealed.slice(0, separator), sealed.slice(separator + 1)];
  }

  // The fulfillment write-back — the documented order update (the fetched
  // REST docs): PUT /wp-json/wc/v3/orders/{id} with status "completed"
  // (WooCommerce's own fulfillment model — the order's lifecycle state).
  async writeFulfillment(input: {
    readonly accessToken: string;
    readonly storeUrl: string | null;
    readonly channelOrderId: string;
    readonly trackingNumber: string | null;
  }): Promise<FulfillmentWriteResult> {
    if (input.storeUrl === null) {
      return { accepted: false, reason: "the woocommerce write-back requires the store's own https store URL" };
    }
    const origin = input.storeUrl.replace(/\/+$/, "");
    const [key, secret] = WooCommerceCommerceAdapter.splitKeyPair(input.accessToken);
    const headers = basic(key, secret);
    const response = await adapterFetch(
      `${origin}/wp-json/wc/v3/orders/${encodeURIComponent(input.channelOrderId)}`,
      {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "completed",
          ...(input.trackingNumber !== null
            ? { meta_data: [{ key: "_tracking_number", value: input.trackingNumber }] }
            : {}),
        }),
      },
    );
    if (!response.ok) {
      return { accepted: false, reason: `the order update failed: ${await readErrorDetail(response)}` };
    }
    return { accepted: true };
  }

  channelPortFor(input: { accessToken: string; storeUrl: string | null }): CommerceChannelPort {
    if (input.storeUrl === null) {
      throw new CommerceAdapterCallError("the woocommerce channel requires the store's own https store URL", "woocommerce");
    }
    const origin = input.storeUrl.replace(/\/+$/, "");
    const base = `${origin}/wp-json/wc/v3`;
    const headers = (() => {
      const [key, secret] = WooCommerceCommerceAdapter.splitKeyPair(input.accessToken);
      return basic(key, secret);
    })();
    return {
      id: `woocommerce:${origin}`,
      pullOrders: async (cursor: unknown) => {
        const page = typeof cursor === "number" ? cursor : 1;
        const response = await adapterFetch(`${base}/orders?per_page=50&page=${page}`, { headers });
        if (!response.ok) {
          throw new CommerceAdapterCallError(`the woocommerce orders pull failed: ${await readErrorDetail(response)}`, "woocommerce", response.status);
        }
        const rawOrders = (await response.json()) as unknown;
        if (!Array.isArray(rawOrders)) {
          return { orders: [], nextCursor: page, hasMore: false };
        }
        const orders = rawOrders.map((order) => mapWooCommerceOrder(order));
        const hasMore = rawOrders.length >= 50;
        return { orders, nextCursor: page + 1, hasMore };
      },
      pushPrice: async (list) => {
        let accepted = 0;
        for (const item of list) {
          // The documented products surface: resolve by SKU (GET
          // /products?sku=…), update the price (PUT /products/{id} with
          // regular_price — the fetched docs' own schema).
          const search = await adapterFetch(
            `${base}/products?sku=${encodeURIComponent(item.sku)}`,
            { headers },
          );
          if (!search.ok) {
            continue;
          }
          const found = (await search.json()) as unknown;
          const candidates = Array.isArray(found) ? found : [];
          const match = candidates.map((product) => optionalRecord(product)).find((product) => product !== undefined && stringOf(product.sku) === item.sku);
          if (match === undefined || match.id === undefined) {
            continue;
          }
          const update = await adapterFetch(`${base}/products/${String(match.id)}`, {
            method: "PUT",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ regular_price: item.price }),
          });
          if (update.ok) {
            accepted += 1;
          }
        }
        return { accepted };
      },
      pushStock: async (levels) => {
        let accepted = 0;
        for (const level of levels) {
          const search = await adapterFetch(
            `${base}/products?sku=${encodeURIComponent(level.sku)}`,
            { headers },
          );
          if (!search.ok) {
            continue;
          }
          const found = (await search.json()) as unknown;
          const candidates = Array.isArray(found) ? found : [];
          const match = candidates.map((product) => optionalRecord(product)).find((product) => product !== undefined && stringOf(product.sku) === level.sku);
          if (match === undefined || match.id === undefined) {
            continue;
          }
          const update = await adapterFetch(`${base}/products/${String(match.id)}`, {
            method: "PUT",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ stock_quantity: level.qty }),
          });
          if (update.ok) {
            accepted += 1;
          }
        }
        return { accepted };
      },
    };
  }
}

/**
 * THE DOCUMENTED-SHAPE HARNESS FAKE (the fake-eta pattern — W-99's own
 * law): the deterministic script surface for the DB family (connect,
 * refresh, health, the pull batches). NO live-endpoint knowledge — the
 * fake speaks the adapter's OWN interface with recorded fixtures.
 */
export class FakeCommerceAdapter implements CommerceAdapter {
  readonly platform: CommercePlatform = "salla";
  private readonly grants: OAuthTokenGrant[] = [];
  private readonly refreshGrants: OAuthTokenGrant[] = [];
  private readonly healthOutcomes: CommerceHealthOutcome[] = [];
  private readonly fulfillmentOutcomes: FulfillmentWriteResult[] = [];
  private readonly batches: readonly ChannelOrder[][] = [];
  exchangeCalls = 0;
  refreshCalls = 0;
  healthCalls = 0;
  fulfillmentCalls = 0;
  pricePushCount = 0;
  stockPushCount = 0;
  lastFulfillment: { channelOrderId: string; trackingNumber: string | null } | null = null;
  lastRefreshToken = "";

  scriptExchange(grant: OAuthTokenGrant): this {
    this.grants.push(grant);
    return this;
  }

  scriptRefresh(grant: OAuthTokenGrant): this {
    this.refreshGrants.push(grant);
    return this;
  }

  scriptHealth(outcome: CommerceHealthOutcome): this {
    this.healthOutcomes.push(outcome);
    return this;
  }

  /** Script a write-back outcome (the documented-shape harness arm). */
  scriptFulfillment(result: FulfillmentWriteResult): this {
    this.fulfillmentOutcomes.push(result);
    return this;
  }

  enqueueOrders(orders: readonly ChannelOrder[]): this {
    (this.batches as ChannelOrder[][]).push([...orders]);
    return this;
  }

  async exchangeCode(input: { code: string; redirectUri: string; storeUrl: string | null }): Promise<OAuthTokenGrant> {
    void input;
    this.exchangeCalls += 1;
    const grant = this.grants.shift();
    if (grant === undefined) {
      throw new CommerceAdapterCallError("the fake adapter has no scripted exchange grant", "salla");
    }
    return grant;
  }

  async refreshTokens(input: { refreshToken: string; storeUrl: string | null }): Promise<OAuthTokenGrant> {
    this.refreshCalls += 1;
    this.lastRefreshToken = input.refreshToken;
    const grant = this.refreshGrants.shift();
    if (grant === undefined) {
      throw new CommerceAdapterCallError("the fake adapter has no scripted refresh grant", "salla");
    }
    return grant;
  }

  async probeHealth(input: { accessToken: string; storeUrl: string | null }): Promise<CommerceHealthOutcome> {
    void input;
    this.healthCalls += 1;
    const outcome = this.healthOutcomes.shift();
    if (outcome === undefined) {
      return { ok: true, authFailure: false };
    }
    return outcome;
  }

  async writeFulfillment(input: {
    readonly accessToken: string;
    readonly storeUrl: string | null;
    readonly channelOrderId: string;
    readonly trackingNumber: string | null;
  }): Promise<FulfillmentWriteResult> {
    this.fulfillmentCalls += 1;
    this.lastFulfillment = {
      channelOrderId: input.channelOrderId,
      trackingNumber: input.trackingNumber,
    };
    const outcome = this.fulfillmentOutcomes.shift();
    if (outcome === undefined) {
      return { accepted: true };
    }
    return outcome;
  }

  channelPortFor(input: { accessToken: string; storeUrl: string | null }): CommerceChannelPort {
    const token = input.accessToken;
    const batches = this.batches;
    return {
      id: `fake:${token.slice(0, 8)}`,
      pullOrders: async (cursor: unknown) => {
        const index = typeof cursor === "number" ? cursor : 0;
        const orders = batches[index] ?? [];
        return { orders, nextCursor: index + 1, hasMore: index + 1 < batches.length };
      },
      // Arrow functions capture `this` lexically (the counter arms).
      pushPrice: async (list) => {
        this.pricePushCount += 1;
        return { accepted: list.length };
      },
      pushStock: async (levels) => {
        this.stockPushCount += 1;
        return { accepted: levels.length };
      },
    };
  }
}
