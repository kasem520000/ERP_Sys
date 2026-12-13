import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { OutboxService } from "../../communication/application/outbox/outbox-service";
import { TemplateService } from "../../communication/application/template-service";
import { readEffectiveSetting } from "../../../infra/settings/setting-reader";
import * as salesStore from "../../sales/infrastructure/sales.store";
import * as partnersStore from "../../partners/infrastructure/partners.store";

/**
 * THE POS E-RECEIPT DISPATCH (PHASE-061 W-198 — T-06; the master plan's
 * D-06 letter; CR-31): the checkout toggle's own writer — every send
 * rides the PHASE-041 channel ports through OutboxService.enqueue
 * (BR-067 — never a second send path), carrying the NEW
 * `POS_E_RECEIPT` source type + the sales invoice's id (the 056
 * PAYMENT_LINK delivery-evidence precedent — the outbox row IS the
 * dispatch record: the status, the retries, and the fallbacks live in
 * the channel message log).
 *
 * THE TOGGLE (per sale): NONE | EMAIL | WHATSAPP | BOTH — the sale
 * schema's additive `eReceipt` field; an absent field resolves the
 * tenant's `pos.e_receipt_default` settings row (the D-15 honest
 * re-bind — a tenant_settings row, never a column; the documented
 * fail-closed default NONE).
 *
 * THE CONSENT POLICY (documented, the 058 seam's own letter):
 * e-receipts are TRANSACTIONAL — the send NEVER declares a
 * consentPurpose (an ABSENT consent row never widens; a WITHDRAWN
 * marketing row never suppresses a receipt).
 *
 * THE CONTACT RESOLUTION (the 056 dunning shape): the partner's
 * PRIMARY-first contact — the first contact carrying an email / an
 * E.164-normalizable phone; a channel with NO contact on file SKIPS
 * honestly (the audited `pos.e_receipt_skipped` — the sale NEVER dies
 * because the receipt could not be sent).
 *
 * THE BEST-EFFORT LAW (the disclosed policy): the sale is a POSTED
 * RECEIPT the customer walked out with — an e-receipt is an auxiliary
 * service, never a sale precondition. Every failure inside the
 * dispatch (the render, the enqueue validation, the daily cap) is
 * CAUGHT at this hook's own boundary + audited
 * (`pos.e_receipt_failed`) — the sale stands, the dispatch evidence
 * rides the audit plane. This catch is NOT the W-194
 * swallowed-rollback class (that law guards INVARIANT violations that
 * must refuse the sale); here the invariants are already satisfied —
 * the deliberate degrade-the-feature-never-the-sale, disclosed.
 */
export type EReceiptToggle = "NONE" | "EMAIL" | "WHATSAPP" | "BOTH";

export const POS_E_RECEIPT_TEMPLATE_KEY = "pos.e_receipt";

export interface EReceiptDispatchOutcome {
  readonly toggle: EReceiptToggle;
  readonly dispatched: { channel: "EMAIL" | "WHATSAPP"; outboundId: string; recipient: string }[];
  readonly skipped: { channel: "EMAIL" | "WHATSAPP"; reason: string }[];
  readonly failed: { channel: "EMAIL" | "WHATSAPP"; reason: string }[];
}

