import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../../audit/api/audit";
import * as posStore from "../../../pos/infrastructure/pos.store";
import {
  PosTerminalInactiveError,
  PosTerminalNotFoundError,
  PosTenderInvalidError,
  PosWalkInCustomerError,
} from "../../../pos/domain/pos-errors";
import * as store from "../../infrastructure/sales.store";
import { SalesInvoiceService } from "../invoices";
import { CreditNoteService } from "../credit-notes";
import { POLICY_ACTOR_ID } from "../invoices";

/**
 * POS sale service (PHASE-016 T5 — the pos channel lives INSIDE the sales
 * module per the phase plan): a POS sale IS a sales invoice — created and
 * posted through `SalesInvoiceService` (the ONLY writer of sales documents),
 * with channel='POS', kind=CASH, and the terminal's till + warehouse. The
 * posting path is the existing PHASE-012 chain: settlement journal (G-02
 * split by tenders: cash → till, card → CARD_RECEIVABLE) + COGS journal
 * (G-03 at issue cost, FEFO/serials through the movement core) in ONE
 * transaction (INV-013/018); the BR-005 autopost policy actor is recorded
 * distinctly from the cashier (`approved_by = policy:pos.cash_autopost`).
 *
 * Offline replays (the sync push path) reuse `submit` with the SAME client
 * id + OFF- receipt number: the store insert is idempotent on the client
 * id and the posting engine replays the original result (INV-013) — the
 * second dedupe layer beyond the per-command idempotencyKey (§11).
 */
