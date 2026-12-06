import { beforeAll, describe, expect, it } from "vitest";

import { withTenant } from "../../infra/db/tenant-context";
import { superuserClient, ensureTestDb } from "../test-db";
import { salesInvoices, TENANT_S, S_SALES, setSalesSetting } from "../sales/fixtures";
import {
  buildPaymentsWebhookDelivery,
  paymentsWebhookSecret,
  type PaymentsWebhookPayload,
} from "../../modules/payments/domain/provider-webhook";
import {
  fakeProvider,
  buildPaymentLinksService,
  buildPaymentReconciliationService,
  setupPaymentsFixture,
  PAY_ACTOR,
  type PaymentsFixture,
} from "./fixtures";

/**
 * PHASE-056 (W-103 — T-08, D-08/G-74) · the BNPL capture DB suite — the
 * Tamara/Tabby-style installment plan at capture with the fee/cost
 * accounting, over real PostgreSQL:
 *
 * - THE CAPTURE LADDER: a BNPL-mode paid event (the envelope carrying the
 *   provider's plan — installments + frequency + the provider's own fee,
 *   the smallest-currency-unit convention; the honesty floor: the fee
 *   exists ONLY as the provider's response, never a claimed tariff) →
 *   the receipt posts the FULL amount (the provider pays upfront —
 *   W-101's rail unchanged) → the entitled tenant (billing.bnpl — the
 *   0169 seeded flag) posts G-74's fee entry through the ONE posting
 *   engine on its OWN source key (payment_bnpl_fee:{event}:post — DR the
 *   purpose-mapped BANK_CHARGES · CR the settlement cash GL at the
 *   receipt's own rate) + the compensating cash movement OUT (INV-019).
 * - THE PLAN'S RECORD: the provider event's payload preserves the plan
 *   verbatim (the evidence — INV-041's own discipline) + the audit row
 *   naming the plan's figures.
 * - THE SETTLEMENT STATEMENT TIE (G-74): gross (the receipt) − fee (the
 *   entry) = net — the settlement account's movements sum equals its GL
 *   balance (INV-019) and equals the settlement statement fixture's net
 *   EXACTLY.
 * - THE FLAG-OFF FLOOR: a tenant without the billing.bnpl entitlement
 *   processes the plain payment (the receipt + the paid reflection stand —
 *   the money arrived; the fee entry skips, the payload preserves the
 *   plan, the audit discloses).
 * - INV-041's REPLAY FLOOR: a re-delivery of the SAME BNPL event is
 *   INERT — the recorded outcome re-read through the (provider, event)
 *   unique; Σ fee entries never moves.
 */

const BNPL_INVOICE_DATE = "2026-06-01";
const BNPL_DUE_DATE = "2026-06-20";
/** The settlement statement fixture (the documented fixture — the
 * provider's own figures, never a claimed tariff): gross 250.00 − fee
 * 7.50 = net 242.50 SAR. */
const FIXTURE_GROSS = "250.0000";
const FIXTURE_FEE = "7.5000";
const FIXTURE_NET = "242.5000";

const linksService = buildPaymentLinksService();
const reconciliation = buildPaymentReconciliationService();

let fixture: PaymentsFixture;
let settlementBankId = "";
const nowUnix = (Date.parse("2026-12-06T12:00:00Z") / 1000) | 0;

