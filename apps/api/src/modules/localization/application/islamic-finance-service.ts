/**
 * PHASE-063 (W-238 — T-08, D-06 + D-07 + DF-10): THE ISLAMIC FINANCE
 * SERVICE — the murabaha/tawarruq pack's application plane:
 *
 * - THE PRODUCT TEMPLATES (the template board's own register: the
 *   pairwise-distinct THREE account refs bound to the chart of
 *   accounts — G-79's own shape, validated fail-closed at authoring;
 *   the metadata update + the retire move);
 * - THE CONTRACTS (the customer financing register: the AUTHORING act
 *   derives the installment schedule — Decimal-exact with the
 *   remainder on the last, the murabaha identity per installment —
 *   and stamps created_by; the POSTING act posts the ONE recognition
 *   journal through the STANDING PostingService (ADR-0007 — never a
 *   second posting path) and flips draft → active with the SoD
 *   stamps; the DRAFT ABORT cancels);
 * - THE SOD LAW (the phase doc's own law: creator ≠ poster): the
 *   posting act refuses the contract's OWN AUTHOR typed, with ZERO
 *   residue — the permission plane's second key
 *   (localization.islamic-finance.post) is the first separation, this
 *   register floor the second;
 * - THE INSTALLMENTS (the deferred schedule's reads + the SETTLE act
 *   — the register flip that never re-values anything: the fixed
 *   markup was recognized ONCE at the post, so settling moves NO
 *   journal — G-79's never-re-valued letter by construction; the LAST
 *   settle flips the contract active → completed).
 *
 * THE POSTING TEMPLATE (G-79's own shape, on the EXISTING engine):
 *   DR the designated markup-receivable account   at cost + markup
 *   CR the designated cost account                at cost
 *   CR the designated Islamic-finance-profit      at markup
 * — ONE journal per contract post (INV-013 idempotent on the source
 * key islamic_finance_contract:{id}:post), zero interest by
 * construction (no line exists outside the product's three designated
 * accounts; nothing in the set depends on time).
 */
import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import {
  IslamicFinanceInvalidError,
  IslamicFinanceNotFoundError,
  IslamicFinanceSodError,
  IslamicFinanceStateError,
} from "../domain/localization-errors";
import {
  ISLAMIC_FINANCE_CONTRACT_TRANSITIONS,
  ISLAMIC_FINANCE_MAX_INSTALLMENTS,
  ISLAMIC_FINANCE_STRUCTURES,
  addMonthsClamped,
  deriveInstallmentSchedule,
  g79RecognitionLegs,
  isIsoDate,
  isMoney,
  isUuid,
  type IslamicFinanceStructure,
} from "../domain/islamic-finance";
import * as store from "../infrastructure/islamic-finance.store";

// -- the pure validation floors (exported for the unit battery) ---------------

/** A code/name: 1–200 chars (the 0230 text columns' own floor). */
export function islamicFinanceNameFloor(value: string, field: string): void {
  if (value.length < 1 || value.length > 200) {
    throw new IslamicFinanceInvalidError(`${field} must be 1–200 characters`);
  }
}

/** The structure must be one of the two shipped structures. */
export function islamicFinanceStructureFloor(structure: string): asserts structure is IslamicFinanceStructure {
  if (!(ISLAMIC_FINANCE_STRUCTURES as readonly string[]).includes(structure)) {
    throw new IslamicFinanceInvalidError(
      `structure must be one of ${ISLAMIC_FINANCE_STRUCTURES.join(", ")} — received ${structure}`,
    );
  }
}

/** Money: non-negative, ≤ 4dp (ADR-0009 — never a binary float). */
export function islamicFinanceMoneyFloor(value: string, field: string): void {
  if (!isMoney(value)) {
    throw new IslamicFinanceInvalidError(
      `${field} must be a non-negative decimal (≤ 4dp) — received ${value}`,
    );
  }
}

/** The instrument's amounts: money + a REAL instrument (cost + markup
 * > 0 — the engine's own lines-must-be-positive floor rides the
 * journal; an all-zero instrument is not an instrument). */
