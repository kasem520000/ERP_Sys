import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { GiftCardService } from "../../modules/pos/application/gift-card-service";
// PHASE-061 (W-203 — T-13): the console's LIABILITY READ engine — the
// reporting registry's own query service (the G-78 tie; the controller's
// route delegates to it, never a second SQL copy).
import { PosQueriesService } from "../../modules/pos/application/pos-queries";
import { LoyaltyService } from "../../modules/pos/application/loyalty-service";
import {
  GiftCardCodeExistsError,
  GiftCardInsufficientBalanceError,
  GiftCardInvalidError,
  GiftCardNotFoundError,
  GiftCardVoidFloorError,
} from "../../modules/pos/domain/gift-card-errors";
import { PosSaleService } from "../../modules/sales/application/pos-channel/pos-sale-service";
import {
  S_ACTOR,
  S_CASHIER,
  S_JAN,
  TENANT_S,
  setupSalesFixture,
  su,
  type SalesFixture,
} from "../sales/fixtures";

/**
 * PHASE-061 (W-196 — T-04, dated 2026-12-13) ·
 * `gift-cards.db.spec` — **THE INV-044 THREE-FLOOR SUITE** (the acceptance
 * #2's own letter: "a gift card is issued, topped up, redeemed partially…
 * every redemption is bounded by the remaining balance (INV-044
 * negative-balance test passes, including a forced offline-sync over-spend
 * that auto-reverses server-side)"), against the REAL embedded PostgreSQL +
 * the REAL PostingService + the REAL PosSaleService checkout path (never a
 * mocked seam):
 *
 * - T1 THE REGISTER + THE JOURNALS: the issue act (the ledger row + the
 *   D-05 deferred-revenue pair DR cash · CR GIFT_CARD_LIABILITY), the
 *   top-up act (the same shape), the duplicate-code refusal, the A7
 *   unknown-card, the shape floors, and the zero-balance VOID law.
 * - T2 FLOOR 1 — THE ONLINE BOUND: a GIFT_CARD tender beyond the remaining
 *   balance refuses the WHOLE sale typed (GiftCardInsufficientBalanceError
 *   at the ROLLBACK BOUNDARY — zero residue: no invoice, no journal, no
 *   ledger row, the card balance unchanged).
 * - T3 FLOOR 2 — THE OFFLINE IN-BOUNDS: the pushed offline sale's
 *   gift-card leg posts atomically — the sale + the REDEEM row (source
 *   POS_SALE + the invoice id, the 0213 shape law) + the settlement
 *   journal's GIFT_CARD_LIABILITY debit leg in ONE transaction; the GL
 *   liability ties to Σ outstanding cards EXACTLY.
 * - T4 FLOOR 3 — THE OFFLINE OVER-SPEND AUTO-REVERSAL: the receipt stands;
 *   the card burns ONLY what it held (the bounded REDEEM); the REVERSAL
 *   row + the companion journal (DR AR_CONTROL · CR GIFT_CARD_LIABILITY)
 *   flip the excess back OUT; the POS_SALE_GIFT_OVERSPEND audit event +
 *   the tender leg stamp `reversed: true`; the GL liability still ties to
 *   Σ outstanding cards EXACTLY (the G-78 shape at this wave's scale).
 * - T5 THE LOYALTY TENDER + THE EARN HOOK: the checkout's LOYALTY leg
 *   redeems the points through the ledgerRowOnly variant (the GL release
 *   rides the sale's settlement journal — zero double-count) + the earn
 *   hook rides the sale (the W-194 letter) with its OWN journal pair.
 * - T6 THE DB CHECK FLOOR OF LAST RESORT: the direct negative-balance
 *   UPDATE is refused by ck_gift_cards_balance_floor — the schema's own
 *   INV-044 evidence.
 * - T7 (W-203) THE CONSOLE'S LIABILITY READ: the gift-card console's own
 *   roll (the W-203 GET liability route's derivation through the
 *   reporting registry's PosQueriesService.giftCardG78Tie) — the G-78
 *   GL-vs-register tie derivates BOTH sides independently and they EQUAL
 *   over this suite's own flows; the register side proven against the
 *   card rows verbatim (the DATA-SLOT law: the console renders it, the
 *   derivation is proven HERE).
 *
 * The dedicated fixtures (codes GC-W196-*, the partner S-CUST-GC) never
 * enter the other pos suites' corpora; the shared-tenant reads derive
 * their expectations from the SOURCE SQL (green in isolation AND in the
 * full corpus).
 */

