/**
 * PHASE-056 (W-102 — T-07, D-08): THE PAYMENT-LINK REFUNDS SERVICE — the
 * full/partial refund rail against PAID invoices:
 *
 *   THE REQUEST LADDER (acceptance #5's own spine):
 *   (1) THE LIFECYCLE FLOOR — only a PAID link refunds (the 0165/0172
 *       ladder's own state machine; a partial refund KEEPS the row PAID,
 *       the FULL remainder flips REFUNDED with its stamp).
 *   (2) THE NEVER-OVER-REFUND FLOOR — the requested amount must sit in
 *       (0, amount − refunded_amount] (omitted = the full remainder; the
 *       cumulative bounds enforced at the schema itself by 0172's CHECKs).
 *   (3) THE JOIN-KEY FLOOR — the provider's payment ref must have been
 *       recorded at the paid event's seam (the webhook envelope's
 *       data.payment_ref); fail-closed typed when absent — the provider's
 *       payment id is NEVER guessed.
 *   (4) THE PROVIDER REFUND CALL — the port's refundPayment (the explicit
 *       major-unit decimal amount; the provider's refundRef the
 *       auditable trail).
 *   (5) THE REVERSAL JOURNAL — D-08's one-posting-engine law: the refund
 *       posts its OWN journal through the EXISTING posting engine on its
 *       OWN source key (`payment_link_refund:{refundId}:post` — INV-013
 *       single-use; a re-request after a crash re-lands inert) — DR the
 *       AR control line (the partner's receivable RE-OPENS through the
 *       posting engine's own INV-009 subledger effects) · CR the
 *       settlement cash GL account — at the RECEIPT'S OWN RATE (the
 *       mirror anchor read from the link's PROCESSED event's receipt —
 *       never a parallel rate source, zero FX residual on the mirror).
 *   (6) THE CASH MOVEMENT OUT (INV-019's substrate) + the link's refund
 *       reflection + the audit row.
 *
 *   THE NEVER-DOUBLE-REVERSE FLOOR (acceptance #5's replay arm): a refund
 *   WEBHOOK delivery (type payment.refunded) NEVER posts — the ingest's
 *   re-fetch floor records it IGNORED (the fake authority keeps a partial
 *   refund "paid" — the already-paid floor catches it; a full refund reads
 *   "refunded" — the not-paid floor catches it), and the (provider,
 *   event) unique makes its replay inert. The refund journal exists
 *   EXACTLY ONCE per refund act through its own single-use source key —
 *   Σ refund journals never moves on a webhook or its replay.
 */
import { Inject, Injectable } from "@nestjs/common";

import { generateUuidV7 } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalLineSpec, JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import * as treasuryStore from "../../treasury/infrastructure/treasury.store";
import { baseCurrency, moneyAdd, moneyCompare, moneyMultiply, moneySub } from "../../treasury/application/document-support";
import type { PaymentsProviderId, PaymentsProviderPort } from "../domain/payments-port";
import {
  PaymentEventProviderUnknownError,
  PaymentLinkNotFoundError,
  PaymentRefundAmountInvalidError,
  PaymentRefundPaymentRefMissingError,
  PaymentRefundReceiptMissingError,
  PaymentRefundStateInvalidError,
} from "../domain/payment-link-errors";
import * as links from "../infrastructure/payment-links.store";

/** The refund request's outcome (the controller's own surface). */
export interface PaymentRefundOutcome {
  readonly refundId: string;
  readonly refundRef: string;
  readonly journalEntryId: string;
  readonly refundedAmount: string;
  readonly cumulativeRefunded: string;
  readonly linkStatus: "PAID" | "REFUNDED";
}

@Injectable()
export class PaymentRefundsService {
  constructor(
    @Inject("PAYMENTS_PROVIDER_REGISTRY")
    private readonly adapters: ReadonlyMap<PaymentsProviderId, PaymentsProviderPort>,
    @Inject(AuditService) private readonly audit: AuditService,
    private readonly posting: PostingService,
  ) {}

