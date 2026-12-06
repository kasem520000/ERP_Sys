import { beforeAll, describe, expect, it } from "vitest";

import { withTenant } from "../../infra/db/tenant-context";
import { superuserClient, ensureTestDb } from "../test-db";
import { salesInvoices, TENANT_S, S_SALES, setSalesSetting } from "../sales/fixtures";
import {
  buildPaymentsWebhookDelivery,
  signPaymentsWebhook,
  type PaymentsWebhookPayload,
} from "../../modules/payments/domain/provider-webhook";
import {
  PaymentSettlementAccountUnmappedError,
  PaymentWebhookUnresolvedError,
} from "../../modules/payments/domain/payment-link-errors";
import { paymentsWebhookSecret } from "../../modules/payments/domain/provider-webhook";
import {
  fakeProvider,
  buildPaymentLinksService,
  buildPaymentReconciliationService,
  setupPaymentsFixture,
  PAY_ACTOR,
  type PaymentsFixture,
} from "./fixtures";

/**
 * PHASE-056 (W-101 — T-06, D-07/D-08) · the provider-event ingestion DB
 * suite — the idempotent reconciliation rail over real PostgreSQL:
 *
 * - THE INGESTION LADDER: record BEFORE processing (the (provider, event)
 *   unique — INV-041's own axis) → the signature verification (the
 *   platform's documented HMAC scheme — a refusal is RECORDED REJECTED,
 *   never dropped) → THE AUTHORITATIVE RE-FETCH (never trust the callback
 *   alone: an unconfirmed claim is IGNORED, recorded) → the receipt posting
 *   through the EXISTING treasury receipt service (create → the AR open
 *   item allocations → post — the one-posting-engine law) → the link's
 *   PAID reflection at exactly this seam.
 * - INV-041's PROOFS: a duplicated provider event delivery is proven INERT
 *   by replay (the same event id re-reads the recorded outcome; Σ receipts
 *   never moves) + the already-paid floor (a NEW event id on a paid link
 *   is a no-op).
 * - G-73'S TIE: Σ PROCESSED provider events − Σ receipts = 0 across the
 *   fixture set; the invoice's AR open item balance settles by the
 *   receipt's allocation.
 */

const P_INVOICE_DATE = "2026-06-01";
const P_DUE_DATE = "2026-06-20";

const linksService = buildPaymentLinksService();
const reconciliation = buildPaymentReconciliationService();

let fixture: PaymentsFixture;
let postedInvoiceId = "";
let settlementBankId = "";
const nowUnix = (Date.parse("2026-12-06T12:00:00Z") / 1000) | 0;

function paidDelivery(providerRef: string, eventId: string): {
  rawBody: string;
  signature: string;
} {
  const payload: PaymentsWebhookPayload = {
    id: eventId,
    type: "payment.paid",
    created_unix: nowUnix,
    data: { provider_ref: providerRef, status: "paid", amount: 2500000, currency: "SAR" },
  };
  return buildPaymentsWebhookDelivery({
    payload,
    secret: paymentsWebhookSecret(),
    nowUnixSeconds: nowUnix,
  });
}

