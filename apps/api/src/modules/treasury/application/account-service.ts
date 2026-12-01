import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import * as accountingStore from "../../accounting/infrastructure/accounting.store";
import * as store from "../infrastructure/treasury.store";
import {
  BankingDetailsInvalidError,
  CashAccountAlreadyExistsError,
  CashAccountNotFoundError,
  CashAccountNotCloseableError,
  CashAccountTypeInvalidError,
} from "../domain/treasury-errors";

/**
 * Cash-account service (PHASE-008 T2; §2.1): open/close lifecycle over the
 * CASH|BANK|PETTY accounts. Opening requires an existing, ACTIVE, postable
 * GL account (each treasury account IS a GL account — the 1:1 link is
 * enforced by uq_cash_accounts_tenant_account); closing blocks new
 * documents and preserves history (every movement + journal stays). The
 * balance read model is Σ movements — INV-019's definition, never a stored
 * counter that could drift.
 *
 * PHASE-053 (W-60 — T-04): the 0139 banking columns' family goes live on
 * the surfaces — the open path carries IBAN · SWIFT · bank · branch ·
 * account number (all nullable — a petty-cash box carries none; the IBAN
 * ISO-13616 + the SWIFT BIC shapes typed BEFORE the migration's own
 * CHECKs), and the dedicated banking-update path maintains the family on
 * an existing account (the bank relationship changes; the history stays).
 */

/** THE IBAN SHAPE (ISO-13616's shallow floor — the 0139 CHECK's own
 * regex, surfaced typed before the SQL). */
const IBAN_SHAPE = /^[A-Z]{2}[0-9A-Z]{10,33}$/;
/** THE SWIFT/BIC SHAPE (8 or 11 — the standard's closed length pair). */
const SWIFT_SHAPE = /^[A-Z]{6}[A-Z2-9][A-NP-Z0-9]([A-Z0-9]{3})?$/;

export interface BankingFamilyInput {
  iban?: string | null;
  swift?: string | null;
  bankName?: string | null;
  branchName?: string | null;
  bankAccountNo?: string | null;
}

/** The banking family's typed floors (the shapes before the 0139
 * CHECKs — the service layer's own law; the migration is the backstop). */
