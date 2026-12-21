import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { PeriodService } from "../../modules/accounting/application/period-service";
import { ReconciliationService } from "../../modules/accounting/application/reconciliation-service";
import { ClosingChecklistService } from "../../modules/accounting/application/closing-checklist-service";
import { GiftCardService } from "../../modules/pos/application/gift-card-service";
import { GiftCardExpirySweepService } from "../../modules/pos/application/gift-card-expiry-sweep-service";
import { PosSaleService } from "../../modules/sales/application/pos-channel/pos-sale-service";
import { fullContext, newRunService } from "../reporting/fixtures";
import {
  S_ACTOR,
  S_CASHIER,
  TENANT_S,
  setupSalesFixture,
  su,
  type SalesFixture,
} from "../sales/fixtures";

/**
 * PHASE-061 (W-197 — T-05, dated 2026-12-13) ·
 * `gift-card-liability.db.spec` — **THE G-78 PERIOD-CLOSE GOLDEN** (the
 * acceptance #3's own letter: "at period close, the gift card liability GL
 * balance equals Σ outstanding gift card balances (G-78 golden run
 * green)"), against the REAL embedded PostgreSQL + the REAL
 * PostingService + the REAL PosSaleService checkout + the REAL closing
 * checklist (never a mocked seam):
 *
 * - T14 THE EXPIRY SWEEP + THE BREAKAGE JOURNAL: a LOADED card past its
 *   own expiry posts its EXPIRE row (amount = the remaining balance,
 *   balance_after 0, source SWEEP + the batch stamp — the 0213 CHECK's
 *   own shape) + flips ACTIVE → EXPIRED + **THE BREAKAGE JOURNAL (DR
 *   GIFT_CARD_LIABILITY · CR GIFT_CARD_BREAKAGE at the card's remaining
 *   balance)**; a ZERO-BALANCE card flips its register status ALONE (no
 *   ledger row — the 0213 amount > 0 floor); a FUTURE card stays ACTIVE;
 *   the per-card notice lands deduped; the batch seal records the pass.
 * - T15 THE IDEMPOTENT RE-RUN: the register flip IS the idempotence
 *   stamp — the re-run posts NOTHING (the noop seal, zero rows, zero
 *   journals, the GL never moves, the notice never re-fires).
 * - T16 **THE G-78 GOLDEN AT THE CLOSE**: the mixed-life fixture (the
 *   loaded expiring card + the never-expiring card + a REAL offline
 *   checkout redemption) ties the GIFT_CARD_LIABILITY GL balance to Σ the
 *   ACTIVE cards' outstanding balances EXACTLY at EVERY writer (issue ·
 *   top-up · checkout redeem · the expiry) — and the CLOSE CHECKLIST
 *   entry (the W-197 template row) seeds + verifies with the report's
 *   evidence.
 * - T17 THE REPORT REGISTER: `pos.gift-card-liability` through the FULL
 *   run service — the ACTIVE roll renders verbatim, the window flows tie
 *   to the source SQL, and the `pos-gift-card-g78` GL-vs-register tie
 *   PASSES as the block-on-fail assertion.
 *
 * The dedicated fixtures (codes GC-W197-*, the partner S-CUST-GCL, the
 * terminal GC2) never enter the other pos suites' corpora; the
 * tenant-wide G-78 tie derives BOTH sides from the source registers (the
 * W-196 cards' journals + balances both count — green in isolation AND
 * in the full corpus).
 */

let fixture: SalesFixture;
let posSales: PosSaleService;
let giftCards: GiftCardService;
let sweep: GiftCardExpirySweepService;
let checklist: ClosingChecklistService;
let suClient: Client;
let terminalId = "";
let giftCardLiabilityAccountId = "";
let giftCardBreakageAccountId = "";
let gclPartnerId = "";
let marchPeriodId = "";

/** The sweep's fixed date (between the expired cards' stamps and the future). */
const AS_OF = "2026-03-01";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService());

/** The G-78 GL side: the GIFT_CARD_LIABILITY account's Σ credits − Σ debits. */
async function glLiabilityBalance(): Promise<string> {
  const result = await suClient.query<{ balance: string }>(
    `SELECT COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.base_amount ELSE -l.base_amount END), 0)::text AS balance
     FROM journal_lines l
     WHERE l.tenant_id = $1 AND l.account_id = $2`,
    [TENANT_S, giftCardLiabilityAccountId],
  );
  return result.rows[0]!.balance;
}

