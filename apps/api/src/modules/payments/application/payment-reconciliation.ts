/**
 * PHASE-056 (W-101 — T-06, D-07/D-08): THE PAYMENT RECONCILIATION SERVICE —
 * the idempotent provider-event ingestion rail:
 *
 *   THE INGESTION LADDER (D-07 — INV-041's own floor): EVERY provider
 *   callback is recorded by (provider_id, provider_event_id) UNIQUE BEFORE
 *   processing — a re-delivery hits the unique and re-reads the recorded
 *   outcome, NEVER re-posting (the duplicate-inert replay the proofs
 *   assert; the 055 webhook-engine discipline applied to money).
 *
 *   THE VERIFICATION FLOOR (two independent legs):
 *   1. THE SIGNATURE — the platform's own documented HMAC scheme (the
 *      PHASE-014 billing-webhook precedent verbatim: t={unix},v1=HMAC over
 *      "{t}.{rawBody}"; the 300-second tolerance; the S-11 dual-secret
 *      rotation window). A failed verification is RECORDED REJECTED with
 *      its error detail — the ledger never lies about a refusal.
 *   2. THE AUTHORITATIVE RE-FETCH — never trust the callback alone: the
 *      service re-reads the provider's object through the port
 *      (fetchPaymentLink — the authenticated API) before ANY posting; a
 *      callback claiming paid that the authority does not confirm is
 *      IGNORED (the honest no-op, recorded).
 *
 *   THE RECEIPT POSTING (D-08 — the one-posting-engine law): a confirmed
 *   payment posts through the EXISTING treasury receipt service (create →
 *   the allocations against the invoice's AR open items → post — the
 *   receipt's journal flows through PostingEngine like every other
 *   money movement, NEVER a parallel posting path). The settlement
 *   destination is the tenant's OWN designation
 *   (payments.links.settlement_cash_account — fail-closed typed when
 *   unmapped, the sales.late_fee_item precedent: zero partial writes,
 *   the provider's retry lands fresh). The actor is NULL (system
 *   provenance — the provider event invoked the post, the dunning
 *   fee-invoice precedent). The link flips PAID exactly here (PAID ⇔
 *   paid_at, the provider event's reflection — D-09's own law).
 *
 *   G-73'S TIE (the reconciliation ledger): every PROCESSED event carries
 *   exactly one receipt (receipt_id ⇒ PROCESSED) — Σ paid provider events
 *   − Σ receipts = 0 across the platform; the balance lives in the GL at
 *   posting (the receipt's allocations settle the invoice's AR open
 *   items).
 */
import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { AllocationService } from "../../treasury/application/allocation-service";
import { ReceiptService } from "../../treasury/application/receipt-service";
import { readEffectiveSetting } from "../../../infra/settings/setting-reader";
import { moneyCompare, moneyMultiply, moneySub, baseCurrency } from "../../treasury/application/document-support";
import { withTenant } from "../../../infra/db/tenant-context";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalLineSpec, JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { tenantActiveEntitlements } from "../../tenancy/infrastructure/tenancy.store";
import * as treasuryStore from "../../treasury/infrastructure/treasury.store";
import type { PaymentsProviderId, PaymentsProviderPort } from "../domain/payments-port";
import { fromMinorUnits } from "../domain/payments-port";
import {
  parsePaymentsWebhook,
  verifyPaymentsWebhookWithRotation,
} from "../domain/provider-webhook";
import {
  PaymentWebhookInvalidError,
  PaymentWebhookUnresolvedError,
  PaymentEventProviderUnknownError,
  PaymentSettlementAccountUnmappedError,
} from "../domain/payment-link-errors";
import * as events from "../infrastructure/provider-events.store";
import * as links from "../infrastructure/payment-links.store";

/** The ingest outcome (the recorded ladder state the controller surfaces). */
export interface ProviderEventOutcome {
  readonly duplicate: boolean;
  readonly status: "RECEIVED" | "PROCESSED" | "IGNORED" | "REJECTED";
  readonly receiptId: string | null;
  readonly errorDetail: string | null;
}

@Injectable()
export class PaymentReconciliationService {
  constructor(
    @Inject("PAYMENTS_PROVIDER_REGISTRY")
    private readonly adapters: ReadonlyMap<PaymentsProviderId, PaymentsProviderPort>,
    private readonly receipts: ReceiptService,
    private readonly allocations: AllocationService,
    private readonly audit: AuditService,
    private readonly posting: PostingService,
  ) {}

