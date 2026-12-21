import { Inject, Injectable } from "@nestjs/common";

import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { AuditService } from "../../audit/api/audit";
import * as treasuryStore from "../infrastructure/treasury.store";
import * as store from "../infrastructure/spend.store";
// PHASE-068 (W-331 — dated 2026-12-21, the DI-metadata environmental
// repair's follow-on): a VALUE import, not `import type` — the restored
// design:paramtypes needs the runtime class reference; a type-only import
// erases it and the metadata emits undefined (the boot crash the crm DB
// specs surfaced). ExpenseService is a treasury-module provider.
import { ExpenseService } from "./expense-service";
import {
  CorporateCardInputInvalidError,
  CorporateCardNotFoundError,
  CorporateCardStateError,
} from "../domain/treasury-errors";
import {
  moneyAdd,
  moneyCompare,
  moneyMultiply,
  requirePositiveAmount,
  resolveDocumentRate,
} from "./document-support";

/**
 * PHASE-053 (W-61 — T-11 + items 13–15, D-13): THE CORPORATE-CARDS SERVICE
 * — the register + the statement-line → expense-claim splitting + the
 * reconciliation surfaces:
 *
 * - THE REGISTER (L1-09): the MASKED number only (never a full PAN — the
 *   PCI floor, the shape typed before the 0140 CHECK), the holder (the
 *   employees registry), the issuer, the limit, the linked CARD-type cash
 *   account (the 0145 widening's own class — the account must be CARD
 *   type + the same currency; the statement import rides the
 *   bank_statements machinery on it); the ACTIVE → SUSPENDED/CANCELLED
 *   ladder (a non-ACTIVE card receives no statements and no splits).
 *
 * - THE SPLIT ACT (the statement-line → expense-claim splitting): the
 *   business/personal pair MUST sum to the line's own magnitude (the
 *   typed refusal otherwise — never a silent remainder); the business
 *   share becomes a REAL expense claim through the claims engine (the
 *   G-11 path, the VAT per the claim's own tax code); the personal share
 *   records on the split row (the holder's own outstanding — the
 *   collection surface is a declared future composition, honestly
 *   disclosed); ONE split per line (the partial unique's own floor).
 *
 * - THE CARD-CHARGE RECONCILIATION SURFACE (the spend side): every
 *   statement line with its split state + the created claim's status —
 *   the unsplit lines are the surface's own outstanding work list; the
 *   per-holder personal balance surfaces with it.
 *
 * - THE SETTLEMENT-STATEMENTS RECONCILIATION (T-09/T-10 extended from
 *   acquiring to the spend program): the CARD-tender allocments grouped
 *   by their gateway reference, matched against the statement lines
 *   carrying the same reference — the per-reference totals with the
 *   variance (never absorbed, always explainable — the BR-022 law's own
 *   class; the live gateway event ingestion stays 056's).
 *
 * - THE SPLIT-PAYMENT ALLOCMENTS (T-13): the tender allocations across
 *   paying documents — one allocment per (document, tender, account),
 *   the card/gateway reference the settlement statements reconcile by.
 *
 * Ledger-free by design (red line §6.3): the register GATES and RECORDS;
 * the claims engine posts.
 */
