import { beforeAll, describe, expect, it } from "vitest";

import { withTenant } from "../../infra/db/tenant-context";
import { superuserClient, ensureTestDb } from "../test-db";
import { salesInvoices, TENANT_S, S_SALES, setSalesSetting } from "../sales/fixtures";
import {
  buildPaymentsWebhookDelivery,
  paymentsWebhookSecret,
  signPaymentsWebhook,
  type PaymentsWebhookPayload,
} from "../../modules/payments/domain/provider-webhook";
import {
  PaymentRefundAmountInvalidError,
  PaymentRefundPaymentRefMissingError,
  PaymentRefundStateInvalidError,
} from "../../modules/payments/domain/payment-link-errors";
import {
  fakeProvider,
  buildPaymentLinksService,
  buildPaymentReconciliationService,
  buildPaymentRefundsService,
  setupPaymentsFixture,
  PAY_ACTOR,
  type PaymentsFixture,
} from "./fixtures";

/**
 * PHASE-056 (W-102 — T-07, D-08) · the refunds DB suite — the full/partial
 * refund rail over real PostgreSQL:
 *
 * - THE REQUEST LADDER: the lifecycle floor (only a PAID link refunds) →
 *   the never-over-refund money floor (the cumulative refunded_amount
 *   bounds) → the join-key floor (the provider's payment ref, recorded at
 *   the paid seam from the envelope's data.payment_ref — fail-closed
 *   typed when the envelope carried none) → THE PROVIDER REFUND CALL →
 *   THE REVERSAL JOURNAL through the EXISTING posting engine on its OWN
 *   source key (`payment_link_refund:{refundId}:post` — INV-013
 *   single-use) → the cash movement OUT + the link's refund reflection.
 * - THE STATE MARKS (acceptance #5): the FULL remainder flips the link
 *   REFUNDED (refunded_at + refunded_amount = amount); a PARTIAL refund
 *   KEEPS the row PAID with the cumulative refunded_amount.
 * - THE AR RE-OPENING: the refund journal's AR_CONTROL line re-opens the
 *   partner's receivable through the posting engine's OWN INV-009
 *   subledger effects (the platform's reversal semantics — the partner
 *   balance + a fresh open-item row, never an allocation rewrite).
 * - THE NEVER-DOUBLE-REVERSE FLOOR (acceptance #5's replay arm): a refund
 *   WEBHOOK delivery (type payment.refunded) NEVER posts — the ingest's
 *   re-fetch floor records it IGNORED, and its replay re-reads the
 *   recorded outcome through the (provider, event) unique — Σ refund
 *   journals never moves; G-73's tie (Σ PROCESSED events − Σ receipts =
 *   0) holds over the refund world.
 */

const REF_INVOICE_DATE = "2026-06-01";
const REF_DUE_DATE = "2026-06-20";

const linksService = buildPaymentLinksService();
const reconciliation = buildPaymentReconciliationService();
const refunds = buildPaymentRefundsService();

let fixture: PaymentsFixture;
let settlementBankId = "";
const nowUnix = (Date.parse("2026-12-06T12:00:00Z") / 1000) | 0;

function paidDelivery(providerRef: string, paymentRef: string, eventId: string): {
  rawBody: string;
  signature: string;
} {
  const payload: PaymentsWebhookPayload = {
    id: eventId,
    type: "payment.paid",
    created_unix: nowUnix,
    data: {
      provider_ref: providerRef,
      payment_ref: paymentRef,
      status: "paid",
      amount: 2500000,
      currency: "SAR",
    },
  };
  return buildPaymentsWebhookDelivery({
    payload,
    secret: paymentsWebhookSecret(),
    nowUnixSeconds: nowUnix,
  });
}

function refundedDelivery(providerRef: string, eventId: string): {
  rawBody: string;
  signature: string;
} {
  const payload: PaymentsWebhookPayload = {
    id: eventId,
    type: "payment.refunded",
    created_unix: nowUnix,
    data: { provider_ref: providerRef, status: "refunded", amount: 2500000, currency: "SAR" },
  };
  return buildPaymentsWebhookDelivery({
    payload,
    secret: paymentsWebhookSecret(),
    nowUnixSeconds: nowUnix,
  });
}

