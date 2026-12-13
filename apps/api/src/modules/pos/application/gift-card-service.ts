import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import * as store from "../infrastructure/gift-cards.store";
import type { GiftCardLedgerRow, GiftCardRow } from "../infrastructure/gift-cards.store";
import {
  GiftCardCodeExistsError,
  GiftCardInsufficientBalanceError,
  GiftCardInvalidError,
  GiftCardNotFoundError,
  GiftCardNotActiveError,
  GiftCardVoidFloorError,
} from "../domain/gift-card-errors";

/**
 * Gift-card service (PHASE-061 W-196 — T-04; migration 0213 — the master
 * plan's D-04/D-05 letters + **INV-044**): the card register's engine —
 * the issue/top-up acts with the deferred-revenue journals (D-05: DR the
 * tender cash/till · CR GIFT_CARD_LIABILITY — cash received, liability
 * booked), the VOID act (zero-balance only — the 0213 CHECK's own floor),
 * and THE CHECKOUT REDEMPTION — the only REDEEM writer (the 0213 shape
 * law: every REDEEM row carries source POS_SALE + the invoice id).
 *
 * **INV-044 — the balance can NEVER be negative, on three floors:**
 * (1) THE ONLINE BOUND: `redeemAtCheckout` locks the card FOR UPDATE
 * inside the sale's UoW and a tender beyond the remaining balance refuses
 * the WHOLE sale typed (the ROLLBACK BOUNDARY — zero ledger residue);
 * (2) THE OFFLINE IN-BOUNDS: the pushed offline sale's gift-card leg
 * validates under the same lock and posts atomically (the sale + the
 * ledger row + the settlement journal in ONE transaction);
 * (3) THE OFFLINE OVER-SPEND AUTO-REVERSAL: the sale posts (the receipt
 * stands — the customer left with goods), then the REVERSAL row + the
 * companion journal flip the gift-card leg's excess back OUT — the REDEEM
 * row burns only what the card truly held, the companion journal books
 * the over-spend as the tenant's honest receivable (DR AR_CONTROL · CR
 * GIFT_CARD_LIABILITY — the GL liability stays tied to the cards that
 * actually exist), the `POS_SALE_GIFT_OVERSPEND` audit event records the
 * loss, and the sale's tender jsonb leg is stamped `reversed: true` —
 * ALL inside the same UoW.
 *
 * The EXPIRE act + the breakage journal + G-78 land ATOMIC at W-197 (the
 * kind's writer + its journal together — the same-increment law,
 * disclosed).
 */
