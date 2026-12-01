import { Inject, Injectable } from "@nestjs/common";

import { generateUuidV7 } from "@erp/domain-core";

import { ownTenantBaseCurrency, readEffectiveSetting } from "../../../infra/settings/setting-reader";
import { AuditService } from "../../audit/api/audit";
import type { JournalSpec, JournalLineSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { PostingService } from "../../accounting/application/posting-service";
import * as treasuryStore from "../infrastructure/treasury.store";
import * as spendStore from "../infrastructure/spend.store";
import * as custody from "../infrastructure/custody.store";
import {
  CustodyAccountUnmappedError,
  CustodyInputInvalidError,
  CustodyNotFoundError,
  CustodyStateError,
  TreasuryDocumentStateError,
} from "../domain/treasury-errors";
import {
  moneyAdd,
  moneyCompare,
  moneyMultiply,
  moneySub,
  requireActiveAccount,
  requirePositiveAmount,
  resolveDocumentRate,
} from "./document-support";

/**
 * PHASE-053 (W-61 — T-11, D-13): THE EMPLOYEE CUSTODY SERVICE — the
 * custody/advance documents issued from treasury, settled against the
 * expense documents (the 038 supplier-advance pattern applied to
 * employees):
 *
 * - THE ISSUE (the G-33 disbursement shape): DR the tenant-mapped
 *   employee-custody control account
 *   (`treasury.employee_custody_control_account` — fail-closed when
 *   unmapped, never a fabricated account) · CR CASH, with the treasury
 *   money movement through the REAL store API (source_type
 *   'custody_document' — the 0145 widening's own member) + the official
 *   CUS-{YYYY}-{SEQ:6} number.
 *
 * - THE TRAVEL ADVANCE CLASS (D-13): a TRAVEL_ADVANCE custody document
 *   issues ONLY against an APPROVED travel request of the SAME employee
 *   that carries NO advance yet (the one-advance-per-request gate) —
 *   the link lands on the request's own advance_custody_id.
 *
 * - THE APPLICATION (the 038 application leg, adapted to the frozen
 *   claims engine): the claims engine's G-11 posts DR EXPENSE · CR CASH
 *   (the frozen 0012 shape), so the application nets the control with
 *   the cash side washing — DR CASH (the claim's own account) · CR the
 *   control + the matching IN movement: the net over the claim + the
 *   application is DR EXPENSE · CR the control, the 038 pattern's own
 *   net. Same-currency only (the cross-currency application is a
 *   declared future composition — the typed refusal, never a fabricated
 *   conversion).
 *
 * - THE REFUND (the variance's return leg): the employee returns the
 *   unspent part — DR CASH · CR the control + the IN movement; the
 *   custody settles in full.
 *
 * - THE CEILING LAW (the 0137 floor): the settled magnitude never
 *   exceeds the issued magnitude — partial settlement grows it up to
 *   the ceiling; a SETTLED document is settled IN FULL.
 *
 * - THE CANCEL (INV-014): only an OPEN custody with ZERO settlements
 *   cancels, through the posting engine's reversal machinery — the
 *   mirrored journal + the IN movement land with the act.
 *
 * Ledger-free by design (red line §6.3): the register GATES and
 * RECORDS; every journal rides the ONE posting engine + the
 * cash_movements path — no new posting path, no parallel ledger.
 */
@Injectable()
export class CustodyService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    private readonly posting: PostingService,
  ) {}

  async list(filter: { employeeId?: string; custodyKind?: string; status?: string }) {
    return custody.listCustodyDocuments(filter);
  }

  async get(id: string): Promise<custody.CustodyRow> {
    const row = await custody.findCustodyById(id);
    if (row === undefined) throw new CustodyNotFoundError(id);
    return row;
  }

  async settlements(id: string) {
    await this.get(id);
    return custody.listCustodySettlements(id);
  }

  async issue(
    actorId: string | null,
    input: {
      docNo: string;
      employeeId: string;
      custodyKind: "CUSTODY" | "TRAVEL_ADVANCE";
      travelRequestId?: string | null;
      cashAccountId: string;
      issuedDate: string;
      currencyCode?: string;
      exchangeRate?: string | null;
      amount: string;
      description?: string | null;
      descriptionAr?: string | null;
    },
  ): Promise<custody.CustodyRow> {
    if (!/^[A-Za-z0-9_.:/-]{1,60}$/.test(input.docNo)) {
      throw new CustodyInputInvalidError(
        `docNo must match [A-Za-z0-9_.:/-]{1,60} (got ${input.docNo})`,
      );
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.issuedDate)) {
      throw new CustodyInputInvalidError(`issuedDate must be an ISO date: ${input.issuedDate}`);
    }
    const amount = requirePositiveAmount(input.amount, "custody amount");
    const controlAccount = await readEffectiveSetting<string | null>(
      "treasury.employee_custody_control_account",
    );
    if (controlAccount === null || controlAccount === undefined) {
      throw new CustodyAccountUnmappedError();
    }
    // The employee must exist in this tenant (the composite FK's own
    // floor, surfaced typed BEFORE the SQL).
    const employee = await spendStore.findEmployeeById(input.employeeId);
    if (employee === undefined) {
      throw new CustodyInputInvalidError(`employee ${input.employeeId} does not exist in this tenant`);
    }
    // THE TRAVEL-ADVANCE GATE (D-13): an advance issues only against an
    // APPROVED request of the SAME employee that carries NO advance yet.
    let request: spendStore.TravelRequestRow | undefined;
    if (input.custodyKind === "TRAVEL_ADVANCE") {
      if (input.travelRequestId === undefined || input.travelRequestId === null) {
        throw new CustodyInputInvalidError(
          "a TRAVEL_ADVANCE custody document requires its travel request (travelRequestId)",
        );
      }
      request = await spendStore.findTravelRequestById(input.travelRequestId);
      if (request === undefined) {
        throw new CustodyInputInvalidError(
          `travel request ${input.travelRequestId} does not exist in this tenant`,
        );
      }
      if (request.employeeId !== input.employeeId) {
        throw new CustodyInputInvalidError(
          "the travel advance's employee must be the travel request's own employee",
        );
      }
      if (request.status !== "APPROVED") {
        throw new CustodyStateError({
          custodyId: "(new)",
          reason: `travel request ${request.requestNo} is ${request.status} — an advance issues only against an APPROVED request`,
        });
      }
      if (request.advanceCustodyId !== null) {
        throw new CustodyStateError({
          custodyId: request.advanceCustodyId,
          reason: `travel request ${request.requestNo} already carries its advance (one advance per request)`,
        });
      }
    }

    const account = requireActiveAccount(
      await treasuryStore.findCashAccountById(input.cashAccountId),
    );
    const rate = await resolveDocumentRate({
      currencyCode: input.currencyCode ?? account.currencyCode,
      exchangeRate: input.exchangeRate ?? null,
    });
    const currencyCode = input.currencyCode ?? account.currencyCode;
    if (account.currencyCode !== currencyCode) {
      throw new CustodyInputInvalidError(
        `the custody issues from ${account.name} whose currency is ${account.currencyCode} — the document currency ${currencyCode} mismatch (issue in the account's own currency)`,
      );
    }
    const base = await ownTenantBaseCurrency();
    // THE PRE-GENERATED ID (the uuid column law on journal_entries'
    // source_id — the issue journal's docId is the custody row's own id,
    // generated before the row so the journal and the row share it in
    // the one transaction).
    const custodyId = generateUuidV7();

    // THE ISSUE JOURNAL (the G-33 disbursement shape): DR the control ·
    // CR the cash account's GL — through the ONE engine.
    const lines: JournalLineSpec[] = [
      {
        accountId: controlAccount,
        direction: "DEBIT",
        amount,
        memo: {
          en: `Employee custody ${input.docNo}`,
          ar: `عهدة موظف ${input.docNo}`,
        },
      },
      {
        accountId: account.accountId,
        direction: "CREDIT",
        amount,
        memo: { en: `Custody payout from ${account.name}`, ar: `صرف العهدة من ${account.name}` },
      },
    ];
    const spec: JournalSpec = {
      source: { docType: "custody_document", docId: custodyId, operation: "post" },
      entryDate: input.issuedDate,
      description: {
        en: input.description ?? `Employee custody ${input.docNo} issued from treasury`,
        ar: input.descriptionAr ?? `صرف عهدة موظف ${input.docNo} من الخزينة`,
      },
      currency: currencyCode,
      exchangeRate: currencyCode === base ? undefined : rate,
      lines,
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });

    const created = await custody.insertCustodyDocument({
      id: custodyId,
      docNo: input.docNo,
      employeeId: input.employeeId,
      custodyKind: input.custodyKind,
      issuedDate: input.issuedDate,
      currencyCode,
      exchangeRate: rate,
      amount,
      journalEntryId: posted.journalEntryId,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: actorId,
    });

    // The treasury money movement (INV-019 exact — the 0145 widening's
    // own member on its source side).
    await treasuryStore.insertCashMovement({
      cashAccountId: account.id,
      direction: "OUT",
      amount,
      currencyCode,
      exchangeRate: rate,
      baseAmount: moneyMultiply(amount, rate),
      sourceType: "custody_document",
      sourceId: created.id,
      valueDate: input.issuedDate,
      memo: `custody ${input.docNo}`,
    });

    // The travel-advance link lands on the request (the one-advance
    // gate's own record).
    if (request !== undefined) {
      await spendStore.linkTravelAdvance(request.id, created.id, actorId);
    }

    await this.audit.record({
      action: "treasury.custody_issued",
      entityType: "custody_document",
      entityId: created.id,
      actorId: actorId ?? undefined,
      after: {
        docNo: created.docNo,
        custodyKind: created.custodyKind,
        travelRequest: request?.requestNo ?? null,
        employeeId: created.employeeId,
        amount,
        currencyCode,
        journalEntryId: posted.journalEntryId,
      },
    });
    return created;
  }

  /** THE APPLICATION (the 038 application leg adapted): a POSTED claim,
   * same-currency, applied up to the custody's remaining ceiling. */
  async applyClaim(
    actorId: string | null,
    custodyId: string,
    input: { expenseId: string; note?: string | null },
  ): Promise<custody.CustodyRow> {
    const row = await this.get(custodyId);
    if (row.status !== "OPEN") {
      throw new CustodyStateError({
        custodyId,
        reason: `custody ${row.docNo} is ${row.status} — only an OPEN custody settles`,
      });
    }
    const existing = await custody.findCustodySettlementBySource({
      custodyId,
      sourceType: "expense",
      sourceId: input.expenseId,
    });
    if (existing !== undefined) {
      throw new CustodyStateError({
        custodyId,
        reason: `expense ${input.expenseId} is already applied to custody ${row.docNo} (one application per source — the 038 floor)`,
      });
    }
    const claim = await treasuryStore.findExpenseById(input.expenseId);
    if (claim === undefined) {
      throw new CustodyInputInvalidError(`expense claim ${input.expenseId} does not exist in this tenant`);
    }
    if (claim.status !== "POSTED") {
      throw new CustodyStateError({
        custodyId,
        reason: `expense claim ${claim.expenseNo ?? input.expenseId} is ${claim.status} — only POSTED claims settle a custody`,
      });
    }
    if (claim.currencyCode !== row.currencyCode) {
      throw new CustodyInputInvalidError(
        `the claim's currency ${claim.currencyCode} differs from the custody's ${row.currencyCode} — the cross-currency application is a declared future composition (never a fabricated conversion)`,
      );
    }
    const remaining = moneySub(row.amount, row.settledAmount);
    if (moneyCompare(remaining, "0.0000") <= 0) {
      throw new CustodyStateError({
        custodyId,
        reason: `custody ${row.docNo} is already at its ceiling — nothing remains to settle`,
      });
    }
    const applied = moneyCompare(claim.amount, remaining) <= 0 ? claim.amount : remaining;
    const account = requireActiveAccount(
      await treasuryStore.findCashAccountById(claim.cashAccountId),
    );
    const controlAccount = await this.requireControlAccount();
    const base = await ownTenantBaseCurrency();

    // THE APPLICATION JOURNAL: DR the claim's own cash account · CR the
    // control — the claim's G-11 payout washes back, the control nets
    // (the 038 net: DR EXPENSE · CR the control over the pair).
    const spec: JournalSpec = {
      source: { docType: "custody_document", docId: row.id, operation: "apply" },
      entryDate: claim.valueDate,
      description: {
        en: `Custody ${row.docNo} settled by claim ${claim.expenseNo ?? claim.id}`,
        ar: `تسوية العهدة ${row.docNo} بمطالبة ${claim.expenseNo ?? claim.id}`,
      },
      currency: row.currencyCode,
      exchangeRate: row.currencyCode === base ? undefined : row.exchangeRate,
      lines: [
        {
          accountId: account.accountId,
          direction: "DEBIT",
          amount: applied,
          memo: { en: `Custody application washback (${row.docNo})`, ar: `رد تطبيق العهدة (${row.docNo})` },
        },
        {
          accountId: controlAccount,
          direction: "CREDIT",
          amount: applied,
          memo: { en: `Custody settled by claim`, ar: `تسوية العهدة بمطالبة` },
        },
      ],
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });

    const settlement = await custody.insertCustodySettlement({
      custodyId: row.id,
      sourceType: "expense",
      sourceId: claim.id,
      appliedAmount: applied,
      journalEntryId: posted.journalEntryId,
      appliedBy: actorId,
      note: input.note ?? null,
    });

    // The matching IN movement (INV-019 exact — the application's cash
    // face rides the same source member on its own source side).
    await treasuryStore.insertCashMovement({
      cashAccountId: account.id,
      direction: "IN",
      amount: applied,
      currencyCode: row.currencyCode,
      exchangeRate: row.exchangeRate,
      baseAmount: moneyMultiply(applied, row.exchangeRate),
      sourceType: "custody_document",
      sourceId: settlement.id,
      valueDate: claim.valueDate,
      memo: `custody ${row.docNo} claim application`,
    });

    const settledAmount = moneyAdd(row.settledAmount, applied);
    const fullySettled = moneyCompare(settledAmount, row.amount) === 0;
    const updated = await custody.settleCustody({
      id: row.id,
      settledAmount,
      status: fullySettled ? "SETTLED" : "OPEN",
      actorId,
    });
    await this.audit.record({
      action: "treasury.custody_claim_applied",
      entityType: "custody_document",
      entityId: row.id,
      actorId: actorId ?? undefined,
      after: {
        claimId: claim.id,
        applied,
        settledAmount,
        fullySettled,
        journalEntryId: posted.journalEntryId,
      },
    });
    return updated!;
  }

  /** THE REFUND (the variance's return leg): the employee returns the
   * unspent part — cash IN, the control nets down, the custody settles. */
  async recordRefund(
    actorId: string | null,
    custodyId: string,
    input: {
      cashAccountId: string;
      amount: string;
      valueDate: string;
      note?: string | null;
    },
  ): Promise<custody.CustodyRow> {
    const row = await this.get(custodyId);
    if (row.status !== "OPEN") {
      throw new CustodyStateError({
        custodyId,
        reason: `custody ${row.docNo} is ${row.status} — only an OPEN custody receives refunds`,
      });
    }
    const amount = requirePositiveAmount(input.amount, "refund amount");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.valueDate)) {
      throw new CustodyInputInvalidError(`valueDate must be an ISO date: ${input.valueDate}`);
    }
    const remaining = moneySub(row.amount, row.settledAmount);
    if (moneyCompare(amount, remaining) > 0) {
      throw new CustodyInputInvalidError(
        `the refund ${amount} exceeds the custody's remaining ${remaining} (the ceiling law — settled never exceeds issued)`,
      );
    }
    const account = requireActiveAccount(
      await treasuryStore.findCashAccountById(input.cashAccountId),
    );
    if (account.currencyCode !== row.currencyCode) {
      throw new CustodyInputInvalidError(
        `the refund lands on ${account.name} whose currency is ${account.currencyCode} — the custody's ${row.currencyCode} mismatch`,
      );
    }
    const controlAccount = await this.requireControlAccount();
    const base = await ownTenantBaseCurrency();

    const spec: JournalSpec = {
      source: { docType: "custody_document", docId: row.id, operation: "refund" },
      entryDate: input.valueDate,
      description: {
        en: `Custody ${row.docNo} refund from the employee`,
        ar: `رد العهدة ${row.docNo} من الموظف`,
      },
      currency: row.currencyCode,
      exchangeRate: row.currencyCode === base ? undefined : row.exchangeRate,
      lines: [
        {
          accountId: account.accountId,
          direction: "DEBIT",
          amount,
          memo: { en: `Custody refund (${row.docNo})`, ar: `رد العهدة (${row.docNo})` },
        },
        {
          accountId: controlAccount,
          direction: "CREDIT",
          amount,
          memo: { en: `Custody refund — control relief`, ar: `رد العهدة — تخفيف الحساب` },
        },
      ],
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });

    const settlement = await custody.insertCustodySettlement({
      custodyId: row.id,
      sourceType: "refund",
      sourceId: posted.journalEntryId,
      appliedAmount: amount,
      journalEntryId: posted.journalEntryId,
      appliedBy: actorId,
      note: input.note ?? null,
    });

    await treasuryStore.insertCashMovement({
      cashAccountId: account.id,
      direction: "IN",
      amount,
      currencyCode: row.currencyCode,
      exchangeRate: row.exchangeRate,
      baseAmount: moneyMultiply(amount, row.exchangeRate),
      sourceType: "custody_document",
      sourceId: settlement.id,
      valueDate: input.valueDate,
      memo: `custody ${row.docNo} refund`,
    });

    const settledAmount = moneyAdd(row.settledAmount, amount);
    const fullySettled = moneyCompare(settledAmount, row.amount) === 0;
    const updated = await custody.settleCustody({
      id: row.id,
      settledAmount,
      status: fullySettled ? "SETTLED" : "OPEN",
      actorId,
    });
    await this.audit.record({
      action: "treasury.custody_refund_recorded",
      entityType: "custody_document",
      entityId: row.id,
      actorId: actorId ?? undefined,
      after: {
        amount,
        settledAmount,
        fullySettled,
        journalEntryId: posted.journalEntryId,
        cashAccount: account.id,
      },
    });
    return updated!;
  }

  /** THE CANCEL (INV-014): only an OPEN custody with ZERO settlements —
   * the posting engine's reversal machinery mirrors the issue journal,
   * the IN movement lands with the act. */
  async cancel(
    actorId: string | null,
    custodyId: string,
    input: { reason: string; valueDate: string },
  ): Promise<custody.CustodyRow> {
    const row = await this.get(custodyId);
    if (row.status !== "OPEN") {
      throw new CustodyStateError({
        custodyId,
        reason: `custody ${row.docNo} is ${row.status} — only an OPEN custody cancels`,
      });
    }
    if (input.reason.trim().length === 0) {
      throw new CustodyInputInvalidError("a cancel reason is required (history is preserved)");
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.valueDate)) {
      throw new CustodyInputInvalidError(`valueDate must be an ISO date: ${input.valueDate}`);
    }
    const settlements = await custody.listCustodySettlements(custodyId);
    if (settlements.length > 0) {
      throw new CustodyStateError({
        custodyId,
        reason: `custody ${row.docNo} carries ${settlements.length} settlement(s) — a settled custody is ledger history (the reversal machinery owns corrections, never a cancel)`,
      });
    }
    // The issue's own movement determines the account the reversal
    // returns to (the movement row is the issue's own record).
    const issueMovement = await treasuryStore.findMovementBySource("custody_document", row.id);
    if (issueMovement === undefined) {
      throw new TreasuryDocumentStateError(
        `custody ${row.docNo} carries no issue movement — the reversal requires its own cash face (INV-019)`,
      );
    }
    const reversed = await this.posting.reverse(
      { originalEntryId: row.journalEntryId!, entryDate: input.valueDate, reason: input.reason },
      { reversedBy: actorId },
    );
    await treasuryStore.insertCashMovement({
      cashAccountId: issueMovement.cashAccountId,
      direction: "IN",
      amount: row.amount,
      currencyCode: row.currencyCode,
      exchangeRate: row.exchangeRate,
      baseAmount: moneyMultiply(row.amount, row.exchangeRate),
      sourceType: "custody_document",
      sourceId: row.id,
      valueDate: input.valueDate,
      memo: `custody ${row.docNo} cancel reversal`,
    });
    const updated = await custody.cancelCustody({ id: row.id, actorId });
    await this.audit.record({
      action: "treasury.custody_cancelled",
      entityType: "custody_document",
      entityId: row.id,
      actorId: actorId ?? undefined,
      before: { status: row.status },
      after: {
        status: "CANCELLED",
        reason: input.reason,
        reversalJournalEntryId: reversed.journalEntryId,
      },
    });
    return updated!;
  }

  private async requireControlAccount(): Promise<string> {
    const controlAccount = await readEffectiveSetting<string | null>(
      "treasury.employee_custody_control_account",
    );
    if (controlAccount === null || controlAccount === undefined) {
      throw new CustodyAccountUnmappedError();
    }
    return controlAccount;
  }
}