@Injectable()
export class PosSaleService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // PHASE-061 (W-199 — the honest DI repair): the EXPLICIT @Inject on
    // every param (the esbuild/tsx plane never emits design:paramtypes —
    // bare trailing params resolved as silent undefined legs; the external
    // push + the whole counter surface ride this service through the DI
    // graph, the legs must be live; annotation-only, zero behavior change).
    @Inject(SalesInvoiceService) private readonly invoices: SalesInvoiceService,
    @Inject(CreditNoteService) private readonly creditNotes: CreditNoteService,
  ) {}

  /**
   * Submit a counter sale. Online path: the cashier's session posts
   * directly; offline path (from the sync push handler): the command
   * carries the client id + OFF- number and replays safely.
   *
   * PHASE-061 (W-196 — T-04): the tender vocabulary extends —
   * CASH|CARD + GIFT_CARD + LOYALTY (D-05's additive law, the THREE pin
   * sites together: here + the sales store's PosTender + the contracts'
   * posSaleCommandSchema). The GIFT_CARD leg redeems the card INSIDE the
   * sale's UoW (INV-044's floors); the LOYALTY leg redeems the points the
   * same way; and the checkout EARNS on every ACTIVE enrollment of the
   * customer (the W-194 letter: the earn rides the sale). The GL legs of
   * the gift-card/loyalty tenders ride the sale's OWN settlement journal
   * (the G-02 split) — the ledger rows post without standalone journals,
   * zero double-count by construction.
   */
  async submit(input: {
    terminalId: string;
    /** null = the walk-in cash customer (resolved/created per tenant). */
    customerId: string | null;
    lines: readonly PosSaleLine[];
    tenders: readonly {
      method: "CASH" | "CARD" | "GIFT_CARD" | "LOYALTY";
      amount: string;
      reference?: string | null;
      /** GIFT_CARD-only: the 0213 register's card id. */
      giftCardId?: string | null;
      /** LOYALTY-only: the 0212 account + the point count. */
      loyaltyAccountId?: string | null;
      points?: number | null;
    }[];
    orderType: "DINE_IN" | "TAKEAWAY" | "DELIVERY" | "COUNTER";
    checkId?: string | null;
    /** Offline provenance (sync path): the OFF- number + client UUIDv7. */
    offlineReceiptNo?: string | null;
    clientId?: string;
    invoiceDate?: string;
    actorId: string | null;
    /** PHASE-061 (W-196): the redemption policy — `false` (the ONLINE
     * floor: an over-spend refuses the whole sale typed) or `true` (the
     * OFFLINE floors: in-bounds posts atomically; an over-spend posts the
     * sale + AUTO-REVERSES the gift-card leg server-side — INV-044). */
    offlineRedemptionPolicy?: boolean;
    /** PHASE-061 (W-198 — T-06): the e-receipt checkout toggle (the
     * additive field, D-06 — NONE|EMAIL|WHATSAPP|BOTH; absent → the
     * tenant's pos.e_receipt_default settings row, the D-15 re-bind).
     * The dispatch rides the 041 channel ports INSIDE this sale's UoW,
     * best-effort by the disclosed law (the sale never dies on a
     * receipt). */
    eReceipt?: "NONE" | "EMAIL" | "WHATSAPP" | "BOTH" | null;
  }) {
    const terminal = await this.requireActiveTerminal(input.terminalId);

    // Tenders must cover the total exactly (change is computed client-side
    // and returned as part of the receipt; the ledger records tenders).
    // PHASE-061 (W-196): the extended legs carry their own shape floors —
    // a GIFT_CARD leg names its card; a LOYALTY leg names its account + a
    // positive whole-point count (the D-05 letter).
    if (input.tenders.length === 0) {
      throw new PosTenderInvalidError("at least one tender line is required");
    }
    let tenderTotal = 0;
    for (const tender of input.tenders) {
      if (!/^\d+(\.\d{1,4})?$/.test(tender.amount) || Number(tender.amount) <= 0) {
        throw new PosTenderInvalidError(`tender amount ${tender.amount} is not a positive money value`);
      }
      if (tender.method === "GIFT_CARD" && (tender.giftCardId === undefined || tender.giftCardId === null)) {
        throw new PosTenderInvalidError("a GIFT_CARD tender leg must name its giftCardId");
      }
      if (tender.method === "LOYALTY") {
        if (tender.loyaltyAccountId === undefined || tender.loyaltyAccountId === null) {
          throw new PosTenderInvalidError("a LOYALTY tender leg must name its loyaltyAccountId");
        }
        if (
          !Number.isInteger(tender.points) ||
          tender.points === undefined ||
          tender.points === null ||
          tender.points <= 0
        ) {
          throw new PosTenderInvalidError("a LOYALTY tender leg must carry a positive whole-point count");
        }
      }
      tenderTotal += Number(tender.amount);
    }

    // The customer: named or the tenant's walk-in cash customer.
    const customerId =
      input.customerId ?? (await this.walkInCustomerId(terminal.branchId, input.actorId));

    const invoiceDate = input.invoiceDate ?? new Date().toISOString().slice(0, 10);

    // BR-003 staleness gate on the POS path (PHASE-020 C-09b — the
    // approve()-side gate predates this; the POS autopost bypassed it, so
    // a tampered/stale offline price could post silently). Policy-gated
    // EXACTLY like approve(): when manual overrides are disallowed, every
    // line's price must match the deterministic resolution — drift is
    // PRICE_CHANGED, never a silent post. With overrides allowed (the
    // default), lane pricing stands (016 semantics unchanged).
    const overrideAllowed =
      (await store.readSetting<boolean>("sales.price_override_allowed")) ?? true;
    if (!overrideAllowed) {
      for (const line of input.lines) {
        const resolved = await (
          await import("../pricing")
        ).resolveSalesPrice({ customerId, itemId: line.itemId, qty: line.qty });
        if (resolved.source !== "MANUAL" && resolved.unitPrice !== line.unitPrice) {
          const { PriceChangedError } = await import("../../domain/sales-errors");
          throw new PriceChangedError({
            itemId: line.itemId,
            resolved: resolved.unitPrice,
            provided: line.unitPrice,
          });
        }
      }
    }

    const created = await this.invoices.create({
      branchId: terminal.branchId,
      customerId,
      salesRepId: null,
      kind: "CASH",
      invoiceDate,
      dueDate: invoiceDate,
      currencyCode: await this.tenantBaseCurrency(),
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: terminal.warehouseId,
      cashAccountId: terminal.cashAccountId,
      note: null,
      noteAr: null,
      actorId: input.actorId,
      lines: input.lines.map((line) => ({
        itemId: line.itemId,
        accountId: null,
        deliveryLineId: null,
        description: line.description ?? null,
        descriptionAr: line.descriptionAr ?? null,
        qty: line.qty,
        unitPrice: line.unitPrice,
        discountAmount: line.discountAmount ?? null,
        taxCodeId: line.taxCodeId ?? null,
        batchId: null,
        serialIds: line.serialIds ?? null,
        note: null,
      })),
      pos: {
        clientId: input.clientId,
        terminalId: terminal.id,
        orderType: input.orderType,
        tableId:
          input.checkId === undefined || input.checkId === null
            ? null
            : (await this.checkTable(input.checkId)) ?? null,
        offlineReceiptNo: input.offlineReceiptNo ?? null,
        tenders: input.tenders.map((tender) => ({
          method: tender.method,
          amount: tender.amount,
          reference: tender.reference ?? null,
        })),
      },
    });

    // BR-005: if the autopost policy was off, the counter flow still
    // posts in-transaction — approved_by carries the POLICY sentinel
    // (DOCUMENT_LIFECYCLE §2 rule 1; never an audit actor), posted_by +
    // the audit trail carry the cashier.
    let posted = created;
    let journalEntryId: string | null = created.postedJournalId;
    if (created.status !== "POSTED") {
      await store.updateSalesInvoiceStatus({
        id: created.id,
        status: "APPROVED",
        actorId: POLICY_ACTOR_ID,
      });
      const result = await this.invoices.post(created.id, input.actorId ?? POLICY_ACTOR_ID);
      posted = result.invoice;
      journalEntryId = result.journalEntryId;
    }

    void tenderTotal; // Authoritative tender/total equality lives in the
    // posting path's G-02 split (Decimal math; a mismatch refuses the post
    // and the whole UoW rolls back — zero ledger residue).

    // PHASE-061 (W-196 — T-04): THE CHECKOUT REDEMPTION HOOKS — all INSIDE
    // the sale's ambient UoW (a failure rolls the sale back with it; the
    // receipt and the registers can never diverge). The pos-channel
    // bridge constructs the pos engines inline (the shift-capture
    // precedent — sales never imports the pos module: pos → sales already
    // stands, the cycle stays banned).
    await this.runCheckoutHooks(posted.id, invoiceDate, customerId, input);

    // Table-service settlement: stamp the check PAID + free the table —
    // same transaction as the posting (the UoW is ambient; a failure here
    // rolls the sale back with it, so a paid table without a posted
    // invoice is impossible).
    if (input.checkId !== undefined && input.checkId !== null) {
      await this.settleCheck(input.checkId, posted.id);
    }

    // Shift capture feed (the PHASE-008 seam: "the POS feed lands
    // PHASE-016"): the open shift on the terminal's till accumulates the
    // CASH tender portion (card money never sits in the drawer — INV-019
    // alignment; the treasury service owns the write).
    {
      const treasuryStore = await import("../../../treasury/infrastructure/treasury.store");
      const openShift = await treasuryStore.findOpenShiftForAccount(terminal.cashAccountId);
      if (openShift !== undefined) {
        const tenders = (posted.tenders ?? []) as { method: string; amount: string }[];
        const cashPortion = tenders
          .filter((tender) => tender.method === "CASH")
          .reduce((sum, tender) => sum + Number(tender.amount), 0)
          .toFixed(4);
        if (cashPortion !== "0.0000") {
          const { ShiftService } = await import("../../../treasury/application/shift-service");
          const subledger =
            new (await import("../../../partners/application/subledger-service")).PartnerSubledgerService();
          const posting = new (await import("../../../accounting/application/posting-service")).PostingService(
            this.audit,
            subledger,
          );
          const shifts = new ShiftService(this.audit, posting);
          await shifts.capture({
            id: openShift.id,
            cashIn: cashPortion,
            cashOut: "0",
            actorId: input.actorId,
          });
        }
      }
    }

    await this.audit.record({
      action: "pos_sale.posted",
      entityType: "sales_invoice",
      entityId: posted.id,
      actorId: input.actorId ?? undefined,
      after: {
        invoiceNo: posted.invoiceNo,
        offlineReceiptNo: input.offlineReceiptNo ?? null,
        terminalId: terminal.id,
        orderType: input.orderType,
        tenders: input.tenders,
        totalGross: posted.totalGross,
        journalEntryId,
      },
    });
    return { invoice: posted, journalEntryId, terminal };
  }

  /**
   * The offline replay path (sync push handler → here): dedupe on the
   * (terminal, OFF- number) pair first — an ACCEPTED replay returns the
   * original result with zero additional ledger effects (INV-013 + the
   * §11 second dedupe layer).
   */
  async submitOffline(
    input: Parameters<PosSaleService["submit"]>[0] & {
      idempotencyKey: string;
      /** PHASE-061 (W-196): the offline floors — the over-spend
       * AUTO-REVERSES server-side (never a refusal: the receipt stands,
       * INV-044). */
      offlineRedemptionPolicy?: boolean;
    },
  ) {
    if (typeof input.offlineReceiptNo === "string" && input.offlineReceiptNo.length > 0) {
      const existing = await store.findPosInvoiceByOfflineNo(
        input.terminalId,
        input.offlineReceiptNo,
      );
      if (existing !== undefined) {
        return { invoice: existing, replay: true as const };
      }
    }
    const result = await this.submit({ ...input, offlineRedemptionPolicy: true });
    await this.audit.record({
      action: "pos_sale.synced",
      entityType: "sales_invoice",
      entityId: result.invoice.id,
      after: {
        offlineReceiptNo: input.offlineReceiptNo ?? null,
        invoiceNo: result.invoice.invoiceNo,
        idempotencyKey: input.idempotencyKey,
      },
    });
    return { invoice: result.invoice, replay: false as const };
  }

  /**
   * POS return: a credit note referencing the original invoice (BR-004 —
   * the reference is NEVER optional; `pos.return_requires_original_invoice`
   * is template policy enforced by shape: a POS return always carries it).
   * Stock re-enters at the ORIGINAL issue cost (W-3) through the existing
   * credit-note posting path.
   */
  async returnSale(input: {
    terminalId: string;
    invoiceId: string;
    lines: readonly {
      invoiceLineId: string;
      qty: string;
      reason?: string | null;
    }[];
    note?: string | null;
    actorId: string | null;
  }) {
    const terminal = await this.requireActiveTerminal(input.terminalId);
    const invoice = await store.findSalesInvoiceById(input.invoiceId);
    if (invoice === undefined) {
      throw new PosWalkInCustomerError(`invoice ${input.invoiceId} does not exist`);
    }
    const invoiceLines = await store.listSalesInvoiceLines(input.invoiceId);
    const note = await this.creditNotes.create({
      branchId: terminal.branchId,
      salesRepId: null,
      invoiceId: input.invoiceId,
      noteDate: new Date().toISOString().slice(0, 10),
      note: input.note ?? `POS return on terminal ${terminal.code}`,
      noteAr: null,
      actorId: input.actorId,
      lines: input.lines.map((line) => {
        const original = invoiceLines.find(
          (candidate: { id: string }) => candidate.id === line.invoiceLineId,
        );
        if (original === undefined) {
          throw new PosTenderInvalidError(`line ${line.invoiceLineId} is not on invoice ${input.invoiceId}`);
        }
        return {
          invoiceLineId: line.invoiceLineId,
          qty: line.qty,
          unitPrice: original.unitPrice,
          discountAmount: original.discountAmount,
          taxCodeId: original.taxCodeId,
          returnToStock: original.itemId !== null,
          batchId: original.batchId,
          serialIds: original.serialIds,
          description: original.description,
          descriptionAr: original.descriptionAr,
          note: line.reason ?? "POS return",
        };
      }),
    });
    await this.creditNotes.approve(note.id, POLICY_ACTOR_ID);
    const posted = await this.creditNotes.post(note.id, input.actorId);
    await this.audit.record({
      action: "credit_note.posted",
      entityType: "credit_note",
      entityId: note.id,
      actorId: input.actorId ?? undefined,
      after: {
        terminalId: terminal.id,
        invoiceId: input.invoiceId,
        noteNo: posted.noteNo ?? note.noteNo,
      },
    });
    return posted;
  }

  // -- helpers -----------------------------------------------------------------

  /**
   * PHASE-061 (W-196 — T-04): the checkout's gift-card + loyalty hooks —
   * THE EARN + the two redemption legs, all inside the sale's ambient UoW.
   * The pos engines construct inline (the shift-capture precedent):
   * sales never imports the pos module (pos → sales already stands — the
   * cycle stays banned); the bridge rides the modules' exported stores +
   * constructors, the delivered §21 seam's own shape.
   */
  private async runCheckoutHooks(
    invoiceId: string,
    invoiceDate: string,
    customerId: string,
    input: Parameters<PosSaleService["submit"]>[0],
  ): Promise<void> {
    const offline = input.offlineRedemptionPolicy === true;
    const {
      LoyaltyService,
    } = await import("../../../pos/application/loyalty-service");
    const { GiftCardService } = await import("../../../pos/application/gift-card-service");
    const loyaltyStore = await import("../../../pos/infrastructure/loyalty.store");
    const { InboxService } = await import("../../../notifications/application/inbox-service");
    const PartnerSubledgerService = (await import("../../../partners/application/subledger-service"))
      .PartnerSubledgerService;
    const PostingService = (await import("../../../accounting/application/posting-service"))
      .PostingService;
    const posting = new PostingService(this.audit, new PartnerSubledgerService());
    const loyalty = new LoyaltyService(this.audit, posting, new InboxService());
    const giftCards = new GiftCardService(this.audit, posting);

    // 1. THE GIFT_CARD legs — INV-044's own site: the online bound refuses
    //    the whole sale typed; the offline floors post + AUTO-REVERSE.
    let tenderIndex = -1;
    for (const tender of input.tenders) {
      tenderIndex += 1;
      if (tender.method !== "GIFT_CARD") continue;
      const outcome = await giftCards.redeemAtCheckout({
        cardId: tender.giftCardId!,
        amount: tender.amount,
        invoiceId,
        invoiceDate,
        partnerId: customerId,
        offline,
        actorId: input.actorId,
      });
      if (outcome.overspend !== null) {
        // The receipt's own evidence: the flipped-out leg.
        await store.stampPosTenderReversal({
          invoiceId,
          tenderIndex,
          reversedAmount: outcome.overspend.reversedAmount,
        });
      }
    }

    // 2. THE LOYALTY legs — the points redemption rides the same UoW; the
    //    GL release rides the sale's settlement journal (the G-02 split
    //    debits LOYALTY_POINTS_LIABILITY) — the ledgerRowOnly variant,
    //    zero double-count by construction.
    // PHASE-061 (W-204 — T-14, D-13): the OFFLINE over-redeem follows the
    //    gift-card class — the account NEVER goes negative: the bounded
    //    burn rides the sale, the companion journal (DR AR_CONTROL · CR
    //    LOYALTY_POINTS_LIABILITY) flips the GL excess back out, and the
    //    receipt's tender leg is stamped `reversed` — the same evidence
    //    the gift-card floor-3 stamps.
    let loyaltyTenderIndex = -1;
    for (const tender of input.tenders) {
      loyaltyTenderIndex += 1;
      if (tender.method !== "LOYALTY") continue;
      const outcome = await loyalty.redeemLedgerRowOnly({
        accountId: tender.loyaltyAccountId!,
        points: tender.points!,
        sourceId: invoiceId,
        saleDate: invoiceDate,
        actorId: input.actorId,
        amount: tender.amount,
        tenderIndex: loyaltyTenderIndex,
        offline,
      });
      if (outcome.overredeem !== null) {
        // The receipt's own evidence: the flipped-out leg.
        await store.stampPosTenderReversal({
          invoiceId,
          tenderIndex: loyaltyTenderIndex,
          reversedAmount: outcome.overredeem.reversedAmount,
        });
      }
    }

    // 3. THE EARN hook (the W-194 letter: the earn rides the sale) — every
    //    ACTIVE enrollment of the named customer on ACTIVE programs earns
    //    by its own rule (the per-program decomposition, the W-194 S1's
    //    own proven shape). The walk-in customer has no enrollments — the
    //    honest no-op, never a silent error. Each earn posts its OWN
    //    journal pair (the expense/liability shape is not a tender — the
    //    settlement journal never carries it).
    const enrollments = await loyaltyStore.listActiveEnrollmentsForPartner(customerId);
    for (const enrollment of enrollments) {
      const lineQtys = input.lines.map((line) => line.qty);
      const totalNet = await this.saleTotalNet(invoiceId);
      // allowZeroDerivation: a small sale earns NOTHING — the honest no-op,
      // never a refusal (the W-196 catch: the first run's 5.00 drain sale
      // refused at the engine's own 0-point floor — a counter sale must
      // never fail because the earn rule derives nothing).
      await loyalty.earnForSale({
        programId: enrollment.programId,
        partnerId: customerId,
        sourceType: "POS_SALE",
        sourceId: invoiceId,
        saleDate: invoiceDate,
        totalNet,
        lineQtys,
        actorId: input.actorId,
        allowZeroDerivation: true,
      });
    }

    // 4. THE E-RECEIPT HOOK (the W-198 letter — the checkout toggle's own
    //    writer): the dispatch rides the 041 channel ports inside this
    //    sale's UoW, POS_E_RECEIPT the source type, the invoice id the
    //    delivery evidence. BEST-EFFORT by the disclosed law: every
    //    failure inside the dispatch is caught + audited at the service's
    //    own boundary — the posted sale NEVER dies on a receipt (the
    //    deliberate degrade-the-feature-never-the-sale, D-06's letter).
    const { EReceiptService } = await import("../../../pos/application/e-receipt-service");
    const { OutboxService } = await import(
      "../../../communication/application/outbox/outbox-service"
    );
    const { ProviderConfigService } = await import(
      "../../../communication/application/provider-config.service"
    );
    const { TemplateService } = await import(
      "../../../communication/application/template-service"
    );
    const eReceipts = new EReceiptService(
      this.audit,
      new OutboxService(new ProviderConfigService(), new InboxService()),
      new TemplateService(),
    );
    await eReceipts.dispatchForSale({
      invoiceId,
      customerId,
      actorId: input.actorId,
      eReceipt: input.eReceipt ?? null,
    });
  }

  /** The posted invoice's total_net (the earn rule's qualifying amount —
   * the document's own number, never recomputed). */
  private async saleTotalNet(invoiceId: string): Promise<string> {
    const invoice = await store.findSalesInvoiceById(invoiceId);
    return invoice?.totalNet ?? "0";
  }

  private async requireActiveTerminal(terminalId: string) {
    const terminal = await posStore.findTerminalById(terminalId);
    if (terminal === undefined) throw new PosTerminalNotFoundError(terminalId);
    if (terminal.status !== "ACTIVE") throw new PosTerminalInactiveError(terminalId);
    return terminal;
  }

  /** The tenant's walk-in cash customer (created once, reused — no partner
   * spam per sale; code POS-WALKIN is reserved). */
  private async walkInCustomerId(branchId: string, actorId: string | null): Promise<string> {
    void branchId;
    const partnersStore = await import("../../../partners/infrastructure/partners.store");
    const existing = await partnersStore.findPartnerByCode("POS-WALKIN");
    if (existing !== undefined) {
      if (existing.kind !== "CUSTOMER" && existing.kind !== "BOTH") {
        throw new PosWalkInCustomerError(
          "partner code POS-WALKIN is reserved for the walk-in cash customer",
        );
      }
      return existing.id;
    }
    // Create through the partners store (the service's own insert path —
    // same validations apply at sale time via requireCustomer); the
    // walk-in is a singleton per tenant, code-reserved.
    const partner = await partnersStore.insertPartner({
      kind: "CUSTOMER",
      code: "POS-WALKIN",
      name: "Walk-in customer",
      nameAr: "عميل نقدي",
      taxNumber: null,
      creditLimit: null,
      creditTermsId: null,
      priceListId: null,
    });
    await this.audit.record({
      action: "partner.created",
      entityType: "partner",
      entityId: partner.id,
      actorId: actorId ?? undefined,
      after: { code: partner.code, name: partner.name, kind: "CUSTOMER", origin: "pos-walkin" },
    });
    return partner.id;
  }

  private async checkTable(checkId: string): Promise<string | null> {
    const check = await posStore.findCheckById(checkId);
    return check?.tableId ?? null;
  }

  private async settleCheck(checkId: string, invoiceId: string) {
    const check = await posStore.findCheckById(checkId);
    if (check === undefined || check.status !== "OPEN") return null;
    const settled = await posStore.closeCheck({ id: checkId, status: "PAID", invoiceId });
    if (check.tableId !== null) {
      await posStore.updateTableStatus({ id: check.tableId, status: "FREE" });
    }
    return settled;
  }

  private async tenantBaseCurrency(): Promise<string> {
    const { ownTenantBaseCurrency } = await import("../../../../infra/settings/setting-reader");
    return ownTenantBaseCurrency();
  }
}

export interface PosSaleLine {
  itemId: string;
  description?: string | null;
  descriptionAr?: string | null;
  qty: string;
  unitPrice: string;
  discountAmount?: string | null;
  taxCodeId?: string | null;
  batchId?: string | null;
  serialIds?: string[] | null;
}