  /**
   * THE REFUND REQUEST — a back-office act against a PAID link: the
   * provider refund call + the reversal journal through the ONE posting
   * engine + the link's refund reflection. `amount` omitted = the full
   * unrefunded remainder.
   */
  async requestRefund(input: {
    linkId: string;
    amount?: string | null;
    reason?: string | null;
    actorId: string | null;
  }): Promise<PaymentRefundOutcome> {
    // (1) THE LIFECYCLE FLOOR (a typed 404 first, then the ladder's floor).
    const link = await links.findLinkById(input.linkId);
    if (link === undefined) {
      throw new PaymentLinkNotFoundError(input.linkId);
    }
    if (link.status !== "PAID") {
      throw new PaymentRefundStateInvalidError(link.linkNo, link.status);
    }
    // (2) THE NEVER-OVER-REFUND FLOOR (the domain-core money helpers).
    const remaining = moneySub(link.amount, link.refundedAmount);
    const requested = input.amount ?? null;
    const refundAmount =
      requested === null || requested === "" ? remaining : requested;
    if (
      moneyCompare(refundAmount, "0.0000") <= 0 ||
      moneyCompare(refundAmount, remaining) > 0
    ) {
      throw new PaymentRefundAmountInvalidError({
        requested: refundAmount,
        remaining,
        refunded: link.refundedAmount,
        amount: link.amount,
      });
    }
    // (3) THE JOIN-KEY FLOOR (fail-closed — the provider's payment id is
    // never guessed; it was recorded at the paid event's seam or it
    // refuses).
    if (link.providerPaymentRef === null) {
      throw new PaymentRefundPaymentRefMissingError(link.linkNo);
    }
    const adapter = this.adapters.get(link.providerId as PaymentsProviderId);
    if (adapter === undefined) {
      throw new PaymentEventProviderUnknownError(link.providerId);
    }
    // The mirror anchor: the link's posted receipt (the rate + the
    // settlement accounts) — G-73's tie guarantees it exists on a PAID
    // link (the PROCESSED event's receipt); missing = the typed
    // internal-consistency refusal.
    const anchor = await links.findLinkReceiptAnchor(link.id);
    if (anchor === undefined) {
      throw new PaymentRefundReceiptMissingError(link.linkNo);
    }
    const invoice = await links.findInvoiceForLink(link.invoiceId);
    if (invoice === undefined) {
      throw new PaymentRefundReceiptMissingError(link.linkNo);
    }

    // (4) THE PROVIDER REFUND CALL — always the explicit major-unit
    // decimal amount (the full remainder for a full refund — the
    // provider's own "omitted = the ORIGINAL payment amount" convention
    // is never relied on once partial refunds have landed).
    const refund = await adapter.refundPayment({
      providerRef: link.providerRef,
      paymentRef: link.providerPaymentRef,
      amount: refundAmount,
      currencyCode: link.currencyCode,
      reason: input.reason ?? undefined,
    });

    // (5) THE REVERSAL JOURNAL (the ONE posting engine, its OWN source
    // key — INV-013 single-use): DR the AR control (the partner's
    // receivable re-opens through the engine's INV-009 subledger
    // effects) · CR the settlement cash GL — at the RECEIPT'S OWN RATE
    // (the mirror's anchor; zero FX residual on the mirror).
    const refundId = generateUuidV7();
    const rate = anchor.exchangeRate;
    const refundBase = moneyMultiply(refundAmount, rate);
    const base = await baseCurrency();
    const arLine: JournalLineSpec = {
      purpose: "AR_CONTROL",
      direction: "DEBIT",
      amount: refundBase,
      partnerId: invoice.customerId,
      memo: {
        en: `Payment link ${link.linkNo} refund ${refundAmount} ${link.currencyCode} @ ${rate}`,
        ar: `استرداد رابط الدفع ${link.linkNo} بمبلغ ${refundAmount} ${link.currencyCode} @ ${rate}`,
      },
    };
    const cashLine: JournalLineSpec = {
      accountId: anchor.glAccountId,
      direction: "CREDIT",
      amount: refundBase,
      memo: {
        en: `Refund of receipt ${anchor.receiptNo} (payment link ${link.linkNo})`,
        ar: `استرداد سند القبض ${anchor.receiptNo} (رابط الدفع ${link.linkNo})`,
      },
    };
    const spec: JournalSpec = {
      source: { docType: "payment_link_refund", docId: refundId, operation: "post" },
      entryDate: new Date().toISOString().slice(0, 10),
      description: {
        en: `Payment link ${link.linkNo} refund — provider event ${refund.refundRef}`,
        ar: `استرداد رابط الدفع ${link.linkNo} — مرجع المزوّد ${refund.refundRef}`,
      },
      reference: refund.refundRef,
      currency: base,
      lines: [arLine, cashLine],
    };
    const posted = await this.posting.post(spec, { postedBy: input.actorId });

    // (6) THE CASH MOVEMENT OUT (INV-019's substrate — the settlement
    // account's own movement at the same rate) + the link's refund
    // reflection + the audit row.
    await treasuryStore.insertCashMovement({
      cashAccountId: anchor.cashAccountId,
      direction: "OUT",
      amount: refundAmount,
      currencyCode: link.currencyCode,
      exchangeRate: rate,
      baseAmount: refundBase,
      sourceType: "payment_link_refund",
      sourceId: refundId,
      valueDate: spec.entryDate,
      memo: `refund: payment link ${link.linkNo} (${refund.refundRef})`,
      memoAr: `استرداد: رابط الدفع ${link.linkNo} (${refund.refundRef})`,
    });
    await links.markLinkRefunded(link.id, refundAmount);
    const cumulative = moneyAdd(link.refundedAmount, refundAmount);
    const linkStatus: "PAID" | "REFUNDED" =
      moneyCompare(cumulative, link.amount) >= 0 ? "REFUNDED" : "PAID";
    await this.audit.record({
      action: "payments.payment_link_refunded",
      entityType: "payment_links",
      entityId: link.id,
      actorId: input.actorId ?? undefined,
      after: {
        refundId,
        refundRef: refund.refundRef,
        journalEntryId: posted.journalEntryId,
        refundAmount,
        cumulativeRefunded: cumulative,
        currencyCode: link.currencyCode,
        linkStatus,
      },
    });
    return {
      refundId,
      refundRef: refund.refundRef,
      journalEntryId: posted.journalEntryId,
      refundedAmount: refundAmount,
      cumulativeRefunded: cumulative,
      linkStatus,
    };
  }
}