/** The G-78 register side: Σ the ACTIVE cards' outstanding balances. */
async function outstandingActive(): Promise<string> {
  const result = await suClient.query<{ balance: string }>(
    `SELECT COALESCE(SUM(balance), 0)::text AS balance FROM gift_cards
     WHERE tenant_id = $1 AND status = 'ACTIVE'`,
    [TENANT_S],
  );
  return result.rows[0]!.balance;
}

/** THE G-78 TIE — the acceptance #3's own equation, both sides from the
 * source registers. */
async function expectG78Tied(): Promise<{ gl: string; register: string }> {
  const gl = await glLiabilityBalance();
  const register = await outstandingActive();
  expect(gl).toBe(register);
  return { gl, register };
}

/** Σ THIS suite's own cards' ACTIVE balances (the dedicated GC-W197-*
 * codes — corpus-safe: the shared-tenant corpus never enters the
 * hard-pinned figures; the tenant-wide tie above carries the rest). */
async function myCardsBalance(): Promise<string> {
  const result = await suClient.query<{ balance: string }>(
    `SELECT COALESCE(SUM(balance), 0)::text AS balance FROM gift_cards
     WHERE tenant_id = $1 AND status = 'ACTIVE'
       AND code IN ('GC-W197-A', 'GC-W197-L', 'GC-W197-Z', 'GC-W197-C', 'GC-W197-D')`,
    [TENANT_S],
  );
  return result.rows[0]!.balance;
}

/** The gift-card sweep seals on the audit plane. */
async function sweepSealCount(action: string): Promise<number> {
  const result = await suClient.query<{ n: string }>(
    `SELECT count(*)::text AS n FROM audit_events
      WHERE tenant_id = $1 AND action = $2`,
    [TENANT_S, action],
  );
  return Number(result.rows[0]!.n);
}

beforeAll(async () => {
  fixture = await setupSalesFixture();
  giftCards = new GiftCardService(audit, posting);
  sweep = new GiftCardExpirySweepService(audit, posting, new InboxService());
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
  checklist = new ClosingChecklistService(
    audit,
    new PeriodService(audit),
    new ReconciliationService(audit),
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
      if (account === undefined) throw new Error(`W197 fixture account ${code} missing (migrations?)`);
      await insertAccountPurpose({ purposeKey, accountId: account.id, activeFrom: "2025-12-01" });
      return account.id;
    };
    giftCardLiabilityAccountId = await mapOnce("GIFT_CARD_LIABILITY", "2198");
    giftCardBreakageAccountId = await mapOnce("GIFT_CARD_BREAKAGE", "4930");

    // The dedicated partner (the sweep notice's holder axis).
    const partnersStore = await import("../../modules/partners/infrastructure/partners.store");
    const existingPartner = await partnersStore.findPartnerByCode("S-CUST-GCL");
    if (existingPartner !== undefined) {
      gclPartnerId = existingPartner.id;
    } else {
      gclPartnerId = (
        await partnersStore.insertPartner({
          kind: "CUSTOMER", code: "S-CUST-GCL", name: "Gift Card Liability Customer", nameAr: null,
          taxNumber: null, creditLimit: null, creditTermsId: null, priceListId: null,
        })
      ).id;
    }

    // The dedicated terminal (independent of the W-196 suite's GC1).
    const { sql } = await import("drizzle-orm");
    const { requireTenantContext } = await import("../../infra/db/tenant-context");
    const tx = requireTenantContext().tx!;
    const id = "dddddddd-0000-4000-8000-0000000000d3";
    await tx.execute(sql`
      INSERT INTO pos_terminals (id, tenant_id, code, name, branch_id, cash_account_id,
                                 warehouse_id, receipt_size, status)
      VALUES (${id}, erp.current_tenant_id(), 'GC2', 'Gift Card Liability Terminal', ${fixture.branchId},
              ${fixture.cashAccountId}, ${fixture.warehouseId}, '80mm', 'ACTIVE')
      ON CONFLICT (id) DO UPDATE SET status = 'ACTIVE'
    `);
    terminalId = id;

    // The FY2026-03 period (the close-checklist arm's own close month).
    const periodStore = await import("../../modules/accounting/infrastructure/accounting.store");
    const periods = await periodStore.listPeriods(fixture.fiscalYearId);
    const march = periods.find((row) => row.name === "FY2026-03");
    if (march === undefined) throw new Error("period FY2026-03 missing (the fixture year)");
    marchPeriodId = march.id;
  });
}, 180_000);