export function islamicFinanceAmountsFloor(costAmount: string, markupAmount: string): void {
  islamicFinanceMoneyFloor(costAmount, "costAmount");
  islamicFinanceMoneyFloor(markupAmount, "markupAmount");
  const sum = Number.parseFloat(costAmount) + Number.parseFloat(markupAmount);
  if (!(sum > 0)) {
    throw new IslamicFinanceInvalidError(
      "costAmount + markupAmount must exceed 0 — an instrument carries a real amount (the murabaha identity needs a leg to stand on)",
    );
  }
}

/** The installment count: 1…480 (the 0230 CHECK re-expressed). */
export function islamicFinanceInstallmentCountFloor(count: number): void {
  if (!Number.isInteger(count) || count < 1 || count > ISLAMIC_FINANCE_MAX_INSTALLMENTS) {
    throw new IslamicFinanceInvalidError(
      `installmentCount must be an integer 1…${ISLAMIC_FINANCE_MAX_INSTALLMENTS} — received ${String(count)}`,
    );
  }
}

/** The commencement date: a real ISO calendar date. */
export function islamicFinanceStartDateFloor(startDate: string): void {
  if (!isIsoDate(startDate)) {
    throw new IslamicFinanceInvalidError(
      `startDate must be an ISO date (YYYY-MM-DD) — received ${startDate}`,
    );
  }
}

/**
 * THE THREE-ACCOUNT FLOOR (G-79's own shape): three REAL, ACTIVE,
 * postable accounts — pairwise DISTINCT (the 0230 CHECK
 * re-expressed at the seam: cost ≠ receivable ≠ profit; a colliding
 * ref is the typed refusal, never a blurred leg).
 */
export async function islamicFinanceAccountsFloor(
  costAccountId: string,
  markupReceivableAccountId: string,
  profitAccountId: string,
): Promise<void> {
  const refs = [costAccountId, markupReceivableAccountId, profitAccountId];
  for (const ref of refs) {
    if (!isUuid(ref)) {
      throw new IslamicFinanceInvalidError(`every account ref is a uuid — received ${ref}`);
    }
  }
  if (new Set(refs).size !== 3) {
    throw new IslamicFinanceInvalidError(
      "the THREE account refs are pairwise distinct by construction (G-79's own shape): the cost account ≠ the markup-receivable account ≠ the Islamic-finance-profit account",
    );
  }
  const accounts = await store.findAccountsForIslamicFinance(refs);
  const byId = new Map(accounts.map((account) => [account.id, account]));
  for (const ref of refs) {
    const account = byId.get(ref);
    if (account === undefined) {
      throw new IslamicFinanceInvalidError(`account not found: ${ref}`);
    }
    if (account.status !== "ACTIVE") {
      throw new IslamicFinanceInvalidError(
        `account ${account.code} is not ACTIVE (status ${account.status}) — the designated accounts must be live at authoring`,
      );
    }
    if (!account.isPostable) {
      throw new IslamicFinanceInvalidError(
        `account ${account.code} is not postable — the designated accounts must be postable leaves`,
      );
    }
  }
}

// -- the service ----------------------------------------------------------------