let fixture: SalesFixture;
let posSales: PosSaleService;
let giftCards: GiftCardService;
let loyalty: LoyaltyService;
let suClient: Client;
let terminalId = "";
let giftCardLiabilityAccountId = "";
let loyaltyLiabilityAccountId = "";
let arControlAccountId = "";
let cashGlAccountId = "";
let gcPartnerId = "";
let loyaltyAccountId = "";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());

/** The GIFT_CARD_LIABILITY GL balance (Σ credits − Σ debits). */
async function liabilityBalance(): Promise<string> {
  const result = await suClient.query<{ balance: string }>(
    `SELECT COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.base_amount ELSE -l.base_amount END), 0)::text AS balance
     FROM journal_lines l
     WHERE l.tenant_id = $1 AND l.account_id = $2`,
    [TENANT_S, giftCardLiabilityAccountId],
  );
  return result.rows[0]!.balance;
}

/** Σ the ACTIVE cards' outstanding balances (the register's ONE derivation). */
async function outstandingCards(): Promise<string> {
  const result = await suClient.query<{ balance: string }>(
    `SELECT COALESCE(SUM(balance), 0)::text AS balance FROM gift_cards
     WHERE tenant_id = $1 AND status = 'ACTIVE'`,
    [TENANT_S],
  );
  return result.rows[0]!.balance;
}

beforeAll(async () => {
  fixture = await setupSalesFixture();
  giftCards = new GiftCardService(audit, posting);
  loyalty = new LoyaltyService(audit, posting, new InboxService());
  const { SalesInvoiceService } = await import("../../modules/sales/application/invoices");
  const { CreditNoteService } = await import("../../modules/sales/application/credit-notes");
  const { NumberingService } = await import("../../modules/accounting/application/numbering-service");
  const { TaxResolverService } = await import("../../modules/tax/application/tax-resolver-service");
  const numbering = new NumberingService(audit);
  const resolver = new TaxResolverService();
  posSales = new PosSaleService(
    audit,
    new SalesInvoiceService(audit, posting, numbering, resolver),
    new CreditNoteService(audit, posting, numbering, resolver),
  );
  suClient = await su();

  await withTenant(TENANT_S, async () => {
    const accountingStore = await import("../../modules/accounting/infrastructure/accounting.store");
    const { insertAccountPurpose, findActivePurpose } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    const mapOnce = async (purposeKey: string, code: string): Promise<string> => {
      const existing = await findActivePurpose(purposeKey);
      if (existing !== undefined) return existing.accountId;
      const account = await accountingStore.findAccountByCode(code);
      if (account === undefined) throw new Error(`W196 fixture account ${code} missing (migrations?)`);
      await insertAccountPurpose({ purposeKey, accountId: account.id, activeFrom: "2025-12-01" });
      return account.id;
    };
    giftCardLiabilityAccountId = await mapOnce("GIFT_CARD_LIABILITY", "2198");
    loyaltyLiabilityAccountId = await mapOnce("LOYALTY_POINTS_LIABILITY", "2197");
    // The AR_CONTROL account resolves through the PURPOSE mapping (the
    // companion journal's AR leg posts via the purpose — the raw-code
    // lookup can differ from the mapped account).
    arControlAccountId = await mapOnce("AR_CONTROL", "1120");
    cashGlAccountId = fixture.gl.cashGl;

    // The dedicated partner + the loyalty program (the T5 checkout hook).
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    const existingPartner = await partnersStore.findPartnerByCode("S-CUST-GC");
    if (existingPartner !== undefined) {
      gcPartnerId = existingPartner.id;
    } else {
      gcPartnerId = (
        await partnersStore.insertPartner({
          kind: "CUSTOMER", code: "S-CUST-GC", name: "Gift Card Customer", nameAr: null,
          taxNumber: null, creditLimit: null, creditTermsId: null, priceListId: null,
        })
      ).id;
    }
    const program = await loyalty.createProgram({
      name: "W196 Checkout Program", nameAr: null, code: "LYL-W196-C",
      earnKind: "PER_AMOUNT", earnPointsPerUnit: "10", earnUnitAmount: "100",
      expiryDays: null, valuationRate: "0.01", tiers: [],
      note: null, noteAr: null, actorId: S_ACTOR,
    });
    const account = await loyalty.enroll({
      programId: program.id, partnerId: gcPartnerId, actorId: S_ACTOR, note: null,
    });
    loyaltyAccountId = account.id;
    // Seed the loyalty balance the T5 tender redeems (an ADMIN earn).
    await loyalty.adjust({
      accountId: loyaltyAccountId, points: 500, reason: "W196 fixture seed", actorId: S_ACTOR,
    });

    // The dedicated terminal (independent of the pos golden's T1).
    const { sql } = await import("drizzle-orm");
    const { requireTenantContext } = await import("../../infra/db/tenant-context");
    const tx = requireTenantContext().tx!;
    const id = "dddddddd-0000-4000-8000-0000000000d2";
    await tx.execute(sql`
      INSERT INTO pos_terminals (id, tenant_id, code, name, branch_id, cash_account_id,
                                 warehouse_id, receipt_size, status)
      VALUES (${id}, erp.current_tenant_id(), 'GC1', 'Gift Card Terminal', ${fixture.branchId},
              ${fixture.cashAccountId}, ${fixture.warehouseId}, '80mm', 'ACTIVE')
      ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE'
    `);
    terminalId = id;
  });
}, 180_000);

