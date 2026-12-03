import { Inject, Injectable } from "@nestjs/common";

import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import * as accounting from "../../accounting/infrastructure/accounting.store";
import * as journal from "../../accounting/infrastructure/journal.store";
import {
  onDocumentSubmitted,
  recordApprovalThroughChain,
  recordRejectionThroughChain,
} from "../../workflow/infrastructure/workflow-gateway";
import * as items from "../../items/infrastructure/items.store";
import {
  CitRunLinkError,
  ExcisePositionError,
  StampRegisterError,
  TaxDeclarationImmutableError,
  TaxDeclarationNotFoundError,
  TaxDeclarationStateError,
} from "../domain/tax-errors";
import * as provisionStore from "../infrastructure/tax-provision.store";
import * as store from "../infrastructure/tax-declaration.store";

/**
 * PHASE-054 (W-69 — T-04/T-06, X-06/X-07/INV-039, D-07): THE TAX
 * DECLARATION SERVICE — the non-VAT declaration document family
 * (CIT · ZAKAT · WHT · EXCISE · STAMP) with the filing workflow
 * prepare → verify → file → archive through the WorkflowGateway (the
 * 052 chains — the approval gate binds BEFORE the FILED hop) +
 * INV-039's immutability floors (once FILED/ARCHIVED the declaration
 * is immutable — the store-guard WHERE law + the typed
 * TAX_DECLARATION_IMMUTABLE refusal, the invariant test proves BOTH).
 *
 * THE ZAKAT WORKSHEET (X-06 — the KSA base computation): the base from
 * the GL's own reads through THE DUAL-BOOK ZAKAT REGISTER (the 053
 * §7 declared base — the W-58 ruling (د)'s own clause: the ZAKAT
 * basis = the IFRS base entries + the book's tenant-authored
 * reconciling entries, `book: { kind: "ZAKAT" }` on the journal
 * store's own trial-balance read) + the tenant adjustments — NO
 * fabricated KSA formulas (D-05: the matrices' Zakat rows are
 * REQUIRES_VERIFICATION — assumption A-003; the worksheet assembles
 * the tenant's own figures, the platform never invents a base law).
 *
 * THE EXCISE/STAMP FEEDS (X-04/X-05): the excise positions register
 * (one live position per item + jurisdiction) + the stamp duty
 * registers (the ad-valorem/fixed XOR law) — both feeding their
 * declarations through their own figures (the EXCISE/STAMP kinds'
 * base = the registers' own aggregation).
 */
const DECLARATION_DOC_TYPE = "tax_declaration";

