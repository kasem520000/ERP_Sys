import { Inject, Injectable } from "@nestjs/common";
import { Decimal, generateUuidV7 } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { InboxService } from "../../notifications/application/inbox-service";
// The DB clock (the derived-step law — the same helper the loyalty sweep
// reads; one module, one clock, never two).
import { databaseToday } from "../infrastructure/loyalty.store";
import * as store from "../infrastructure/gift-cards.store";

/**
 * THE GIFT-CARD EXPIRY SWEEP (PHASE-061 W-197 — T-05; the master plan's
 * W-197 row; CR-31; **G-78's own kind writer**): the pg-boss-driven
 * nightly job that ends the cards whose own expiry stamp has passed —
 *
 * - A LOADED card (balance > 0): the APPEND-ONLY EXPIRE ledger row
 *   (amount = the remaining balance, balance_after 0, source_type SWEEP,
 *   the batch stamp — the 0213 CHECK's own shape), the register flip
 *   ACTIVE → EXPIRED, the balance zeroed, and **THE BREAKAGE JOURNAL**
 *   (D-06's letter): DR GIFT_CARD_LIABILITY · CR GIFT_CARD_BREAKAGE at
 *   the card's remaining balance — the unredeemed liability leaves the
 *   books as the documented breakage income (the 0213 purpose pair's own
 *   second member, the slot the W-193 4910-collision re-bind reserved).
 * - A ZERO-BALANCE card: the register flip ALONE — no ledger row (the
 *   0213 amount > 0 floor), no journal (nothing left to release).
 *
 * **G-78, TIED BY CONSTRUCTION**: every ISSUE/TOP_UP credits the
 * liability at the loaded amount; every REDEEM debits it at the
 * redeemed amount (the sale's four-way settlement journal); every
 * over-spend REVERSAL re-credits the excess the card never held; every
 * EXPIRE debits it at the released balance — so the GIFT_CARD_LIABILITY
 * GL balance equals Σ the ACTIVE cards' outstanding balances EXACTLY at
 * every moment (the period-close read the golden suite pins, the close
 * checklist's own review item, and the pos.gift-card-liability report's
 * block-on-fail tie all read the SAME equation).
 *
 * THE CLOCK LAW (the owner's standing order, the 051 trade-sweep letter):
 * asOf defaults to the DATABASE'S OWN CURRENT_DATE (the loyalty store's
 * `databaseToday` — the same derived step; no Date.now()+delta anywhere
 * in the sweep's path); the spec drives the pure body with explicit
 * dates.
 *
 * NO ARMING, NO DOUBLE LAUNCH (the structural-idempotence law): the
 * workset reads ACTIVE cards only — a swept card is EXPIRED and never
 * re-enters the workset; the register flip IS the idempotence stamp (the
 * W-195 lot-walk's structural convergence, one register simpler). The
 * INV-044 row lock serializes a racing checkout redemption against the
 * sweep (the checkout that wins first spends; the sweep then releases
 * what truly remains — the sale never dies at expiry second, disclosed).
 *
 * THE NOTICE (the phase doc's "expiry sweeps with notice" — the loyalty
 * sweep's own letter): one deduped `crm` inbox row per swept card per
 * sweep date — the uq_notifications_dedupe structural convergence
 * (re-runs the same day never re-fire); the holder partner id rides the
 * body when the card names one (a walk-in card's holder is the counter —
 * the notification still informs the tenant owner).
 */
export interface GiftCardSweepOutcome {
  batchId: string;
  asOf: string;
  cardsExpired: number;
  loadedCardsExpired: number;
  breakageTotal: string;
}