describe("PHASE-061 W-196 the gift cards (T-04 — INV-044)", () => {
  let cardAId = ""; // GC-W196-A: the T2/T3/T4 card (issued 100 + topped 50)
  let overspendCardId = ""; // GC-W196-O: the T4 drained card

  it("T1: THE REGISTER + THE JOURNALS — issue/top-up post the deferred-revenue pair; the shape floors + the VOID law hold", async () => {
    await withTenant(TENANT_S, async () => {
      await expect(
        giftCards.issue({
          code: "GC-W196-BAD", name: null, nameAr: null, initialAmount: "0",
          currencyCode: "SAR", expiresOn: null, partnerId: null,
          cashAccountId: cashGlAccountId, note: null, noteAr: null, actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(GiftCardInvalidError);
      await expect(
        giftCards.findCard("61000679-0000-4700-8670-0000000000e1"),
      ).rejects.toBeInstanceOf(GiftCardNotFoundError);
    });

    const issued = await withTenant(TENANT_S, () =>
      giftCards.issue({
        code: "GC-W196-A", name: "Season card", nameAr: "بطاقة الموسم", initialAmount: "100",
        currencyCode: "SAR", expiresOn: null, partnerId: gcPartnerId,
        cashAccountId: cashGlAccountId, note: null, noteAr: null, actorId: S_ACTOR,
      }),
    );
    cardAId = issued.card.id;
    expect(issued.card.balance).toBe("100.0000");
    expect(issued.card.status).toBe("ACTIVE");
    expect(issued.ledger).toMatchObject({ kind: "ISSUE", amount: "100.0000", balanceAfter: "100.0000" });

    await withTenant(TENANT_S, async () => {
      await expect(
        giftCards.issue({
          code: "GC-W196-A", name: null, nameAr: null, initialAmount: "50",
          currencyCode: "SAR", expiresOn: null, partnerId: null,
          cashAccountId: cashGlAccountId, note: null, noteAr: null, actorId: S_ACTOR,
        }),
      ).rejects.toBeInstanceOf(GiftCardCodeExistsError);
    });

    const topped = await withTenant(TENANT_S, () =>
      giftCards.topUp({ cardId: cardAId, amount: "50", cashAccountId: cashGlAccountId, actorId: S_ACTOR }),
    );
    expect(topped.card.balance).toBe("150.0000");
    expect(topped.ledger).toMatchObject({ kind: "TOP_UP", amount: "50.0000", balanceAfter: "150.0000" });

    // The deferred-revenue pairs: issue 100 + top-up 50 — DR cash · CR the
    // liability (D-05's shape).
    const pair = await suClient.query<{ account_id: string; direction: string; amount: string }>(
      `SELECT l.account_id, l.direction, l.amount::text
       FROM journal_lines l
       JOIN journal_entries e ON e.id = l.journal_entry_id
       JOIN gift_card_transactions g ON g.id = e.source_id
       WHERE l.tenant_id = $1 AND g.id = $2
       ORDER BY l.line_no`,
      [TENANT_S, issued.ledger.id],
    );
    expect(pair.rows).toEqual([
      { account_id: cashGlAccountId, direction: "DEBIT", amount: "100.0000" },
      { account_id: giftCardLiabilityAccountId, direction: "CREDIT", amount: "100.0000" },
    ]);

    // THE VOID LAW: a loaded card refuses (the 0213 CHECK's own floor);
    // a zero-balance card voids.
    await withTenant(TENANT_S, async () => {
      await expect(giftCards.void({ cardId: cardAId, actorId: S_ACTOR })).rejects.toBeInstanceOf(
        GiftCardVoidFloorError,
      );
    });
    const voidable = await withTenant(TENANT_S, () =>
      giftCards.issue({
        code: "GC-W196-V", name: null, nameAr: null, initialAmount: "5",
        currencyCode: "SAR", expiresOn: null, partnerId: null,
        cashAccountId: cashGlAccountId, note: null, noteAr: null, actorId: S_ACTOR,
      }),
    );
    // Drain it at the checkout (a 5.00 gift-card-only sale) then void.
    const drained = await withTenant(TENANT_S, () =>
      posSales.submitOffline({
        terminalId,
        customerId: gcPartnerId,
        lines: [{ itemId: fixture.items.a, qty: "1", unitPrice: "5.000000", taxCodeId: null }],
        tenders: [{ method: "GIFT_CARD", amount: "5.0000", giftCardId: voidable.card.id }],
        orderType: "COUNTER",
        offlineReceiptNo: "OFF-W196-V",
        clientId: "61000679-0000-4700-8670-0000000000f1",
        idempotencyKey: "w196-void-drain-key",
        invoiceDate: S_JAN,
        actorId: S_CASHIER,
      }),
    );
    expect(drained.replay).toBe(false);
    const voided = await withTenant(TENANT_S, () =>
      giftCards.void({ cardId: voidable.card.id, actorId: S_ACTOR }),
    );
    expect(voided.status).toBe("VOID");
  });

  it("T2 (INV-044 FLOOR 1): THE ONLINE BOUND — the over-spend refuses the WHOLE sale typed at the ROLLBACK BOUNDARY", async () => {
    const invoicesBefore = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sales_invoices WHERE tenant_id = $1`,
      [TENANT_S],
    );
    // THE ROLLBACK BOUNDARY (the W-194 law's own letter): the rejection
    // asserts at the withTenant BOUNDARY, never swallowed inside the
    // callback — the error ESCAPES, drizzle's transaction rolls back, the
    // posted sale + its journals leave ZERO residue (the honest catch at
    // this suite's first run: expect().rejects INSIDE the callback
    // swallowed the error and COMMITTED the refused sale — the production
    // shape is the interceptor's rollback, and the spec now rides it).
    await expect(
      withTenant(TENANT_S, () =>
        posSales
          .submit({
            terminalId,
            customerId: gcPartnerId,
            lines: [{ itemId: fixture.items.a, qty: "1", unitPrice: "200.000000", taxCodeId: null }],
            tenders: [{ method: "GIFT_CARD", amount: "200.0000", giftCardId: cardAId }],
            orderType: "COUNTER",
            actorId: S_CASHIER,
          })
          .then(
            () => {
              throw new Error("the over-spend posted — INV-044's online bound failed");
            },
            (error: unknown) => {
              expect(error).toBeInstanceOf(GiftCardInsufficientBalanceError);
              throw error;
            },
          ),
      ),
    ).rejects.toBeInstanceOf(GiftCardInsufficientBalanceError);
    // ZERO RESIDUE: no invoice, no ledger row, the card untouched.
    const invoicesAfter = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM sales_invoices WHERE tenant_id = $1`,
      [TENANT_S],
    );
    expect(invoicesAfter.rows[0]!.n).toBe(invoicesBefore.rows[0]!.n);
    const card = await withTenant(TENANT_S, () => giftCards.findCard(cardAId));
    expect(card.balance).toBe("150.0000");
    const ledger = await withTenant(TENANT_S, () => giftCards.cardLedger(cardAId, 100));
    expect(ledger.filter((row) => row.kind === "REDEEM")).toHaveLength(0);
  });

  it("T3 (INV-044 FLOOR 2): THE OFFLINE IN-BOUNDS — the pushed sale's gift-card leg posts atomically; the GL ties to the register", async () => {
    const result = await withTenant(TENANT_S, () =>
      posSales.submitOffline({
        terminalId,
        customerId: gcPartnerId,
        lines: [{ itemId: fixture.items.a, qty: "1", unitPrice: "100.000000", taxCodeId: null }],
        tenders: [
          { method: "GIFT_CARD", amount: "60.0000", giftCardId: cardAId },
          { method: "CASH", amount: "40.0000" },
        ],
        orderType: "COUNTER",
        offlineReceiptNo: "OFF-W196-IB",
        clientId: "61000679-0000-4700-8670-0000000000b2",
        idempotencyKey: "w196-inbounds-key",
        invoiceDate: S_JAN,
        actorId: S_CASHIER,
      }),
    );
    expect(result.replay).toBe(false);
    expect(result.invoice.status).toBe("POSTED");

    // The card: the REDEEM row (the 0213 shape law: POS_SALE + the invoice).
    const card = await withTenant(TENANT_S, () => giftCards.findCard(cardAId));
    expect(card.balance).toBe("90.0000");
    const ledger = await withTenant(TENANT_S, () => giftCards.cardLedger(cardAId, 100));
    const redeem = ledger.find((row) => row.kind === "REDEEM" && row.sourceId === result.invoice.id);
    expect(redeem).toMatchObject({ amount: "60.0000", balanceAfter: "90.0000" });

    // The settlement journal: the 4-way G-02 split — DR till 40 · DR the
    // GIFT_CARD_LIABILITY 60 · CR revenue 100.
    const settlement = await suClient.query<{ account_id: string; direction: string; amount: string }>(
      `SELECT l.account_id, l.direction, l.amount::text
       FROM journal_lines l
       WHERE l.tenant_id = $1 AND l.journal_entry_id = $2
       ORDER BY l.line_no`,
      [TENANT_S, result.invoice.postedJournalId!],
    );
    expect(settlement.rows).toEqual([
      { account_id: cashGlAccountId, direction: "DEBIT", amount: "40.0000" },
      { account_id: giftCardLiabilityAccountId, direction: "DEBIT", amount: "60.0000" },
      { account_id: fixture.gl.salesRevenue, direction: "CREDIT", amount: "100.0000" },
    ]);

    // THE GL-vs-REGISTER TIE: the liability equals Σ outstanding cards.
    expect(await liabilityBalance()).toBe(await outstandingCards());
  });

  it("T4 (INV-044 FLOOR 3): THE OFFLINE OVER-SPEND AUTO-REVERSAL — the receipt stands, the card burns only what it held, the excess flips back OUT", async () => {
    // A dedicated card drained to 90.00 (issued 90): the pushed sale tenders
    // 120.00 on it + 30.00 cash over a 150.00 total.
    const card = await withTenant(TENANT_S, () =>
      giftCards.issue({
        code: "GC-W196-O", name: null, nameAr: null, initialAmount: "90",
        currencyCode: "SAR", expiresOn: null, partnerId: gcPartnerId,
        cashAccountId: cashGlAccountId, note: null, noteAr: null, actorId: S_ACTOR,
      }),
    );
    overspendCardId = card.card.id;

    const result = await withTenant(TENANT_S, () =>
      posSales.submitOffline({
        terminalId,
        customerId: gcPartnerId,
        lines: [{ itemId: fixture.items.b, qty: "1", unitPrice: "150.000000", taxCodeId: null }],
        tenders: [
          { method: "GIFT_CARD", amount: "120.0000", giftCardId: overspendCardId },
          { method: "CASH", amount: "30.0000" },
        ],
        orderType: "COUNTER",
        offlineReceiptNo: "OFF-W196-OS",
        clientId: "61000679-0000-4700-8670-0000000000c3",
        idempotencyKey: "w196-overspend-key",
        invoiceDate: S_JAN,
        actorId: S_CASHIER,
      }),
    );
    expect(result.replay).toBe(false);
    expect(result.invoice.status).toBe("POSTED"); // THE RECEIPT STANDS

    // The card: burned ONLY what it held; NEVER negative.
    const after = await withTenant(TENANT_S, () => giftCards.findCard(overspendCardId));
    expect(after.balance).toBe("0.0000");
    const ledger = await withTenant(TENANT_S, () => giftCards.cardLedger(overspendCardId, 100));
    const redeem = ledger.find((row) => row.kind === "REDEEM");
    expect(redeem).toMatchObject({ amount: "90.0000", balanceAfter: "0.0000", sourceId: result.invoice.id });
    const reversal = ledger.find((row) => row.kind === "REVERSAL");
    expect(reversal).toMatchObject({
      amount: "30.0000",
      balanceAfter: "0.0000",
      reversedTransactionId: redeem!.id,
    });
    expect(reversal!.reversalReason).toContain("POS_SALE_GIFT_OVERSPEND");

    // THE COMPANION JOURNAL: DR AR_CONTROL 30 · CR GIFT_CARD_LIABILITY 30
    // — the excess is the tenant's honest receivable; the liability stays
    // tied to the cards that exist.
    const companion = await suClient.query<{ account_id: string; direction: string; amount: string }>(
      `SELECT l.account_id, l.direction, l.amount::text
       FROM journal_lines l
       JOIN journal_entries e ON e.id = l.journal_entry_id
       JOIN gift_card_transactions g ON g.id = e.source_id
       WHERE l.tenant_id = $1 AND g.id = $2
       ORDER BY l.line_no`,
      [TENANT_S, reversal!.id],
    );
    expect(companion.rows).toEqual([
      { account_id: arControlAccountId, direction: "DEBIT", amount: "30.0000" },
      { account_id: giftCardLiabilityAccountId, direction: "CREDIT", amount: "30.0000" },
    ]);

    // THE AUDIT EVENT + THE TENDER STAMP.
    const event = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND action = 'POS_SALE_GIFT_OVERSPEND' AND entity_id = $2`,
      [TENANT_S, overspendCardId],
    );
    expect(event.rows[0]!.n).toBe(1);
    const stamped = await suClient.query<{ tenders: { method: string; reversed?: boolean; reversedAmount?: string }[] }>(
      `SELECT tenders FROM sales_invoices WHERE id = $1`,
      [result.invoice.id],
    );
    const leg = (stamped.rows[0]!.tenders ?? []).find((tender) => tender.method === "GIFT_CARD");
    expect(leg?.reversed).toBe(true);
    expect(leg?.reversedAmount).toBe("30.0000");

    // THE GL-vs-REGISTER TIE after the reversal: the settlement debited
    // 120 (the tender) but the companion credited 30 back — the net 90 =
    // what the card burned; the liability = Σ outstanding cards EXACTLY.
    expect(await liabilityBalance()).toBe(await outstandingCards());
  });

  it("T5: THE LOYALTY TENDER + THE EARN HOOK — the checkout redeems the points (the settlement journal carries the GL leg) and the earn rides the sale", async () => {
    const result = await withTenant(TENANT_S, () =>
      posSales.submit({
        terminalId,
        customerId: gcPartnerId,
        lines: [{ itemId: fixture.items.b, qty: "1", unitPrice: "100.000000", taxCodeId: null }],
        tenders: [
          // 100 points (1.0000 at rate 0.01): the account holds 520 — the
          // checkout sales' own earns (T3: +10, T4: +10) rode the seed's
          // 500 — well within the bound.
          { method: "LOYALTY", amount: "1.0000", loyaltyAccountId, points: 100 },
          { method: "CASH", amount: "99.0000" },
        ],
        orderType: "COUNTER",
        actorId: S_CASHIER,
      }),
    );
    expect(result.invoice.status).toBe("POSTED");

    // THE REDEEM: the ledgerRowOnly variant — no standalone journal (the
    // settlement journal carries the liability debit), the row rides the sale.
    const ledger = await withTenant(TENANT_S, () => loyalty.accountLedger(loyaltyAccountId, 100));
    const redeem = ledger.find((row) => row.kind === "REDEEM" && row.sourceId === result.invoice.id);
    expect(redeem).toMatchObject({ points: 100, valuation: "1.0000" });
    const redeemJournal = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM journal_entries e
       JOIN loyalty_transactions t ON t.id = e.source_id
       WHERE e.tenant_id = $1 AND t.id = $2`,
      [TENANT_S, redeem!.id],
    );
    expect(redeemJournal.rows[0]!.n).toBe(0); // zero double-count

    // THE EARN: the sale's 100.00 net over the 10-per-100 rule → 10 points,
    // with its OWN journal pair (the earn is not a tender).
    const earn = ledger.find((row) => row.kind === "EARN" && row.sourceId === result.invoice.id);
    expect(earn).toMatchObject({ points: 10, sourceType: "POS_SALE" });
    const earnJournal = await suClient.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM journal_entries e
       JOIN loyalty_transactions t ON t.id = e.source_id
       WHERE e.tenant_id = $1 AND t.id = $2`,
      [TENANT_S, earn!.id],
    );
    expect(earnJournal.rows[0]!.n).toBe(1);

    // The settlement journal: DR till 99 · DR the LOYALTY_POINTS_LIABILITY
    // 1 (the purpose-resolved 2197 account) · CR revenue 100 — the 4-way
    // split's loyalty leg (journal_lines stores the resolved account, so
    // the probe pins the 2197 mapping's own account id).
    const settlement = await suClient.query<{ account_id: string; direction: string; amount: string }>(
      `SELECT l.account_id, l.direction, l.amount::text
       FROM journal_lines l
       WHERE l.tenant_id = $1 AND l.journal_entry_id = $2
         AND l.account_id = $3
       ORDER BY l.line_no`,
      [TENANT_S, result.invoice.postedJournalId!, loyaltyLiabilityAccountId],
    );
    expect(settlement.rows).toEqual([
      { account_id: loyaltyLiabilityAccountId, direction: "DEBIT", amount: "1.0000" },
    ]);

    // The loyalty fold after the checkout: the seed's 500 + the earlier
    // sales' earns (T3: +10, T4: +10) + this sale's +10 = 530 earned;
    // 100 redeemed rides the same fold.
    const read = await withTenant(TENANT_S, () => loyalty.findAccount(loyaltyAccountId));
    expect(read.fold.redeemed).toBe(100);
    expect(read.fold.earned).toBeGreaterThanOrEqual(530);
    expect(read.fold.outstanding).toBe(read.fold.earned - 100);
  });

  it("T6: THE DB CHECK — the floor of last resort: the direct negative-balance UPDATE is refused by the schema itself", async () => {
    await expect(
      suClient.query(`UPDATE gift_cards SET balance = '-1' WHERE id = $1`, [cardAId]),
    ).rejects.toThrow(/ck_gift_cards_balance_floor/);
    await expect(
      suClient.query(
        `UPDATE gift_card_transactions SET balance_after = '-1' WHERE id = (
           SELECT id FROM gift_card_transactions WHERE tenant_id = $1 LIMIT 1
         )`,
        [TENANT_S],
      ),
    ).rejects.toThrow(/ck_gift_card_transactions_balance_floor/);
  });

  // PHASE-061 (W-203 — T-13, D-14): THE CONSOLE'S LIABILITY READ — the
  // W-203 route's own derivation, proven at the SAME engine the controller
  // delegates to (the reporting registry's PosQueriesService.giftCardG78Tie
  // — the G-78 GL-vs-register tie the period-close golden asserts): after
  // this suite's own issue/top-up/redeem/expiry/reversal flows, the GL side
  // equals Σ the ACTIVE cards' outstanding balances EXACTLY and the tie
  // flag is true (the DATA-SLOT law: the console renders this verbatim,
  // zero client-side recomputation — the derivation is proven HERE).
  it("T7 (W-203): THE LIABILITY READ — the G-78 tie derivates BOTH sides independently and they EQUAL (the console renders it verbatim)", async () => {
    const tie = await withTenant(TENANT_S, () => new PosQueriesService().giftCardG78Tie());
    expect(Number(tie.glSide)).toBeGreaterThan(0); // this suite's own cards stand
    expect(tie.glSide).toBe(tie.registerSide);
    expect(tie.tied).toBe(true);
    // The register side derives from the card rows — the balance floor of
    // last resort (T6) is what keeps it non-negative on every path.
    const outstanding = await suClient.query<{ total: string }>(
      `SELECT COALESCE(SUM(balance), 0)::text AS total FROM gift_cards WHERE tenant_id = $1 AND status = 'ACTIVE'`,
      [TENANT_S],
    );
    expect(tie.registerSide).toBe(outstanding.rows[0]!.total);
  });
});