describe("PHASE-061 W-197 the gift-card liability (T-05 — G-78)", () => {
  let cardAId = ""; // GC-W197-A: the loaded expiring card (issue 100)
  let cardZId = ""; // GC-W197-Z: the zero-balance expiring card
  let cardLId = ""; // GC-W197-L: the future card (issue 40, expires 2027)
  let cardCId = ""; // GC-W197-C: the close-golden card (issue 100 + top-up 50 − redeem 25)

  it("T14: THE EXPIRY SWEEP + THE BREAKAGE JOURNAL — the loaded card burns + flips + posts the breakage pair; the zero-balance card flips ALONE; the notice lands deduped; the seal records the pass", async () => {
    // The loaded expiring card (the holder names the partner — the notice's axis).
    const cardA = await withTenant(TENANT_S, () =>
      giftCards.issue({
        code: "GC-W197-A", name: "Loaded expiring", nameAr: null, initialAmount: "100",
        currencyCode: "SAR", expiresOn: "2026-02-01", partnerId: gclPartnerId,
        cashAccountId: fixture.gl.cashGl, note: null, noteAr: null, actorId: S_ACTOR,
      }),
    );
    cardAId = cardA.card.id;

    // The future control card: never swept at AS_OF.
    const cardL = await withTenant(TENANT_S, () =>
      giftCards.issue({
        code: "GC-W197-L", name: "Future card", nameAr: null, initialAmount: "40",
        currencyCode: "SAR", expiresOn: "2027-06-01", partnerId: null,
        cashAccountId: fixture.gl.cashGl, note: null, noteAr: null, actorId: S_ACTOR,
      }),
    );
    cardLId = cardL.card.id;

    // The zero-balance expiring card: issued 20, then drained by a REAL
    // offline checkout (the only REDEEM writer — the 0213 shape law).
    const cardZ = await withTenant(TENANT_S, () =>
      giftCards.issue({
        code: "GC-W197-Z", name: "Drained expiring", nameAr: null, initialAmount: "20",
        currencyCode: "SAR", expiresOn: "2026-01-01", partnerId: gclPartnerId,
        cashAccountId: fixture.gl.cashGl, note: null, noteAr: null, actorId: S_ACTOR,
      }),
    );
    cardZId = cardZ.card.id;
    const drained = await withTenant(TENANT_S, () =>
      posSales.submitOffline({
        terminalId,
        customerId: gclPartnerId,
        lines: [{ itemId: fixture.items.a, qty: "1", unitPrice: "20.000000", taxCodeId: null }],
        tenders: [{ method: "GIFT_CARD", amount: "20.0000", giftCardId: cardZId }],
        orderType: "COUNTER",
        offlineReceiptNo: "OFF-W197-Z",
        clientId: "61000679-0000-4700-8670-0000000000e2",
        idempotencyKey: "w197-drain-z-key",
        invoiceDate: "2026-01-20",
        actorId: S_CASHIER,
      }),
    );
    expect(drained.replay).toBe(false);
    const zAfterDrain = await withTenant(TENANT_S, () => giftCards.findCard(cardZId));
    expect(zAfterDrain.balance).toBe("0.0000");
    expect(zAfterDrain.status).toBe("ACTIVE");

    // THE G-78 TIE before the sweep: 100 (A) + 40 (L) + 0 (Z) — the
    // tenant-wide tie (both sides derived) + THIS suite's own fold.
    const before = await expectG78Tied();
    expect(before.gl).toBe(before.register);
    expect(await myCardsBalance()).toBe("140.0000");

    // THE SWEEP at the fixed asOf (the spec's fixed date — the job's DB
    // clock derives the same step at runtime).
    const sealsBefore = await sweepSealCount("pos.gift_card_expiry_swept");
    const outcome = await withTenant(TENANT_S, () => sweep.runSweep({ asOf: AS_OF }));
    expect(outcome).toMatchObject({
      asOf: AS_OF,
      cardsExpired: 2,
      loadedCardsExpired: 1,
      breakageTotal: "100.0000",
    });
    expect(await sweepSealCount("pos.gift_card_expiry_swept")).toBe(sealsBefore + 1);

    // Card A: the EXPIRE row (the 0213 CHECK's own shape) + the flip +
    // the breakage journal DR 2198 100.0000 · CR 4930 100.0000.
    const aLedger = await suClient.query<{
      id: string;
      kind: string;
      amount: string;
      balanceAfter: string;
      sourceType: string;
      sweepBatchId: string;
    }>(
      `SELECT id, kind, amount::text AS amount, balance_after::text AS "balanceAfter",
              source_type AS "sourceType", sweep_batch_id AS "sweepBatchId"
       FROM gift_card_transactions
       WHERE tenant_id = $1 AND card_id = $2 ORDER BY created_at ASC, id ASC`,
      [TENANT_S, cardAId],
    );
    const expireRow = aLedger.rows.find((row) => row.kind === "EXPIRE");
    expect(expireRow).toMatchObject({
      amount: "100.0000",
      balanceAfter: "0.0000",
      sourceType: "SWEEP",
      sweepBatchId: outcome.batchId,
    });
    const aAfter = await withTenant(TENANT_S, () => giftCards.findCard(cardAId));
    expect(aAfter.status).toBe("EXPIRED");
    expect(aAfter.balance).toBe("0.0000");
    const breakage = await suClient.query<{ accountId: string; direction: string; amount: string }>(
      `SELECT l.account_id AS "accountId", l.direction, l.amount::text AS amount
       FROM journal_lines l
       JOIN journal_entries e ON e.id = l.journal_entry_id
       JOIN gift_card_transactions g ON g.id = e.source_id
       WHERE l.tenant_id = $1 AND g.id = $2
       ORDER BY l.line_no`,
      [TENANT_S, expireRow!.id],
    );
    expect(breakage.rows).toHaveLength(2);
    expect(breakage.rows[0]).toMatchObject({
      accountId: giftCardLiabilityAccountId,
      direction: "DEBIT",
      amount: "100.0000",
    });
    expect(breakage.rows[1]).toMatchObject({
      accountId: giftCardBreakageAccountId,
      direction: "CREDIT",
      amount: "100.0000",
    });

    // Card Z: the flip ALONE — no EXPIRE row (the 0213 amount > 0 floor).
    const zAfter = await withTenant(TENANT_S, () => giftCards.findCard(cardZId));
    expect(zAfter.status).toBe("EXPIRED");
    expect(zAfter.balance).toBe("0.0000");
    const zExpireRows = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM gift_card_transactions
       WHERE tenant_id = $1 AND card_id = $2 AND kind = 'EXPIRE'`,
      [TENANT_S, cardZId],
    );
    expect(zExpireRows.rows[0]!.n).toBe("0");

    // Card L: the future control stays ACTIVE with its balance.
    const lAfter = await withTenant(TENANT_S, () => giftCards.findCard(cardLId));
    expect(lAfter.status).toBe("ACTIVE");
    expect(lAfter.balance).toBe("40.0000");

    // THE NOTICE: one deduped row per swept LOADED card per date.
    const notice = await suClient.query<{ dedupeKey: string }>(
      `SELECT dedupe_key AS "dedupeKey" FROM notifications
       WHERE tenant_id = $1 AND dedupe_key = $2`,
      [TENANT_S, `giftcard:expiry:${cardAId}:${AS_OF}`],
    );
    expect(notice.rows).toHaveLength(1);

    // THE G-78 TIE after the sweep: 40 (L) — the expired cards left BOTH
    // sides of the tenant-wide equation; THIS suite's fold reads 40.
    const after = await expectG78Tied();
    expect(after.gl).toBe(after.register);
    expect(await myCardsBalance()).toBe("40.0000");
  });

  it("T15: THE IDEMPOTENT RE-RUN — the register flip IS the idempotence stamp: the re-run posts NOTHING, the GL never moves, the notice never re-fires", async () => {
    const glBefore = await glLiabilityBalance();
    const noopsBefore = await sweepSealCount("pos.gift_card_expiry_sweep_noop");
    const expireRowsBefore = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM gift_card_transactions
       WHERE tenant_id = $1 AND kind = 'EXPIRE'`,
      [TENANT_S],
    );

    const rerun = await withTenant(TENANT_S, () => sweep.runSweep({ asOf: AS_OF }));
    expect(rerun).toMatchObject({
      asOf: AS_OF,
      cardsExpired: 0,
      loadedCardsExpired: 0,
      breakageTotal: "0.0000",
    });
    expect(await sweepSealCount("pos.gift_card_expiry_sweep_noop")).toBe(noopsBefore + 1);

    const expireRowsAfter = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM gift_card_transactions
       WHERE tenant_id = $1 AND kind = 'EXPIRE'`,
      [TENANT_S],
    );
    expect(expireRowsAfter.rows[0]!.n).toBe(expireRowsBefore.rows[0]!.n);
    expect(await glLiabilityBalance()).toBe(glBefore);
    // The notice NEVER re-fires (the uq_notifications_dedupe floor).
    const notice = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM notifications
       WHERE tenant_id = $1 AND dedupe_key = $2`,
      [TENANT_S, `giftcard:expiry:${cardAId}:${AS_OF}`],
    );
    expect(notice.rows[0]!.n).toBe("1");
  });

  it("T16: THE G-78 PERIOD-CLOSE GOLDEN — the GL liability ties to Σ the ACTIVE balances EXACTLY at EVERY writer; the close checklist seeds + verifies the G-78 review item", async () => {
    // The mixed-life fixture: the loaded expiring card (C) + the
    // never-expiring card (D).
    const cardC = await withTenant(TENANT_S, () =>
      giftCards.issue({
        code: "GC-W197-C", name: "Close golden card", nameAr: null, initialAmount: "100",
        currencyCode: "SAR", expiresOn: "2026-02-15", partnerId: gclPartnerId,
        cashAccountId: fixture.gl.cashGl, note: null, noteAr: null, actorId: S_ACTOR,
      }),
    );
    cardCId = cardC.card.id;
    const cardD = await withTenant(TENANT_S, () =>
      giftCards.issue({
        code: "GC-W197-D", name: "Perpetual card", nameAr: null, initialAmount: "60",
        currencyCode: "SAR", expiresOn: null, partnerId: gclPartnerId,
        cashAccountId: fixture.gl.cashGl, note: null, noteAr: null, actorId: S_ACTOR,
      }),
    );
    void cardD; // the never-expiring card — its register row joins the T17 roll reads

    // G-78 at the issue: 40 (L) + 100 (C) + 60 (D) — the tenant-wide tie
    // + THIS suite's own fold (corpus-safe).
    let tie = await expectG78Tied();
    expect(tie.gl).toBe(tie.register);
    expect(await myCardsBalance()).toBe("200.0000");

    // The top-up: +50 on C → 250.
    await withTenant(TENANT_S, () =>
      giftCards.topUp({ cardId: cardCId, amount: "50", cashAccountId: fixture.gl.cashGl, actorId: S_ACTOR }),
    );
    tie = await expectG78Tied();
    expect(tie.gl).toBe(tie.register);
    expect(await myCardsBalance()).toBe("250.0000");

    // A REAL offline checkout redemption: −25 on C → 225.
    const sale = await withTenant(TENANT_S, () =>
      posSales.submitOffline({
        terminalId,
        customerId: gclPartnerId,
        lines: [{ itemId: fixture.items.a, qty: "1", unitPrice: "25.000000", taxCodeId: null }],
        tenders: [{ method: "GIFT_CARD", amount: "25.0000", giftCardId: cardCId }],
        orderType: "COUNTER",
        offlineReceiptNo: "OFF-W197-C",
        clientId: "61000679-0000-4700-8670-0000000000e3",
        idempotencyKey: "w197-redeem-c-key",
        invoiceDate: "2026-02-10",
        actorId: S_CASHIER,
      }),
    );
    expect(sale.replay).toBe(false);
    const cAfterRedeem = await withTenant(TENANT_S, () => giftCards.findCard(cardCId));
    expect(cAfterRedeem.balance).toBe("125.0000");
    tie = await expectG78Tied();
    expect(tie.gl).toBe(tie.register);
    expect(await myCardsBalance()).toBe("225.0000");

    // THE EXPIRY SWEEP at the close's month: C burns whole (125) — the
    // breakage leg; D + L stay outstanding.
    const outcome = await withTenant(TENANT_S, () => sweep.runSweep({ asOf: AS_OF }));
    expect(outcome).toMatchObject({ cardsExpired: 1, loadedCardsExpired: 1, breakageTotal: "125.0000" });

    // **THE G-78 TIE AT THE CLOSE**: 40 (L) + 60 (D) = 100.0000 — the
    // GL liability balance = Σ the ACTIVE cards' balances EXACTLY (the
    // acceptance #3's own equation; the tenant-wide tie carries the
    // shared corpus, THIS suite's fold pins its own figures).
    tie = await expectG78Tied();
    expect(tie.gl).toBe(tie.register);
    expect(await myCardsBalance()).toBe("100.0000");

    // THE CLOSE CHECKLIST ENTRY (the W-197 template row): the plan seeds
    // SIXTEEN items with the G-78 review item FOURTEENTH — blocking,
    // REVIEW kind — and the verify act stamps the attestation evidence
    // (PHASE-066 W-293 — T-08, dated 2026-12-19: 14 → 15, the IAS 1
    // going-concern assessment item the new LAST review — THE CLOSE
    // INTEGRATION; this reader's copy extended in the SAME increment,
    // the W-197 mirror class).
    // [dated 2026-12-21 — PHASE-068 W-331: the W-324 T-06 close
    // integration landed the monthly-accrual auto-reversal REVIEW item —
    // the SIXTEENTH, the new LAST review (the master plan's §2.9 «what
    // released, what remains, what reverses tomorrow» — the
    // /api/v1/accounting/accruals/close-checklist section read feeds its
    // evidence; BR-119; the G-78 item stays FOURTEENTH) — 15 → 16; this
    // reader's copy lagged the 068 waves (the W-324 window's gates never
    // ran this spec), caught by the W-331 full sweep (e1-pos-retail),
    // fixed at the claim site with the dated note — the W-197/W-293
    // mirror class re-caught at the gates wave. Never a silent edit.]
    const plan = await withTenant(TENANT_S, () =>
      checklist.createChecklist(S_ACTOR, { periodId: marchPeriodId }),
    );
    expect(plan.items).toHaveLength(16);
    const g78Item = plan.items.find(
      (item) => item.title === "Gift card liability reconciled to outstanding card balances (G-78)",
    );
    expect(g78Item).toMatchObject({ itemKind: "REVIEW", isBlocking: true, status: "PENDING" });
    expect(g78Item!.position).toBe(14);
    const verified = await withTenant(TENANT_S, () =>
      checklist.verifyItem(S_ACTOR, {
        itemId: g78Item!.id,
        note: "pos.gift-card-liability run 2026-03: GL 100.0000 = Σ ACTIVE balances 100.0000 — the pos-gift-card-g78 tie PASS",
      }),
    );
    expect(verified.status).toBe("VERIFIED");
  });

  it("T17: THE REPORT REGISTER — pos.gift-card-liability through the FULL run service: the ACTIVE roll renders, the window flows tie to the source SQL, the G-78 tie PASSES as the block-on-fail assertion", async () => {
    const from = "2026-01-01";
    const to = "2026-12-31";
    const outcome = await withTenant(TENANT_S, () =>
      newRunService().run({
        reportKey: "pos.gift-card-liability",
        params: { dateFrom: from, dateTo: to, locale: "en" },
        ctx: fullContext(TENANT_S),
      }),
    );
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result!;

    // THE G-78 TIE (the contract's block-on-fail): the GL side vs the
    // register side — PASS on the honest corpus.
    const tie = result.assertions.find((row) => row.id === "pos-gift-card-g78");
    expect(tie).toBeDefined();
    expect(tie!.status).toBe("PASS");

    // The roll: the ACTIVE cards only — THIS suite's EXPIRED cards
    // (A, Z, C) never appear (they hold nothing outstanding); the
    // shared corpus's ACTIVE cards (if present) join the roll — the
    // assertions stay per-code, corpus-safe.
    const rowByCard = new Map(result.rows.map((row) => [String(row.values.code), row.values]));
    expect(rowByCard.has("GC-W197-A")).toBe(false);
    expect(rowByCard.has("GC-W197-C")).toBe(false);
    expect(rowByCard.has("GC-W197-Z")).toBe(false);
    expect(rowByCard.get("GC-W197-L")).toMatchObject({ balance: "40.0000" });
    expect(rowByCard.get("GC-W197-D")).toMatchObject({
      balance: "60.0000",
      initialAmount: "60.0000",
      loaded: "60.0000",
      redeemed: "0.0000",
      expired: "0.0000",
    });

    // The totals block: Σ the roll's balances ties to the live register
    // side EXACTLY (the source SQL — never a hard figure; the same
    // equation the checklist item attested) + the roll's own count.
    const outstandingTotal = result.totals.find((row) => row.id === "outstanding-balance");
    expect(outstandingTotal).toBeDefined();
    expect(outstandingTotal!.amount).toBe(await outstandingActive());
    const cardCount = result.totals.find((row) => row.id === "active-cards");
    expect(cardCount!.amount).toBe(String(result.rows.length));

    // The holder column renders the partner's name (the L card is the
    // walk-in honest dash; D names its holder).
    expect(rowByCard.get("GC-W197-D")!.holder).toBe("Gift Card Liability Customer");
  });
});