/** A fresh POSTED substrate invoice (the W-101 boilerplate, reusable per arm). */
async function postedInvoiceId(): Promise<string> {
  return withTenant(TENANT_S, async () => {
    const created = await salesInvoices.create({
      branchId: fixture.sales.branchId,
      customerId: fixture.payCustomerId,
      salesRepId: null,
      kind: "CREDIT",
      invoiceDate: REF_INVOICE_DATE,
      dueDate: REF_DUE_DATE,
      currencyCode: "SAR",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      note: "refund substrate",
      noteAr: null,
      actorId: S_SALES,
      lines: [
        {
          itemId: null,
          accountId: fixture.sales.gl.serviceAccount,
          deliveryLineId: null,
          description: "refund substrate charge",
          descriptionAr: null,
          qty: "1",
          unitPrice: "250.00",
          discountAmount: null,
          taxCodeId: fixture.sales.taxCodeIds.notSubject,
          batchId: null,
          serialIds: null,
          note: null,
        },
      ],
    });
    await salesInvoices.submit(created.id, S_SALES);
    await salesInvoices.approve(created.id, PAY_ACTOR, false);
    await salesInvoices.post(created.id, PAY_ACTOR);
    return created.id;
  });
}

/** A fresh LIVE link (the standing-live floor honored). */
async function freshLiveLink(invoiceId: string): Promise<{ id: string; providerRef: string }> {
  const standing = await withTenant(TENANT_S, () =>
    linksService.listLinks({ invoiceId, limit: 50 }),
  );
  for (const row of standing.filter((row) => row.status === "ISSUED")) {
    await withTenant(TENANT_S, () =>
      linksService.cancelLink({ linkId: row.id, actorId: PAY_ACTOR }),
    );
  }
  const link = await withTenant(TENANT_S, () =>
    linksService.createLink({
      invoiceId,
      providerId: "sandbox",
      description: null,
      descriptionAr: null,
      actorId: PAY_ACTOR,
    }),
  );
  return { id: link.id, providerRef: link.providerRef };
}

/** A PAID link over a fresh invoice: settle the checkout, ingest the paid
 * event with the envelope carrying the provider's payment ref (the refund
 * rail's join key), and return the paid pair. */
async function paidLink(eventId: string): Promise<{
  invoiceId: string;
  linkId: string;
  providerRef: string;
  paymentRef: string;
}> {
  const invoiceId = await postedInvoiceId();
  const link = await freshLiveLink(invoiceId);
  fakeProvider.settle(link.providerRef, "paid");
  const paymentRef = fakeProvider.invoices.get(link.providerRef)!.payments[0]!.id;
  const delivery = paidDelivery(link.providerRef, paymentRef, eventId);
  const outcome = await reconciliation.ingestProviderEvent({
    providerId: "sandbox",
    rawBody: delivery.rawBody,
    signature: delivery.signature,
    nowUnixSeconds: nowUnix,
  });
  expect(outcome.status).toBe("PROCESSED");
  return { invoiceId, linkId: link.id, providerRef: link.providerRef, paymentRef };
}

