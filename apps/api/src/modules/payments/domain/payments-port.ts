/**
 * PHASE-056 (W-99 — T-04): the tenant-payments provider port — the
 * payment-links rail's adapter contract. The PHASE-014 platform-billing
 * port (tenancy/billing/provider-adapter.ts) stays untouched (its own
 * subscription plane); THIS port is the tenant invoice-collection plane:
 * invoice → hosted link → provider checkout → callback → the INV-041
 * ingestion ledger (W-101) → the receipt posting (G-73's tie).
 *
 * The adapters (DR-002 RESOLVED 2026-12-06 — the production candidate
 * Moyasar + the sandboxed candidates behind the same port):
 * - `moyasar` — the PRODUCTION CANDIDATE: the documented REST surface
 *   (docs.moyasar.com — the Invoices API `POST /v1/invoices` with the
 *   `expired_at`/`callback_url`/`success_url` shapes, the payment-refund
 *   operation, the documented `initiated/paid/failed/refunded/canceled/
 *   on_hold/expired/voided` invoice ladder, the basic-auth secret-key
 *   convention, the documented smallest-currency-unit amounts (1.00 SAR
 *   = 100 · 1.00 KWD = 1000));
 * - `tap` — the documented Charges API (developers.tap.company —
 *   `POST /v2/charges` with the required amount/currency/customer/source/
 *   redirect shapes, the bearer sk_test/sk_live convention — the test-mode
 *   key IS the sandbox, the refund API, the `url`-callback webhook
 *   convention);
 * - `hyperpay` / `paytabs` — the documented hosted-checkout pattern behind
 *   env-configured bases (their API portals are JS-rendered marketing
 *   shells — NOT statically fetchable; per the AS2/SFTP placeholder-port
 *   law NO wire endpoint is fabricated from memory: the base URL + the
 *   credentials + the callback host ride the env configuration, and the
 *   exact wire-field validation rides the DR-002 pre-production checklist
 *   item 1 — the owner's account-credential sandbox validation. The port
 *   registration prevents ad-hoc coupling later (the ShippingPort
 *   reservation precedent).
 *
 * THE HONESTY FLOOR (the phase's red line §6.4): nothing here fabricates
 * an endpoint, a tariff, or a credential. The verification floor for
 * callbacks is the documented RE-FETCH (never trust the callback alone):
 * the callback notifies, `fetchPaymentLink` re-reads the authoritative
 * object through the authenticated API before any posting — the same
 * discipline the INV-041 ledger enforces at W-101.
 */

import { Money, type CurrencyCode } from "@erp/domain-core";

/** The adapter ids (the migration 0165 CHECK set — closed at the service). */
export type PaymentsProviderId = "moyasar" | "hyperpay" | "tap" | "paytabs" | "sandbox";

export interface CreatePaymentLinkInput {
  readonly tenantId: string;
  readonly invoiceNumber: string;
  /** Major-unit decimal string (e.g. "250.00" SAR) — adapters convert. */
  readonly amount: string;
  readonly currencyCode: string;
  readonly description: string;
  /** The provider calls this endpoint with the invoice object when paid. */
  readonly callbackUrl: string;
  /** The payer lands here after a successful checkout. */
  readonly successUrl: string;
  /** The payer lands here when backing out. */
  readonly backUrl: string;
  /** ISO timestamp — the documented expiry (D-09: 30 days at the service). */
  readonly expiresAt: string;
}

/** The provider-assigned payment-link face (the hosted-checkout rail). */
export interface PaymentLinkResult {
  readonly providerRef: string;
  readonly url: string;
  readonly status: "initiated" | "paid" | "failed" | "canceled" | "expired";
}

export interface RefundPaymentInput {
  readonly providerRef: string;
  /** The provider's payment id being refunded (the link's paid payment). */
  readonly paymentRef: string;
  /** Major-unit decimal string — omitted = full refund. */
  readonly amount?: string;
  readonly currencyCode: string;
  readonly reason?: string;
}

export interface RefundPaymentResult {
  readonly refundRef: string;
  readonly status: "succeeded" | "pending";
}

/** The authoritative re-fetch (the callback-verification floor). */
export interface PaymentLinkFetch {
  readonly providerRef: string;
  readonly status:
    | "initiated"
    | "paid"
    | "failed"
    | "canceled"
    | "expired"
    | "refunded"
    | "on_hold"
    | "voided";
  readonly paidAmount?: string;
  readonly currencyCode?: string;
}

export interface PaymentsProviderPort {
  readonly id: PaymentsProviderId;
  createPaymentLink(input: CreatePaymentLinkInput): Promise<PaymentLinkResult>;
  refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult>;
  fetchPaymentLink(providerRef: string): Promise<PaymentLinkFetch>;
}

/** The documented status ladders (the adapters normalize into these). */
export const PROVIDER_LINK_STATUSES = [
  "initiated",
  "paid",
  "failed",
  "canceled",
  "expired",
] as const;

export const PROVIDER_FETCH_STATUSES = [
  "initiated",
  "paid",
  "failed",
  "canceled",
  "expired",
  "refunded",
  "on_hold",
  "voided",
] as const;

// -- the fake authority (the documented-shape harness — the fake-eta pattern) --