function bnplDelivery(providerRef: string, paymentRef: string, eventId: string): {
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
      bnpl: { installments: 4, frequency: "MONTHLY", fee_amount: 750 },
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

async function postedInvoiceId(): Promise<string> {
  return withTenant(TENANT_S, async () => {
    const created = await salesInvoices.create({
      branchId: fixture.sales.branchId,
      customerId: fixture.payCustomerId,
      salesRepId: null,
      kind: "CREDIT",
      invoiceDate: BNPL_INVOICE_DATE,
      dueDate: BNPL_DUE_DATE,
      currencyCode: "SAR",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      note: "bnpl substrate",
      noteAr: null,
      actorId: S_SALES,
      lines: [
        {
          itemId: null,
          accountId: fixture.sales.gl.serviceAccount,
          deliveryLineId: null,
          description: "bnpl substrate charge",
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

/** A BNPL capture over a fresh invoice: the checkout settles, the paid
 * envelope carries the provider's plan + fee, the ingest processes. */
async function bnplCapture(eventId: string): Promise<{
  linkId: string;
  providerRef: string;
  eventId: string;
}> {
  const invoiceId = await postedInvoiceId();
  const link = await freshLiveLink(invoiceId);
  fakeProvider.settle(link.providerRef, "paid");
  const paymentRef = fakeProvider.invoices.get(link.providerRef)!.payments[0]!.id;
  const delivery = bnplDelivery(link.providerRef, paymentRef, eventId);
  const outcome = await reconciliation.ingestProviderEvent({
    providerId: "sandbox",
    rawBody: delivery.rawBody,
    signature: delivery.signature,
    nowUnixSeconds: nowUnix,
  });
  expect(outcome.status).toBe("PROCESSED");
  return { linkId: link.id, providerRef: link.providerRef, eventId };
}

async function bnplFeeJournalCount(): Promise<number> {
  const su = await superuserClient();
  const result = await su.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM journal_entries
     WHERE tenant_id = $1 AND source_type = 'payment_bnpl_fee'`,
    [TENANT_S],
  );
  await su.end();
  return result.rows[0]?.n ?? 0;
}

async function bnplFeeJournalFigures(eventId: string): Promise<{
  balanced: boolean;
  feeDebit: string;
  cashCredit: string;
}> {
  const su = await superuserClient();
  const result = await su.query(
    `SELECT (COALESCE(SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount ELSE 0 END), 0)
              - COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE 0 END), 0))::numeric(20,4)::text AS balance,
            COALESCE(SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount ELSE 0 END), 0)::numeric(20,4)::text AS fee_debit,
            COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE 0 END), 0)::numeric(20,4)::text AS cash_credit
     FROM journal_lines l
     JOIN journal_entries e ON e.id = l.journal_entry_id
     WHERE e.tenant_id = $1 AND e.source_type = 'payment_bnpl_fee' AND e.source_id IN (
       SELECT id FROM payment_provider_events WHERE tenant_id = $1 AND provider_event_id = $2
     )`,
    [TENANT_S, eventId],
  );
  await su.end();
  const row = (result.rows as { balance: string; fee_debit: string; cash_credit: string }[])[0]!;
  return { balanced: row.balance === "0.0000", feeDebit: row.fee_debit, cashCredit: row.cash_credit };
}

/** The settlement account's movements sum (INV-019's own face). */
async function settlementMovementsSum(): Promise<string> {
  const su = await superuserClient();
  const result = await su.query<{ total: string }>(
    `SELECT COALESCE(SUM(CASE WHEN direction = 'IN' THEN amount ELSE -amount END), 0)::numeric(20,4)::text AS total
     FROM cash_movements
     WHERE tenant_id = $1 AND cash_account_id = $2`,
    [TENANT_S, settlementBankId],
  );
  await su.end();
  return result.rows[0]?.total ?? "0.0000";
}

async function eventPayloadBnpl(eventId: string): Promise<unknown> {
  const su = await superuserClient();
  const result = await su.query<{ bnpl: unknown }>(
    `SELECT payload->'data'->'bnpl' AS bnpl FROM payment_provider_events
     WHERE tenant_id = $1 AND provider_event_id = $2`,
    [TENANT_S, eventId],
  );
  await su.end();
  return result.rows[0]?.bnpl;
}

beforeAll(async () => {
  ensureTestDb();
  fixture = await setupPaymentsFixture();
  // THE DEDICATED GL (this wave's own honest catch): the fourth bank in
  // the family's shared world cannot take a free 11xx GL — the earlier
  // specs' banks take them, and every remaining postable ASSET account is
  // PURPOSE-MAPPED (the AR control among them — INV-009's own floor
  // refuses a partnerless cash line on a control mapping). The BNPL
  // settlement bank therefore opens on its OWN dedicated GL (1122, under
  // the 1120 Banks group) — a plain postable account, never a control
  // mapping, never another spec's pick.
  const gl = await withTenant(TENANT_S, async () => {
    const { insertAccount, findAccountByCode } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const existing = await findAccountByCode("1122");
    if (existing !== undefined) return existing;
    const banks = await findAccountByCode("1120");
    if (banks === undefined) throw new Error("the 1120 Banks group missing on tenant S");
    return insertAccount({
      code: "1122",
      name: "Bank — BNPL settlement",
      nameAr: "البنك — تسوية التقسيط",
      type: "ASSET",
      parentId: banks.id,
      currencyCode: null,
      isPostable: true,
    });
  });
  const glId = gl.id;
  const { AccountService } = await import("../../modules/treasury/application/account-service");
  const { DrizzleAuditStore } = await import("../../modules/audit/infrastructure/drizzle-audit.store");
  const { AuditService } = await import("../../modules/audit/api/audit");
  const accounts = new AccountService(new AuditService(new DrizzleAuditStore()));
  settlementBankId = (
    await withTenant(TENANT_S, () =>
      accounts.open({
        name: "BNPL Settlement Bank",
        nameAr: "بنك تسوية التقسيط",
        type: "BANK",
        accountId: glId,
        branchId: null,
        currencyCode: "SAR",
        actorId: PAY_ACTOR,
      }),
    )
  ).id;
  await setSalesSetting("payments.links.settlement_cash_account", settlementBankId);
  // The entitled world: tenant S holds the billing.bnpl flag (the direct
  // grant — the entitlement projection's MANUAL source; the plan-template
  // path is the production shape, the direct grant the fixture act).
  const grant = await superuserClient();
  await grant.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES (gen_random_uuid(), $1, 'billing.bnpl', 'MANUAL')
     ON CONFLICT ("tenant_id", "feature_key") DO NOTHING`,
    [TENANT_S],
  );
  await grant.end();
});