@Injectable()
export class GiftCardService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // PHASE-061 (W-199 — the honest DI repair): the EXPLICIT @Inject (the
    // bare trailing param resolved as a silent undefined under the
    // esbuild/tsx plane — the console's first HTTP call would have
    // crashed; the explicit-injection discipline restored).
    @Inject(PostingService) private readonly posting: PostingService,
  ) {}

  // -- the register -----------------------------------------------------------

  /** ISSUE: create + activate + the opening ledger row + the deferred-revenue
   * journal (DR the tender cash · CR GIFT_CARD_LIABILITY). */
  async issue(input: {
    code: string;
    name: string | null;
    nameAr: string | null;
    initialAmount: string;
    currencyCode: string;
    expiresOn: string | null;
    partnerId: string | null;
    cashAccountId: string;
    note: string | null;
    noteAr: string | null;
    actorId: string | null;
  }): Promise<{ card: GiftCardRow; ledger: GiftCardLedgerRow; journalEntryId: string }> {
    if (input.code.length < 1 || input.code.length > 60) {
      throw new GiftCardInvalidError("card code must be 1–60 characters");
    }
    if (new Decimal(input.initialAmount).comparedTo(0) <= 0) {
      throw new GiftCardInvalidError("initial amount must be > 0");
    }
    const existing = await store.findCardByCode(input.code);
    if (existing !== undefined) {
      throw new GiftCardCodeExistsError(input.code);
    }
    const currency = await ownTenantBaseCurrency();
    if (input.currencyCode !== currency) {
      throw new GiftCardInvalidError(
        `card currency ${input.currencyCode} must equal the tenant base ${currency} (the single-currency floor, disclosed)`,
      );
    }
    const card = await store.insertCard({
      code: input.code,
      name: input.name,
      nameAr: input.nameAr,
      initialAmount: new Decimal(input.initialAmount).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
      currencyCode: input.currencyCode,
      expiresOn: input.expiresOn,
      partnerId: input.partnerId,
      note: input.note,
      noteAr: input.noteAr,
      createdBy: input.actorId,
    });
    const ledger = await store.insertGiftCardLedgerRow({
      cardId: card.id,
      kind: "ISSUE",
      amount: card.initialAmount,
      balanceAfter: card.balance,
      sourceType: "ADMIN",
      sourceId: null,
      reversedTransactionId: null,
      reversalReason: null,
      sweepBatchId: null,
      note: null,
      createdBy: input.actorId,
    });

    // D-05's deferred-revenue shape: DR the tender cash/till · CR the
    // GIFT_CARD_LIABILITY (cash received, liability booked).
    const journalEntryId = await this.postCashReceipt({
      amount: card.initialAmount,
      cashAccountId: input.cashAccountId,
      cardCode: card.code,
      ledgerRowId: ledger.id,
      operation: "issue",
      entryDate: new Date().toISOString().slice(0, 10),
    });
    await this.audit.record({
      action: "pos.gift_card_issued",
      entityType: "gift_card",
      entityId: card.id,
      actorId: input.actorId ?? undefined,
      after: { code: card.code, initialAmount: card.initialAmount, expiresOn: card.expiresOn },
    });
    return { card, ledger, journalEntryId };
  }

  /** TOP_UP: the additive load + the ledger row + the same deferred-revenue
   * journal shape. */
  async topUp(input: {
    cardId: string;
    amount: string;
    cashAccountId: string;
    actorId: string | null;
  }): Promise<{ card: GiftCardRow; ledger: GiftCardLedgerRow; journalEntryId: string }> {
    if (new Decimal(input.amount).comparedTo(0) <= 0) {
      throw new GiftCardInvalidError("top-up amount must be > 0");
    }
    const card = await store.lockCard(input.cardId); // the additive lock (the concurrent top-up floor)
    if (card === undefined) throw new GiftCardNotFoundError(input.cardId);
    if (card.status !== "ACTIVE") throw new GiftCardNotActiveError(card.code, card.status);
    const amount = new Decimal(input.amount).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
    const balanceAfter = new Decimal(card.balance).plus(new Decimal(amount)).toFixed(4);
    await store.updateCardBalance(card.id, balanceAfter);
    const ledger = await store.insertGiftCardLedgerRow({
      cardId: card.id,
      kind: "TOP_UP",
      amount,
      balanceAfter,
      sourceType: "ADMIN",
      sourceId: null,
      reversedTransactionId: null,
      reversalReason: null,
      sweepBatchId: null,
      note: null,
      createdBy: input.actorId,
    });
    const journalEntryId = await this.postCashReceipt({
      amount,
      cashAccountId: input.cashAccountId,
      cardCode: card.code,
      ledgerRowId: ledger.id,
      operation: "top_up",
      entryDate: new Date().toISOString().slice(0, 10),
    });
    await this.audit.record({
      action: "pos.gift_card_topped_up",
      entityType: "gift_card",
      entityId: card.id,
      actorId: input.actorId ?? undefined,
      after: { code: card.code, amount, balanceAfter },
    });
    return { card: { ...card, balance: balanceAfter }, ledger, journalEntryId };
  }

  /** VOID: the register's own death act — zero-balance only (the 0213
   * CHECK's own floor; a loaded card is redeemed or stays a liability,
   * never silently destroyed). */
  async void(input: { cardId: string; actorId: string | null }): Promise<GiftCardRow> {
    const card = await store.lockCard(input.cardId);
    if (card === undefined) throw new GiftCardNotFoundError(input.cardId);
    if (card.status !== "ACTIVE") throw new GiftCardNotActiveError(card.code, card.status);
    if (new Decimal(card.balance).comparedTo(0) !== 0) {
      throw new GiftCardVoidFloorError(card.id, card.balance);
    }
    await store.voidCard(card.id);
    const ledger = await store.insertGiftCardLedgerRow({
      cardId: card.id,
      kind: "VOID",
      amount: new Decimal(card.initialAmount).comparedTo(0) > 0 ? card.initialAmount : "0.0000",
      balanceAfter: card.balance,
      sourceType: "ADMIN",
      sourceId: null,
      reversedTransactionId: null,
      reversalReason: null,
      sweepBatchId: null,
      note: "VOID — zero-balance register act (no journal: the liability was released at redemption)",
      createdBy: input.actorId,
    });
    void ledger;
    await this.audit.record({
      action: "pos.gift_card_voided",
      entityType: "gift_card",
      entityId: card.id,
      actorId: input.actorId ?? undefined,
      after: { code: card.code },
    });
    return { ...card, status: "VOID" };
  }

  async findCard(id: string): Promise<GiftCardRow> {
    const card = await store.findCardById(id);
    if (card === undefined) throw new GiftCardNotFoundError(id);
    return card;
  }

  async listCards(filter: { status?: "ACTIVE" | "EXPIRED" | "VOID"; limit: number }) {
    return store.listCards(filter);
  }

  async cardLedger(cardId: string, limit: number): Promise<GiftCardLedgerRow[]> {
    await this.findCard(cardId);
    return store.listCardLedger(cardId, limit);
  }

  // -- the checkout redemption (INV-044's own site) ---------------------------

  /**
   * THE CHECKOUT REDEMPTION — the ONLY REDEEM writer (the 0213 shape law).
   * Called INSIDE the sale's UoW by the pos-channel checkout:
   *
   * - `offline: false` (the ONLINE floor): a tender beyond the remaining
   *   balance refuses the whole sale typed — GiftCardInsufficientBalanceError
   *   rides the ROLLBACK BOUNDARY (zero ledger residue).
   * - `offline: true` (the offline floors): in-bounds posts atomically;
   *   over-spend posts the sale + the bounded REDEEM (what the card truly
   *   held) + the REVERSAL row + the companion journal (the excess flips
   *   back OUT — DR AR_CONTROL · CR GIFT_CARD_LIABILITY) + the audit
   *   event; the caller stamps the sale's tender leg `reversed: true`.
   */
  async redeemAtCheckout(input: {
    cardId: string;
    amount: string;
    invoiceId: string;
    invoiceDate: string;
    partnerId: string;
    offline: boolean;
    actorId: string | null;
  }): Promise<{
    ledger: GiftCardLedgerRow | null;
    overspend: { reversedAmount: string; reversalLedger: GiftCardLedgerRow } | null;
  }> {
    const amount = new Decimal(input.amount).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    if (amount.comparedTo(0) <= 0) {
      throw new GiftCardInvalidError("gift-card tender amount must be > 0");
    }
    // THE PRIMARY FLOOR: the row lock inside the sale's own UoW.
    const card = await store.lockCard(input.cardId);
    if (card === undefined) throw new GiftCardNotFoundError(input.cardId);
    if (card.status !== "ACTIVE") throw new GiftCardNotActiveError(card.code, card.status);
    const balance = new Decimal(card.balance);

    if (amount.greaterThan(balance)) {
      if (!input.offline) {
        // FLOOR 1 — the online bound: the typed refusal, the sale rolls back.
        throw new GiftCardInsufficientBalanceError(card.balance, amount.toFixed(4));
      }
      // FLOOR 3 — the offline over-spend AUTO-REVERSAL: the sale stands
      // (the caller already posted it); the card burns ONLY what it held —
      // a zero-balance card posts NO REDEEM row at all (the 0213 amount
      // floor refuses zero rows; the REVERSAL row alone is the evidence).
      const burn = balance.toFixed(4);
      const excess = amount.minus(balance).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
      const ledger =
        balance.comparedTo(0) > 0 ? await this.appendRedeem(card, burn, "0.0000", input) : null;
      const reversalLedger = await store.insertGiftCardLedgerRow({
        cardId: card.id,
        kind: "REVERSAL",
        amount: excess,
        balanceAfter: "0.0000",
        sourceType: "POS_SALE",
        sourceId: input.invoiceId,
        reversedTransactionId: ledger?.id ?? null,
        reversalReason: "POS_SALE_GIFT_OVERSPEND — the offline tender exceeded the card; the excess flips back out",
        sweepBatchId: null,
        note: null,
        createdBy: input.actorId,
      });
      // The companion journal: the excess leaves the liability (the GL
      // stays tied to the cards that exist) and lands on the partner as
      // the tenant's honest receivable.
      const currency = await ownTenantBaseCurrency();
      const companion: JournalSpec = {
        source: { docType: "gift_card", docId: reversalLedger.id, operation: "overspend_reversal" },
        entryDate: input.invoiceDate,
        description: {
          en: `POS gift-card over-spend reversal — ${card.code} — ${excess} (the tenant's receivable)`,
          ar: `عكس تجاوز بطاقة هدايا — ${card.code} — ${excess} (ذمّة المستأجر)`,
        },
        currency,
        lines: [
          {
            purpose: "AR_CONTROL",
            direction: "DEBIT",
            amount: excess,
            partnerId: input.partnerId,
            memo: {
              en: `POS gift-card over-spend — ${card.code} (doc ${input.invoiceId})`,
              ar: `تجاوز بطاقة هدايا نقاط البيع — ${card.code}`,
            },
          },
          {
            purpose: "GIFT_CARD_LIABILITY",
            direction: "CREDIT",
            amount: excess,
            memo: {
              en: `Gift-card leg reversal — ${card.code} — the excess the card never held`,
              ar: `عكس سطر بطاقة الهدايا — ${card.code} — الزيادة التي لم تغطها البطاقة`,
            },
          },
        ],
      };
      await this.posting.post(companion, { postedBy: input.actorId });
      await this.audit.record({
        action: "POS_SALE_GIFT_OVERSPEND",
        entityType: "gift_card",
        entityId: card.id,
        actorId: input.actorId ?? undefined,
        after: {
          code: card.code,
          invoiceId: input.invoiceId,
          tenderAmount: amount.toFixed(4),
          redeemed: burn,
          reversedAmount: excess,
          partnerId: input.partnerId,
        },
      });
      return { ledger, overspend: { reversedAmount: excess, reversalLedger } };
    }

    // FLOOR 2 (in-bounds, both paths): the bounded REDEEM.
    const balanceAfter = balance.minus(amount).toFixed(4);
    const ledger = await this.appendRedeem(card, amount.toFixed(4), balanceAfter, input);
    return { ledger, overspend: null };
  }

  private async appendRedeem(
    card: GiftCardRow,
    amount: string,
    balanceAfter: string,
    input: { invoiceId: string; actorId: string | null },
  ): Promise<GiftCardLedgerRow> {
    await store.updateCardBalance(card.id, balanceAfter);
    return store.insertGiftCardLedgerRow({
      cardId: card.id,
      kind: "REDEEM",
      amount,
      balanceAfter,
      sourceType: "POS_SALE",
      sourceId: input.invoiceId, // the 0213 shape law: every REDEEM names its sale
      reversedTransactionId: null,
      reversalReason: null,
      sweepBatchId: null,
      note: null,
      createdBy: input.actorId,
    });
  }

  /** The D-05 deferred-revenue journal (issue/top-up share the shape). */
  private async postCashReceipt(input: {
    amount: string;
    cashAccountId: string;
    cardCode: string;
    ledgerRowId: string;
    operation: string;
    entryDate: string;
  }): Promise<string> {
    const currency = await ownTenantBaseCurrency();
    const spec: JournalSpec = {
      source: { docType: "gift_card", docId: input.ledgerRowId, operation: input.operation },
      entryDate: input.entryDate,
      description: {
        en: `Gift card ${input.operation} — ${input.cardCode} — ${input.amount}`,
        ar: `بطاقة هدايا ${input.operation === "issue" ? "إصدار" : "شحن"} — ${input.cardCode} — ${input.amount}`,
      },
      currency,
      lines: [
        {
          accountId: input.cashAccountId,
          direction: "DEBIT",
          amount: input.amount,
          memo: {
            en: `Gift card ${input.operation} cash — ${input.cardCode}`,
            ar: `نقد بطاقة هدايا — ${input.cardCode}`,
          },
        },
        {
          purpose: "GIFT_CARD_LIABILITY",
          direction: "CREDIT",
          amount: input.amount,
          memo: {
            en: `Gift card liability — ${input.cardCode}`,
            ar: `التزامات بطاقات الهدايا — ${input.cardCode}`,
          },
        },
      ],
    };
    const result = await this.posting.post(spec, { postedBy: null });
    return result.journalEntryId;
  }
}
