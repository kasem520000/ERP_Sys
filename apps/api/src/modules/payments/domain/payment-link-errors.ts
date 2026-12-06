import { DomainError } from "@erp/domain-core";

/**
 * PHASE-056 (W-100 — T-05, D-09): the payment-link lifecycle's typed
 * refusal family. Bilingual where the payer or the back-office faces the
 * message verbatim; the statuses ride the ERROR_MODEL filter (404
 * not-founds with A7 parity — unknown == foreign ids, never an existence
 * disclosure; 409 lifecycle conflicts; the 422 validation default).
 */

/** The link (or the presented token) does not resolve — 404, no oracle. */
export class PaymentLinkNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "PAYMENT_LINK_NOT_FOUND",
      `payment link ${id} not found (A7 parity — unknown and foreign ids render identically)`,
      { id, bilingual: { ar: `رابط الدفع ${id} غير موجود`, en: `payment link ${id} not found` } },
    );
  }
}

/** The presented token resolves nothing — 404, the same shape as a foreign link. */
export class PaymentLinkTokenInvalidError extends DomainError {
  constructor() {
    super(
      "PAYMENT_LINK_TOKEN_INVALID",
      "the payment link token does not resolve (PHASE-056 D-09 — no existence oracle)",
      {
        bilingual: {
          ar: "رمز رابط الدفع غير صالح",
          en: "the payment link token is invalid",
        },
      },
    );
  }
}

/** The invoice a link was requested for does not exist — 404. */
export class PaymentLinkInvoiceNotFoundError extends DomainError {
  constructor(invoiceId: string) {
    super(
      "PAYMENT_LINK_INVOICE_NOT_FOUND",
      `invoice ${invoiceId} not found (payment links ride sales invoices)`,
      { invoiceId, bilingual: { ar: `الفاتورة ${invoiceId} غير موجودة`, en: `invoice ${invoiceId} not found` } },
    );
  }
}

/** The invoice is not POSTED — links collect POSTED receivables only (422). */
export class PaymentLinkInvoiceNotPostableError extends DomainError {
  constructor(invoiceId: string, status: string) {
    super(
      "PAYMENT_LINK_INVOICE_NOT_POSTABLE",
      `invoice ${invoiceId} is ${status} — payment links ride POSTED invoices only (a draft cannot collect money)`,
      {
        invoiceId,
        status,
        bilingual: {
          ar: `الفاتورة ${invoiceId} بحالة ${status} — روابط الدفع تُصدر على الفواتير المُرحّلة فقط`,
          en: `invoice ${invoiceId} is ${status} — payment links ride POSTED invoices only`,
        },
      },
    );
  }
}

/**
 * A live (ISSUED, unexpired) link already exists for the invoice+provider
 * — 409 (the re-issue rides the cancellation ladder first).
 */
export class PaymentLinkAlreadyIssuedError extends DomainError {
  constructor(input: { invoiceId: string; providerId: string; linkNo: string }) {
    super(
      "PAYMENT_LINK_ALREADY_ISSUED",
      `an active payment link (${input.linkNo}) already exists for invoice ${input.invoiceId} on ${input.providerId} — cancel it before re-issuing (the ladder never stacks live links)`,
      {
        ...input,
        bilingual: {
          ar: `يوجد رابط دفع نشط (${input.linkNo}) لهذه الفاتورة — ألغِه قبل إصدار رابط جديد`,
          en: `an active payment link (${input.linkNo}) already exists for this invoice — cancel it before re-issuing`,
        },
      },
    );
  }
}

/** The link's state refuses the attempted transition — 409. */
export class PaymentLinkStateInvalidError extends DomainError {
  constructor(input: { current: string; attempted: string; reason: string }) {
    super(
      "PAYMENT_LINK_STATE_INVALID",
      `payment link is ${input.current} — ${input.attempted} refused (${input.reason})`,
      {
        ...input,
        bilingual: {
          ar: `رابط الدفع بحالة ${input.current} — رُفض ${input.attempted} (${input.reason})`,
          en: `payment link is ${input.current} — ${input.attempted} refused (${input.reason})`,
        },
      },
    );
  }
}

/** The provider id is not in the tenant's adapter registry — 422. */
export class PaymentLinkProviderUnknownError extends DomainError {
  constructor(providerId: string) {
    super(
      "PAYMENT_LINK_PROVIDER_UNKNOWN",
      `payment provider "${providerId}" is not configured (the registry's closed set — the DR-002 adapter registry)`,
      {
        providerId,
        bilingual: {
          ar: `مزوّد الدفع "${providerId}" غير مُعدّ (المجموعة المغلقة وفق سجل DR-002)`,
          en: `payment provider "${providerId}" is not configured (the DR-002 closed registry)`,
        },
      },
    );
  }
}

