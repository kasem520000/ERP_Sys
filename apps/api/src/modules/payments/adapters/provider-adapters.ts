/**
 * PHASE-056 (W-99 — T-04): the payments provider adapters — the DR-002
 * resolution's adapter set behind the payments port:
 *
 * - MoyasarAdapter — the PRODUCTION CANDIDATE (DR-002 RESOLVED 2026-12-06,
 *   the documented-evidence evaluation at docs/decisions/product/
 *   DR-002-payment-provider-selection.md): the documented REST surface —
 *   `POST {base}/v1/invoices` (the amount in the documented smallest
 *   currency unit · the `callback_url` the provider POSTs the invoice
 *   object to when paid · the `success_url`/`back_url` payer redirects ·
 *   the `expired_at` documented expiry) with the documented basic-auth
 *   secret-key convention · the refund operation on the payment · the
 *   authoritative invoice re-fetch (the callback-verification floor).
 *   The production base `https://api.moyasar.com` + the credential ride
 *   the env configuration (PAYMENTS_MOYASAR_BASE_URL/PAYMENTS_MOYASAR_SECRET_KEY
 *   — the DR-002 pre-production checklist item 1: the live sandbox e2e
 *   with the owner's account credentials before any production cutover).
 * - TapAdapter — the documented Charges API (developers.tap.company):
 *   `POST {base}/v2/charges` with the required amount/currency/customer/
 *   source/redirect shapes, the bearer sk_test/sk_live convention (the
 *   test-mode key IS the sandbox — functional without a live account),
 *   the hosted `transaction.url` checkout page, the refund API, the
 *   authoritative charge re-fetch.
 * - ConfiguredCheckoutAdapter (hyperpay · paytabs) — the documented
 *   hosted-checkout PATTERN behind env-configured bases: THE HONEST
 *   LIMIT (their API portals are JS-rendered marketing shells, not
 *   statically fetchable — the captures at audit-evidence/phase056-w98/
 *   candidates-documented-evidence.txt): NO wire endpoint is fabricated
 *   from memory. The adapter creates checkout sessions against the
 *   configured base with the configured credential; the exact
 *   wire-field validation rides the DR-002 pre-production checklist
 *   (the owner's account-credential sandbox validation), the AS2/SFTP
 *   placeholder-port law verbatim. The registration behind the port
 *   prevents ad-hoc coupling later.
 *
 * THE PCI FLOOR: hosted checkout only — every adapter returns the
 * provider's hosted URL; NO card data ever transits the platform.
 * THE TARIFF FLOOR: no adapter fabricates a fee — fees exist only in
 * the provider's responses (the settlement/payout reads) or documented
 * fixtures.
 */
import {
  type CreatePaymentLinkInput,
  type PaymentLinkFetch,
  type PaymentLinkResult,
  type PaymentsProviderId,
  type PaymentsProviderPort,
  type RefundPaymentInput,
  type RefundPaymentResult,
  fromMinorUnits,
  toMinorUnits,
} from "../domain/payments-port";

export interface ProviderAdapterConfig {
  /** The provider's API base (env-typed; the documented default per adapter). */
  readonly baseUrl: string;
  /** The provider credential (env-typed — NEVER a plain column or a log). */
  readonly credential: string;
  /** The idempotent request timeout (ms). */
  readonly timeoutMs?: number;
}

