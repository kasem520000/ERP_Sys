/**
 * PHASE-056 (W-100 — T-05, D-09): THE PAYMENT-LINK LIFECYCLE SERVICE — the
 * invoice → secure hosted link rail's own IO shell:
 *
 *   THE LIFECYCLE (D-09's ladder): ISSUED → PAID | EXPIRED | CANCELLED.
 *   - ISSUED at creation (the invoice's own hosted link through the DR-002
 *     adapter registry — the production candidate Moyasar + the sandboxed
 *     candidates behind the payments port, W-99's own set).
 *   - CANCELLED by the back office (CANCELLED ⇔ cancelled_at + cancelled_by
 *     — the 0165 shape CHECK pair; a lapsed/PAID link refuses typed).
 *   - EXPIRED is the RUNTIME READING of a lapsed expiry (the 30-day
 *     documented constant — never a claimed policy, never a second stored
 *     transition: the row stays ISSUED, the reads compute the state).
 *   - PAID is the PROVIDER EVENT'S reflection — set at the INV-041
 *     processing seam (W-101), NEVER by this service and never by a
 *     client: a link never posts by itself (D-08's one-posting-engine law).
 *
 *   THE HOSTED-CHECKOUT REDIRECT (the payer-facing floor): the delivered
 *   URL is the PLATFORM's token-bearing redirect (the 64-hex
 *   globally-unique random secret — the 055 show-once discipline's own
 *     class: never a guessable sequence); the public route resolves the
 *   token pre-GUC through the 0170 SECURITY DEFINER projection
 *   (erp.payment_link_by_token — the 0159 pre-auth discipline) and
 *   redirects (302) to THE PROVIDER'S hosted page — the PCI scope stays
 *   out (no card data ever stored, logged, or transited; the platform
 *   renders no payment form — the customer-portal surfaces are 060's
 *   fence, honored).
 *
 *   THE SECURE DELIVERY (the 041 channels): EMAIL/WHATSAPP/SMS through
 *   the template-catalog builtin pair (key `payments.link` — the FD-30
 *   variable contract: customer_name, invoice_number, amount_due,
 *   payment_url, expiry_date) + the outbox ledger row (source_type
 *   'PAYMENT_LINK' + source_id = the link — the D-09 delivery-evidence
 *   seam: the outbox row IS the delivery evidence, the link row's
 *   last_delivery_channel the last channel that carried it). Rendering is
 *   FAIL-CLOSED (the §3.5 discipline — resolve BEFORE the port: a broken
 *   tenant override refuses typed, never a "Hello {{customer_name}}" out
 *   the door); the recipient resolves from the partner's primary contact
 *   (the dunning resolution shape) or an explicit override (channel-shape
 *   validated — EMAIL the email shape, WHATSAPP/SMS the E.164 shape).
 *
 *   THE MONEY FLOOR: the link amount is the invoice's own total (major
 *   units through the domain-core Money helpers — ADR-0009; strictly
 *   positive, never a silent zero link); the adapters convert to the
 *   providers' documented smallest-currency-unit convention (W-99). The
 *   provider callback/success/back URLs ride the env-typed base
 *   (PAYMENTS_LINKS_BASE_URL — the platform's own public surface, never
 *   a fabricated provider endpoint).
 */
import { randomBytes } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";

import { Money, type CurrencyCode } from "@erp/domain-core";