/** The invoice amount is not a strictly positive money value — 422. */
export class PaymentLinkAmountInvalidError extends DomainError {
  constructor(amount: string, currencyCode: string) {
    super(
      "PAYMENT_LINK_AMOUNT_INVALID",
      `invoice total ${amount} ${currencyCode} is not a strictly positive money value (the money floor — never a silent zero link)`,
      {
        amount,
        currencyCode,
        bilingual: {
          ar: `مبلغ الفاتورة ${amount} ${currencyCode} ليس قيمة موجبة صحيحة`,
          en: `invoice total ${amount} ${currencyCode} is not a strictly positive money value`,
        },
      },
    );
  }
}

/** The requested delivery channel is outside the 041 hub's set — 422. */
export class PaymentLinkChannelInvalidError extends DomainError {
  constructor(channel: string) {
    super(
      "PAYMENT_LINK_CHANNEL_INVALID",
      `delivery channel "${channel}" is outside the 041 hub's channel set (EMAIL/WHATSAPP/SMS)`,
      {
        channel,
        bilingual: {
          ar: `قناة الإرسال "${channel}" خارج قنوات مركز الاتصالات (EMAIL/WHATSAPP/SMS)`,
          en: `delivery channel "${channel}" is outside the hub's set (EMAIL/WHATSAPP/SMS)`,
        },
      },
    );
  }
}

/** No recipient on file for the requested channel — 422 (fail-closed, never a silent no-op). */
export class PaymentLinkRecipientMissingError extends DomainError {
  constructor(input: { linkNo: string; channel: string }) {
    super(
      "PAYMENT_LINK_RECIPIENT_MISSING",
      `no ${input.channel} recipient on file for payment link ${input.linkNo} — update the partner's contacts (the register never fabricates a send)`,
      {
        ...input,
        bilingual: {
          ar: `لا يوجد مستلم ${input.channel} لرابط الدفع ${input.linkNo} — حدّث بيانات اتصال العميل`,
          en: `no ${input.channel} recipient on file for payment link ${input.linkNo} — update the partner's contacts`,
        },
      },
    );
  }
}

/** The explicitly passed recipient fails the channel's shape floor — 422. */
export class PaymentLinkRecipientInvalidError extends DomainError {
  constructor(input: { channel: string; recipient: string; reason: string }) {
    super(
      "PAYMENT_LINK_RECIPIENT_INVALID",
      `the ${input.channel} recipient "${input.recipient}" is invalid — ${input.reason}`,
      {
        ...input,
        bilingual: {
          ar: `مستلم ${input.channel} "${input.recipient}" غير صالح — ${input.reason}`,
          en: `the ${input.channel} recipient "${input.recipient}" is invalid — ${input.reason}`,
        },
      },
    );
  }
}

// PHASE-056 (W-101 — T-06, D-07/D-08): the provider-event ingestion's typed
// refusal family — the webhook's shape/refusal floors (422: the payload
// envelope, the unmapped settlement account — the fail-closed
// zero-partial-writes class) + the resolution refusals (404: the unresolvable
// provider ref — A7 parity, no oracle on the public plane) + the registry
// floor (422: the DR-002 closed set).

/** The webhook payload does not carry the documented envelope — 422. */
export class PaymentWebhookInvalidError extends DomainError {
  constructor(reason: string) {
    super(
      "PAYMENT_WEBHOOK_INVALID",
      `the provider webhook payload is invalid — ${reason} (the platform's documented envelope: {id, type, created_unix, data})`,
      {
        reason,
        bilingual: {
          ar: `حملة نداء المزوّد غير صالحة — ${reason}`,
          en: `the provider webhook payload is invalid — ${reason}`,
        },
      },
    );
  }
}

/** The provider's ref does not resolve to a link — 404, no oracle. */
export class PaymentWebhookUnresolvedError extends DomainError {
  constructor(providerId: string, providerRef: string) {
    super(
      "PAYMENT_WEBHOOK_UNRESOLVED",
      `the provider ref ${providerRef} on ${providerId} does not resolve to a payment link (PHASE-056 D-07 — no existence oracle)`,
      {
        providerId,
        providerRef,
        bilingual: {
          ar: `مرجع المزوّد ${providerRef} لا يحلّ إلى رابط دفع`,
          en: `the provider ref ${providerRef} does not resolve to a payment link`,
        },
      },
    );
  }
}

/** The provider id is not in the DR-002 adapter registry — 422. */
export class PaymentEventProviderUnknownError extends DomainError {
  constructor(providerId: string) {
    super(
      "PAYMENT_EVENT_PROVIDER_UNKNOWN",
      `payment provider "${providerId}" is not in the adapter registry (the DR-002 closed set)`,
      {
        providerId,
        bilingual: {
          ar: `مزوّد الدفع "${providerId}" ليس في سجل المُكيّفات`,
          en: `payment provider "${providerId}" is not in the adapter registry`,
        },
      },
    );
  }
}

/**
 * The settlement cash account is unmapped — 422, fail-closed with ZERO
 * partial writes (the whole ingest UoW rolls back; the provider's retry
 * lands fresh once the tenant designates the account — the dunning
 * commission-unmapped precedent verbatim).
 */