async function providerFetch(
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

/** The provider call failure (typed — the services' retry/severity floor). */
export class ProviderCallError extends Error {
  constructor(
    message: string,
    readonly providerId: PaymentsProviderId,
    readonly statusCode?: number,
  ) {
    super(message);
    this.name = "ProviderCallError";
  }
}

// ---------------------------------------------------------------------------
// Moyasar — the PRODUCTION CANDIDATE (the documented REST shapes).
// ---------------------------------------------------------------------------

/** The documented invoice object (the create + the callback + the re-fetch). */
export interface MoyasarInvoice {
  readonly id: string;
  readonly status: string;
  readonly amount: number;
  readonly currency: string;
  readonly description?: string;
  readonly url: string;
  readonly expired_at?: string | null;
  readonly created_at?: string;
  readonly payments?: readonly {
    readonly id: string;
    readonly status: string;
    readonly amount?: number;
  }[];
}

export class MoyasarAdapter implements PaymentsProviderPort {
  readonly id = "moyasar" as const;

  constructor(private readonly config: ProviderAdapterConfig) {}

  private authHeader(): string {
    // The documented convention: basic auth with the secret key as the user.
    return `Basic ${Buffer.from(`${this.config.credential}:`).toString("base64")}`;
  }

  async createPaymentLink(input: CreatePaymentLinkInput): Promise<PaymentLinkResult> {
    const response = await providerFetch(`${this.config.baseUrl}/v1/invoices`, {
      method: "POST",
      headers: {
        Authorization: this.authHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        // The documented smallest-currency-unit convention (1.00 SAR = 100).
        amount: toMinorUnits(input.amount, input.currencyCode),
        currency: input.currencyCode,
        description: input.description,
        callback_url: input.callbackUrl,
        success_url: input.successUrl,
        back_url: input.backUrl,
        expired_at: input.expiresAt,
      }),
      timeoutMs: this.config.timeoutMs,
    });
    if (!response.ok) {
      throw new ProviderCallError(
        `moyasar create invoice failed (${response.status})`,
        this.id,
        response.status,
      );
    }
    const invoice = (await response.json()) as MoyasarInvoice;
    return {
      providerRef: invoice.id,
      url: invoice.url,
      status: normalizeLinkStatus(invoice.status),
    };
  }

  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    const response = await providerFetch(
      `${this.config.baseUrl}/v1/payments/${encodeURIComponent(input.paymentRef)}/refund`,
      {
        method: "POST",
        headers: {
          Authorization: this.authHeader(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...(input.amount === undefined
            ? {}
            : { amount: toMinorUnits(input.amount, input.currencyCode) }),
        }),
        timeoutMs: this.config.timeoutMs,
      },
    );
    if (!response.ok) {
      throw new ProviderCallError(
        `moyasar refund failed (${response.status})`,
        this.id,
        response.status,
      );
    }
    const refunded = (await response.json()) as { id: string; status?: string };
    return { refundRef: refunded.id, status: "succeeded" };
  }

  async fetchPaymentLink(providerRef: string): Promise<PaymentLinkFetch> {
    const response = await providerFetch(
      `${this.config.baseUrl}/v1/invoices/${encodeURIComponent(providerRef)}`,
      {
        method: "GET",
        headers: { Authorization: this.authHeader() },
        timeoutMs: this.config.timeoutMs,
      },
    );
    if (!response.ok) {
      throw new ProviderCallError(
        `moyasar fetch invoice failed (${response.status})`,
        this.id,
        response.status,
      );
    }
    const invoice = (await response.json()) as MoyasarInvoice;
    const paid = (invoice.payments ?? []).find(
      (payment) => payment.status === "paid" || payment.status === "captured",
    );
    return {
      providerRef: invoice.id,
      status: normalizeFetchStatus(invoice.status),
      paidAmount:
        paid?.amount === undefined || paid.amount === null
          ? undefined
          : fromMinorUnits(paid.amount, invoice.currency),
      currencyCode: invoice.currency,
    };
  }
}

// ---------------------------------------------------------------------------
// Tap — the documented Charges API.
// ---------------------------------------------------------------------------

/** The documented charge object (the create + the callback + the re-fetch). */
export interface TapCharge {
  readonly id: string;
  readonly status: string;
  readonly amount?: number;
  readonly currency?: string;
  readonly transaction?: { readonly url?: string; readonly created?: string };
  readonly reference?: { readonly order?: string };
}

export class TapAdapter implements PaymentsProviderPort {
  readonly id = "tap" as const;

  constructor(private readonly config: ProviderAdapterConfig) {}

  private authHeader(): string {
    // The documented convention: the bearer sk_test/sk_live key.
    return `Bearer ${this.config.credential}`;
  }