describe("PHASE-056 W-103: the BNPL capture (G-74's fee/cost entries + the plan's record)", () => {
  it("the Tamara-style capture end to end: the full receipt, G-74's balanced fee entry, the movement OUT, and the plan recorded verbatim", async () => {
    const capture = await bnplCapture("evt_bnpl_2026_000001");

    // G-74's fee entry: balanced, DR the purpose-mapped charges · CR the
    // settlement GL — the provider's own 7.50 fee.
    const figures = await bnplFeeJournalFigures(capture.eventId);
    expect(figures.balanced).toBe(true);
    expect(figures.feeDebit).toBe(FIXTURE_FEE);
    expect(figures.cashCredit).toBe(FIXTURE_FEE);

    // THE PLAN'S RECORD: the event payload preserves the provider's plan
    // verbatim (the evidence — INV-041's own discipline).
    expect(await eventPayloadBnpl(capture.eventId)).toEqual({
      installments: 4,
      frequency: "MONTHLY",
      fee_amount: 750,
    });

    // THE CASH MOVEMENT OUT (INV-019's substrate, its own provenance).
    const su = await superuserClient();
    const movement = await su.query(
      `SELECT direction, amount::text AS amount, source_type
       FROM cash_movements
       WHERE tenant_id = $1 AND source_type = 'payment_bnpl_fee'
         AND source_id IN (SELECT id FROM payment_provider_events
                           WHERE tenant_id = $1 AND provider_event_id = $2)`,
      [TENANT_S, capture.eventId],
    );
    await su.end();
    expect(movement.rows).toHaveLength(1);
    expect(movement.rows[0]?.direction).toBe("OUT");
    expect(movement.rows[0]?.amount).toBe(FIXTURE_FEE);
  });

  it("THE SETTLEMENT STATEMENT TIE (G-74): gross − fee = net — the settlement account's movements sum equals the fixture's net EXACTLY", async () => {
    const before = await settlementMovementsSum();
    const capture = await bnplCapture("evt_bnpl_2026_000002");
    void capture;
    const after = await settlementMovementsSum();
    // gross (the receipt IN) − fee (the entry OUT) = the fixture's net:
    const delta = Number(after) - Number(before);
    expect(delta.toFixed(4)).toBe((Number(FIXTURE_GROSS) - Number(FIXTURE_FEE)).toFixed(4));
    expect(delta.toFixed(4)).toBe(Number(FIXTURE_NET).toFixed(4));
  });

  it("INV-041's replay floor: a re-delivery of the SAME BNPL event is INERT — Σ fee entries never moves", async () => {
    const capture = await bnplCapture("evt_bnpl_2026_000003");
    const journalsBefore = await bnplFeeJournalCount();
    expect(journalsBefore).toBeGreaterThanOrEqual(2);

    // The SAME event id delivered again (the provider's retry): the
    // (provider, event) unique re-reads the recorded outcome — never a
    // second receipt, never a second fee entry.
    const paymentRef = fakeProvider.invoices.get(capture.providerRef)!.payments[0]!.id;
    const delivery = bnplDelivery(capture.providerRef, paymentRef, capture.eventId);
    const replay = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: delivery.signature,
      nowUnixSeconds: nowUnix,
    });
    expect(replay.duplicate).toBe(true);
    expect(replay.status).toBe("PROCESSED");
    expect(await bnplFeeJournalCount()).toBe(journalsBefore);
  });

  it("THE FLAG-OFF FLOOR: a tenant without the billing.bnpl entitlement processes the plain payment — the receipt stands, the fee entry skips, the plan preserved + disclosed", async () => {
    // Revoke the flag (the superuser act), run a BNPL capture, restore.
    const su = await superuserClient();
    await su.query(`DELETE FROM entitlements WHERE tenant_id = $1 AND feature_key = 'billing.bnpl'`, [
      TENANT_S,
    ]);
    await su.end();
    try {
      const journalsBefore = await bnplFeeJournalCount();
      const invoiceId = await postedInvoiceId();
      const link = await freshLiveLink(invoiceId);
      fakeProvider.settle(link.providerRef, "paid");
      const paymentRef = fakeProvider.invoices.get(link.providerRef)!.payments[0]!.id;
      const delivery = bnplDelivery(link.providerRef, paymentRef, "evt_bnpl_2026_000004");
      const outcome = await reconciliation.ingestProviderEvent({
        providerId: "sandbox",
        rawBody: delivery.rawBody,
        signature: delivery.signature,
        nowUnixSeconds: nowUnix,
      });
      // The money arrived: the plain payment processes (the receipt + the
      // paid reflection stand).
      expect(outcome.status).toBe("PROCESSED");
      expect(outcome.receiptId).not.toBeNull();
      // The fee entry SKIPS (the flag off) — Σ fee entries never moves.
      expect(await bnplFeeJournalCount()).toBe(journalsBefore);
      // The plan is still preserved + the audit discloses the skip.
      expect(await eventPayloadBnpl("evt_bnpl_2026_000004")).toEqual({
        installments: 4,
        frequency: "MONTHLY",
        fee_amount: 750,
      });
      const audit = await superuserClient();
      const disclosed = await audit.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM audit_events
         WHERE tenant_id = $1 AND action = 'payments.payment_bnpl_captured'
           AND entity_id IN (SELECT id FROM payment_provider_events
                             WHERE tenant_id = $1 AND provider_event_id = $2)
           AND after->>'feeEntryPosted' = 'false'`,
        [TENANT_S, "evt_bnpl_2026_000004"],
      );
      await audit.end();
      expect(disclosed.rows[0]?.n).toBe(1);
    } finally {
      const restore = await superuserClient();
      await restore.query(
        `INSERT INTO entitlements (id, tenant_id, feature_key, source)
         VALUES (gen_random_uuid(), $1, 'billing.bnpl', 'MANUAL')
         ON CONFLICT ("tenant_id", "feature_key") DO NOTHING`,
        [TENANT_S],
      );
      await restore.end();
    }
  });
});