@Injectable()
export class CardsService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    private readonly expenses: ExpenseService,
  ) {}

  // -- the register (L1-09) ----------------------------------------------------

  async list(filter: { holderEmployeeId?: string; status?: string }) {
    return store.listCorporateCards(filter);
  }

  async get(id: string): Promise<store.CorporateCardRow> {
    const row = await store.findCorporateCardById(id);
    if (row === undefined) throw new CorporateCardNotFoundError(id);
    return row;
  }

  async register(
    actorId: string | null,
    input: {
      cardNoMasked: string;
      holderEmployeeId: string;
      issuerBank: string;
      limitAmount: string;
      currencyCode?: string;
      expiryMonth?: string | null;
      cashAccountId: string;
      note?: string | null;
    },
  ): Promise<store.CorporateCardRow> {
    // THE PCI FLOOR: the masked shape (3+ mask characters + the 4-digit
    // tail) typed BEFORE the 0140 CHECK.
    if (!/^[*Xx]{3,}[0-9]{4}$/.test(input.cardNoMasked)) {
      throw new CorporateCardInputInvalidError(
        `cardNoMasked must be the PCI floor's masked shape (3+ mask characters + the 4-digit tail): ${input.cardNoMasked}`,
      );
    }
    if (input.issuerBank.trim().length < 1 || input.issuerBank.length > 200) {
      throw new CorporateCardInputInvalidError("issuerBank is 1–200 characters");
    }
    const limitAmount = requirePositiveAmount(input.limitAmount, "card limit");
    if (input.expiryMonth !== undefined && input.expiryMonth !== null) {
      if (!/^2[0-9]{3}-(0[1-9]|1[0-2])$/.test(input.expiryMonth)) {
        throw new CorporateCardInputInvalidError(
          `expiryMonth must be YYYY-MM: ${input.expiryMonth}`,
        );
      }
    }
    const employee = await store.findEmployeeById(input.holderEmployeeId);
    if (employee === undefined) {
      throw new CorporateCardInputInvalidError(
        `employee ${input.holderEmployeeId} does not exist in this tenant`,
      );
    }
    // THE LINKED CARD-TYPE ACCOUNT (the 0145 widening's own class): CARD
    // type + the same currency — the statement import rides it.
    const account = await treasuryStore.findCashAccountById(input.cashAccountId);
    if (account === undefined) {
      throw new CorporateCardInputInvalidError(
        `cash account ${input.cashAccountId} does not exist in this tenant`,
      );
    }
    if (account.type !== "CARD") {
      throw new CorporateCardInputInvalidError(
        `the linked account ${account.name} is ${account.type} — the corporate card links a CARD-type account (the 0145 widening's own class)`,
      );
    }
    const currencyCode = input.currencyCode ?? account.currencyCode;
    if (account.currencyCode !== currencyCode) {
      throw new CorporateCardInputInvalidError(
        `the card's currency ${currencyCode} differs from the linked account's ${account.currencyCode}`,
      );
    }
    const created = await store.insertCorporateCard({
      cardNoMasked: input.cardNoMasked,
      holderEmployeeId: input.holderEmployeeId,
      issuerBank: input.issuerBank,
      limitAmount,
      currencyCode,
      expiryMonth: input.expiryMonth ?? null,
      cashAccountId: account.id,
      note: input.note ?? null,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "treasury.corporate_card_registered",
      entityType: "corporate_card",
      entityId: created.id,
      actorId: actorId ?? undefined,
      after: {
        cardNoMasked: created.cardNoMasked,
        holderEmployeeId: created.holderEmployeeId,
        limitAmount,
        currencyCode,
        cashAccountId: account.id,
      },
    });
    return created;
  }

  async suspend(actorId: string | null, id: string): Promise<store.CorporateCardRow> {
    const row = await this.get(id);
    if (row.status !== "ACTIVE") {
      throw new CorporateCardStateError({
        cardId: id,
        reason: `card ${row.cardNoMasked} is ${row.status} — only an ACTIVE card suspends`,
      });
    }
    const updated = await store.updateCorporateCardStatus({ id, status: "SUSPENDED", actorId });
    await this.audit.record({
      action: "treasury.corporate_card_suspended",
      entityType: "corporate_card",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: row.status },
      after: { status: "SUSPENDED" },
    });
    return updated!;
  }

  async cancel(actorId: string | null, id: string): Promise<store.CorporateCardRow> {
    const row = await this.get(id);
    if (row.status === "CANCELLED") {
      throw new CorporateCardStateError({
        cardId: id,
        reason: `card ${row.cardNoMasked} is already CANCELLED`,
      });
    }
    const updated = await store.updateCorporateCardStatus({ id, status: "CANCELLED", actorId });
    await this.audit.record({
      action: "treasury.corporate_card_cancelled",
      entityType: "corporate_card",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: row.status },
      after: { status: "CANCELLED" },
    });
    return updated!;
  }

  // -- the split act (the statement-line → expense-claim splitting) -------------

  async splitStatementLine(
    actorId: string | null,
    input: {
      lineId: string;
      businessAmount: string;
      personalAmount: string;
      categoryId: string;
      taxCodeId?: string | null;
      receiptFileId?: string | null;
      description?: string | null;
      descriptionAr?: string | null;
      note?: string | null;
    },
  ): Promise<{ split: store.CardChargeSplitRow; claimId: string }> {
    const line = await treasuryStore.findStatementLineById(input.lineId);
    if (line === undefined) {
      throw new CorporateCardInputInvalidError(
        `statement line ${input.lineId} does not exist in this tenant`,
      );
    }
    const statement = await treasuryStore.findStatementById(line.bankStatementId);
    if (statement === undefined) {
      throw new CorporateCardInputInvalidError(
        `statement ${line.bankStatementId} does not exist in this tenant`,
      );
    }
    // THE CARD OWNERSHIP: the line's statement must live on a card's
    // linked account — the owning card is the split's own record.
    const card = (await store.listCorporateCards({ status: "ACTIVE" })).find(
      (row) => row.cashAccountId === statement.cashAccountId,
    );
    if (card === undefined) {
      throw new CorporateCardStateError({
        cardId: "(line)",
        reason:
          `the line's statement lives on an account no ACTIVE corporate card links — ` +
          "the split requires the owning card",
      });
    }
    const existing = await store.findCardChargeSplitByLine(input.lineId);
    if (existing !== undefined) {
      throw new CorporateCardStateError({
        cardId: card.id,
        reason: `statement line ${input.lineId} is already split (one split per line — the partial unique's own floor)`,
      });
    }
    // THE PAIR LAW: business + personal = the line's own magnitude (the
    // line amount is negative for charges — the magnitudes compare on
    // the absolute value; the direction is the statement's own record).
    const lineMagnitude = line.amount.startsWith("-") ? line.amount.slice(1) : line.amount;
    const business = input.businessAmount;
    const personal = input.personalAmount;
    const pair = moneyAdd(business, personal);
    if (moneyCompare(pair, lineMagnitude) !== 0) {
      throw new CorporateCardInputInvalidError(
        `the business/personal pair ${pair} must equal the line's magnitude ${lineMagnitude} (never a silent remainder)`,
      );
    }
    // THE BUSINESS CLAIM (the claims engine's own G-11 path — the VAT per
    // the claim's tax code; the card account pays).
    const claim = await this.expenses.create({
      categoryId: input.categoryId,
      cashAccountId: statement.cashAccountId,
      payeeName: `Card ${card.cardNoMasked}`,
      currencyCode: card.currencyCode,
      amount: business,
      exchangeRate: null,
      taxCodeId: input.taxCodeId ?? null,
      receiptFileId: input.receiptFileId ?? null,
      valueDate: line.lineDate,
      description: input.description ?? `Card charge — ${line.description ?? card.cardNoMasked}`,
      descriptionAr: input.descriptionAr ?? null,
      actorId,
    });
    const split = await store.insertCardChargeSplit({
      statementLineId: input.lineId,
      cardId: card.id,
      businessAmount: business,
      personalAmount: personal,
      currencyCode: card.currencyCode,
      exchangeRate: "1",
      businessBaseAmount: business,
      personalBaseAmount: personal,
      expenseClaimId: claim.id,
      note: input.note ?? null,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "treasury.card_charge_split",
      entityType: "card_charge_split",
      entityId: split.id,
      actorId: actorId ?? undefined,
      after: {
        lineId: input.lineId,
        card: card.cardNoMasked,
        business,
        personal,
        claimId: claim.id,
      },
    });
    return { split, claimId: claim.id };
  }

  // -- the reconciliation surfaces ----------------------------------------------

  /** THE CARD-CHARGE RECONCILIATION (the spend side): every line with its
   * split state + the created claim's status + the per-account totals. */
  async cardReconciliation(cashAccountId: string) {
    const lines = await store.cardLinesReconciliation(cashAccountId);
    let businessTotal = "0.0000";
    let personalTotal = "0.0000";
    let unsplitTotal = "0.0000";
    let unsplitCount = 0;
    for (const line of lines) {
      if (line.splitBusiness === null) {
        const magnitude = line.amount.startsWith("-") ? line.amount.slice(1) : line.amount;
        unsplitTotal = moneyAdd(unsplitTotal, magnitude);
        unsplitCount += 1;
      } else {
        businessTotal = moneyAdd(businessTotal, line.splitBusiness);
        personalTotal = moneyAdd(personalTotal, line.splitPersonal!);
      }
    }
    return {
      cashAccountId,
      lines,
      totals: {
        lines: lines.length,
        businessTotal,
        personalTotal,
        unsplitCount,
        unsplitTotal,
      },
    };
  }

  /** THE SETTLEMENT-STATEMENTS RECONCILIATION (T-09/T-10 — the acquiring
   * side): the CARD-tender allocments by reference vs the statement lines. */
  async settlementMatches(cashAccountId: string) {
    return store.settlementReferenceMatches(cashAccountId);
  }

  // -- the split-payment allocments (T-13) ---------------------------------------

  async recordAllocment(
    actorId: string | null,
    input: {
      sourceType: string;
      sourceId: string;
      tender: string;
      cashAccountId: string;
      amount: string;
      currencyCode?: string;
      exchangeRate?: string | null;
      reference?: string | null;
      note?: string | null;
    },
  ): Promise<store.AllocmentRow> {
    if (!/^[a-z_]{2,40}$/.test(input.sourceType)) {
      throw new CorporateCardInputInvalidError(
        `sourceType must be snake_case [a-z_]{2,40}: ${input.sourceType}`,
      );
    }
    const amount = requirePositiveAmount(input.amount, "allocment amount");
    const account = await treasuryStore.findCashAccountById(input.cashAccountId);
    if (account === undefined) {
      throw new CorporateCardInputInvalidError(
        `cash account ${input.cashAccountId} does not exist in this tenant`,
      );
    }
    const currencyCode = input.currencyCode ?? account.currencyCode;
    if (account.currencyCode !== currencyCode) {
      throw new CorporateCardInputInvalidError(
        `the allocment's currency ${currencyCode} differs from the account's ${account.currencyCode}`,
      );
    }
    const rate =
      currencyCode === (await ownTenantBaseCurrency())
        ? "1"
        : await resolveDocumentRate({
            currencyCode,
            exchangeRate: input.exchangeRate ?? null,
          });
    if (
      input.reference !== undefined &&
      input.reference !== null &&
      !/^[A-Za-z0-9_.:/-]{1,120}$/.test(input.reference)
    ) {
      throw new CorporateCardInputInvalidError(
        `reference must match [A-Za-z0-9_.:/-]{1,120}: ${input.reference}`,
      );
    }
    const created = await store.insertAllocment({
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      tender: input.tender,
      cashAccountId: account.id,
      amount,
      currencyCode,
      exchangeRate: rate,
      baseAmount: moneyMultiply(amount, rate),
      reference: input.reference ?? null,
      note: input.note ?? null,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "treasury.split_allocment_recorded",
      entityType: "split_payment_allocment",
      entityId: created.id,
      actorId: actorId ?? undefined,
      after: {
        sourceType: created.sourceType,
        tender: created.tender,
        amount,
        currencyCode,
        reference: created.reference,
      },
    });
    return created;
  }

  async listAllocments(filter: { sourceType?: string; sourceId?: string }) {
    return store.listAllocments(filter);
  }

  async listAllocmentsByReference(filter: { tender?: string; reference?: string }) {
    return store.listAllocmentsByReference(filter);
  }
}