@Injectable()
export class GiftCardExpirySweepService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // PHASE-061 (W-199 — the honest DI repair): the EXPLICIT @Inject (the
    // bare param was a HOLE in the dense dependency array — the AppModule
    // boot's hard failure self-caught at this wave).
    @Inject(PostingService) private readonly posting: PostingService,
    @Inject(InboxService) private readonly inbox: InboxService,
  ) {}

  /**
   * The per-tenant sweep body (assumes the ambient tenant UoW — the
   * pg-boss handler iterates ACTIVE tenants through `withTenant`, the
   * notes-calendar shape). THE SEAL: the batch's own audit row
   * (`pos.gift_card_expiry_swept`, or the noop heartbeat
   * `pos.gift_card_expiry_sweep_noop` when nothing expired) records the
   * asOf, the cards, and the breakage total — the batch id IS its
   * evidence register (stamps every EXPIRE row it posted).
   */
  async runSweep(options?: { asOf?: string }): Promise<GiftCardSweepOutcome> {
    const asOf = options?.asOf ?? (await databaseToday());
    const batchId = generateUuidV7();
    const currency = await ownTenantBaseCurrency();
    let cardsExpired = 0;
    let loadedCardsExpired = 0;
    let breakageTotal = new Decimal(0);

    for (const cardId of await store.listExpiringCardIds(asOf, 500)) {
      // THE INV-044 PRIMARY FLOOR, shared with the redeem path: the row
      // lock serializes a racing checkout redemption; the locked re-read
      // is the authoritative balance (the workset's row may be stale by
      // the time the lock grants).
      const card = await store.lockCard(cardId);
      if (card === undefined) continue; // cascaded mid-sweep — the honest skip
      if (card.status !== "ACTIVE") continue; // swept by a racing pass — converged
      const balance = new Decimal(card.balance);
      if (balance.comparedTo(0) > 0) {
        const amount = balance.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
        const ledger = await store.insertGiftCardLedgerRow({
          cardId: card.id,
          kind: "EXPIRE",
          amount,
          balanceAfter: "0.0000",
          sourceType: "SWEEP",
          sourceId: null,
          sweepBatchId: batchId,
          reversedTransactionId: null,
          reversalReason: null,
          note: `expiry sweep — the card's own expires_on ${card.expiresOn} passed at ${asOf}`,
          createdBy: null,
        });
        await store.updateCardBalance(card.id, "0.0000");
        await store.expireCard(card.id);

        // THE BREAKAGE JOURNAL (D-06): the unredeemed balance leaves the
        // liability and lands as the documented breakage income — the
        // G-78 tie's own expiry leg (INV-013 idempotent per ledger row).
        const spec: JournalSpec = {
          source: { docType: "gift_card", docId: ledger.id, operation: "expire" },
          entryDate: asOf,
          description: {
            en: `Gift card expiry — ${card.code} — ${amount} (breakage)`,
            ar: `انتهاء بطاقة هدايا — ${card.code} — ${amount} (إيراد غير مستبدل)`,
          },
          currency,
          lines: [
            {
              purpose: "GIFT_CARD_LIABILITY",
              direction: "DEBIT",
              amount,
              memo: {
                en: `Gift card liability release — ${card.code} expired`,
                ar: `تحرير التزامات بطاقات الهدايا — انتهاء ${card.code}`,
              },
            },
            {
              purpose: "GIFT_CARD_BREAKAGE",
              direction: "CREDIT",
              amount,
              memo: {
                en: `Gift card breakage income — ${card.code} (unredeemed balance)`,
                ar: `إيراد بطاقات هدايا غير مستبدلة — ${card.code}`,
              },
            },
          ],
        };
        await this.posting.post(spec, { postedBy: null });
        loadedCardsExpired += 1;
        breakageTotal = breakageTotal.plus(new Decimal(amount));

        // THE NOTICE (once per card per sweep date — re-runs converge).
        const recorded = await this.inbox.record({
          category: "crm",
          severity: "info",
          title: {
            ar: `انتهت بطاقة هدايا برصيد ${amount}`,
            en: `Gift card expired with ${amount} unredeemed`,
          },
          body: {
            ar: `مسح الانتهاء اليومي أنهى بطاقة الهدايا ${card.code} بتاريخ ${asOf} — الرصيد غير المستبدل ${amount} حُوّل إلى إيراد البطاقات غير المستبدلة.`,
            en: `The nightly expiry sweep ended gift card ${card.code} as of ${asOf} — the unredeemed balance ${amount} moved to breakage income.`,
          },
          actionUrl: card.partnerId === null ? undefined : `/partners/${card.partnerId}`,
          dedupeKey: `giftcard:expiry:${card.id}:${asOf}`,
        });
        void recorded; // the dedupe's { inserted: false } is convergence, not failure
      } else {
        // The zero-balance flip: the register act alone (the 0213 amount
        // floor refuses a 0-amount ledger row; nothing to release).
        await store.expireCard(card.id);
      }
      cardsExpired += 1;
    }

    // THE SEAL — the batch's own record (the noop heartbeat when the
    // night found nothing: the cron's own evidence it fired).
    const breakageText = breakageTotal.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
    await this.audit.record({
      action:
        cardsExpired > 0 ? "pos.gift_card_expiry_swept" : "pos.gift_card_expiry_sweep_noop",
      entityType: "gift_card_sweep",
      entityId: batchId,
      after: { asOf, cardsExpired, loadedCardsExpired, breakageTotal: breakageText },
    });
    return { batchId, asOf, cardsExpired, loadedCardsExpired, breakageTotal: breakageText };
  }
}