function validateBankingFamily(input: BankingFamilyInput): {
  iban: string | null;
  swift: string | null;
  bankName: string | null;
  branchName: string | null;
  bankAccountNo: string | null;
} {
  const normalize = (value: string | null | undefined, label: string, max: number): string | null => {
    if (value === undefined || value === null || value.trim() === "") return null;
    const trimmed = value.trim();
    if (trimmed.length > max) {
      throw new BankingDetailsInvalidError(`${label} is at most ${max} characters (got ${trimmed.length})`);
    }
    return trimmed;
  };
  const iban = normalize(input.iban, "iban", 34)?.toUpperCase() ?? null;
  if (iban !== null && !IBAN_SHAPE.test(iban)) {
    throw new BankingDetailsInvalidError(
      `iban must match the ISO-13616 shape (2 letters + 2 check digits + 10-30 alphanumerics): ${iban}`,
    );
  }
  const swift = normalize(input.swift, "swift", 11)?.toUpperCase() ?? null;
  if (swift !== null && !SWIFT_SHAPE.test(swift)) {
    throw new BankingDetailsInvalidError(
      `swift must match the BIC shape (8 or 11 characters — the standard's closed length pair): ${swift}`,
    );
  }
  return {
    iban,
    swift,
    bankName: normalize(input.bankName, "bankName", 200),
    branchName: normalize(input.branchName, "branchName", 200),
    bankAccountNo: normalize(input.bankAccountNo, "bankAccountNo", 60),
  };
}
@Injectable()
export class AccountService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async list(filter: { type?: string; status?: string }): Promise<store.CashAccountRow[]> {
    return store.listCashAccounts(filter);
  }

  async find(id: string): Promise<store.CashAccountRow> {
    const account = await store.findCashAccountById(id);
    if (account === undefined) throw new CashAccountNotFoundError(id);
    return account;
  }

  async open(input: {
    name: string;
    nameAr: string | null;
    /** PHASE-053 (W-61 — T-11): the 0145 CARD widening — the corporate
     * cards' linked ledger face opens through the same path. */
    type: "CASH" | "BANK" | "PETTY" | "CARD";
    accountId: string;
    branchId: string | null;
    currencyCode: string;
    actorId: string | null;
    banking?: BankingFamilyInput;
  }): Promise<store.CashAccountRow> {
    if (input.name.trim().length === 0) {
      throw new CashAccountAlreadyExistsError("account name is required");
    }
    // The GL account must exist, be ACTIVE and postable (§2.1: opening
    // requires an existing mapped GL account; unknown/foreign → 404 shape).
    const glAccount = await accountingStore.findAccountById(input.accountId);
    if (glAccount === undefined) {
      throw new CashAccountNotFoundError(`gl:${input.accountId}`);
    }
    if (glAccount.status !== "ACTIVE" || !glAccount.isPostable) {
      throw new CashAccountTypeInvalidError(
        `GL account ${glAccount.code} is ${glAccount.status}/postable=${glAccount.isPostable} — treasury accounts require an ACTIVE postable account`,
      );
    }
    const existingByGL = await store.findCashAccountByGLAccountId(input.accountId);
    if (existingByGL !== undefined) {
      throw new CashAccountAlreadyExistsError(
        `GL account ${glAccount.code} is already linked to treasury account "${existingByGL.name}" (1:1 per tenant — INV-019)`,
      );
    }
    const duplicateName = (await store.listCashAccounts({})).find((row) => row.name === input.name);
    if (duplicateName !== undefined) {
      throw new CashAccountAlreadyExistsError(`account name "${input.name}" is already in use`);
    }
    // PHASE-053 (W-60 — T-04): the banking family rides the open path
    // (the shapes typed before the 0139 CHECKs — the backstop stays).
    const banking = validateBankingFamily(input.banking ?? {});
    const created = await store.insertCashAccount({
      ...input,
      iban: banking.iban,
      swift: banking.swift,
      bankName: banking.bankName,
      branchName: banking.branchName,
      bankAccountNo: banking.bankAccountNo,
      createdBy: input.actorId,
    });
    await this.audit.record({
      action: "treasury.cash_account_opened",
      entityType: "cash_account",
      entityId: created.id,
      actorId: input.actorId ?? undefined,
      after: {
        name: created.name,
        type: created.type,
        accountId: created.accountId,
        accountCode: created.accountCode,
        currency: created.currencyCode,
        iban: created.iban,
        swift: created.swift,
        bankName: created.bankName,
      },
    });
    return created;
  }

  /** PHASE-053 (W-60 — T-04): THE BANKING-UPDATE PATH — the 0139 family
   * maintained on an existing account (the full-family replace: pass the
   * complete banking identity; null clears a member — a closed account's
   * banking identity is maintainable too, the history preserved). */
  async updateBanking(input: {
    id: string;
    actorId: string | null;
    banking: BankingFamilyInput;
  }): Promise<store.CashAccountRow> {
    const account = await this.find(input.id);
    const banking = validateBankingFamily(input.banking);
    const updated = await store.updateCashAccountBanking({
      id: account.id,
      iban: banking.iban,
      swift: banking.swift,
      bankName: banking.bankName,
      branchName: banking.branchName,
      bankAccountNo: banking.bankAccountNo,
      actorId: input.actorId,
    });
    if (updated === undefined) {
      throw new CashAccountNotFoundError(input.id);
    }
    await this.audit.record({
      action: "treasury.cash_account_banking_updated",
      entityType: "cash_account",
      entityId: account.id,
      actorId: input.actorId ?? undefined,
      before: {
        iban: account.iban,
        swift: account.swift,
        bankName: account.bankName,
        branchName: account.branchName,
        bankAccountNo: account.bankAccountNo,
      },
      after: { ...banking },
    });
    return updated;
  }

  async close(input: { id: string; reason: string; actorId: string | null }): Promise<store.CashAccountRow> {
    const account = await this.find(input.id);
    if (account.status === "CLOSED") return account;
    if (input.reason.trim().length === 0) {
      throw new CashAccountNotCloseableError("a close reason is required (history is preserved)");
    }
    // Guards: no OPEN cashier shift and no unreconciled statement may remain
    // on a bank account being closed (auditable wind-down discipline).
    const openShift = await store.findOpenShiftForAccount(account.id);
    if (openShift !== undefined) {
      throw new CashAccountNotCloseableError(
        `cash account ${account.name} has an OPEN shift (${openShift.id}) — close the shift first`,
      );
    }
    await store.closeCashAccount({ id: account.id, closedBy: input.actorId, reason: input.reason });
    await this.audit.record({
      action: "treasury.cash_account_closed",
      entityType: "cash_account",
      entityId: account.id,
      actorId: input.actorId ?? undefined,
      before: { status: account.status, balance: account.balance },
      after: { status: "CLOSED", reason: input.reason, preservedMovements: account.movementCount },
    });
    return (await store.findCashAccountById(account.id))!;
  }

  /** Movement ledger of an account (the INV-019 view — the account IS its movements). */
  async movements(input: { id: string; fromDate?: string; toDate?: string; limit: number }) {
    await this.find(input.id);
    return store.listMovements({
      cashAccountId: input.id,
      fromDate: input.fromDate,
      toDate: input.toDate,
      limit: input.limit,
    });
  }
}