import { env } from "../../../config/env";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import { NumberingService } from "../../accounting/application/numbering-service";
import type { RenderedTemplate } from "../../communication/application/template-service";
import { TemplateService } from "../../communication/application/template-service";
import { OutboxService } from "../../communication/application/outbox/outbox-service";
import { isE164Phone, isEmailShape } from "../../communication/domain/channel-port";
import type { PaymentsProviderId, PaymentsProviderPort } from "../domain/payments-port";
import {
  PaymentLinkAlreadyIssuedError,
  PaymentLinkAmountInvalidError,
  PaymentLinkChannelInvalidError,
  PaymentLinkInvoiceNotFoundError,
  PaymentLinkInvoiceNotPostableError,
  PaymentLinkNotFoundError,
  PaymentLinkProviderUnknownError,
  PaymentLinkRecipientInvalidError,
  PaymentLinkRecipientMissingError,
  PaymentLinkStateInvalidError,
  PaymentLinkTokenInvalidError,
} from "../domain/payment-link-errors";
import * as store from "../infrastructure/payment-links.store";
import type { PaymentLinkRow } from "../infrastructure/payment-links.store";

/** The 041 hub's channel set (the 0165 CHECK's own vocabulary). */
export type PaymentLinkChannel = "EMAIL" | "WHATSAPP" | "SMS";

/** D-09's documented expiry constant — 30 days, never a claimed policy. */
export const PAYMENT_LINK_EXPIRY_DAYS = 30;

/** The link number's own format (the PL- shape's 0165 CHECK). */
export const PAYMENT_LINK_NUMBER_FORMAT = "PL-{YYYY}-{SEQ:6}";

/** The builtin delivery template's stable key (never renamed). */
export const PAYMENT_LINK_TEMPLATE_KEY = "payments.link";

/** The payer-facing redirect route (PUBLIC_ROUTES' own row). */
export const PAYMENT_LINK_REDIRECT_PATH = "/api/v1/pay/pl";

/**
 * The delivered payer URL — the platform's token-bearing redirect. The
 * base is env-typed (the platform's own public origin — never a fabricated
 * provider endpoint; the DR-002 pre-production checklist owns the live
 * deployment's host configuration).
 */
export function paymentLinkUrl(baseUrl: string, token: string): string {
  const trimmed = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return `${trimmed}${PAYMENT_LINK_REDIRECT_PATH}/${token}`;
}

/** The provider's callback URL (the W-101 inbound webhook's documented route). */
export function paymentLinkCallbackUrl(baseUrl: string, providerId: string): string {
  const trimmed = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return `${trimmed}/api/v1/payments/webhooks/${providerId}`;
}

/** A fresh 64-hex link token (256-bit random — never a guessable sequence). */
export function generateLinkToken(): string {
  return randomBytes(32).toString("hex");
}

/** D-09's runtime reading: a lapsed ISSUED link reads EXPIRED (no stored transition). */
export function effectiveLinkStatus(link: {
  status: PaymentLinkRow["status"];
  expiresAt: string;
  now?: Date;
}): PaymentLinkRow["status"] {
  if (link.status === "ISSUED" && (link.now ?? new Date()).getTime() >= Date.parse(link.expiresAt)) {
    return "EXPIRED";
  }
  return link.status;
}

/** The delivery channel's recipient shape floor. */
export function recipientShapeReason(channel: PaymentLinkChannel, recipient: string): string | null {
  if (channel === "EMAIL") {
    return isEmailShape(recipient) ? null : "an email address is required";
  }
  return isE164Phone(recipient) ? null : "an E.164 phone number (+prefix, digits) is required";
}

@Injectable()
export class PaymentLinksService {
  constructor(
    @Inject("PAYMENTS_PROVIDER_REGISTRY")
    private readonly adapters: ReadonlyMap<PaymentsProviderId, PaymentsProviderPort>,
    private readonly templates: TemplateService,
    private readonly outbox: OutboxService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
  ) {}

  // -- the lifecycle ----------------------------------------------------------------