export class PaymentSettlementAccountUnmappedError extends DomainError {
  constructor() {
    super(
      "PAYMENT_SETTLEMENT_ACCOUNT_UNMAPPED",
      "the settlement cash account is unmapped (payments.links.settlement_cash_account) — a provider payment fails typed before any ledger work, never on a guessed account",
      {
        settingKey: "payments.links.settlement_cash_account",
        bilingual: {
          ar: "حساب التسوية غير مُعيَّن (payments.links.settlement_cash_account) — يفشل الإسناد قبل أي قيد، ولا يُختار حساب تلقائياً",
          en: "the settlement cash account is unmapped (payments.links.settlement_cash_account) — the posting fails typed before any ledger work, never on a guessed account",
        },
      },
    );
  }
}

// PHASE-056 (W-102 — T-07, D-08): the refund rail's typed refusal family —
// the lifecycle floor (409: only a PAID link refunds — the 0165 ladder's own
// state machine) + the money floors (422: the never-over-refund bounds on
// the cumulative refunded_amount) + the join-key floor (422: the provider's
// payment ref was never recorded — fail-closed, never a guess) + the
// receipt floor (422: the paid link's posted receipt is the refund journal's
// own anchor — the one-posting-engine law's reflection).

/** The link is not in the refundable PAID state — 409 (the ladder's floor). */
export class PaymentRefundStateInvalidError extends DomainError {
  constructor(linkNo: string, status: string) {
    super(
      "PAYMENT_REFUND_STATE_INVALID",
      `the payment link ${linkNo} is ${status} — only a PAID link can be refunded (the 0165 ladder's own floor; a partial refund keeps the row PAID, the full remainder flips REFUNDED)`,
      {
        linkNo,
        status,
        bilingual: {
          ar: `رابط الدفع ${linkNo} حالته ${status} — لا يُسترد إلا رابط مدفوع (الاسترداد الجزئي يُبقيه مدفوعًا، والكامل يجعله مستردًا)`,
          en: `the payment link ${linkNo} is ${status} — only a PAID link can be refunded`,
        },
      },
    );
  }
}

/** The refund amount is outside (0, the unrefunded remainder] — 422. */
export class PaymentRefundAmountInvalidError extends DomainError {
  constructor(input: { requested: string; remaining: string; refunded: string; amount: string }) {
    super(
      "PAYMENT_REFUND_AMOUNT_INVALID",
      `the refund amount ${input.requested} is outside (0, ${input.remaining}] — the link ${input.amount} carries a cumulative refunded ${input.refunded} (the never-over-refund floor)`,
      {
        requested: input.requested,
        remaining: input.remaining,
        refunded: input.refunded,
        amount: input.amount,
        bilingual: {
          ar: `مبلغ الاسترداد ${input.requested} خارج النطاق (0, ${input.remaining}] — رابط بمبلغ ${input.amount} ومسترد تراكميًا ${input.refunded} (أرضية عدم تجاوز الاسترداد)`,
          en: `the refund amount ${input.requested} is outside (0, ${input.remaining}] — the never-over-refund floor`,
        },
      },
    );
  }
}

/**
 * The provider's payment ref was never recorded — 422, fail-closed (the
 * paid event's envelope carried none; the refund call's own join key is
 * never guessed — the re-issue path is the provider's own dashboard).
 */
export class PaymentRefundPaymentRefMissingError extends DomainError {
  constructor(linkNo: string) {
    super(
      "PAYMENT_REFUND_PAYMENT_REF_MISSING",
      `the payment link ${linkNo} carries no recorded provider payment ref (the paid event's envelope carried none) — the refund refuses typed rather than guess the provider's payment id`,
      {
        linkNo,
        bilingual: {
          ar: `رابط الدفع ${linkNo} بلا معرّف دفع مسجّل لدى المزوّد (حملة حدث الدفع لم تحمله) — يُرفض الاسترداد بصيغة معرّفة بدلًا من التخمين`,
          en: `the payment link ${linkNo} carries no recorded provider payment ref — the refund refuses typed rather than guess`,
        },
      },
    );
  }
}

/** The paid link's posted receipt is missing — 422 (the mirror's anchor). */
export class PaymentRefundReceiptMissingError extends DomainError {
  constructor(linkNo: string) {
    super(
      "PAYMENT_REFUND_RECEIPT_MISSING",
      `the payment link ${linkNo} has no posted receipt on its PROCESSED provider event — the refund journal's mirror anchor (the receipt's own rate) is the posting engine's law, never a parallel rate source`,
      {
        linkNo,
        bilingual: {
          ar: `رابط الدفع ${linkNo} بلا سند قبض مرحّل على حدثه المعالج — مرساة قيد الاسترداد المرآتي هي سعر سند القبض نفسه، لا مصدر سعر موازٍ`,
          en: `the payment link ${linkNo} has no posted receipt on its PROCESSED provider event — the refund journal's mirror anchor`,
        },
      },
    );
  }
}