@Injectable()
export class TaxDeclarationService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  private async requireDeclaration(id: string): Promise<store.TaxDeclarationRow> {
    const declaration = await store.findDeclarationById(id);
    if (declaration === undefined) {
      throw new TaxDeclarationNotFoundError(id);
    }
    return declaration;
  }

  /** INV-039's typed floor: FILED/ARCHIVED declarations are immutable. */
  private requireMutable(declaration: store.TaxDeclarationRow): void {
    if (declaration.status === "FILED" || declaration.status === "ARCHIVED") {
      throw new TaxDeclarationImmutableError({
        declarationId: declaration.id,
        status: declaration.status,
      });
    }
  }

  private async acquireNumber(
    prefix: string,
    periodId: string,
  ): Promise<string> {
    const period = await accounting.findPeriodById(periodId);
    if (period === undefined) {
      throw new TaxDeclarationNotFoundError(periodId);
    }
    const year = period.startDate.slice(0, 4);
    const acquired = await accounting.acquireNumber({
      docType: "tax_declaration",
      branchId: null,
      periodKey: year,
      format: `${prefix}-{YYYY}-{SEQ:4}`,
      prefix,
      year,
    });
    return acquired.number;
  }

  async list(filter?: { taxKind?: string; status?: string }): Promise<store.TaxDeclarationRow[]> {
    return store.listDeclarations(filter);
  }

  async get(id: string): Promise<store.TaxDeclarationRow> {
    return this.requireDeclaration(id);
  }

  /**
   * THE ZAKAT WORKSHEET (X-06): the KSA base computation from the GL's
   * own reads through the dual-book ZAKAT register (the declared base)
   * + the tenant adjustments → the ZAKAT declaration row (DRAFT with
   * the computed figures). The KSA worksheet's jurisdiction is SA — the
   * typed floor (X-06's own scope; other jurisdictions' Zakat-analogues
   * are out of scope, never a silent default).
   */
  async createZakatWorksheet(
    actorId: string | null,
    input: {
      fiscalPeriodId: string;
      adjustments?: readonly { amount: string; description?: string | null }[];
    },
  ): Promise<store.TaxDeclarationRow> {
    const period = await accounting.findPeriodById(input.fiscalPeriodId);
    if (period === undefined) {
      throw new TaxDeclarationNotFoundError(input.fiscalPeriodId);
    }
    // THE DUAL-BOOK ZAKAT READ (the W-58 ruling (د)'s clause): the IFRS
    // base entries + the book's tenant-authored reconciling entries —
    // the worksheet's basis reads through the journal store's own read.
    const figures = await journal.trialBalances({
      fromDate: period.startDate,
      toDate: period.endDate,
      book: { kind: "ZAKAT" },
    });
    let base = new Decimal(0);
    for (const figure of figures) {
      if (figure.type === "REVENUE") {
        base = base.plus(new Decimal(figure.credit)).minus(new Decimal(figure.debit));
      } else if (figure.type === "EXPENSE") {
        // The P&L direction: an expense REDUCES the base (never the
        // net-worth direction — the same law the CIT fold carries).
        base = base.minus(new Decimal(figure.debit)).plus(new Decimal(figure.credit));
      }
    }
    let adjustments = new Decimal(0);
    for (const adjustment of input.adjustments ?? []) {
      adjustments = adjustments.plus(new Decimal(adjustment.amount));
    }
    const finalBase = base.plus(adjustments);
    const declarationNo = await this.acquireNumber("ZKT", period.id);
    const declaration = await store.insertDeclaration({
      declarationNo,
      taxKind: "ZAKAT",
      jurisdiction: "SA",
      fiscalPeriodId: period.id,
      baseAmount: base.toFixed(4),
      adjustmentsAmount: adjustments.toFixed(4),
      finalBaseAmount: finalBase.toFixed(4),
      provisionRunId: null,
      description: "Zakat worksheet (the KSA base — the dual-book ZAKAT register's own reads)",
      descriptionAr: "ورقة عمل الزكاة (وعاء المملكة من سجل الأساس المزدوج)",
      createdBy: actorId,
    });
    await accounting.bindNumberAssignment(DECLARATION_DOC_TYPE, declarationNo, declaration.id);
    await this.audit.record({
      action: "tax.zakat_worksheet_created",
      entityType: "tax_declaration",
      entityId: declaration.id,
      actorId: actorId ?? undefined,
      after: { declarationNo, base: declaration.baseAmount, finalBase: declaration.finalBaseAmount },
    });
    return declaration;
  }

  /**
   * THE CIT DECLARATION (the CIT⇔run-link law): the CIT declaration
   * derives from a POSTED provision run (0147's own floor — the CHECK
   * demands the link; the service demands the run be POSTED).
   */
  async createCitDeclaration(
    actorId: string | null,
    input: { provisionRunId: string; description?: string | null },
  ): Promise<store.TaxDeclarationRow> {
    const run = await provisionStore.findRunById(input.provisionRunId);
    if (run === undefined || run.status !== "POSTED") {
      throw new CitRunLinkError({
        runId: input.provisionRunId,
        runStatus: run?.status ?? "NOT_FOUND",
      });
    }
    const declarationNo = await this.acquireNumber("CIT", run.fiscalPeriodId);
    const declaration = await store.insertDeclaration({
      declarationNo,
      taxKind: "CIT",
      jurisdiction: run.jurisdiction,
      fiscalPeriodId: run.fiscalPeriodId,
      baseAmount: run.computedBase,
      adjustmentsAmount: "0.0000",
      finalBaseAmount: run.computedBase,
      provisionRunId: run.id,
      description: input.description ?? `CIT declaration — provision run ${run.runNo}`,
      descriptionAr: input.description ?? `إقرار ضريبة أرباح الشركات — دورة الاحتياطي ${run.runNo}`,
      createdBy: actorId,
    });
    await accounting.bindNumberAssignment(DECLARATION_DOC_TYPE, declarationNo, declaration.id);
    await this.audit.record({
      action: "tax.cit_declaration_created",
      entityType: "tax_declaration",
      entityId: declaration.id,
      actorId: actorId ?? undefined,
      after: { declarationNo, provisionRun: run.runNo, finalBase: declaration.finalBaseAmount },
    });
    return declaration;
  }

  /**
   * THE EXCISE DECLARATION FEED (X-04): the ACTIVE excise positions'
   * own aggregation for a jurisdiction — the register feeds the
   * declaration (the positions' rates + windows, never a recomputed
   * tax law).
   */
  async createExciseDeclaration(
    actorId: string | null,
    input: { fiscalPeriodId: string; jurisdiction: string },
  ): Promise<store.TaxDeclarationRow> {
    const period = await accounting.findPeriodById(input.fiscalPeriodId);
    if (period === undefined) {
      throw new TaxDeclarationNotFoundError(input.fiscalPeriodId);
    }
    const positions = (await store.listExcisePositions()).filter(
      (position) =>
        position.status === "ACTIVE" &&
        position.jurisdiction === input.jurisdiction &&
        position.effectiveFrom <= period.endDate &&
        (position.effectiveTo === null || position.effectiveTo >= period.startDate),
    );
    const base = positions.reduce(
      (sum, position) => sum.plus(new Decimal(position.rate)),
      new Decimal(0),
    );
    const declarationNo = await this.acquireNumber("EXC", period.id);
    const declaration = await store.insertDeclaration({
      declarationNo,
      taxKind: "EXCISE",
      jurisdiction: input.jurisdiction,
      fiscalPeriodId: period.id,
      baseAmount: base.toFixed(4),
      adjustmentsAmount: "0.0000",
      finalBaseAmount: base.toFixed(4),
      provisionRunId: null,
      description: `Excise declaration — ${positions.length} live position(s)`,
      descriptionAr: `إقرار الضريبة الانتقائية — ${positions.length} مركزًا قائمًا`,
      createdBy: actorId,
    });
    await accounting.bindNumberAssignment(DECLARATION_DOC_TYPE, declarationNo, declaration.id);
    await this.audit.record({
      action: "tax.excise_declaration_created",
      entityType: "tax_declaration",
      entityId: declaration.id,
      actorId: actorId ?? undefined,
      after: { declarationNo, positions: positions.length, jurisdiction: input.jurisdiction },
    });
    return declaration;
  }

  /**
   * THE STAMP DECLARATION FEED (X-05): the ACTIVE stamp registers' own
   * aggregation — the ad-valorem rates + the fixed amounts (the XOR
   * law's two shapes summed as the register's own figures).
   */
  async createStampDeclaration(
    actorId: string | null,
    input: { fiscalPeriodId: string; jurisdiction: string },
  ): Promise<store.TaxDeclarationRow> {
    const period = await accounting.findPeriodById(input.fiscalPeriodId);
    if (period === undefined) {
      throw new TaxDeclarationNotFoundError(input.fiscalPeriodId);
    }
    const registers = (await store.listStampRegisters()).filter(
      (register) =>
        register.status === "ACTIVE" &&
        register.jurisdiction === input.jurisdiction &&
        register.effectiveFrom <= period.endDate &&
        (register.effectiveTo === null || register.effectiveTo >= period.startDate),
    );
    const base = registers.reduce((sum, register) => {
      const figure = register.rate !== null ? register.rate : register.fixedAmount ?? "0.0000";
      return sum.plus(new Decimal(figure));
    }, new Decimal(0));
    const declarationNo = await this.acquireNumber("STP", period.id);
    const declaration = await store.insertDeclaration({
      declarationNo,
      taxKind: "STAMP",
      jurisdiction: input.jurisdiction,
      fiscalPeriodId: period.id,
      baseAmount: base.toFixed(4),
      adjustmentsAmount: "0.0000",
      finalBaseAmount: base.toFixed(4),
      provisionRunId: null,
      description: `Stamp duty declaration — ${registers.length} active register(s)`,
      descriptionAr: `إقرار رسوم الدمغة — ${registers.length} سجلًا نشطًا`,
      createdBy: actorId,
    });
    await accounting.bindNumberAssignment(DECLARATION_DOC_TYPE, declarationNo, declaration.id);
    await this.audit.record({
      action: "tax.stamp_declaration_created",
      entityType: "tax_declaration",
      entityId: declaration.id,
      actorId: actorId ?? undefined,
      after: { declarationNo, registers: registers.length, jurisdiction: input.jurisdiction },
    });
    return declaration;
  }

  /**
   * PREPARE (DRAFT → PREPARED): the module's OWN transition first (the
   * vocabulary law), then the WorkflowGateway's submit hook (the
   * `tax_declaration` trigger — the 0154 widening's own member; the
   * approval gate opens BEFORE the FILED hop per D-07's law).
   */
  async prepare(actorId: string | null, id: string): Promise<store.TaxDeclarationRow> {
    const declaration = await this.requireDeclaration(id);
    this.requireMutable(declaration);
    if (declaration.status !== "DRAFT") {
      throw new TaxDeclarationStateError({
        declarationId: id,
        from: declaration.status,
        to: "PREPARED",
      });
    }
    const updated = await store.updateDeclarationStatus(id, "PREPARED");
    const verdict = await onDocumentSubmitted({
      triggerEntity: "tax_declaration",
      documentId: id,
      actorId,
    });
    await this.audit.record({
      action: "tax.declaration_prepared",
      entityType: "tax_declaration",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "DRAFT" },
      after: { status: "PREPARED", chainOpened: verdict.chainOpened },
    });
    return updated!;
  }

  /**
   * VERIFY (PREPARED → VERIFIED): the chain verdict routes — mid-chain
   * the declaration STAYS PREPARED (the step approval landed inside this
   * act's envelope; the typed WORKFLOW_CHAIN_STEPS_REMAIN surfaces);
   * completed (or no chain — the legacy path) the VERIFIED transition
   * lands directly.
   */
  async verify(
    actorId: string | null,
    id: string,
    comment?: string | null,
  ): Promise<store.TaxDeclarationRow> {
    const declaration = await this.requireDeclaration(id);
    this.requireMutable(declaration);
    if (declaration.status !== "PREPARED") {
      throw new TaxDeclarationStateError({
        declarationId: id,
        from: declaration.status,
        to: "VERIFIED",
      });
    }
    const verdict = await recordApprovalThroughChain({
      triggerEntity: "tax_declaration",
      documentId: id,
      actorId,
      comment: comment ?? null,
    });
    if (verdict.chainOpened && !verdict.completed) {
      return declaration; // the mid-chain shape (the FX precedent verbatim)
    }
    const updated = await store.updateDeclarationStatus(id, "VERIFIED");
    await this.audit.record({
      action: "tax.declaration_verified",
      entityType: "tax_declaration",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "PREPARED" },
      after: { status: "VERIFIED", throughChain: verdict.chainOpened },
    });
    return updated!;
  }

  /** REJECT (PREPARED → DRAFT): the chain's terminal rejection mirrors
   * the module's verdict — the declaration returns to DRAFT (the
   * worksheet's own correction window re-opens). */
  async reject(actorId: string | null, id: string, reason: string): Promise<store.TaxDeclarationRow> {
    const declaration = await this.requireDeclaration(id);
    this.requireMutable(declaration);
    if (declaration.status !== "PREPARED") {
      throw new TaxDeclarationStateError({
        declarationId: id,
        from: declaration.status,
        to: "DRAFT",
      });
    }
    await recordRejectionThroughChain({
      triggerEntity: "tax_declaration",
      documentId: id,
      actorId,
      comment: reason,
    });
    const updated = await store.updateDeclarationStatus(id, "DRAFT");
    await this.audit.record({
      action: "tax.declaration_rejected",
      entityType: "tax_declaration",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "PREPARED" },
      after: { status: "DRAFT", reason },
    });
    return updated!;
  }

  /**
   * FILE (VERIFIED → FILED — the human act): the filing reference is
   * mandatory (the platform reports, humans file). INV-039's terminal
   * window opens here — once FILED the declaration is immutable.
   */
  async file(
    actorId: string | null,
    id: string,
    input: { filingReference: string },
  ): Promise<store.TaxDeclarationRow> {
    const declaration = await this.requireDeclaration(id);
    this.requireMutable(declaration);
    if (declaration.status !== "VERIFIED") {
      throw new TaxDeclarationStateError({
        declarationId: id,
        from: declaration.status,
        to: "FILED",
      });
    }
    const updated = await store.stampDeclarationFiled({
      id,
      filedBy: actorId,
      filingReference: input.filingReference,
    });
    await this.audit.record({
      action: "tax.declaration_filed",
      entityType: "tax_declaration",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "VERIFIED" },
      after: { status: "FILED", filingReference: input.filingReference },
    });
    return updated!;
  }

  /** ARCHIVE (FILED → ARCHIVED — the terminal hop). */
  async archive(actorId: string | null, id: string): Promise<store.TaxDeclarationRow> {
    const declaration = await this.requireDeclaration(id);
    if (declaration.status !== "FILED") {
      throw new TaxDeclarationStateError({
        declarationId: id,
        from: declaration.status,
        to: "ARCHIVED",
      });
    }
    const updated = await store.stampDeclarationArchived({ id, archivedBy: actorId });
    await this.audit.record({
      action: "tax.declaration_archived",
      entityType: "tax_declaration",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "FILED" },
      after: { status: "ARCHIVED" },
    });
    return updated!;
  }

  // -- the excise positions register (X-04) ----------------------------------------

  async listExcisePositions(): Promise<store.ExcisePositionRow[]> {
    return store.listExcisePositions();
  }

  async registerExcisePosition(
    actorId: string | null,
    input: {
      itemId: string;
      jurisdiction: string;
      rate: string;
      effectiveFrom: string;
      effectiveTo?: string | null;
      description?: string | null;
      descriptionAr?: string | null;
    },
  ): Promise<store.ExcisePositionRow> {
    const item = await items.findItemById(input.itemId);
    if (item === undefined) {
      throw new ExcisePositionError(`the excise item ${input.itemId} does not exist in this tenant`);
    }
    const existing = (await store.listExcisePositions()).filter(
      (position) =>
        position.status === "ACTIVE" &&
        position.itemId === input.itemId &&
        position.jurisdiction === input.jurisdiction,
    );
    if (existing.length > 0) {
      throw new ExcisePositionError(
        `a live position already stands on this (item, jurisdiction) — deactivate it first (the one-live-position floor)`,
      );
    }
    const year = input.effectiveFrom.slice(0, 4);
    const acquired = await accounting.acquireNumber({
      docType: "excise_position",
      branchId: null,
      periodKey: year,
      format: "EXC-{YYYY}-{SEQ:4}",
      prefix: "EXC",
      year,
    });
    const position = await store.insertExcisePosition({
      positionNo: acquired.number,
      itemId: input.itemId,
      jurisdiction: input.jurisdiction,
      rate: input.rate,
      effectiveFrom: input.effectiveFrom,
      effectiveTo: input.effectiveTo ?? null,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: actorId,
    });
    await accounting.bindNumberAssignment("excise_position", acquired.number, position.id);
    await this.audit.record({
      action: "tax.excise_position_registered",
      entityType: "excise_position",
      entityId: position.id,
      actorId: actorId ?? undefined,
      after: { positionNo: position.positionNo, jurisdiction: position.jurisdiction },
    });
    return position;
  }

  async deactivateExcisePosition(actorId: string | null, id: string): Promise<store.ExcisePositionRow> {
    const updated = await store.deactivateExcisePosition(id);
    if (updated === undefined) {
      throw new TaxDeclarationNotFoundError(id);
    }
    await this.audit.record({
      action: "tax.excise_position_deactivated",
      entityType: "excise_position",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { status: "INACTIVE" },
    });
    return updated;
  }

  // -- the stamp duty registers (X-05) --------------------------------------------

  async listStampRegisters(): Promise<store.StampRegisterRow[]> {
    return store.listStampRegisters();
  }

  async registerStampDuty(
    actorId: string | null,
    input: {
      documentKind: string;
      jurisdiction: string;
      rate?: string | null;
      fixedAmount?: string | null;
      effectiveFrom: string;
      effectiveTo?: string | null;
      description?: string | null;
      descriptionAr?: string | null;
    },
  ): Promise<store.StampRegisterRow> {
    // THE XOR LAW (exactly one shape — never both, never neither).
    if ((input.rate ?? null) === null && (input.fixedAmount ?? null) === null) {
      throw new StampRegisterError(
        "the stamp duty carries either the ad-valorem rate OR the fixed amount — neither is refused (the XOR law)",
      );
    }
    if ((input.rate ?? null) !== null && (input.fixedAmount ?? null) !== null) {
      throw new StampRegisterError(
        "the stamp duty carries exactly ONE shape — the ad-valorem rate OR the fixed amount, never both (the XOR law)",
      );
    }
    const year = input.effectiveFrom.slice(0, 4);
    const acquired = await accounting.acquireNumber({
      docType: "stamp_register",
      branchId: null,
      periodKey: year,
      format: "STP-{YYYY}-{SEQ:4}",
      prefix: "STP",
      year,
    });
    const register = await store.insertStampRegister({
      registerNo: acquired.number,
      documentKind: input.documentKind,
      jurisdiction: input.jurisdiction,
      rate: input.rate ?? null,
      fixedAmount: input.fixedAmount ?? null,
      effectiveFrom: input.effectiveFrom,
      effectiveTo: input.effectiveTo ?? null,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: actorId,
    });
    await accounting.bindNumberAssignment("stamp_register", acquired.number, register.id);
    await this.audit.record({
      action: "tax.stamp_register_created",
      entityType: "stamp_duty_register",
      entityId: register.id,
      actorId: actorId ?? undefined,
      after: { registerNo: register.registerNo, documentKind: register.documentKind },
    });
    return register;
  }

  async deactivateStampRegister(actorId: string | null, id: string): Promise<store.StampRegisterRow> {
    const updated = await store.deactivateStampRegister(id);
    if (updated === undefined) {
      throw new TaxDeclarationNotFoundError(id);
    }
    await this.audit.record({
      action: "tax.stamp_register_deactivated",
      entityType: "stamp_duty_register",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { status: "INACTIVE" },
    });
    return updated;
  }
}