@Injectable()
export class IslamicFinanceService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PostingService) private readonly posting: PostingService,
  ) {}

  // -- the product templates (the template board) --------------------------------

  async createProduct(
    input: {
      code: string;
      name: string;
      nameAr?: string | null;
      structure: string;
      costAccountId: string;
      markupReceivableAccountId: string;
      profitAccountId: string;
      note?: string | null;
      noteAr?: string | null;
    },
    actorId: string | null,
  ): Promise<store.IslamicFinanceProductRow> {
    islamicFinanceNameFloor(input.code, "code");
    islamicFinanceNameFloor(input.name, "name");
    islamicFinanceStructureFloor(input.structure);
    await islamicFinanceAccountsFloor(
      input.costAccountId,
      input.markupReceivableAccountId,
      input.profitAccountId,
    );
    const existing = await store.findProductByCode(input.code);
    if (existing !== undefined) {
      throw new IslamicFinanceInvalidError(
        `product code ${input.code} already exists — the template board's codes are tenant-unique`,
      );
    }
    const product = await store.insertProduct({
      code: input.code,
      name: input.name,
      nameAr: input.nameAr ?? null,
      structure: input.structure,
      costAccountId: input.costAccountId,
      markupReceivableAccountId: input.markupReceivableAccountId,
      profitAccountId: input.profitAccountId,
      note: input.note ?? null,
      noteAr: input.noteAr ?? null,
    });
    await this.audit.record({
      action: "localization.islamic_finance_product_created",
      entityType: "islamic_finance_product",
      entityId: product.id,
      actorId: actorId ?? undefined,
      after: {
        code: product.code,
        structure: product.structure,
        costAccountId: product.costAccountId,
        markupReceivableAccountId: product.markupReceivableAccountId,
        profitAccountId: product.profitAccountId,
      },
    });
    return product;
  }

  async getProduct(id: string): Promise<store.IslamicFinanceProductRow> {
    const product = await store.findProductById(id);
    if (product === undefined) {
      throw new IslamicFinanceNotFoundError("product", id);
    }
    return product;
  }

  async listProducts(filter: {
    structure?: string;
    status?: string;
  }): Promise<store.IslamicFinanceProductRow[]> {
    if (filter.structure !== undefined) {
      islamicFinanceStructureFloor(filter.structure);
    }
    if (
      filter.status !== undefined &&
      !["active", "retired"].includes(filter.status)
    ) {
      throw new IslamicFinanceInvalidError(
        `status must be one of active, retired — received ${filter.status}`,
      );
    }
    return store.listProducts(filter);
  }

  /** The metadata update (an ACTIVE template's labels/notes; the
   * account refs + structure are FROZEN at creation — a template with
   * contracts against it never moves its legs). */
  async updateProduct(
    id: string,
    input: {
      name?: string;
      nameAr?: string | null;
      note?: string | null;
      noteAr?: string | null;
    },
    actorId: string | null,
  ): Promise<store.IslamicFinanceProductRow> {
    const product = await this.getProduct(id);
    if (input.name !== undefined) {
      islamicFinanceNameFloor(input.name, "name");
    }
    const updated = await store.updateProduct(id, input);
    if (updated === undefined) {
      throw new IslamicFinanceNotFoundError("product", id);
    }
    if (updated.status !== "active") {
      throw new IslamicFinanceStateError({
        productId: id,
        from: updated.status,
        to: updated.status,
      });
    }
    await this.audit.record({
      action: "localization.islamic_finance_product_updated",
      entityType: "islamic_finance_product",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { version: product.version },
      after: { version: updated.version },
    });
    return updated;
  }

  /** active → retired (the template board's own close; a retired
   * template never authors new contracts — its history stays). */
  async retireProduct(id: string, actorId: string | null): Promise<store.IslamicFinanceProductRow> {
    const product = await this.getProduct(id);
    if (product.status !== "active") {
      throw new IslamicFinanceStateError({ productId: id, from: product.status, to: "retired" });
    }
    const retired = await store.retireProduct(id);
    if (retired === undefined || retired.status !== "retired") {
      throw new IslamicFinanceNotFoundError("product", id);
    }
    await this.audit.record({
      action: "localization.islamic_finance_product_retired",
      entityType: "islamic_finance_product",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "active" },
      after: { status: "retired" },
    });
    return retired;
  }

  // -- the contracts (the customer financing register) ---------------------------

  /**
   * THE AUTHORING ACT: a draft contract + its DERIVED installment
   * schedule (the schedule law: monthly due dates from the
   * commencement, the cost/markup split Decimal-exact with the
   * remainder on the last, the murabaha identity per installment).
   * The act stamps created_by — the SoD law's own register anchor.
   */
  async authorContract(
    input: {
      contractNo: string;
      customerId: string;
      productId: string;
      costAmount: string;
      markupAmount: string;
      installmentCount: number;
      startDate: string;
      note?: string | null;
      noteAr?: string | null;
    },
    actorId: string | null,
  ): Promise<store.IslamicFinanceContractRow> {
    islamicFinanceNameFloor(input.contractNo, "contractNo");
    islamicFinanceAmountsFloor(input.costAmount, input.markupAmount);
    islamicFinanceInstallmentCountFloor(input.installmentCount);
    islamicFinanceStartDateFloor(input.startDate);
    if (!isUuid(input.customerId)) {
      throw new IslamicFinanceInvalidError("customerId must be a uuid");
    }
    if (!isUuid(input.productId)) {
      throw new IslamicFinanceInvalidError("productId must be a uuid");
    }
    const customer = await store.findPartnerForIslamicFinance(input.customerId);
    if (customer === undefined) {
      throw new IslamicFinanceInvalidError(`customer not found: ${input.customerId}`);
    }
    const product = await store.findProductById(input.productId);
    if (product === undefined) {
      throw new IslamicFinanceNotFoundError("product", input.productId);
    }
    if (product.status !== "active") {
      throw new IslamicFinanceStateError({
        productId: product.id,
        from: product.status,
        to: "authors a contract",
      });
    }
    const existing = await store.findContractByNo(input.contractNo);
    if (existing !== undefined) {
      throw new IslamicFinanceInvalidError(
        `contract_no ${input.contractNo} already exists — the register's numbers are tenant-unique`,
      );
    }
    const schedule = deriveInstallmentSchedule({
      structure: product.structure,
      costAmount: input.costAmount,
      markupAmount: input.markupAmount,
      installmentCount: input.installmentCount,
      startDate: input.startDate,
    });
    const contract = await store.insertContract({
      contractNo: input.contractNo,
      customerId: input.customerId,
      productId: input.productId,
      costAmount: input.costAmount,
      markupAmount: input.markupAmount,
      installmentCount: input.installmentCount,
      startDate: input.startDate,
      createdBy: actorId,
      note: input.note ?? null,
      noteAr: input.noteAr ?? null,
      installments: schedule,
    });
    await this.audit.record({
      action: "localization.islamic_finance_contract_authored",
      entityType: "islamic_finance_contract",
      entityId: contract.id,
      actorId: actorId ?? undefined,
      after: {
        contractNo: contract.contractNo,
        costAmount: contract.costAmount,
        markupAmount: contract.markupAmount,
        installments: input.installmentCount,
        startDate: contract.startDate,
      },
    });
    return contract;
  }

  async getContract(id: string): Promise<store.IslamicFinanceContractRow> {
    const contract = await store.findContractById(id);
    if (contract === undefined) {
      throw new IslamicFinanceNotFoundError("contract", id);
    }
    return contract;
  }

  async listContracts(filter: {
    status?: string;
    customerId?: string;
  }): Promise<store.IslamicFinanceContractRow[]> {
    if (
      filter.status !== undefined &&
      !["draft", "active", "completed", "cancelled"].includes(filter.status)
    ) {
      throw new IslamicFinanceInvalidError(
        `status must be one of draft, active, completed, cancelled — received ${filter.status}`,
      );
    }
    if (filter.customerId !== undefined && !isUuid(filter.customerId)) {
      throw new IslamicFinanceInvalidError("customerId must be a uuid");
    }
    return store.listContracts(filter);
  }

  /**
   * THE POSTING ACT (the SoD law's own seam): the ONE recognition
   * journal through the STANDING engine (ADR-0007 — never a second
   * posting path) + the draft → active CAS flip with the SoD stamps
   * (posted_by ≠ created_by enforced at the floor). The journal is
   * INV-013-idempotent on the source key
   * islamic_finance_contract:{id}:post — a converged re-run (the
   * contract already active + posted) replays the SAME entry with
   * zero new ledger effects; a cancelled/completed contract refuses
   * typed.
   */
  async postContract(
    id: string,
    actorId: string,
  ): Promise<{
    contract: store.IslamicFinanceContractRow;
    journalEntryId: string;
    entryNo: string | null;
  }> {
    const contract = await store.findContractById(id);
    if (contract === undefined) {
      throw new IslamicFinanceNotFoundError("contract", id);
    }
    if (contract.status !== "draft" && contract.status !== "active") {
      throw new IslamicFinanceStateError({ contractId: id, from: contract.status, to: "active" });
    }
    // THE SoD FLOOR (the phase doc's own law: creator ≠ poster): the
    // contract's OWN AUTHOR never posts what they authored — the
    // typed refusal with ZERO residue (no journal row, the register
    // stays draft; a different poster holding the family's post key
    // posts it).
    if (contract.createdBy !== null && contract.createdBy === actorId) {
      throw new IslamicFinanceSodError({
        contractId: id,
        createdBy: contract.createdBy,
        actorId,
      });
    }
    const product = await store.findProductById(contract.productId);
    if (product === undefined) {
      throw new IslamicFinanceNotFoundError("product", contract.productId);
    }
    const legs = g79RecognitionLegs({
      costAmount: contract.costAmount,
      markupAmount: contract.markupAmount,
    });
    const currency = await ownTenantBaseCurrency();
    // THE RECOGNITION JOURNAL (G-79's own shape — one balanced set, the
    // legs the product's three designated accounts; a zero leg is
    // OMITTED, never a zero-amount line the engine would refuse).
    const spec: JournalSpec = {
      source: { docType: "islamic_finance_contract", docId: contract.id, operation: "post" },
      entryDate: contract.startDate,
      reference: contract.contractNo,
      description: {
        en: `${product.structure === "murabaha" ? "Murabaha" : "Tawarruq"} contract ${contract.contractNo} — cost + fixed markup recognition`,
        ar: `عقد ${product.structure === "murabaha" ? "مرابحة" : "تورق"} ${contract.contractNo} — إثبات التكلفة والربح الثابت`,
      },
      currency,
      lines: [
        {
          accountId: product.markupReceivableAccountId,
          direction: "DEBIT",
          amount: legs.receivableAmount,
          partnerId: contract.customerId,
          memo: {
            en: `Deferred receivable — ${contract.contractNo} (cost + fixed markup)`,
            ar: `المديونية المؤجلة — ${contract.contractNo} (التكلفة والربح الثابت)`,
          },
        },
        ...(legs.costAmount === "0.0000"
          ? []
          : [
              {
                accountId: product.costAccountId,
                direction: "CREDIT" as const,
                amount: legs.costAmount,
                memo: {
                  en: `Goods cost carried out — ${contract.contractNo}`,
                  ar: `تكلفة البضاعة — ${contract.contractNo}`,
                },
              },
            ]),
        ...(legs.profitAmount === "0.0000"
          ? []
          : [
              {
                accountId: product.profitAccountId,
                direction: "CREDIT" as const,
                amount: legs.profitAmount,
                memo: {
                  en: `Fixed markup recognized once as profit — ${contract.contractNo}`,
                  ar: `الربح الثابت المعترف به مرة واحدة — ${contract.contractNo}`,
                },
              },
            ]),
      ],
    };
    const posted = await this.posting.post(spec, { postedBy: actorId });
    const flipped = await store.markContractPosted(id, actorId);
    const contractAfter =
      flipped !== undefined
        ? flipped
        : await store.findContractById(id);
    if (contractAfter === undefined) {
      throw new IslamicFinanceNotFoundError("contract", id);
    }
    // The converged replay (a racing poster won the flip — the engine
    // returned the SAME entry by INV-013) is legal ONLY when the
    // register already shows the posted pair; anything else is the
    // frozen machine's typed refusal.
    if (flipped === undefined && contractAfter.status !== "active") {
      throw new IslamicFinanceStateError({
        contractId: id,
        from: contractAfter.status,
        to: "active",
      });
    }
    await this.audit.record({
      action: "localization.islamic_finance_contract_posted",
      entityType: "islamic_finance_contract",
      entityId: id,
      actorId,
      before: { status: "draft" },
      after: {
        status: contractAfter.status,
        journalEntryId: posted.journalEntryId,
        entryNo: posted.entryNo,
        postedBy: actorId,
        createdBy: contractAfter.createdBy,
      },
    });
    return { contract: contractAfter, journalEntryId: posted.journalEntryId, entryNo: posted.entryNo };
  }

  /** The draft abort (cancelled — a contract is NEVER deleted; the
   * installments cancel with it; an ACTIVE contract's journals
   * reverse through the standing engine — the reversals-only undo
   * law, never this machine). */
  async cancelContract(
    id: string,
    actorId: string | null,
  ): Promise<store.IslamicFinanceContractRow> {
    const contract = await store.findContractById(id);
    if (contract === undefined) {
      throw new IslamicFinanceNotFoundError("contract", id);
    }
    if (!ISLAMIC_FINANCE_CONTRACT_TRANSITIONS[contract.status].includes("cancelled")) {
      throw new IslamicFinanceStateError({ contractId: id, from: contract.status, to: "cancelled" });
    }
    const cancelled = await store.markContractCancelled(id);
    if (cancelled === undefined || cancelled.status !== "cancelled") {
      throw new IslamicFinanceNotFoundError("contract", id);
    }
    await this.audit.record({
      action: "localization.islamic_finance_contract_cancelled",
      entityType: "islamic_finance_contract",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "draft" },
      after: { status: "cancelled" },
    });
    return cancelled;
  }

  // -- the installments (the deferred schedule) ----------------------------------

  async listInstallments(contractId: string): Promise<store.IslamicFinanceInstallmentRow[]> {
    await this.getContract(contractId);
    return store.listInstallments(contractId);
  }

  /**
   * THE SETTLE ACT (the poster plane's own register act): an
   * installment flips scheduled/due → paid with paid_on — the
   * idempotence stamp IS the flip (an already-paid re-run converges,
   * the W-197 shape). Settling moves NO journal: the fixed markup
   * was recognized ONCE at the post and is NEVER re-valued with time
   * (G-79's own letter — the GL is frozen from the post to the full
   * settlement). The LAST settle flips the contract active →
   * completed.
   */
  async settleInstallment(
    contractId: string,
    seqNo: number,
    input: { paidOn?: string },
    actorId: string | null,
  ): Promise<store.IslamicFinanceInstallmentRow> {
    const contract = await this.getContract(contractId);
    if (contract.status !== "active") {
      throw new IslamicFinanceStateError({
        contractId,
        from: contract.status,
        to: "settles an installment",
      });
    }
    const installment = await store.findInstallment(contractId, seqNo);
    if (installment === undefined) {
      throw new IslamicFinanceNotFoundError("installment", `${contractId}#${String(seqNo)}`);
    }
    const paidOn = input.paidOn ?? addMonthsClamped(contract.startDate, seqNo);
    islamicFinanceStartDateFloor(paidOn);
    const settled = await store.markInstallmentPaid(contractId, seqNo, paidOn);
    const installmentAfter =
      settled !== undefined ? settled : await store.findInstallment(contractId, seqNo);
    if (installmentAfter === undefined) {
      throw new IslamicFinanceNotFoundError("installment", `${contractId}#${String(seqNo)}`);
    }
    if (settled === undefined) {
      // The converged replay (already paid) or the typed refusal
      // (cancelled/waived) — the register's own state decides.
      if (installmentAfter.status !== "paid") {
        throw new IslamicFinanceStateError({
          contractId,
          from: `installment ${String(seqNo)} ${installmentAfter.status}`,
          to: "paid",
        });
      }
      return installmentAfter;
    }
    const unsettled = await store.countUnsettledInstallments(contractId);
    if (unsettled === 0) {
      await store.markContractCompleted(contractId);
    }
    await this.audit.record({
      action: "localization.islamic_finance_installment_settled",
      entityType: "islamic_finance_installment",
      entityId: settled.id,
      actorId: actorId ?? undefined,
      after: { contractId, seqNo, paidOn, totalAmount: settled.totalAmount },
    });
    return installmentAfter;
  }
}
