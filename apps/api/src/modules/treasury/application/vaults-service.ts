import { Inject, Injectable } from "@nestjs/common";

import { generateUuidV7 } from "@erp/domain-core";

import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { AuditService } from "../../audit/api/audit";
import type { JournalSpec, JournalLineSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { PostingService } from "../../accounting/application/posting-service";
import * as accountingStore from "../../accounting/infrastructure/accounting.store";
import * as treasuryStore from "../infrastructure/treasury.store";
import {
  VaultInputInvalidError,
  VaultNotFoundError,
  VaultStateError,
} from "../domain/treasury-errors";
import * as vaults from "../infrastructure/vaults.store";
import { moneyMultiply, requireActiveAccount, requirePositiveAmount, resolveDocumentRate } from "./document-support";

/**
 * PHASE-053 (W-60 — T-07/T-08, D-12): THE VAULT REGISTERS SERVICE —
 * the safes with custody assignment + the multi-currency cash boxes:
 *
 * - THE REGISTER (T-07): the vaults — the code (uq per tenant), the
 *   bilingual names, the location, the custodian assignment (the
 *   employees registry's composite FK), the ACTIVE → CLOSED ladder
 *   (a CLOSED vault never receives movements — the wrong-side
 *   refusals typed).
 *
 * - THE TRANSACTIONS (T-08 — the multi-currency boxes): the IN/OUT
 *   movements with the per-currency amount + rate + base (the decimal
 *   discipline preserved — ADR-0009; a foreign-currency movement
 *   REQUIRES its rate against the base — never a fabricated rate).
 *
 * - THE LEDGER-FACE LAW («the movements ride the cash_movements source
 *   widening — never a parallel ledger»): a vault transaction is a REAL
 *   treasury movement — its ledger face lands on cash_movements with
 *   source_type 'vault_transaction' (the 0144 widening's own member) +
 *   source_id the vault transaction's own id (the self-sourced pair),
 *   WITH ITS JOURNAL through the posting engine in the SAME ambient
 *   transaction — the box side (DR the cash account's GL on IN / CR on
 *   OUT) and the caller-named counter GL account (a real cash in/out of
 *   the vault MUST counter something — the tenant names it: the funding
 *   capital face, the difference face, the handover face; never a
 *   fabricated counter-party). INV-019 holds by construction (the
 *   movement's base equals the journal's box-side leg; the uq laws on
 *   BOTH tables make each face write exactly one row per source-side).
 *   The movements this wave are the DIRECT class (the box's own
 *   operations: the funding in, the drawdown out, the handover pairs);
 *   the DOCUMENT-LINKED placements (the custody documents' advances —
 *   the 0137 §3 source pair's 'custody_document' class) are the W-61
 *   custody plane's own composition, declared at the wave's
 *   honest-disclosure ledger — never silently shipped here.
 *
 * - Ledger-free by design (red line §6.3) — with the movement's own
 *   exception: the register GATES and RECORDS the PHYSICAL face, and
 *   its ledger face rides the EXISTING machinery (posting engine +
 *   cash_movements) — no new posting path, no parallel ledger.
 */
@Injectable()
export class VaultsService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    private readonly posting: PostingService,
  ) {}

  // -- the register (T-07) -----------------------------------------------------

  async list(filter: { status?: string } = {}) {
    return vaults.listVaults(filter);
  }

  async get(id: string): Promise<vaults.VaultRow> {
    const row = await vaults.findVaultById(id);
    if (row === undefined) {
      throw new VaultNotFoundError(id);
    }
    return row;
  }

  async create(
    actorId: string | null,
    input: {
      code: string;
      name: string;
      nameAr: string;
      location?: string | null;
      custodianEmployeeId?: string | null;
      note?: string | null;
    },
  ): Promise<vaults.VaultRow> {
    if (!/^[A-Za-z0-9_.:/-]{1,60}$/.test(input.code)) {
      throw new VaultInputInvalidError(
        `code must match [A-Za-z0-9_.:/-]{1,60} (got ${input.code})`,
      );
    }
    if (input.name.trim().length < 1 || input.nameAr.trim().length < 1) {
      throw new VaultInputInvalidError("name and nameAr are required (the bilingual pair)");
    }
    if (input.name.length > 200 || input.nameAr.length > 200) {
      throw new VaultInputInvalidError("name and nameAr are at most 200 characters");
    }
    const created = await vaults.insertVault({
      code: input.code,
      name: input.name,
      nameAr: input.nameAr,
      location: input.location ?? null,
      custodianEmployeeId: input.custodianEmployeeId ?? null,
      note: input.note ?? null,
      createdBy: actorId,
    });
    await this.audit.record({
      action: "treasury.vault_created",
      entityType: "vault_register",
      entityId: created.id,
      actorId: actorId ?? undefined,
      after: { code: created.code, name: created.name, custodian: created.custodianEmployeeId },
    });
    return created;
  }

  async close(
    actorId: string | null,
    id: string,
    note?: string | null,
  ): Promise<vaults.VaultRow> {
    const row = await this.get(id);
    if (row.status !== "ACTIVE") {
      throw new VaultStateError({
        vaultId: id,
        reason: `vault ${row.code} is ${row.status} — only an ACTIVE vault closes`,
      });
    }
    const closed = await vaults.closeVault({ id, note: note ?? null, actorId });
    await this.audit.record({
      action: "treasury.vault_closed",
      entityType: "vault_register",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: row.status },
      after: { status: "CLOSED", note: note ?? null },
    });
    return closed!;
  }

  // -- the transactions (T-08 — the multi-currency boxes) ----------------------

  async transactions(filter: {
    vaultId: string;
    fromDate?: string;
    toDate?: string;
    direction?: string;
    limit: number;
  }) {
    await this.get(filter.vaultId);
    return vaults.listVaultTransactions(filter);
  }

  /** THE MULTI-CURRENCY BOX BALANCES: per currency per box — Σ IN − Σ OUT
   * (the register's own face, never a stored counter that could drift). */
  async balances(vaultId: string) {
    await this.get(vaultId);
    return vaults.vaultBalances(vaultId);
  }

  async recordTransaction(
    actorId: string | null,
    input: {
      vaultId: string;
      direction: "IN" | "OUT";
      cashAccountId: string;
      counterAccountId: string;
      amount: string;
      currencyCode?: string;
      exchangeRate?: string;
      valueDate: string;
      memo?: string | null;
      memoAr?: string | null;
    },
  ): Promise<vaults.VaultTransactionRow> {
    const vault = await this.get(input.vaultId);
    if (vault.status !== "ACTIVE") {
      throw new VaultStateError({
        vaultId: input.vaultId,
        reason: `vault ${vault.code} is ${vault.status} — a CLOSED vault receives no movements`,
      });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.valueDate)) {
      throw new VaultInputInvalidError(`valueDate must be an ISO date: ${input.valueDate}`);
    }
    const amount = requirePositiveAmount(input.amount, "vault movement amount");
    const base = await ownTenantBaseCurrency();
    const currencyCode = input.currencyCode ?? base;
    const rate = await resolveDocumentRate({
      currencyCode,
      exchangeRate: input.exchangeRate ?? null,
    });
    const baseAmount = moneyMultiply(amount, rate);
    // THE BOX'S OWN ACCOUNT (the movement's ledger face): ACTIVE.
    const account = requireActiveAccount(
      await treasuryStore.findCashAccountById(input.cashAccountId),
    );
    // THE COUNTER GL ACCOUNT (never a fabricated counter-party): an
    // existing, ACTIVE, postable account — the AccountService.open
    // precedent's own validation shape.
    const counter = await accountingStore.findAccountById(input.counterAccountId);
    if (counter === undefined) {
      throw new VaultInputInvalidError(`counter GL account ${input.counterAccountId} does not exist`);
    }
    if (counter.status !== "ACTIVE" || !counter.isPostable) {
      throw new VaultInputInvalidError(
        `counter GL account ${counter.code} is ${counter.status}/postable=${counter.isPostable} — the vault movement requires an ACTIVE postable counter`,
      );
    }

    // THE SELF-SOURCED PAIR: the vault transaction is its own origin
    // (the direct class — the 0144 widening's member on BOTH faces).
    const transactionId = generateUuidV7();
    const created = await vaults.insertVaultTransaction({
      id: transactionId,
      vaultId: input.vaultId,
      direction: input.direction,
      amount,
      currencyCode,
      exchangeRate: rate,
      baseAmount,
      valueDate: input.valueDate,
      sourceType: "vault_transaction",
      sourceId: transactionId,
      memo: input.memo ?? null,
      memoAr: input.memoAr ?? null,
      createdBy: actorId,
    });

    // THE JOURNAL (the movement's ledger effect — the posting engine's
    // own path, never a raw GL write): the box side follows the
    // movement's face; the counter side balances it.
    const boxSide: JournalLineSpec = {
      accountId: account.accountId,
      direction: input.direction === "IN" ? "DEBIT" : "CREDIT",
      amount,
      memo: {
        en: `Vault ${vault.code} ${input.direction === "IN" ? "in" : "out"}`,
        ar: input.direction === "IN" ? `إدخال إلى الخزنة ${vault.code}` : `إخراج من الخزنة ${vault.code}`,
      },
    };
    const counterSide: JournalLineSpec = {
      accountId: input.counterAccountId,
      direction: input.direction === "IN" ? "CREDIT" : "DEBIT",
      amount,
      memo: input.memo ? { en: input.memo, ar: input.memoAr ?? null } : undefined,
    };
    const spec: JournalSpec = {
      source: { docType: "vault_transaction", docId: transactionId, operation: "post" },
      entryDate: input.valueDate,
      description: {
        en: input.memo ?? `Vault ${vault.code} ${input.direction === "IN" ? "in" : "out"}`,
        ar: input.memoAr ?? (input.direction === "IN" ? `إدخال إلى الخزنة ${vault.code}` : `إخراج من الخزنة ${vault.code}`),
      },
      currency: currencyCode,
      exchangeRate: currencyCode === base ? undefined : rate,
      lines: [boxSide, counterSide],
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });

    // THE LEDGER FACE LANDS WITH ITS JOURNAL (INV-019 by construction):
    // the account's movement rides cash_movements with the source pair —
    // one row per source-side by construction
    // (uq_cash_movements_source_side).
    await treasuryStore.insertCashMovement({
      cashAccountId: account.id,
      direction: input.direction,
      amount,
      currencyCode,
      exchangeRate: rate,
      baseAmount,
      sourceType: "vault_transaction",
      sourceId: created.id,
      valueDate: input.valueDate,
      memo: input.memo ?? `vault ${vault.code} ${input.direction}`,
    });
    await this.audit.record({
      action: "treasury.vault_transaction_recorded",
      entityType: "vault_transaction",
      entityId: created.id,
      actorId: actorId ?? undefined,
      after: {
        vault: vault.code,
        direction: input.direction,
        amount,
        currencyCode,
        baseAmount,
        cashAccountId: account.id,
        counterAccountId: input.counterAccountId,
        journalEntryId: posted.journalEntryId,
        valueDate: input.valueDate,
      },
    });
    return created;
  }
}