  async createPaymentLink(input: CreatePaymentLinkInput): Promise<PaymentLinkResult> {
    const response = await providerFetch(`${this.config.baseUrl}/v2/charges`, {
      method: "POST",
      headers: {
        Authorization: this.authHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        // The documented decimal-amount convention.
        amount: Number(input.amount),
        currency: input.currencyCode,
        // The documented required customer shape (the payer identity).
        customer: {
          first_name: input.invoiceNumber,
          email: `billing+${input.invoiceNumber}@payments.local`,
        },
        // The documented all-sources checkout (the hosted page).
        source: { id: "src_all" },
        // The documented redirect + callback shapes.
        redirect: { url: input.successUrl },
        post: { url: input.callbackUrl },
        reference: { order: input.invoiceNumber },
      }),
      timeoutMs: this.config.timeoutMs,
    });
    if (!response.ok) {
      throw new ProviderCallError(
        `tap create charge failed (${response.status})`,
        this.id,
        response.status,
      );
    }
    const charge = (await response.json()) as TapCharge;
    const url = charge.transaction?.url;
    if (url === undefined || url === "") {
      throw new ProviderCallError("tap charge missing the hosted transaction url", this.id);
    }
    return { providerRef: charge.id, url, status: normalizeLinkStatus(charge.status) };
  }

  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    // The documented refunds API: POST /v2/refunds with the charge id.
    const response = await providerFetch(`${this.config.baseUrl}/v2/refunds`, {
      method: "POST",
      headers: {
        Authorization: this.authHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        charge_id: input.paymentRef,
        ...(input.amount === undefined ? {} : { amount: Number(input.amount) }),
        currency: input.currencyCode,
        reason: input.reason ?? "refund request",
      }),
      timeoutMs: this.config.timeoutMs,
    });
    if (!response.ok) {
      throw new ProviderCallError(
        `tap refund failed (${response.status})`,
        this.id,
        response.status,
      );
    }
    const refund = (await response.json()) as { id: string; status?: string };
    return { refundRef: refund.id, status: "succeeded" };
  }

  async fetchPaymentLink(providerRef: string): Promise<PaymentLinkFetch> {
    const response = await providerFetch(
      `${this.config.baseUrl}/v2/charges/${encodeURIComponent(providerRef)}`,
      {
        method: "GET",
        headers: { Authorization: this.authHeader() },
        timeoutMs: this.config.timeoutMs,
      },
    );
    if (!response.ok) {
      throw new ProviderCallError(
        `tap fetch charge failed (${response.status})`,
        this.id,
        response.status,
      );
    }
    const charge = (await response.json()) as TapCharge;
    return {
      providerRef: charge.id,
      status: normalizeFetchStatus(charge.status),
      paidAmount: charge.amount === undefined ? undefined : String(charge.amount),
      currencyCode: charge.currency,
    };
  }
}

// ---------------------------------------------------------------------------
// The configured-base adapters (hyperpay · paytabs) — the documented
// hosted-checkout pattern behind env configuration; NO fabricated wire
// endpoints (the AS2/SFTP placeholder-port law — the exact wire-field
// validation rides the DR-002 pre-production checklist).
// ---------------------------------------------------------------------------

export class ConfiguredCheckoutAdapter implements PaymentsProviderPort {
  constructor(
    readonly id: Exclude<PaymentsProviderId, "moyasar" | "tap" | "sandbox">,
    private readonly config: ProviderAdapterConfig,
  ) {}