@Injectable()
export class EReceiptService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // PHASE-061 (W-199 — the honest DI repair, defensive): the EXPLICIT
    // @Inject on every param (the esbuild/tsx plane never emits
    // design:paramtypes; this service is constructed manually inside the
    // sale UoW today — the annotations keep it DI-safe for any future
    // provider registration).
    @Inject(OutboxService) private readonly outbox: OutboxService,
    @Inject(TemplateService) private readonly templates: TemplateService,
  ) {}

  /**
   * THE CHECKOUT DISPATCH — called INSIDE the sale's UoW (the checkout
   * hook), best-effort by the disclosed law above.
   */
  async dispatchForSale(input: {
    invoiceId: string;
    customerId: string;
    actorId: string | null;
    /** The sale's explicit toggle; absent → the tenant's default row. */
    eReceipt?: EReceiptToggle | null;
  }): Promise<EReceiptDispatchOutcome> {
    const toggle =
      input.eReceipt === undefined || input.eReceipt === null
        ? await readEffectiveSetting<EReceiptToggle>("pos.e_receipt_default")
        : input.eReceipt;
    const outcome: EReceiptDispatchOutcome = { toggle, dispatched: [], skipped: [], failed: [] };
    if (toggle === "NONE" || toggle === undefined) {
      return outcome; // the honest no-op — no rows, no audit noise
    }

    const invoice = await salesStore.findSalesInvoiceById(input.invoiceId);
    if (invoice === undefined) {
      return outcome; // the invoice vanished mid-UoW — impossible; the honest skip
    }
    const partner = await partnersStore.findPartnerById(input.customerId);

    // THE CONTACT RESOLUTION (primary-first — the list's own order).
    const contacts = await partnersStore.listPartnerContacts(input.customerId);
    const email = contacts.find((contact) => contact.email !== null && contact.email !== "")?.email ?? null;
    const rawPhone = contacts.find((contact) => contact.phone !== null && contact.phone !== "")?.phone ?? null;
    const phone = rawPhone === null ? null : rawPhone.startsWith("+") ? rawPhone : `+${rawPhone}`;

    // THE LOCALE: the tenant's default-locale settings row (the same
    // effective-setting read every tenant-level default rides).
    const locale = await readEffectiveSetting<"ar" | "en">("general.default_locale");
    const safeLocale = locale === "en" ? "en" : "ar";

    const channels: ("EMAIL" | "WHATSAPP")[] =
      toggle === "BOTH" ? ["EMAIL", "WHATSAPP"] : [toggle];
    for (const channel of channels) {
      const recipient = channel === "EMAIL" ? email : phone;
      if (recipient === null || recipient === "") {
        const reason = channel === "EMAIL" ? "no email on file" : "no phone on file";
        outcome.skipped.push({ channel, reason });
        await this.audit.record({
          action: "pos.e_receipt_skipped",
          entityType: "sales_invoice",
          entityId: input.invoiceId,
          actorId: input.actorId ?? undefined,
          after: { channel, reason, toggle },
        });
        continue;
      }
      try {
        const rendered = await this.templates.render(
          POS_E_RECEIPT_TEMPLATE_KEY,
          channel,
          safeLocale,
          {
            customer_name: partner?.name ?? invoice.customerId,
            invoice_number: invoice.invoiceNo ?? invoice.id,
            invoice_date: invoice.invoiceDate,
            total_amount: invoice.totalGross,
          },
        );
        const { id: outboundId } = await this.outbox.enqueue({
          channel,
          recipient,
          locale: safeLocale,
          templateKey: POS_E_RECEIPT_TEMPLATE_KEY,
          module: "pos",
          subject: rendered.subject,
          body: rendered.body,
          partnerId: input.customerId,
          // THE DELIVERY-EVIDENCE SEAM (the 056 precedent): the outbox
          // row IS the dispatch record — the status/retries/fallbacks in
          // the channel message log, joined one-to-one to the invoice.
          sourceType: "POS_E_RECEIPT",
          sourceId: input.invoiceId,
          whatsappTemplateName: channel === "WHATSAPP" ? POS_E_RECEIPT_TEMPLATE_KEY : null,
          whatsappTemplateParams: rendered.whatsappParams ?? null,
          // THE CONSENT POLICY: NO consentPurpose declared — the send is
          // TRANSACTIONAL (the 058 seam's own letter; documented).
        });
        outcome.dispatched.push({ channel, outboundId, recipient });
        await this.audit.record({
          action: "pos.e_receipt_dispatched",
          entityType: "sales_invoice",
          entityId: input.invoiceId,
          actorId: input.actorId ?? undefined,
          after: { channel, recipient, outboundId, toggle },
        });
      } catch (error) {
        // THE BEST-EFFORT LAW: the sale stands; the failure is audited.
        const reason = error instanceof Error ? error.message : String(error);
        outcome.failed.push({ channel, reason });
        await this.audit.record({
          action: "pos.e_receipt_failed",
          entityType: "sales_invoice",
          entityId: input.invoiceId,
          actorId: input.actorId ?? undefined,
          after: { channel, recipient, reason: reason.slice(0, 500), toggle },
        });
      }
    }
    return outcome;
  }
}