  /**
   * THE INGEST: resolve the tenant from the provider's own objects (the
   * 0171 pre-GUC projection), record BEFORE processing (the INV-041
   * unique), verify (signature + the authoritative re-fetch), and post
   * through the EXISTING receipt service exactly once. A re-delivery of a
   * known (provider, event) id is INERT: the recorded outcome is re-read
   * and returned (never re-posted).
   */
  async ingestProviderEvent(input: {
    providerId: string;
    rawBody: string;
    signature: string;
    nowUnixSeconds?: number;
  }): Promise<ProviderEventOutcome> {
    const providerId = input.providerId as PaymentsProviderId;
    // The parse (fail-closed, no partial parse — the cursor-tokens law).
    const parsed = parsePaymentsWebhook(input.rawBody);
    if (!parsed.ok) {
      throw new PaymentWebhookInvalidError("the payload does not carry the documented envelope");
    }
    const payload = parsed.payload;
    // The provider must ride the registry (the DR-002 closed set — the
    // webhook is the provider's own callback; an unregistered provider id
    // refuses typed BEFORE any ledger work).
    const adapter = this.adapters.get(providerId);
    if (adapter === undefined) {
      throw new PaymentEventProviderUnknownError(input.providerId);
    }
    // THE PRE-GUC RESOLUTION (the 0171 projection): the provider's ref is
    // the only join key a callback carries — the tenant is the OUTPUT.
    const resolved = await events.resolveLinkByProviderRef(
      input.providerId,
      payload.data.provider_ref,
    );
    if (resolved === undefined) {
      throw new PaymentWebhookUnresolvedError(input.providerId, payload.data.provider_ref);
    }

    return withTenant(resolved.tenant_id, async () => {
      // (1) RECORD BEFORE PROCESSING (INV-041's floor: the unique races
      // first; a duplicate re-reads the recorded outcome — never re-posts).
      const recorded = await events.insertEvent({
        providerId: input.providerId,
        providerEventId: payload.id,
        linkId: resolved.link_id,
        eventType: payload.type,
        payload: JSON.parse(input.rawBody) as Record<string, unknown>,
        signatureValid: false,
      });
      if (recorded === undefined) {
        const existing = await events.findEventByProviderEvent(input.providerId, payload.id);
        return {
          duplicate: true,
          status: existing?.status ?? "RECEIVED",
          receiptId: existing?.receiptId ?? null,
          errorDetail: existing?.errorDetail ?? null,
        };
      }

      // (2) THE SIGNATURE (the platform's documented HMAC scheme — the
      // PHASE-014 precedent; a refusal is RECORDED, never dropped).
      const now = input.nowUnixSeconds ?? ((Date.now() / 1000) | 0);
      const verdict = verifyPaymentsWebhookWithRotation(input.rawBody, input.signature, now);
      if (!verdict.ok) {
        const detail = `signature ${verdict.reason} (the platform's documented HMAC scheme — t=…,v1=…, ±300s)`;
        await events.markEventRejected(recorded.id, detail);
        await this.audit.record({
          action: "payments.provider_event_rejected",
          entityType: "payment_provider_events",
          entityId: recorded.id,
          after: { providerId: input.providerId, providerEventId: payload.id, detail },
        });
        return { duplicate: false, status: "REJECTED" as const, receiptId: null, errorDetail: detail };
      }

      // (3) THE AUTHORITATIVE RE-FETCH (never trust the callback alone —
      // the authenticated API is the truth).
      let fetched: Awaited<ReturnType<PaymentsProviderPort["fetchPaymentLink"]>>;
      try {
        fetched = await adapter.fetchPaymentLink(payload.data.provider_ref);
      } catch (error) {
        const detail = `the authoritative re-fetch refused: ${error instanceof Error ? error.message : String(error)}`;
        await events.markEventRejected(recorded.id, detail);
        return { duplicate: false, status: "REJECTED" as const, receiptId: null, errorDetail: detail };
      }
      if (fetched.status !== "paid" || fetched.paidAmount === undefined) {
        // The callback's claim is NOT confirmed by the authority — the
        // honest no-op, recorded (a canceled/expired/initiated refetch or
        // a refund-state twin — the refund flow owns W-102's rails).
        await events.markEventIgnored(recorded.id);
        return { duplicate: false, status: "IGNORED" as const, receiptId: null, errorDetail: null };
      }
      if (resolved.status === "PAID") {
        // THE ALREADY-PAID FLOOR: the link's PAID reflection is terminal
        // (a prior event's own seam); a NEW event id re-delivering a paid
        // link is a no-op by the ladder's own record — never a second
        // receipt (one link posts exactly once — INV-041's class).
        await events.markEventIgnored(recorded.id);
        return { duplicate: false, status: "IGNORED" as const, receiptId: null, errorDetail: null };
      }

      // (4) THE RECEIPT (D-08: the EXISTING treasury receipt service —
      // never a parallel posting path). The settlement destination is the
      // tenant's OWN designation (fail-closed typed when unmapped — zero
      // partial writes; the provider's retry lands fresh).
      const settlementAccountId = await readEffectiveSetting<string | null>(
        "payments.links.settlement_cash_account",
      );
      if (settlementAccountId === null || settlementAccountId === undefined) {
        // The whole UoW rolls back (the event row included) — the
        // unmapped-account refusal is the dunning commission precedent's
        // own fail-closed shape.
        throw new PaymentSettlementAccountUnmappedError();
      }
      const invoice = await links.findInvoiceForLink(resolved.invoice_id);
      if (invoice === undefined) {
        throw new PaymentWebhookUnresolvedError(input.providerId, payload.data.provider_ref);
      }
      // The re-fetched amount (the port's MAJOR-UNIT canonical string —
      // the authoritative wire value normalized by the adapter; ADR-0009).
      const amount = fetched.paidAmount;
      const receipt = await this.receipts.create({
        cashAccountId: settlementAccountId,
        partnerId: invoice.customerId,
        method: "TRANSFER",
        payerName: invoice.partnerName,
        currencyCode: resolved.currency_code,
        amount,
        exchangeRate: null,
        valueDate: new Date().toISOString().slice(0, 10),
        reference: `${input.providerId}:${payload.id}`,
        description: `Payment link ${resolved.link_no} — provider event ${payload.id}`,
        descriptionAr: `رابط دفع ${resolved.link_no} — حدث مزوّد ${payload.id}`,
        actorId: null,
      });
      // The allocations: the invoice's AR open items, oldest first, up to
      // the receipt's amount (the remainder stays on-account — the
      // receipt's own control line; INV-016 at post is the authority).
      const openItems = await links.findInvoiceOpenItems(resolved.invoice_id);
      const allocations: { openItemId: string; amount: string }[] = [];
      let remaining = amount;
      for (const item of openItems) {
        if (moneyCompare(remaining, "0.0000") <= 0) break;
        if (moneyCompare(item.outstanding, "0.0000") <= 0) continue;
        // The allocation: the item's outstanding or the receipt's remainder
        // (whichever is smaller — the domain-core decimal helpers, ADR-0009).
        const applied =
          moneyCompare(item.outstanding, remaining) <= 0 ? item.outstanding : remaining;
        allocations.push({ openItemId: item.id, amount: applied });
        remaining = moneySub(remaining, applied);
      }
      if (allocations.length > 0) {
        await this.allocations.setAllocations({
          docType: "receipt",
          docId: receipt.id,
          allocations,
          actorId: null,
        });
      }
      const posted = await this.receipts.post(receipt.id, null);
      if (posted.idempotentReplay) {
        // The posting engine's own INV-013 replay (a crashed-but-committed
        // delivery re-processed): the receipt IS the truth — never re-post.
        // (The (provider, event) unique already guards the normal path;
        // this is the engine-level idempotency the platform's money rails
        // all carry.)
      }

      // (5) THE LINK'S PAID TRANSITION — the provider event's reflection,
      // set exactly at this seam (D-09's law; PAID ⇔ paid_at). W-102: the
      // envelope's optional payment_ref (the provider's payment id) is
      // recorded on the same seam — the refund rail's own join key (a
      // no-op when the envelope carried none; the refund refuses typed
      // fail-closed then, never a guess).
      await links.markLinkPaid(resolved.link_id);
      if (payload.data.payment_ref !== undefined) {
        await links.setProviderPaymentRef(resolved.link_id, payload.data.payment_ref);
      }
      await events.markEventProcessed(recorded.id, receipt.id);

      // (6) THE BNPL SEAM (W-103 — T-08, D-08/G-74): the envelope carried
      // the provider's BNPL plan (the Tamara/Tabby-style capture — the
      // provider's payment response, never a claimed tariff). The
      // entitled tenant (billing.bnpl — the 0169 seeded flag) posts
      // G-74's fee entry through the ONE posting engine on its OWN source
      // key + the compensating cash movement OUT (INV-019 — the
      // settlement account's net = the settlement statement's net);
      // the flag-off tenant processes the plain payment (the receipt +
      // the paid reflection stand — the money arrived; the fee entry
      // skips, the payload preserves the plan, the audit discloses).
      let bnplFeePosted = false;
      if (payload.data.bnpl !== undefined) {
        const bnpl = payload.data.bnpl;
        const entitled = (
          await tenantActiveEntitlements(resolved.tenant_id)
        ).some((row) => row.featureKey === "billing.bnpl");
        const feeMajor = fromMinorUnits(bnpl.fee_amount, resolved.currency_code);
        if (entitled && moneyCompare(feeMajor, "0.0000") > 0) {
          const anchor = await links.findLinkReceiptAnchor(resolved.link_id);
          if (anchor !== undefined) {
            const rate = anchor.exchangeRate;
            const feeBase = moneyMultiply(feeMajor, rate);
            const base = await baseCurrency();
            const feeLine: JournalLineSpec = {
              purpose: "BANK_CHARGES",
              direction: "DEBIT",
              amount: feeBase,
              memo: {
                en: `BNPL provider fee ${feeMajor} ${resolved.currency_code} @ ${rate} (plan ${bnpl.installments}×${bnpl.frequency})`,
                ar: `رسوم مزوّد التقسيط ${feeMajor} ${resolved.currency_code} @ ${rate} (خطة ${bnpl.installments}×${bnpl.frequency})`,
              },
            };
            const cashLine: JournalLineSpec = {
              accountId: anchor.glAccountId,
              direction: "CREDIT",
              amount: feeBase,
              memo: {
                en: `BNPL settlement fee deduction (link ${resolved.link_no})`,
                ar: `خصم رسوم تسوية التقسيط (الرابط ${resolved.link_no})`,
              },
            };
            const spec: JournalSpec = {
              source: { docType: "payment_bnpl_fee", docId: recorded.id, operation: "post" },
              entryDate: new Date().toISOString().slice(0, 10),
              description: {
                en: `BNPL provider fee — link ${resolved.link_no} — event ${payload.id}`,
                ar: `رسوم مزوّد التقسيط — الرابط ${resolved.link_no} — الحدث ${payload.id}`,
              },
              reference: payload.id,
              currency: base,
              lines: [feeLine, cashLine],
            };
            await this.posting.post(spec, { postedBy: null });
            await treasuryStore.insertCashMovement({
              cashAccountId: anchor.cashAccountId,
              direction: "OUT",
              amount: feeMajor,
              currencyCode: resolved.currency_code,
              exchangeRate: rate,
              baseAmount: feeBase,
              sourceType: "payment_bnpl_fee",
              sourceId: recorded.id,
              valueDate: spec.entryDate,
              memo: `bnpl fee: payment link ${resolved.link_no} (${payload.id})`,
              memoAr: `رسوم تقسيط: رابط الدفع ${resolved.link_no} (${payload.id})`,
            });
            bnplFeePosted = true;
          }
        }
        await this.audit.record({
          action: "payments.payment_bnpl_captured",
          entityType: "payment_provider_events",
          entityId: recorded.id,
          after: {
            providerId: input.providerId,
            providerEventId: payload.id,
            linkId: resolved.link_id,
            installments: bnpl.installments,
            frequency: bnpl.frequency,
            providerFee: feeMajor,
            currencyCode: resolved.currency_code,
            feeEntryPosted: bnplFeePosted,
            entitled,
          },
        });
      }
      await this.audit.record({
        action: "payments.provider_event_processed",
        entityType: "payment_provider_events",
        entityId: recorded.id,
        after: {
          providerId: input.providerId,
          providerEventId: payload.id,
          linkId: resolved.link_id,
          receiptId: receipt.id,
          amount,
          currencyCode: resolved.currency_code,
        },
      });
      return { duplicate: false, status: "PROCESSED" as const, receiptId: receipt.id, errorDetail: null };
    });
  }

  /** The provider-events register read (the W-110 console's own plane). */
  async listEvents(filter: { linkId?: string; status?: string; limit: number }) {
    return events.listEvents(filter);
  }
}