beforeAll(async () => {
  ensureTestDb();
  fixture = await setupPaymentsFixture();
  // The settlement bank (the tenant's OWN designation — D-08): open a
  // dedicated BANK treasury account on an unlinked 11xx GL (the healthcare
  // claim-lifecycle pattern; the 1:1 GL↔treasury law respected).
  const su = await superuserClient();
  // PHASE-056 (W-103's honest catch, fixed for the whole family in the
  // same increment): the settlement bank must NEVER open on a
  // PURPOSE-MAPPED control account — with multiple specs' banks sharing
  // one world, the plain '11%' pick walks onto 1130 (the AR control) and
  // INV-009 refuses the cash line. The robust pick: any postable free
  // ASSET GL without an active purpose mapping.
  const free = await su.query<{ id: string; code: string }>(
    `SELECT a.id, a.code FROM accounts a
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
        name: "Payments Settlement Bank",
        nameAr: "بنك تسوية المدفوعات",
        type: "BANK",
        accountId: glId,
        branchId: null,
        currencyCode: "SAR",
        actorId: PAY_ACTOR,
      }),
    )
  ).id;
  // The tenant designates the settlement destination (D-08).
  await setSalesSetting("payments.links.settlement_cash_account", settlementBankId);
  // The substrate invoice: POSTED, one NS-tax line, 250.00 SAR.
  postedInvoiceId = await withTenant(TENANT_S, async () => {
    const created = await salesInvoices.create({
      branchId: fixture.sales.branchId,
      customerId: fixture.payCustomerId,
      salesRepId: null,
      kind: "CREDIT",
      invoiceDate: P_INVOICE_DATE,
      dueDate: P_DUE_DATE,
      currencyCode: "SAR",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      note: "reconciliation substrate",
      noteAr: null,
      actorId: S_SALES,
      lines: [
        {
          itemId: null,
          accountId: fixture.sales.gl.serviceAccount,
          deliveryLineId: null,
          description: "reconciliation substrate charge",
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
});

async function receiptsOfLinkEvents(providerEventIds: string[]): Promise<
  { id: string; amount: string; status: string }[]
> {
  const su = await superuserClient();
  const result = await su.query(
    `SELECT r.id, r.amount::text AS amount, r.status
     FROM payment_provider_events e
     JOIN receipts r ON r.id = e.receipt_id
     WHERE e.tenant_id = $1 AND e.provider_event_id = ANY($2::text[])`,
    [TENANT_S, providerEventIds],
  );
  await su.end();
  return result.rows as never;
}

async function openItemOutstanding(): Promise<string> {
  const su = await superuserClient();
  const result = await su.query<{ outstanding: string }>(
    `SELECT COALESCE(SUM(s.amount - COALESCE(settled.total, 0)), 0)::numeric(20,4)::text AS outstanding
     FROM partner_subledger_entries s
     LEFT JOIN (
       SELECT a.open_item_id, SUM(a.amount) AS total FROM treasury_allocations a
       WHERE (a.receipt_id IS NOT NULL AND EXISTS (SELECT 1 FROM receipts r
                WHERE r.id = a.receipt_id AND r.status = 'POSTED'))
          OR (a.payment_id IS NOT NULL AND EXISTS (SELECT 1 FROM payments p
                WHERE p.id = a.payment_id AND p.status = 'POSTED'))
          OR (a.note_id IS NOT NULL)
       GROUP BY a.open_item_id
     ) settled ON settled.open_item_id = s.id
     WHERE s.tenant_id = $1 AND s.source_type = 'sales_invoice'
       AND s.source_id = $2 AND s.direction = 'DEBIT'`,
    [TENANT_S, postedInvoiceId],
  );
  await su.end();
  return result.rows[0]?.outstanding ?? "0";
}

/** A fresh LIVE link: the standing-live floor honored (any standing ISSUED
 * link on the invoice is cancelled first — the ladder never stacks). */
async function freshLiveLink(): Promise<{ id: string; providerRef: string }> {
  const standing = await withTenant(TENANT_S, () =>
    linksService.listLinks({ invoiceId: postedInvoiceId, limit: 50 }),
  );
  for (const row of standing.filter((row) => row.status === "ISSUED")) {
    await withTenant(TENANT_S, () =>
      linksService.cancelLink({ linkId: row.id, actorId: PAY_ACTOR }),
    );
  }
  const link = await withTenant(TENANT_S, () =>
    linksService.createLink({
      invoiceId: postedInvoiceId,
      providerId: "sandbox",
      description: null,
      descriptionAr: null,
      actorId: PAY_ACTOR,
    }),
  );
  return { id: link.id, providerRef: link.providerRef };
}

describe("PHASE-056 W-101: the idempotent ingestion ladder (D-07 — INV-041's own floor)", () => {
  it("issues a link, settles the hosted checkout, and ingests the paid event end to end", async () => {
    const link = await withTenant(TENANT_S, () =>
      linksService.createLink({
        invoiceId: postedInvoiceId,
        providerId: "sandbox",
        description: null,
        descriptionAr: null,
        actorId: PAY_ACTOR,
      }),
    );
    // The payer completes the hosted checkout on the fake authority.
    fakeProvider.settle(link.providerRef, "paid");
    const delivery = paidDelivery(link.providerRef, "evt_pay_2026_000001");
    const outcome = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: delivery.signature,
      nowUnixSeconds: nowUnix,
    });
    expect(outcome.duplicate).toBe(false);
    expect(outcome.status).toBe("PROCESSED");
    expect(outcome.receiptId).not.toBeNull();

    // The receipt posted through the EXISTING service (the journal + the
    // AR allocation + the link's PAID reflection).
    const [receipt] = await receiptsOfLinkEvents(["evt_pay_2026_000001"]);
    expect(receipt).toBeDefined();
    expect(receipt?.status).toBe("POSTED");
    expect(receipt?.amount).toBe("250.0000");

    const su = await superuserClient();
    const linkRow = await su.query(
      `SELECT status, paid_at FROM payment_links WHERE id = $1`,
      [link.id],
    );
    await su.end();
    expect(linkRow.rows[0]?.status).toBe("PAID");
    expect(linkRow.rows[0]?.paid_at).not.toBeNull();
  });

  it("INV-041's proof: a duplicated provider event delivery is INERT by replay", async () => {
    // The SAME event id delivered again (the provider's retry): the unique
    // re-reads the recorded outcome — never a second receipt.
    const links = await withTenant(TENANT_S, () =>
      linksService.listLinks({ invoiceId: postedInvoiceId, limit: 10 }),
    );
    const paidLink = links.find((row) => row.status === "PAID");
    expect(paidLink).toBeDefined();
    if (paidLink === undefined) return;

    const before = await receiptsOfLinkEvents(["evt_pay_2026_000001"]);
    expect(before).toHaveLength(1);

    const delivery = paidDelivery(paidLink.providerRef, "evt_pay_2026_000001");
    const outcome = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: delivery.signature,
      nowUnixSeconds: nowUnix,
    });
    // THE INERT REPLAY: duplicate=true, the recorded outcome re-read,
    // Σ receipts unchanged.
    expect(outcome.duplicate).toBe(true);
    expect(outcome.status).toBe("PROCESSED");
    expect(outcome.receiptId).toBe(before[0]!.id);
    const after = await receiptsOfLinkEvents(["evt_pay_2026_000001"]);
    expect(after).toHaveLength(1);
  });

  it("the already-paid floor: a NEW event id on a paid link is a recorded no-op (never a second receipt)", async () => {
    const links = await withTenant(TENANT_S, () =>
      linksService.listLinks({ invoiceId: postedInvoiceId, limit: 10 }),
    );
    const paidLink = links.find((row) => row.status === "PAID");
    if (paidLink === undefined) throw new Error("the paid link vanished between arms");
    const delivery = paidDelivery(paidLink.providerRef, "evt_pay_2026_000002");
    const outcome = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: delivery.signature,
      nowUnixSeconds: nowUnix,
    });
    expect(outcome.duplicate).toBe(false);
    expect(outcome.status).toBe("IGNORED");
    expect(outcome.receiptId).toBeNull();
    const receipts = await receiptsOfLinkEvents(["evt_pay_2026_000001", "evt_pay_2026_000002"]);
    expect(receipts).toHaveLength(1); // Σ receipts never moved
  });

  it("a failed signature is RECORDED REJECTED with its detail (the ledger never lies)", async () => {
    // A fresh link + a settled checkout, but the delivery signed wrong.
    const link = await freshLiveLink();
    fakeProvider.settle(link.providerRef, "paid");
    const delivery = paidDelivery(link.providerRef, "evt_pay_2026_000003");
    const forged = signPaymentsWebhook(delivery.rawBody, nowUnix, "wrong-secret");
    const outcome = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: forged,
      nowUnixSeconds: nowUnix,
    });
    expect(outcome.status).toBe("REJECTED");
    expect(outcome.errorDetail).toContain("signature");
    // No receipt posted for the rejected delivery.
    const receipts = await receiptsOfLinkEvents(["evt_pay_2026_000003"]);
    expect(receipts).toHaveLength(0);
  });

  it("the re-fetch floor: a callback claiming paid that the authority does not confirm is IGNORED", async () => {
    const link = await freshLiveLink();
    // NOTE: no fakeProvider.settle — the authoritative object still reads
    // "initiated". The callback CLAIMS paid (the payload's status field).
    const delivery = paidDelivery(link.providerRef, "evt_pay_2026_000004");
    const outcome = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: delivery.signature,
      nowUnixSeconds: nowUnix,
    });
    expect(outcome.status).toBe("IGNORED");
    expect(outcome.receiptId).toBeNull();
    const receipts = await receiptsOfLinkEvents(["evt_pay_2026_000004"]);
    expect(receipts).toHaveLength(0);
  });

  it("the unresolvable ref refuses typed (404 parity — no oracle); the unmapped settlement account fails closed", async () => {
    const delivery = paidDelivery("fkinv_unknown_ref_999999", "evt_pay_2026_000005");
    await expect(
      reconciliation.ingestProviderEvent({
        providerId: "sandbox",
        rawBody: delivery.rawBody,
        signature: delivery.signature,
        nowUnixSeconds: nowUnix,
      }),
    ).rejects.toBeInstanceOf(PaymentWebhookUnresolvedError);

    // The unmapped settlement account: a fresh link + a settled checkout,
    // the tenant's designation cleared — the WHOLE ingest rolls back
    // (zero partial writes; the provider's retry lands fresh).
    const link = await freshLiveLink();
    fakeProvider.settle(link.providerRef, "paid");
    const { clearSalesSetting } = await import("../sales/fixtures");
    await clearSalesSetting("payments.links.settlement_cash_account");
    const delivery2 = paidDelivery(link.providerRef, "evt_pay_2026_000006");
    await expect(
      reconciliation.ingestProviderEvent({
        providerId: "sandbox",
        rawBody: delivery2.rawBody,
        signature: delivery2.signature,
        nowUnixSeconds: nowUnix,
      }),
    ).rejects.toBeInstanceOf(PaymentSettlementAccountUnmappedError);
    // ZERO partial writes: the event row rolled back with the UoW.
    const su = await superuserClient();
    const events = await su.query(
      `SELECT count(*)::int AS n FROM payment_provider_events
       WHERE tenant_id = $1 AND provider_event_id = $2`,
      [TENANT_S, "evt_pay_2026_000006"],
    );
    await su.end();
    expect(events.rows[0]?.n).toBe(0);
    // Restore the designation (the later arms need it).
    await setSalesSetting("payments.links.settlement_cash_account", settlementBankId);
  });
});

describe("PHASE-056 W-101: G-73's tie (the reconciliation ledger — zero variance)", () => {
  it("Σ PROCESSED provider events − Σ receipts = 0; the invoice's AR open item settles by the receipt", async () => {
    const su = await superuserClient();
    // The fixture set: every PROCESSED event on the tenant + its receipt.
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
    expect(row.events).toBeGreaterThanOrEqual(1);
    // G-73: every PROCESSED event carries EXACTLY ONE receipt — the
    // variance is ZERO across the fixture set.
    expect(row.variance).toBe("0");
    // The invoice's AR balance: the substrate charged 250.00; the paid
    // link's receipt allocated the open item fully — the outstanding
    // reads ZERO (G-73's full tie: the event ↔ the receipt ↔ the invoice
    // balance reconcile over the fixture set).
    const outstanding = await openItemOutstanding();
    expect(outstanding).toBe("0.0000");
  });
});