/**
 * The in-process fake provider (the e2e substrate — the fake-eta pattern):
 * speaks the DOCUMENTED Moyasar wire shapes (the production candidate's
 * documented conventions), zero live-endpoint knowledge — the fake records
 * the invoice objects by their documented shape so the W-100/W-101 services
 * and their specs exercise the REAL documented ladders, never a live call.
 */
export class FakePaymentsProvider implements PaymentsProviderPort {
  readonly id = "sandbox" as const;

  /** The recorded invoice objects (the documented shape, verbatim). */
  readonly invoices = new Map<
    string,
    {
      id: string;
      status: string;
      amount: number;
      currency: string;
      description: string;
      url: string;
      expired_at: string;
      created_at: string;
      payments: { id: string; status: string; amount: number; refunded?: number }[];
    }
  >();

  private sequence = 0;

  async createPaymentLink(input: CreatePaymentLinkInput): Promise<PaymentLinkResult> {
    this.sequence += 1;
    // The documented shape: a provider-assigned id + the hosted checkout url.
    const id = `fkinv_${input.tenantId.slice(0, 8)}_${String(this.sequence).padStart(6, "0")}`;
    const invoice = {
      id,
      status: "initiated",
      // The documented smallest-currency-unit convention (SAR/KWD 2–3 dp).
      amount: toMinorUnits(input.amount, input.currencyCode),
      currency: input.currencyCode,
      description: input.description,
      url: `https://checkout.fake-authority.test/invoices/${id}`,
      expired_at: input.expiresAt,
      created_at: new Date().toISOString(),
      payments: [],
    };
    this.invoices.set(id, invoice);
    return { providerRef: id, url: invoice.url, status: "initiated" };
  }

  /** Test act: complete the hosted checkout for a recorded invoice. */
  settle(
    providerRef: string,
    outcome: "paid" | "failed",
  ): { id: string; status: string } | undefined {
    const invoice = this.invoices.get(providerRef);
    if (invoice === undefined) {
      return undefined;
    }
    if (outcome === "paid") {
      invoice.status = "paid";
      invoice.payments.push({
        id: `fkpay_${invoice.id}_${invoice.payments.length + 1}`,
        status: "paid",
        amount: invoice.amount,
      });
      return { id: providerRef, status: invoice.status };
    }
    invoice.status = "failed";
    return { id: providerRef, status: invoice.status };
  }

  async refundPayment(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    const invoice = this.invoices.get(input.providerRef);
    if (invoice === undefined) {
      throw new Error(`fake provider: unknown invoice ${input.providerRef}`);
    }
    const payment = invoice.payments.find((candidate) => candidate.id === input.paymentRef);
    if (payment === undefined) {
      throw new Error(`fake provider: unknown payment ${input.paymentRef}`);
    }
    const refundRef = `fkref_${payment.id}`;
    const refundAmount =
      input.amount === undefined
        ? payment.amount
        : toMinorUnits(input.amount, input.currencyCode);
    payment.refunded = (payment.refunded ?? 0) + refundAmount;
    if ((payment.refunded ?? 0) >= payment.amount) {
      payment.status = "refunded";
      invoice.status = "refunded";
    }
    return { refundRef, status: "succeeded" };
  }

  async fetchPaymentLink(providerRef: string): Promise<PaymentLinkFetch> {
    const invoice = this.invoices.get(providerRef);
    if (invoice === undefined) {
      throw new Error(`fake provider: unknown invoice ${providerRef}`);
    }
    const paid = invoice.payments.find(
      (payment) => payment.status === "paid" || payment.status === "captured",
    );
    return {
      providerRef: invoice.id,
      status: invoice.status as PaymentLinkFetch["status"],
      paidAmount: paid === undefined ? undefined : fromMinorUnits(paid.amount, invoice.currency),
      currencyCode: invoice.currency,
    };
  }
}

/**
 * The documented smallest-currency-unit convention (the Moyasar wire:
 * 1.00 SAR = 100 · 1.00 KWD = 1000). ADR-0009: the conversion rides the
 * domain-core Money decimal helpers (never a JS float multiply) — the
 * minor-unit result is an exact integer by the wire's own definition.
 */
export function toMinorUnits(majorAmount: string, currencyCode: string): number {
  const money = Money.fromString(majorAmount, currencyCode as CurrencyCode);
  const minor = money.toMinorUnits();
  // The money floor: payment amounts are strictly positive (never a silent
  // zero or negative link).
  if (minor <= 0n) {
    throw new Error(`invalid amount: ${majorAmount} (the money floor: positive only)`);
  }
  // The provider wire amounts are integers; a non-integer minor value is
  // a wire violation (typed refusal, never a silent rounding).
  return Number(minor);
}

/** The inverse (the adapter's normalization back to major units). */
export function fromMinorUnits(minorAmount: number, currencyCode: string): string {
  // The provider wire amounts are integers by the wire's own definition;
  // a fractional minor value is a wire violation (typed refusal) — no
  // floating-point truncation (ADR-0009).
  if (!Number.isInteger(minorAmount)) {
    throw new Error(`invalid minor amount: ${String(minorAmount)} (the wire floor: integers)`);
  }
  return Money.fromMinorUnits(BigInt(minorAmount), currencyCode as CurrencyCode).format();
}