  /**
   * Issue the invoice's hosted payment link: the invoice floors (POSTED
   * only, strictly positive total) → the standing-live-link floor (the
   * ladder never stacks live links on one invoice+provider) → the official
   * PL- number (the numbering engine — immutable once assigned) → the
   * provider's hosted page through the port (the amount in major units;
   * the adapter converts per its documented wire convention) → the
   * register row (ISSUED, the 64-hex token, the 30-day documented expiry).
   */
  async createLink(input: {
    invoiceId: string;
    providerId: string;
    description?: string | null;
    descriptionAr?: string | null;
    actorId: string | null;
  }): Promise<PaymentLinkRow> {
    const adapter = this.adapters.get(input.providerId as PaymentsProviderId);
    if (adapter === undefined) {
      throw new PaymentLinkProviderUnknownError(input.providerId);
    }
    const invoice = await store.findInvoiceForLink(input.invoiceId);
    if (invoice === undefined) {
      throw new PaymentLinkInvoiceNotFoundError(input.invoiceId);
    }
    if (invoice.status !== "POSTED") {
      throw new PaymentLinkInvoiceNotPostableError(invoice.id, invoice.status);
    }
    const standing = await store.findLiveLinkForInvoice(invoice.id, input.providerId);
    if (standing !== undefined) {
      throw new PaymentLinkAlreadyIssuedError({
        invoiceId: invoice.id,
        providerId: input.providerId,
        linkNo: standing.linkNo,
      });
    }
    // THE MONEY FLOOR (ADR-0009): the major-unit parse through the
    // domain-core Money helpers — a non-money or non-positive total
    // refuses typed before any provider call (the minor-unit compare,
    // never a float compare).
    let money: Money;
    try {
      money = Money.fromString(invoice.totalGross, invoice.currencyCode as CurrencyCode);
      if (!money.isPositive()) {
        throw new Error("not strictly positive");
      }
    } catch {
      throw new PaymentLinkAmountInvalidError(invoice.totalGross, invoice.currencyCode);
    }
    const amount = money.format();

    const token = generateLinkToken();
    const expiresAt = new Date(
      Date.now() + PAYMENT_LINK_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();
    // The provider's hosted checkout through the port (W-99's contract):
    // the callback is the W-101 inbound webhook's documented route; the
    // payer's success/back land on the redirect route (the provider's own
    // page carries the checkout state — the platform renders no form).
    const created = await adapter.createPaymentLink({
      tenantId: requireTenantContext().tenantId,
      invoiceNumber: invoice.invoiceNo ?? invoice.id,
      amount,
      currencyCode: invoice.currencyCode,
      description: input.description ?? `Invoice ${invoice.invoiceNo ?? invoice.id}`,
      callbackUrl: paymentLinkCallbackUrl(env.PAYMENTS_LINKS_BASE_URL, input.providerId),
      successUrl: paymentLinkUrl(env.PAYMENTS_LINKS_BASE_URL, token),
      backUrl: paymentLinkUrl(env.PAYMENTS_LINKS_BASE_URL, token),
      expiresAt,
    });
    // The official PL- number (the numbering engine's own tenant sequence).
    const year = new Date().getUTCFullYear().toString();
    const acquired = await this.numbering.reserve({
      docType: "payment_link",
      branchId: null,
      periodKey: null,
      format: PAYMENT_LINK_NUMBER_FORMAT,
      prefix: "PL",
      year,
    });
    const link = await store.insertLink({
      linkNo: acquired.number,
      invoiceId: invoice.id,
      providerId: input.providerId,
      providerRef: created.providerRef,
      url: created.url,
      linkToken: token,
      amount,
      currencyCode: invoice.currencyCode,
      expiresAt,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: input.actorId,
    });
    await this.audit.record({
      action: "payments.payment_link_issued",
      entityType: "payment_links",
      entityId: link.id,
      actorId: input.actorId ?? undefined,
      after: {
        linkNo: link.linkNo,
        invoiceId: link.invoiceId,
        providerId: link.providerId,
        providerRef: link.providerRef,
        amount: link.amount,
        currencyCode: link.currencyCode,
        expiresAt: link.expiresAt,
      },
    });
    return link;
  }

  /** The register reads (the console's own plane). */
  async getLink(linkId: string): Promise<PaymentLinkRow> {
    const link = await store.findLinkById(linkId);
    if (link === undefined) {
      throw new PaymentLinkNotFoundError(linkId);
    }
    return link;
  }

  async listLinks(filter: {
    invoiceId?: string;
    status?: string;
    limit: number;
  }): Promise<readonly PaymentLinkRow[]> {
    return store.listLinks(filter);
  }

  /** CANCELLED ⇔ (cancelled_at + cancelled_by) — a lapsed or PAID link refuses typed. */
  async cancelLink(input: { linkId: string; actorId: string }): Promise<PaymentLinkRow> {
    const link = await store.findLinkById(input.linkId);
    if (link === undefined) {
      throw new PaymentLinkNotFoundError(input.linkId);
    }
    const effective = effectiveLinkStatus(link);
    if (effective !== "ISSUED") {
      throw new PaymentLinkStateInvalidError({
        current: effective,
        attempted: "cancellation",
        reason:
          effective === "PAID"
            ? "a paid link is the provider event's own record — the refund flow (W-102) owns it"
            : "an expired link is already terminal",
      });
    }
    await store.cancelLink(link.id, input.actorId);
    await this.audit.record({
      action: "payments.payment_link_cancelled",
      entityType: "payment_links",
      entityId: link.id,
      actorId: input.actorId,
      before: { status: "ISSUED" },
      after: { status: "CANCELLED" },
    });
    const cancelled = await store.findLinkById(link.id);
    if (cancelled === undefined) {
      throw new PaymentLinkNotFoundError(link.id);
    }
    return cancelled;
  }

  // -- the secure delivery (the 041 channels) --------------------------------------

  /**
   * Deliver the link through a channel: the recipient resolves from the
   * partner's primary contact (or the explicit override — channel-shape
   * validated), the builtin pair renders (FAIL-CLOSED — a broken tenant
   * override refuses typed, never a partially-rendered send), and the
   * outbox row (source_type 'PAYMENT_LINK' + source_id = the link) IS the
   * delivery evidence; the link row records the last channel.
   */
  async deliverLink(input: {
    linkId: string;
    channel: PaymentLinkChannel;
    locale?: "ar" | "en";
    recipient?: string;
    actorId: string | null;
  }): Promise<{ link: PaymentLinkRow; recipient: string; outboundId: string }> {
    // The closed channel set (the 041 hub's own vocabulary — the 0165
    // CHECK's twin; a caller outside the controller's zod floor gets the
    // same typed refusal, never a DB CHECK crash).
    if (input.channel !== "EMAIL" && input.channel !== "WHATSAPP" && input.channel !== "SMS") {
      throw new PaymentLinkChannelInvalidError(String(input.channel));
    }
    const link = await store.findLinkById(input.linkId);
    if (link === undefined) {
      throw new PaymentLinkNotFoundError(input.linkId);
    }
    const effective = effectiveLinkStatus(link);
    if (effective !== "ISSUED") {
      throw new PaymentLinkStateInvalidError({
        current: effective,
        attempted: "delivery",
        reason: "only an issued, unexpired link can be delivered",
      });
    }
    const invoice = await store.findInvoiceForLink(link.invoiceId);
    if (invoice === undefined) {
      throw new PaymentLinkInvoiceNotFoundError(link.invoiceId);
    }
    let recipient: string | null;
    if (input.recipient !== undefined && input.recipient !== "") {
      const reason = recipientShapeReason(input.channel, input.recipient);
      if (reason !== null) {
        throw new PaymentLinkRecipientInvalidError({
          channel: input.channel,
          recipient: input.recipient,
          reason,
        });
      }
      recipient = input.recipient;
    } else {
      recipient =
        input.channel === "EMAIL"
          ? await store.findPartnerContactEmail(invoice.customerId)
          : await store.findPartnerContactPhone(invoice.customerId);
      if (recipient === null) {
        throw new PaymentLinkRecipientMissingError({
          linkNo: link.linkNo,
          channel: input.channel,
        });
      }
    }

    const locale = input.locale ?? "ar";
    let rendered: RenderedTemplate;
    try {
      rendered = await this.templates.render(PAYMENT_LINK_TEMPLATE_KEY, input.channel, locale, {
        customer_name: invoice.partnerName,
        invoice_number: invoice.invoiceNo ?? invoice.id,
        amount_due: Money.fromString(link.amount, link.currencyCode as CurrencyCode).format(),
        payment_url: paymentLinkUrl(env.PAYMENTS_LINKS_BASE_URL, link.linkToken),
        expiry_date: link.expiresAt.slice(0, 10),
      });
    } catch (error) {
      // FAIL-CLOSED (§3.5): the typed refusal carries the render failure —
      // never a silent skip, never a partially-rendered message out.
      const detail = error instanceof Error ? error.message : String(error);
      throw new PaymentLinkRecipientInvalidError({
        channel: input.channel,
        recipient,
        reason: `the template render failed closed: ${detail}`,
      });
    }

    const { id: outboundId } = await this.outbox.enqueue({
      channel: input.channel,
      recipient,
      locale,
      templateKey: PAYMENT_LINK_TEMPLATE_KEY,
      module: "payments",
      subject: rendered.subject ?? null,
      body: rendered.body,
      partnerId: invoice.customerId,
      sourceType: "PAYMENT_LINK",
      sourceId: link.id,
      whatsappTemplateName:
        input.channel === "WHATSAPP" ? PAYMENT_LINK_TEMPLATE_KEY : null,
      whatsappTemplateParams: rendered.whatsappParams ?? null,
    });
    await store.setLastDeliveryChannel(link.id, input.channel);
    await this.audit.record({
      action: "payments.payment_link_delivered",
      entityType: "payment_links",
      entityId: link.id,
      actorId: input.actorId ?? undefined,
      after: { channel: input.channel, recipient, outboundId },
    });
    const updated = await store.findLinkById(link.id);
    if (updated === undefined) {
      throw new PaymentLinkNotFoundError(link.id);
    }
    return { link: updated, recipient, outboundId };
  }

  // -- the hosted-checkout redirect (the payer-facing floor) ------------------------

  /**
   * The public redirect resolution: the token resolves pre-GUC through the
   * 0170 projection (one globally-unique token → exactly one row; an
   * unknown token and a foreign tenant's token render identically — no
   * oracle), the runtime state floors read the SAME ladder (CANCELLED →
   * typed refusal; a lapsed ISSUED link → typed EXPIRED refusal — the
   * runtime reading, never a stored transition), and a LIVE link resolves
   * to the provider's hosted checkout URL (the 302 target — the PCI scope
   * stays out; the platform renders no payment form).
   */
  async resolveForRedirect(
    token: string,
  ): Promise<{ tenantId: string; link: store.ResolvedPaymentLink }> {
    const resolved = await store.resolveLinkByToken(token);
    if (resolved === undefined) {
      throw new PaymentLinkTokenInvalidError();
    }
    if (resolved.status === "CANCELLED" || resolved.status === "PAID") {
      throw new PaymentLinkStateInvalidError({
        current: resolved.status,
        attempted: "the hosted-checkout redirect",
        reason:
          resolved.status === "PAID"
            ? "the link is already paid — the provider's own page carries its state"
            : "the link was cancelled by the merchant",
      });
    }
    if (Date.now() >= Date.parse(resolved.expires_at)) {
      // The runtime EXPIRED reading — the row itself stays ISSUED (0165's
      // own law: EXPIRED is never a second stored transition).
      throw new PaymentLinkStateInvalidError({
        current: "EXPIRED",
        attempted: "the hosted-checkout redirect",
        reason: "the 30-day expiry window has lapsed",
      });
    }
    return { tenantId: resolved.tenant_id, link: resolved };
  }
}
