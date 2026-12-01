import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import type { JournalSpec, JournalLineSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { PostingService } from "../../accounting/application/posting-service";
import { NumberingService } from "../../accounting/application/numbering-service";
import * as accountingStore from "../../accounting/infrastructure/accounting.store";
import * as store from "../infrastructure/treasury.store";
import {
  CashAccountCurrencyMismatchError,
  TransferClearingError,
  TreasuryDocumentStateError,
  TransferNotFoundError,
} from "../domain/treasury-errors";
import {
  TREASURY_NUMBER_FORMATS,
  baseCurrency,
  moneyCompare,
  moneyMultiply,
  moneySub,
  requireActiveAccountInCurrency,
  requirePositiveAmount,
  resolveDocumentRate,
} from "./document-support";
import { PettyCashGuard } from "./petty-cash-service";

/** THE IN-TRANSIT CLEARING PURPOSE (T-06 — the purpose-mapped CoA slot:
 * the tenant maps it via the existing accounting purposes surface; the
 * engine resolves it fail-closed — PURPOSE_NOT_MAPPED, the DR-016-02
 * precedent — never a fabricated clearing account). */
const IN_TRANSIT_CLEARING_PURPOSE = "IN_TRANSIT_CLEARING";

/**
 * Transfer service (PHASE-008 T7; G-12): account↔account transfers with
 * bank charges — DRAFT → POSTED (approval states available for BR-034
 * policies on doc_type 'cash_transfer'). Posting shape (§2.5):
 *
 *   DR CASH(dest) (A−F) · [DR BANK_CHARGES F] · CR CASH(src) A
 *
 * Two cash movements (OUT A from source, IN (A−F) to destination); INV-019
 * holds on both sides by construction (movement bases equal the lines').
 * The reimbursement cycle of a petty fund is a transfer INTO it (BR-020
 * balance cap enforced here).
 *
 * PHASE-053 (W-60 — T-06): THE IN-TRANSIT CLEARING MODE — the transfer's
 * two legs + the clearing leg through THIS machinery extended (the G-12
 * class, the in-transit account a purpose-mapped CoA slot):
 *
 *   DISPATCH (post with viaClearing): DR IN_TRANSIT_CLEARING (A) ·
 *     CR CASH(src) A — the money leaves the source into the clearing
 *     slot; the destination's receipt is PENDING (in transit). One cash
 *     movement (OUT A from source) — INV-019 holds (the movement equals
 *     the journal's source leg).
 *   SETTLEMENT (settleClearing): DR CASH(dest) (A−F) · [DR BANK_CHARGES
 *     F] · CR IN_TRANSIT_CLEARING A — the money arrives; the fee posts
 *     here (the charges land at arrival). One cash movement (IN (A−F) to
 *     destination) — the uq_cash_movements_source_side holds (a transfer
 *     posts EITHER direct OR clearing — the IN face lands exactly once).
 *   THE NETTING READ (clearingOutstanding): the open legs — the
 *     in-transit account's journal lines per transfer, Σ(DR − CR) > 0;
 *     the LEDGER is the truth, never a stored counter.
 */
@Injectable()
export class TransferService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    private readonly posting: PostingService,
    private readonly numbering: NumberingService,
    private readonly pettyCash: PettyCashGuard,
  ) {}

  async list(filter: { status?: string; fromDate?: string; toDate?: string; limit: number }) {
    return store.listTransfers(filter);
  }

  async find(id: string) {
    const transfer = await store.findTransferById(id);
    if (transfer === undefined) throw new TransferNotFoundError(id);
    return transfer;
  }

  async create(input: {
    fromAccountId: string;
    toAccountId: string;
    currencyCode: string;
    amount: string;
    feeAmount: string;
    exchangeRate: string | null;
    valueDate: string;
    reference: string | null;
    description: string | null;
    descriptionAr: string | null;
    actorId: string | null;
    overridePettyLimit?: boolean;
  }) {
    const amount = requirePositiveAmount(input.amount, "transfer amount");
    const fee = input.feeAmount === "" || input.feeAmount === null ? "0.0000" : input.feeAmount;
    if (moneyCompare(fee, "0.0000") < 0) {
      throw new TreasuryDocumentStateError("fee cannot be negative");
    }
    if (moneyCompare(fee, amount) >= 0) {
      throw new TreasuryDocumentStateError("fee must be smaller than the transferred amount");
    }
    const from = requireActiveAccountInCurrency(
      await store.findCashAccountById(input.fromAccountId),
      input.currencyCode,
    );
    const to = requireActiveAccountInCurrency(
      await store.findCashAccountById(input.toAccountId),
      input.currencyCode,
    );
    if (from.currencyCode !== to.currencyCode) {
      throw new CashAccountCurrencyMismatchError({
        accountCurrency: from.currencyCode,
        documentCurrency: to.currencyCode,
      });
    }
    // BR-020: a transfer INTO a petty fund is a reimbursement — balance cap.
    await this.pettyCash.assertBalanceCap({
      account: to,
      inflowAmount: moneySub(amount, fee),
      override: input.overridePettyLimit === true,
      actorId: input.actorId,
    });
    void (await resolveDocumentRate({
      currencyCode: input.currencyCode,
      exchangeRate: input.exchangeRate,
    }));
    const { overridePettyLimit: _override, ...rest } = input;
    void _override;
    const created = await store.insertTransfer({ ...rest, amount, feeAmount: fee, createdBy: input.actorId });
    await this.audit.record({
      action: "treasury.cash_transfer_created",
      entityType: "cash_transfer",
      entityId: created.id,
      actorId: input.actorId ?? undefined,
      after: { amount, fee, from: from.name, to: to.name, valueDate: input.valueDate },
    });
    return created;
  }

  async submit(id: string, actorId: string | null) {
    const transfer = await this.find(id);
    if (transfer.status !== "DRAFT") {
      throw new TreasuryDocumentStateError(`transfer ${id} is ${transfer.status} — only DRAFT transfers can submit`);
    }
    await store.updateTransferStatus({ id, status: "PENDING_APPROVAL", actorId });
    return this.find(id);
  }

  async approve(id: string, actorId: string | null) {
    const transfer = await this.find(id);
    if (transfer.status !== "PENDING_APPROVAL") {
      throw new TreasuryDocumentStateError(
        `transfer ${id} is ${transfer.status} — only PENDING_APPROVAL transfers can be approved`,
      );
    }
    await store.updateTransferStatus({ id, status: "APPROVED", actorId });
    await this.audit.record({
      action: "treasury.cash_transfer_approved",
      entityType: "cash_transfer",
      entityId: id,
      actorId: actorId ?? undefined,
    });
    return this.find(id);
  }

  async post(id: string, actorId: string | null, options?: { viaClearing?: boolean }) {
    const transfer = await this.find(id);
    if (transfer.status !== "DRAFT" && transfer.status !== "APPROVED") {
      throw new TreasuryDocumentStateError(
        `transfer ${id} is ${transfer.status} — only DRAFT (no policy) or APPROVED transfers can post`,
      );
    }
    const policy = await accountingStore.findActivePolicy("cash_transfer", transfer.valueDate);
    if (policy !== undefined && policy.policy.mode === "single-approver" && transfer.status === "DRAFT") {
      throw new TreasuryDocumentStateError(
        `transfer ${id} requires approval first (active policy since ${policy.appliesFrom})`,
      );
    }
    const from = requireActiveAccountInCurrency(
      await store.findCashAccountById(transfer.fromAccountId),
      transfer.currencyCode,
    );
    const to = requireActiveAccountInCurrency(
      await store.findCashAccountById(transfer.toAccountId),
      transfer.currencyCode,
    );
    const r1 = await resolveDocumentRate({
      currencyCode: transfer.currencyCode,
      exchangeRate: transfer.exchangeRate,
    });
    const received = moneySub(transfer.amount, transfer.feeAmount);
    const base = await baseCurrency();

    // PHASE-053 (W-60 — T-06): THE DISPATCH LEG (the clearing mode) —
    // the money leaves the source into the in-transit slot; the
    // destination's receipt is PENDING (the settle leg completes it).
    if (options?.viaClearing === true) {
      const lines: JournalLineSpec[] = [
        {
          purpose: IN_TRANSIT_CLEARING_PURPOSE,
          direction: "DEBIT",
          amount: transfer.amount,
          memo: {
            en: `Transfer ${from.name} → ${to.name} in transit`,
            ar: `تحويل ${from.name} ← ${to.name} في الطريق`,
          },
        },
        {
          accountId: from.accountId,
          direction: "CREDIT",
          amount: transfer.amount,
          memo: { en: `Transfer out to ${to.name}`, ar: `تحويل صادر إلى ${to.name}` },
        },
      ];
      const spec: JournalSpec = {
        source: { docType: "cash_transfer", docId: transfer.id, operation: "post" },
        entryDate: transfer.valueDate,
        description: {
          en: transfer.description ?? `Cash transfer (in transit) ${from.name} → ${to.name}`,
          ar: transfer.descriptionAr ?? `تحويل نقدي (في الطريق) ${from.name} ← ${to.name}`,
        },
        currency: transfer.currencyCode,
        exchangeRate: transfer.currencyCode === base ? undefined : r1,
        lines,
      };
      const dispatched = await this.posting.post(spec, { postedBy: actorId });
      if (dispatched.idempotentReplay) {
        const current = await store.findTransferById(transfer.id);
        return {
          transferNo: current?.transferNo ?? "",
          journalEntryId: dispatched.journalEntryId,
          idempotentReplay: true,
          viaClearing: true,
        };
      }
      const acquired = await this.numbering.reserve({
        docType: TREASURY_NUMBER_FORMATS.cash_transfer.docType,
        branchId: null,
        periodKey: transfer.valueDate.slice(0, 4),
        format: TREASURY_NUMBER_FORMATS.cash_transfer.format,
        prefix: TREASURY_NUMBER_FORMATS.cash_transfer.prefix,
        year: transfer.valueDate.slice(0, 4),
      });
      // THE OUT LEG (INV-019: the movement equals the journal's source
      // leg; the destination's IN face lands AT THE SETTLEMENT).
      await store.insertCashMovement({
        cashAccountId: from.id,
        direction: "OUT",
        amount: transfer.amount,
        currencyCode: transfer.currencyCode,
        exchangeRate: r1,
        baseAmount: moneyMultiply(transfer.amount, r1),
        sourceType: "cash_transfer",
        sourceId: transfer.id,
        valueDate: transfer.valueDate,
        memo: `transfer to ${to.name} (in transit)`,
      });
      await store.updateTransferStatus({
        id: transfer.id,
        status: "POSTED",
        transferNo: acquired.number,
        postedJournalId: dispatched.journalEntryId,
        actorId,
      });
      await this.audit.record({
        action: "treasury.cash_transfer_posted_in_transit",
        entityType: "cash_transfer",
        entityId: transfer.id,
        actorId: actorId ?? undefined,
        after: {
          transferNo: acquired.number,
          journalEntryId: dispatched.journalEntryId,
          amount: transfer.amount,
          from: from.id,
          to: to.id,
          clearing: "DISPATCHED",
        },
      });
      return {
        transferNo: acquired.number,
        journalEntryId: dispatched.journalEntryId,
        idempotentReplay: false,
        viaClearing: true,
      };
    }

    const lines: JournalLineSpec[] = [
      {
        accountId: to.accountId,
        direction: "DEBIT",
        amount: received,
        memo: { en: `Transfer in from ${from.name}`, ar: `تحويل وارد من ${from.name}` },
      },
    ];
    if (moneyCompare(transfer.feeAmount, "0.0000") !== 0) {
      lines.push({
        purpose: "BANK_CHARGES",
        direction: "DEBIT",
        amount: transfer.feeAmount,
        memo: { en: "Bank charges on transfer", ar: "مصاريف بنكية على التحويل" },
      });
    }
    lines.push({
      accountId: from.accountId,
      direction: "CREDIT",
      amount: transfer.amount,
      memo: { en: `Transfer out to ${to.name}`, ar: `تحويل صادر إلى ${to.name}` },
    });

    const spec: JournalSpec = {
      source: { docType: "cash_transfer", docId: transfer.id, operation: "post" },
      entryDate: transfer.valueDate,
      description: {
        en: transfer.description ?? `Cash transfer ${from.name} → ${to.name}`,
        ar: transfer.descriptionAr ?? `تحويل نقدي ${from.name} ← ${to.name}`,
      },
      currency: transfer.currencyCode,
      exchangeRate: transfer.currencyCode === base ? undefined : r1,
      lines,
    };

    const result = await this.posting.post(spec, { postedBy: actorId });
    if (result.idempotentReplay) {
      const current = await store.findTransferById(transfer.id);
      return {
        transferNo: current?.transferNo ?? "",
        journalEntryId: result.journalEntryId,
        idempotentReplay: true,
      };
    }

    const acquired = await this.numbering.reserve({
      docType: TREASURY_NUMBER_FORMATS.cash_transfer.docType,
      branchId: null,
      periodKey: transfer.valueDate.slice(0, 4),
      format: TREASURY_NUMBER_FORMATS.cash_transfer.format,
      prefix: TREASURY_NUMBER_FORMATS.cash_transfer.prefix,
      year: transfer.valueDate.slice(0, 4),
    });

    // Two movements (INV-019 both sides; bases equal the journal lines').
    await store.insertCashMovement({
      cashAccountId: from.id,
      direction: "OUT",
      amount: transfer.amount,
      currencyCode: transfer.currencyCode,
      exchangeRate: r1,
      baseAmount: moneyMultiply(transfer.amount, r1),
      sourceType: "cash_transfer",
      sourceId: transfer.id,
      valueDate: transfer.valueDate,
      memo: `transfer to ${to.name}`,
    });
    await store.insertCashMovement({
      cashAccountId: to.id,
      direction: "IN",
      amount: received,
      currencyCode: transfer.currencyCode,
      exchangeRate: r1,
      baseAmount: moneyMultiply(received, r1),
      sourceType: "cash_transfer",
      sourceId: transfer.id,
      valueDate: transfer.valueDate,
      memo: `transfer from ${from.name}`,
    });

    await store.updateTransferStatus({
      id: transfer.id,
      status: "POSTED",
      transferNo: acquired.number,
      postedJournalId: result.journalEntryId,
      actorId,
    });
    await this.audit.record({
      action: "treasury.cash_transfer_posted",
      entityType: "cash_transfer",
      entityId: transfer.id,
      actorId: actorId ?? undefined,
      after: {
        transferNo: acquired.number,
        journalEntryId: result.journalEntryId,
        amount: transfer.amount,
        fee: transfer.feeAmount,
        from: from.id,
        to: to.id,
      },
    });
    return { transferNo: acquired.number, journalEntryId: result.journalEntryId, idempotentReplay: false };
  }

  async cancel(input: { id: string; reason: string; actorId: string | null }) {
    const transfer = await this.find(input.id);
    if (transfer.status === "POSTED") {
      throw new TreasuryDocumentStateError("posted transfers are immutable (INV-014: reversal-only)");
    }
    await store.cancelTransfer({ id: input.id, actorId: input.actorId, reason: input.reason });
    await this.audit.record({
      action: "treasury.cash_transfer_cancelled",
      entityType: "cash_transfer",
      entityId: input.id,
      actorId: input.actorId ?? undefined,
      before: { status: transfer.status },
      after: { status: "CANCELLED", reason: input.reason },
    });
    return this.find(input.id);
  }

  /** Reimbursement cycle (§2.4): a transfer into the petty fund, capped. */
  async reimburse(input: {
    fromAccountId: string;
    pettyAccountId: string;
    amount: string;
    valueDate: string;
    actorId: string | null;
    overridePettyLimit?: boolean;
  }) {
    return this.create({
      fromAccountId: input.fromAccountId,
      toAccountId: input.pettyAccountId,
      currencyCode: (await store.findCashAccountById(input.pettyAccountId))!.currencyCode,
      amount: input.amount,
      feeAmount: "0.0000",
      exchangeRate: null,
      valueDate: input.valueDate,
      reference: "petty-cash reimbursement",
      description: "Petty cash reimbursement",
      descriptionAr: "تغذية الصندوق النقدي الصغير",
      actorId: input.actorId,
      overridePettyLimit: input.overridePettyLimit,
    });
  }

  // -- PHASE-053 (W-60 — T-06): the in-transit clearing legs -------------------

  /** THE NETTING READ: the open clearing legs (the in-transit purpose's
   * own account unresolved → an EMPTY list, honest — nothing ever
   * dispatched through the clearing; the purpose-mapped CoA slot law). */
  async clearingOutstanding() {
    const inTransit = await accountingStore.findActivePurpose(IN_TRANSIT_CLEARING_PURPOSE);
    if (inTransit === undefined) {
      return [] as store.ClearingOutstandingRow[];
    }
    return store.listClearingOutstanding(inTransit.accountId);
  }

  /** THE SETTLEMENT LEG (T-06): the money arrives — the destination's
   * receipt + the in-transit slot's clearing CR + the fee at arrival.
   * The transfer must be POSTED with an OPEN clearing leg (the ledger's
   * own outstanding probe); POSTED stays the document's own state (the
   * settlement's journal id rides the audit plane — the idempotence is
   * the posting source's own uq). */
  async settleClearing(input: {
    id: string;
    settleDate: string;
    actorId: string | null;
  }) {
    const transfer = await this.find(input.id);
    if (transfer.status !== "POSTED") {
      throw new TransferClearingError({
        transferId: transfer.id,
        reason: `transfer ${transfer.transferNo} is ${transfer.status} — only a POSTED transfer settles its clearing leg`,
      });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.settleDate)) {
      throw new TransferClearingError({
        transferId: transfer.id,
        reason: `settleDate must be an ISO date: ${input.settleDate}`,
      });
    }
    const inTransit = await accountingStore.findActivePurpose(IN_TRANSIT_CLEARING_PURPOSE);
    if (inTransit === undefined) {
      throw new TransferClearingError({
        transferId: transfer.id,
        reason: `the ${IN_TRANSIT_CLEARING_PURPOSE} purpose is unmapped — the clearing leg's CoA slot must be mapped first (fail-closed)`,
      });
    }
    const outstanding = await store.transferClearingOutstanding(transfer.id, inTransit.accountId);
    if (moneyCompare(outstanding, "0.0000") <= 0) {
      throw new TransferClearingError({
        transferId: transfer.id,
        reason: `transfer ${transfer.transferNo} has no open clearing leg (outstanding ${outstanding}) — the dispatch leg never landed or it is already settled`,
      });
    }
    const from = requireActiveAccountInCurrency(
      await store.findCashAccountById(transfer.fromAccountId),
      transfer.currencyCode,
    );
    const to = requireActiveAccountInCurrency(
      await store.findCashAccountById(transfer.toAccountId),
      transfer.currencyCode,
    );
    const r1 = await resolveDocumentRate({
      currencyCode: transfer.currencyCode,
      exchangeRate: transfer.exchangeRate,
    });
    const received = moneySub(transfer.amount, transfer.feeAmount);
    const base = await baseCurrency();

    const lines: JournalLineSpec[] = [
      {
        accountId: to.accountId,
        direction: "DEBIT",
        amount: received,
        memo: { en: `Transfer in from ${from.name} (settled)`, ar: `تحويل وارد من ${from.name} (مُسوّى)` },
      },
    ];
    if (moneyCompare(transfer.feeAmount, "0.0000") !== 0) {
      lines.push({
        purpose: "BANK_CHARGES",
        direction: "DEBIT",
        amount: transfer.feeAmount,
        memo: { en: "Bank charges on transfer", ar: "مصاريف بنكية على التحويل" },
      });
    }
    lines.push({
      purpose: IN_TRANSIT_CLEARING_PURPOSE,
      direction: "CREDIT",
      amount: transfer.amount,
      memo: {
        en: `Transfer ${from.name} → ${to.name} settled`,
        ar: `تحويل ${from.name} ← ${to.name} مُسوّى`,
      },
    });

    const spec: JournalSpec = {
      source: { docType: "cash_transfer", docId: transfer.id, operation: "clearing_settle" },
      entryDate: input.settleDate,
      description: {
        en: transfer.description ?? `Cash transfer settled ${from.name} → ${to.name}`,
        ar: transfer.descriptionAr ?? `تسوية تحويل نقدي ${from.name} ← ${to.name}`,
      },
      currency: transfer.currencyCode,
      exchangeRate: transfer.currencyCode === base ? undefined : r1,
      lines,
    };
    const settled = await this.posting.post(spec, { postedBy: input.actorId });
    if (settled.idempotentReplay) {
      return {
        transferNo: transfer.transferNo ?? "",
        journalEntryId: settled.journalEntryId,
        idempotentReplay: true,
      };
    }
    // THE IN LEG (the destination's own receipt — the uq holds: a
    // clearing transfer wrote NO IN movement at its dispatch).
    await store.insertCashMovement({
      cashAccountId: to.id,
      direction: "IN",
      amount: received,
      currencyCode: transfer.currencyCode,
      exchangeRate: r1,
      baseAmount: moneyMultiply(received, r1),
      sourceType: "cash_transfer",
      sourceId: transfer.id,
      valueDate: input.settleDate,
      memo: `transfer from ${from.name} (settled)`,
    });
    await this.audit.record({
      action: "treasury.cash_transfer_clearing_settled",
      entityType: "cash_transfer",
      entityId: transfer.id,
      actorId: input.actorId ?? undefined,
      after: {
        transferNo: transfer.transferNo,
        journalEntryId: settled.journalEntryId,
        settleDate: input.settleDate,
        received,
        settledBase: moneyMultiply(received, r1),
      },
    });
    return {
      transferNo: transfer.transferNo ?? "",
      journalEntryId: settled.journalEntryId,
      idempotentReplay: false,
    };
  }
}