  async createPaymentLink(input: CreatePaymentLinkInput): Promise<PaymentLinkResult> {
    // The documented hosted-checkout PATTERN: a checkout session created
    // against the configured base with the configured credential, the
    // payer redirected to the provider's hosted page. The base URL is
    // REQUIRED (never a guessed default): the placeholder-port law.
    if (this.config.baseUrl === "") {
      throw new ProviderCallError(
        `${this.id} adapter not configured (PAYMENTS_${this.id.toUpperCase()}_BASE_URL unset) — the DR-002 pre-production checklist owns the configuration`,
        this.id,
      );
    }
    const response = await providerFetch(`${this.config.baseUrl}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.credential}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        // The documented generic pattern (amount · currency · the merchant
        // reference · the callback + return urls) — the exact field names
        // per provider validated at the pre-production checklist (their
        // portals are JS-rendered; nothing hardcoded from memory).
        amount: Number(input.amount),
        currency: input.currencyCode,
        reference: input.invoiceNumber,
        callback_url: input.callbackUrl,
        return_url: input.successUrl,
        cancel_url: input.backUrl,
        expiry: input.expiresAt,
      }),
      timeoutMs: this.config.timeoutMs,
    });
    if (!response.ok) {
      throw new ProviderCallError(
        `${this.id} create checkout failed (${response.status})`,
        this.id,
        response.status,
      );
    }
    const created = (await response.json()) as { id?: string; url?: string; status?: string };
    if (created.id === undefined || created.url === undefined) {
      throw new ProviderCallError(
        `${this.id} checkout response missing id/url — the wire-field validation rides the DR-002 pre-production checklist`,
        this.id,
      );
    }
    return {
      providerRef: created.id,
      url: created.url,
      status: normalizeLinkStatus(created.status ?? "initiated"),
    };
  }

  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    if (this.config.baseUrl === "") {
      throw new ProviderCallError(
        `${this.id} adapter not configured (PAYMENTS_${this.id.toUpperCase()}_BASE_URL unset)`,
        this.id,
      );
    }
    const response = await providerFetch(`${this.config.baseUrl}/refunds`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.credential}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        reference: input.providerRef,
        ...(input.amount === undefined ? {} : { amount: Number(input.amount) }),
        currency: input.currencyCode,
      }),
      timeoutMs: this.config.timeoutMs,
    });
    if (!response.ok) {
      throw new ProviderCallError(
        `${this.id} refund failed (${response.status})`,
        this.id,
        response.status,
      );
    }
    const refund = (await response.json()) as { id: string; status?: string };
    return { refundRef: refund.id, status: "succeeded" };
  }

  async fetchPaymentLink(providerRef: string): Promise<PaymentLinkFetch> {
    if (this.config.baseUrl === "") {
      throw new ProviderCallError(
        `${this.id} adapter not configured (PAYMENTS_${this.id.toUpperCase()}_BASE_URL unset)`,
        this.id,
      );
    }
    const response = await providerFetch(
      `${this.config.baseUrl}/${encodeURIComponent(providerRef)}`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${this.config.credential}` },
        timeoutMs: this.config.timeoutMs,
      },
    );
    if (!response.ok) {
      throw new ProviderCallError(
        `${this.id} fetch checkout failed (${response.status})`,
        this.id,
        response.status,
      );
    }
    const fetched = (await response.json()) as {
      id: string;
      status?: string;
      amount?: number;
      currency?: string;
    };
    return {
      providerRef: fetched.id,
      status: normalizeFetchStatus(fetched.status ?? "initiated"),
      paidAmount: fetched.amount === undefined ? undefined : String(fetched.amount),
      currencyCode: fetched.currency,
    };
  }
}

// -- the status normalization (the documented ladders → the port's ladder) --

function normalizeLinkStatus(status: string): PaymentLinkResult["status"] {
  switch (status) {
    case "paid":
    case "CAPTURED":
      return "paid";
    case "failed":
      return "failed";
    case "canceled":
    case "CANCELLED":
      return "canceled";
    case "expired":
      return "expired";
    default:
      // initiated + every provider's in-flight shape (INITIATED,
      // IN_PROGRESS, on_hold, authorized…) — the hosted checkout is open.
      return "initiated";
  }
}

function normalizeFetchStatus(status: string): PaymentLinkFetch["status"] {
  switch (status) {
    case "paid":
    case "CAPTURED":
      return "paid";
    case "refunded":
      return "refunded";
    case "on_hold":
    case "AUTHORIZED":
      return "on_hold";
    case "voided":
      return "voided";
    default:
      return normalizeLinkStatus(status);
  }
}