async function refundJournalCount(): Promise<number> {
  const su = await superuserClient();
  const result = await su.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM journal_entries
     WHERE tenant_id = $1 AND source_type = 'payment_link_refund'`,
    [TENANT_S],
  );
  await su.end();
  return result.rows[0]?.n ?? 0;
}

async function refundJournalFigures(refundId: string): Promise<{
  balanced: boolean;
  arDebit: string;
  cashCredit: string;
  partnerId: string | null;
}> {
  const su = await superuserClient();
  const result = await su.query(
    `SELECT (COALESCE(SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount ELSE 0 END), 0)
              - COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE 0 END), 0))::numeric(20,4)::text AS balance,
            COALESCE(SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount ELSE 0 END), 0)::numeric(20,4)::text AS ar_debit,
            COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE 0 END), 0)::numeric(20,4)::text AS cash_credit,
            MAX(l.partner_id::text) AS partner_id
     FROM journal_lines l
     JOIN journal_entries e ON e.id = l.journal_entry_id
     WHERE e.tenant_id = $1 AND e.source_type = 'payment_link_refund' AND e.source_id = $2`,
    [TENANT_S, refundId],
  );
  await su.end();
  const row = (result.rows as { balance: string; ar_debit: string; cash_credit: string; partner_id: string | null }[])[0]!;
  return {
    balanced: row.balance === "0.0000",
    arDebit: row.ar_debit,
    cashCredit: row.cash_credit,
    partnerId: row.partner_id,
  };
}

async function linkRow(linkId: string): Promise<{
  status: string;
  refunded_at: string | null;
  refunded_amount: string;
  provider_payment_ref: string | null;
}> {
  const su = await superuserClient();
  const result = await su.query(
    `SELECT status, refunded_at, refunded_amount::text AS refunded_amount,
            provider_payment_ref
     FROM payment_links WHERE id = $1`,
    [linkId],
  );
  await su.end();
  return (result.rows as never[])[0]!;
}

async function partnerOpenBalance(): Promise<string> {
  const su = await superuserClient();
  const result = await su.query<{ balance: string }>(
    `SELECT COALESCE(open_balance, 0)::numeric(20,4)::text AS balance
     FROM partner_balances WHERE tenant_id = $1 AND partner_id = $2`,
    [TENANT_S, fixture.payCustomerId],
  );
  await su.end();
  return result.rows[0]?.balance ?? "0.0000";
}

beforeAll(async () => {
  ensureTestDb();
  fixture = await setupPaymentsFixture();
  const su = await superuserClient();
  // PHASE-056 (W-103's honest catch, fixed for the whole family in the
  // same increment): the settlement bank must NEVER open on a
  // PURPOSE-MAPPED control account — with multiple specs' banks sharing
  // one world, the plain '11%' pick walks onto 1130 (the AR control) and
  // INV-009 refuses the cash line. The robust pick: any postable free
  // ASSET GL without an active purpose mapping.
  const free = await su.query<{ id: string }>(
    `SELECT a.id FROM accounts a
     WHERE a.tenant_id = $1 AND a.type = 'ASSET'
       AND a.status = 'ACTIVE' AND a.is_postable = true
       AND NOT EXISTS (SELECT 1 FROM cash_accounts c WHERE c.account_id = a.id)
       AND NOT EXISTS (SELECT 1 FROM account_purposes p
                       WHERE p.account_id = a.id AND p.active_to IS NULL)
     ORDER BY a.code LIMIT 1`,
    [TENANT_S],
  );
  const glId = free.rows[0]?.id;
  if (glId === undefined) throw new Error("no free postable GL on tenant S for the settlement bank");
  await su.end();
  const { AccountService } = await import("../../modules/treasury/application/account-service");
  const { DrizzleAuditStore } = await import("../../modules/audit/infrastructure/drizzle-audit.store");
  const { AuditService } = await import("../../modules/audit/api/audit");
  const accounts = new AccountService(new AuditService(new DrizzleAuditStore()));
  settlementBankId = (
    await withTenant(TENANT_S, () =>
      accounts.open({
        name: "Refunds Settlement Bank",
        nameAr: "بنك تسوية الاستردادات",
        type: "BANK",
        accountId: glId,
        branchId: null,
        currencyCode: "SAR",
        actorId: PAY_ACTOR,
      }),
    )
  ).id;
  await setSalesSetting("payments.links.settlement_cash_account", settlementBankId);
});

describe("PHASE-056 W-102: the refunds rail (full/partial + the state marks)", () => {
  it("the FULL refund end to end: the provider call, the reversal journal through the ONE engine, the cash movement OUT, and the REFUNDED flip", async () => {
    const paid = await paidLink("evt_refund_2026_000001");
    // The paid seam recorded the provider's payment ref (the envelope carried it).
    let link = await linkRow(paid.linkId);
    expect(link.provider_payment_ref).toBe(paid.paymentRef);

    const balanceBefore = await partnerOpenBalance();
    const outcome = await withTenant(TENANT_S, () =>
      refunds.requestRefund({ linkId: paid.linkId, amount: null, reason: "full refund", actorId: PAY_ACTOR }),
    );
    // The provider's refund ref rides the outcome (the auditable trail).
    expect(outcome.refundRef).toContain("fkref_");
    expect(outcome.linkStatus).toBe("REFUNDED");
    expect(outcome.refundedAmount).toBe("250.0000");
    expect(outcome.cumulativeRefunded).toBe("250.0000");

    // THE REVERSAL JOURNAL: balanced (Σ DR = Σ CR), DR AR_CONTROL on the
    // partner, CR the settlement GL — through the ONE posting engine on
    // its OWN source key.
    const figures = await refundJournalFigures(outcome.refundId);
    expect(figures.balanced).toBe(true);
    expect(figures.arDebit).toBe("250.0000");
    expect(figures.cashCredit).toBe("250.0000");
    expect(figures.partnerId).toBe(fixture.payCustomerId);

    // THE STATE MARKS: the full remainder flips REFUNDED with its stamp.
    link = await linkRow(paid.linkId);
    expect(link.status).toBe("REFUNDED");
    expect(link.refunded_at).not.toBeNull();
    expect(link.refunded_amount).toBe("250.0000");

    // THE AR RE-OPENING (INV-009 — the posting engine's own subledger
    // effects): the partner's open balance grows by the refund.
    const balanceAfter = await partnerOpenBalance();
    expect(Number(balanceAfter) - Number(balanceBefore)).toBeCloseTo(250, 4);

    // THE CASH MOVEMENT OUT (INV-019's substrate) on the settlement account.
    const su = await superuserClient();
    const movement = await su.query(
      `SELECT direction, amount::text AS amount, source_type
       FROM cash_movements
       WHERE tenant_id = $1 AND source_type = 'payment_link_refund' AND source_id = $2`,
      [TENANT_S, outcome.refundId],
    );
    await su.end();
    expect(movement.rows).toHaveLength(1);
    expect(movement.rows[0]?.direction).toBe("OUT");
    expect(movement.rows[0]?.amount).toBe("250.0000");
  });

  it("the PARTIAL refund keeps the row PAID; the never-over-refund floor refuses typed with ZERO residue; the remainder flips REFUNDED", async () => {
    const paid = await paidLink("evt_refund_2026_000002");

    const partial = await withTenant(TENANT_S, () =>
      refunds.requestRefund({ linkId: paid.linkId, amount: "100.0000", reason: null, actorId: PAY_ACTOR }),
    );
    expect(partial.linkStatus).toBe("PAID");
    expect(partial.refundedAmount).toBe("100.0000");
    let link = await linkRow(paid.linkId);
    expect(link.status).toBe("PAID");
    expect(link.refunded_at).toBeNull();
    expect(link.refunded_amount).toBe("100.0000");

    // THE NEVER-OVER-REFUND FLOOR: the remainder is 150 — 200 refuses
    // typed with ZERO residue (no journal, no movement, no link change).
    const journalsBefore = await refundJournalCount();
    await expect(
      withTenant(TENANT_S, () =>
        refunds.requestRefund({ linkId: paid.linkId, amount: "200.0000", reason: null, actorId: PAY_ACTOR }),
      ),
    ).rejects.toBeInstanceOf(PaymentRefundAmountInvalidError);
    expect(await refundJournalCount()).toBe(journalsBefore);
    link = await linkRow(paid.linkId);
    expect(link.refunded_amount).toBe("100.0000");
    expect(link.status).toBe("PAID");

    // The remainder (omitted amount = the full unrefunded remainder).
    const full = await withTenant(TENANT_S, () =>
      refunds.requestRefund({ linkId: paid.linkId, amount: null, reason: null, actorId: PAY_ACTOR }),
    );
    expect(full.refundedAmount).toBe("150.0000");
    expect(full.linkStatus).toBe("REFUNDED");
    expect(full.cumulativeRefunded).toBe("250.0000");
    link = await linkRow(paid.linkId);
    expect(link.status).toBe("REFUNDED");
    expect(link.refunded_amount).toBe("250.0000");
  });

  it("the lifecycle floor: a non-PAID link refuses typed (the ladder's own state machine)", async () => {
    const invoiceId = await postedInvoiceId();
    const link = await freshLiveLink(invoiceId);
    // ISSUED (never settled): only a PAID link refunds.
    await expect(
      withTenant(TENANT_S, () =>
        refunds.requestRefund({ linkId: link.id, amount: null, reason: null, actorId: PAY_ACTOR }),
      ),
    ).rejects.toBeInstanceOf(PaymentRefundStateInvalidError);
  });

  it("the join-key floor: a paid link whose envelope carried NO payment_ref refuses typed fail-closed (never a guess)", async () => {
    // A paid link whose paid delivery carried NO data.payment_ref — the
    // provider's payment id was never recorded, so the refund rail refuses.
    const invoiceId = await postedInvoiceId();
    const link = await freshLiveLink(invoiceId);
    fakeProvider.settle(link.providerRef, "paid");
    const payload: PaymentsWebhookPayload = {
      id: "evt_refund_2026_000003",
      type: "payment.paid",
      created_unix: nowUnix,
      data: { provider_ref: link.providerRef, status: "paid", amount: 2500000, currency: "SAR" },
    };
    const delivery = buildPaymentsWebhookDelivery({
      payload,
      secret: paymentsWebhookSecret(),
      nowUnixSeconds: nowUnix,
    });
    const outcome = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: delivery.signature,
      nowUnixSeconds: nowUnix,
    });
    expect(outcome.status).toBe("PROCESSED");
    const row = await linkRow(link.id);
    expect(row.provider_payment_ref).toBeNull();
    await expect(
      withTenant(TENANT_S, () =>
        refunds.requestRefund({ linkId: link.id, amount: null, reason: null, actorId: PAY_ACTOR }),
      ),
    ).rejects.toBeInstanceOf(PaymentRefundPaymentRefMissingError);
  });
});

describe("PHASE-056 W-102: THE NEVER-DOUBLE-REVERSE FLOOR (the refund webhook replay is inert)", () => {
  it("a refund webhook delivery NEVER posts (recorded IGNORED); its replay re-reads the recorded outcome; Σ refund journals never moves; G-73's tie holds", async () => {
    const paid = await paidLink("evt_refund_2026_000004");
    await withTenant(TENANT_S, () =>
      refunds.requestRefund({ linkId: paid.linkId, amount: null, reason: null, actorId: PAY_ACTOR }),
    );
    const journalsAfterRefund = await refundJournalCount();
    expect(journalsAfterRefund).toBeGreaterThanOrEqual(1);

    // (1) The provider delivers its refund webhook (signed, valid — the
    // fake authority's invoice now reads "refunded"): the ingest's
    // re-fetch floor records it IGNORED — NEVER a second journal.
    const delivery = refundedDelivery(paid.providerRef, "evt_refund_2026_000005");
    const first = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: delivery.signature,
      nowUnixSeconds: nowUnix,
    });
    expect(first.duplicate).toBe(false);
    expect(first.status).toBe("IGNORED");
    expect(first.receiptId).toBeNull();
    expect(await refundJournalCount()).toBe(journalsAfterRefund);

    // (2) THE REPLAY: the SAME event id delivered again — the (provider,
    // event) unique re-reads the recorded outcome (INV-041's floor): Σ
    // journals still never moves.
    const replay = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: delivery.signature,
      nowUnixSeconds: nowUnix,
    });
    expect(replay.duplicate).toBe(true);
    expect(replay.status).toBe("IGNORED");
    expect(await refundJournalCount()).toBe(journalsAfterRefund);

    // (3) G-73's tie over the refund world: Σ PROCESSED provider events −
    // Σ receipts = 0 (refund events are IGNORED — the back-office refund
    // act owns the reversal journal; the ledger never lies about the no-op).
    const su = await superuserClient();
    const tie = await su.query<{ events: number; receipts: number; variance: string }>(
      `WITH processed AS (
         SELECT count(*)::int AS events, count(receipt_id)::int AS receipts
         FROM payment_provider_events
         WHERE tenant_id = $1 AND status = 'PROCESSED'
       )
       SELECT events, receipts, (events - receipts)::text AS variance FROM processed`,
      [TENANT_S],
    );
    await su.end();
    const row = tie.rows[0]!;
    expect(row.events).toBeGreaterThanOrEqual(2);
    expect(row.variance).toBe("0");
  });

  it("the forged refund webhook is RECORDED REJECTED (the ledger never lies about a refusal) and never posts", async () => {
    const paid = await paidLink("evt_refund_2026_000006");
    await withTenant(TENANT_S, () =>
      refunds.requestRefund({ linkId: paid.linkId, amount: null, reason: null, actorId: PAY_ACTOR }),
    );
    const journalsAfterRefund = await refundJournalCount();
    const delivery = refundedDelivery(paid.providerRef, "evt_refund_2026_000007");
    const forged = signPaymentsWebhook(delivery.rawBody, nowUnix, "wrong-secret");
    const outcome = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: forged,
      nowUnixSeconds: nowUnix,
    });
    expect(outcome.status).toBe("REJECTED");
    expect(outcome.errorDetail).toContain("signature");
    expect(await refundJournalCount()).toBe(journalsAfterRefund);
  });
});
