import { Inject, Injectable } from "@nestjs/common";

import { readEffectiveSetting } from "../../../infra/settings/setting-reader";
import { AuditService } from "../../audit/api/audit";
import { onDocumentCancelled, onDocumentSubmitted, recordApprovalThroughChain, recordRejectionThroughChain } from "../../workflow/infrastructure/workflow-gateway";
import {
  FxRevaluationDisabledError,
  FxRunG68RefusedError,
  FxRunNoNextPeriodError,
  FxRunNotFoundError,
  FxRunPeriodRateMissingError,
  FxRunStateError,
} from "../domain/accounting-errors";
import {
  buildReversalPair,
  buildRunJournal,
  computeUnrealized,
  hedgeOffsetFor,
  type RevaluationLineFigures,
} from "../domain/fx-revaluation-math";
import * as store from "../infrastructure/accounting.store";
import * as fxStore from "../infrastructure/fx-revaluation.store";
import { PostingService } from "./posting-service";
import type { JournalLineSpec } from "../domain/posting-engine/journal-spec";

/**
 * PHASE-053 (W-54 — T-05, A-03/D-07, G-68): THE FX REVALUATION RUN
 * SERVICE — the run lifecycle (DRAFT → the approval gate through the
 * WorkflowGateway binding, D-10 → APPROVED → POSTED) + the per-account
 * unrealized computation by currency at the period-end rates (the
 * delivered FX core's own rows — fail-closed on a missing rate, never a
 * fabricated one) + G-68's balancing journal through the REAL posting
 * engine (the golden rules; the source key fx_revaluation:{run}:post)
 * + THE AUTO-REVERSAL PAIR in the next period (the fold's inverted
 * journal, the reversal_of linkage stamped without flipping the
 * original — the run table's reversal_entry_id is the run's own record)
 * + the hedge contracts' netting (the per-currency offset recorded on
 * the run's lines — the run's reported net unrealized per currency =
 * the positions' Σ + the hedge offset; the posted journal carries the
 * position adjustments, the 0134 register is the hedge's own record)
 * + the exposure read.
 *
 * THE DEFAULT-OFF POLICY (the G-19 law preserved): the settings key
 * `accounting.fx_revaluation_enabled` fail-closed false — the create
 * AND post paths both gate on it (typed FX_REVALUATION_DISABLED); a
 * tenant's enablement is tenant DATA, never a seed.
 */

const SOURCE_DOC_TYPE = "fx_revaluation";

@Injectable()
export class FxRevaluationService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    private readonly posting: PostingService,
  ) {}

  private async requireEnabled(): Promise<void> {
    const enabled = await readEffectiveSetting<boolean>("accounting.fx_revaluation_enabled");
    if (!enabled) {
      throw new FxRevaluationDisabledError();
    }
  }

  private async requireRun(id: string): Promise<fxStore.RevaluationRunRow> {
    const run = await fxStore.findRunById(id);
    if (run === undefined) {
      throw new FxRunNotFoundError(id);
    }
    return run;
  }

  /** The run's own period (the fiscal_periods row). */
  private async requirePeriod(periodId: string) {
    const period = await store.findPeriodById(periodId);
    if (period === undefined) {
      throw new FxRunNotFoundError(periodId);
    }
    return period;
  }

  /**
   * CREATE (DRAFT): the default-OFF gate + the one-run-per-period floor
   * (typed BEFORE the SQL) + THE COMPUTATION — every postable
   * foreign-currency account's carried position revalued at the
   * period-end rate (the fold's own math; zero deltas omitted — the
   * honest omission) + the ACTIVE hedges' per-currency offset recorded
   * on the currency's lines.
   */
  async create(
    actorId: string | null,
    input: { fiscalPeriodId: string; description?: string | null; descriptionAr?: string | null },
  ): Promise<{ run: fxStore.RevaluationRunRow; lines: fxStore.RevaluationLineRow[] }> {
    await this.requireEnabled();
    const period = await this.requirePeriod(input.fiscalPeriodId);
    // ONE RUN PER PERIOD (typed ahead of the partial unique).
    const existing = await fxStore.listRuns();
    if (existing.some((run) => run.fiscalPeriodId === input.fiscalPeriodId && run.status !== "CANCELLED")) {
      throw new FxRunStateError({
        runId: input.fiscalPeriodId,
        from: "PERIOD",
        to: "RUN",
        reason: "a live run already stands on this period (one run per period — a correction is a new period's run)",
      });
    }
    const { ownTenantBaseCurrency } = await import("../../../infra/settings/setting-reader");
    const base = await ownTenantBaseCurrency();
    const positions = await fxStore.foreignPositions(base);
    const hedges = (await fxStore.listHedges()).filter((hedge) => hedge.status === "ACTIVE");
    const year = period.startDate.slice(0, 4);
    const acquired = await store.acquireNumber({
      docType: "fx_revaluation_run",
      branchId: null,
      periodKey: year,
      format: "FXR-{YYYY}-{SEQ:4}",
      prefix: "FXR",
      year,
    });
    const run = await fxStore.insertRun({
      runNo: acquired.number,
      runDate: period.endDate,
      fiscalPeriodId: period.id,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: actorId,
    });
    // THE COMPUTATION: per position the fold's math at the period-end
    // rate (fail-closed on a missing rate row).
    for (const position of positions) {
      const rateRow = await store.findRateForDate(position.currencyCode, period.endDate);
      if (rateRow === undefined) {
        await fxStore.deleteRunLines(run.id);
        throw new FxRunPeriodRateMissingError(position.currencyCode, period.endDate);
      }
      const bookRate = divide4dp(position.balanceBase, position.balanceForeign);
      if (bookRate === null) {
        continue;
      }
      const figures = computeUnrealized({
        accountId: position.accountId,
        currencyCode: position.currencyCode,
        balanceBase: `${position.balanceBase}`,
        bookRate,
        periodEndRate: rateRow.rate,
      });
      if (figures.unrealizedSigned === "0.0000" || figures.unrealizedSigned === "-0.0000") {
        continue; // the honest omission (the line floor demands > 0)
      }
      const offset = hedgeOffsetFor(
        hedges.map((hedge) => ({
          currencyCode: hedge.currencyCode,
          notionalAmount: hedge.notionalAmount,
          direction: hedge.direction === "SHORT" ? "SHORT" : "LONG",
          rate: hedge.rate,
        })),
        position.currencyCode,
        rateRow.rate,
      );
      await fxStore.insertRunLine({
        runId: run.id,
        accountId: position.accountId,
        currencyCode: position.currencyCode,
        balanceBase: `${position.balanceBase}`,
        rate: rateRow.rate,
        revaluedBase: figures.revaluedBase,
        unrealizedBase: figures.unrealizedSigned.replace("-", ""),
        unrealizedDirection: figures.unrealizedSigned.startsWith("-") ? "CREDIT" : "DEBIT",
        hedgeOffsetBase: offset,
      });
    }
    await store.bindNumberAssignment("fx_revaluation_run", acquired.number, run.id);
    const lines = await fxStore.listRunLines(run.id);
    await this.audit.record({
      action: "accounting.fx_revaluation_run_created",
      entityType: "fx_revaluation_run",
      entityId: run.id,
      actorId: actorId ?? undefined,
      after: { runNo: run.runNo, period: period.id, lines: lines.length },
    });
    return { run, lines };
  }

  async get(id: string): Promise<{ run: fxStore.RevaluationRunRow; lines: fxStore.RevaluationLineRow[] }> {
    const run = await this.requireRun(id);
    return { run, lines: await fxStore.listRunLines(run.id) };
  }

  async list(): Promise<fxStore.RevaluationRunRow[]> {
    return fxStore.listRuns();
  }

  /** SUBMIT (DRAFT → PENDING_APPROVAL): the module's OWN transition
   * first (the vocabulary law), then the WorkflowGateway's submit hook
   * (the fx_revaluation_run trigger — the 0136 widening's own member). */
  async submit(actorId: string | null, id: string): Promise<fxStore.RevaluationRunRow> {
    const run = await this.requireRun(id);
    if (run.status !== "DRAFT") {
      throw new FxRunStateError({ runId: id, from: run.status, to: "PENDING_APPROVAL" });
    }
    const updated = await fxStore.updateRunStatus(id, "PENDING_APPROVAL");
    const verdict = await onDocumentSubmitted({
      triggerEntity: "fx_revaluation_run",
      documentId: id,
      actorId,
    });
    await this.audit.record({
      action: "accounting.fx_revaluation_run_submitted",
      entityType: "fx_revaluation_run",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "DRAFT" },
      after: { status: "PENDING_APPROVAL", chainOpened: verdict.chainOpened },
    });
    return updated!;
  }

  /** APPROVE (PENDING_APPROVAL → APPROVED): the chain verdict routes —
   * mid-chain the run STAYS (the typed WORKFLOW_CHAIN_STEPS_REMAIN
   * surfaces; the step approval landed inside this act's envelope);
   * completed (or no chain — the legacy path) the APPROVED transition
   * lands directly (the post-completion re-entry's own law). */
  async approve(actorId: string | null, id: string, comment?: string | null): Promise<fxStore.RevaluationRunRow> {
    const run = await this.requireRun(id);
    if (run.status !== "PENDING_APPROVAL") {
      throw new FxRunStateError({ runId: id, from: run.status, to: "APPROVED" });
    }
    const verdict = await recordApprovalThroughChain({
      triggerEntity: "fx_revaluation_run",
      documentId: id,
      actorId,
      comment: comment ?? null,
    });
    if (verdict.chainOpened && !verdict.completed) {
      // THE MID-CHAIN SHAPE (the journal precedent verbatim): the
      // approval LANDED on the chain's current step (committed inside
      // this act's own envelope); the run's own verdict is NOT yet due —
      // the row returns unchanged (the chain's step stamp + audit + the
      // timeline are the approval's proof, never a silent no-op).
      return run;
    }
    const updated = await fxStore.updateRunStatus(id, "APPROVED");
    await this.audit.record({
      action: "accounting.fx_revaluation_run_approved",
      entityType: "fx_revaluation_run",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "PENDING_APPROVAL" },
      after: { status: "APPROVED", throughChain: verdict.chainOpened, chainSteps: verdict.completedSteps },
    });
    return updated!;
  }

  /** REJECT (PENDING_APPROVAL → CANCELLED): the chain's terminal
   * rejection mirrors the module's own verdict — the run is CANCELLED
   * (the one-run-per-period slot freed; a correction is a new run). */
  async reject(actorId: string | null, id: string, reason: string): Promise<fxStore.RevaluationRunRow> {
    const run = await this.requireRun(id);
    if (run.status !== "PENDING_APPROVAL") {
      throw new FxRunStateError({ runId: id, from: run.status, to: "CANCELLED" });
    }
    await recordRejectionThroughChain({
      triggerEntity: "fx_revaluation_run",
      documentId: id,
      actorId,
      comment: reason,
    });
    const updated = await fxStore.updateRunStatus(id, "CANCELLED");
    await this.audit.record({
      action: "accounting.fx_revaluation_run_rejected",
      entityType: "fx_revaluation_run",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: "PENDING_APPROVAL" },
      after: { status: "CANCELLED", reason },
    });
    return updated!;
  }

  /** CANCEL (DRAFT/PENDING_APPROVAL → CANCELLED): the engine mirrors the
   * module's verdict (an ACTIVE chain cancels with it). */
  async cancel(actorId: string | null, id: string): Promise<fxStore.RevaluationRunRow> {
    const run = await this.requireRun(id);
    if (run.status !== "DRAFT" && run.status !== "PENDING_APPROVAL" && run.status !== "APPROVED") {
      throw new FxRunStateError({ runId: id, from: run.status, to: "CANCELLED" });
    }
    await onDocumentCancelled({
      triggerEntity: "fx_revaluation_run",
      documentId: id,
      actorId,
      reason: "run cancelled",
    });
    const updated = await fxStore.updateRunStatus(id, "CANCELLED");
    await this.audit.record({
      action: "accounting.fx_revaluation_run_cancelled",
      entityType: "fx_revaluation_run",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { status: run.status },
      after: { status: "CANCELLED" },
    });
    return updated!;
  }

  /**
   * POST (APPROVED → POSTED): G-68's journal through the REAL posting
   * engine (the golden rules; base currency; the period's own window) +
   * THE AUTO-REVERSAL PAIR in the NEXT period (the fold's inverted
   * journal, the reversal_of linkage) — the POSTED floor lands the run's
   * journal + its reversal + the reversal period TOGETHER.
   */
  async post(actorId: string | null, id: string): Promise<fxStore.RevaluationRunRow> {
    await this.requireEnabled();
    const run = await this.requireRun(id);
    if (run.status !== "APPROVED") {
      throw new FxRunStateError({ runId: id, from: run.status, to: "POSTED" });
    }
    const lines = await fxStore.listRunLines(run.id);
    const figures: RevaluationLineFigures[] = lines.map((line) => ({
      accountId: line.accountId,
      currencyCode: line.currencyCode,
      revaluedBase: line.revaluedBase,
      unrealizedSigned:
        line.unrealizedDirection === "CREDIT" ? `-${line.unrealizedBase}` : line.unrealizedBase,
    }));
    const gainMapping = await store.findActivePurpose("FX_GAIN");
    const lossMapping = await store.findActivePurpose("FX_LOSS");
    if (gainMapping === undefined || lossMapping === undefined) {
      throw new FxRunStateError({
        runId: id,
        from: "APPROVED",
        to: "POSTED",
        reason: "the FX_GAIN/FX_LOSS purposes are unmapped (CHART_OF_ACCOUNTS §2 — fail-closed, no fallback)",
      });
    }
    const { journal, refusal } = buildRunJournal(figures, gainMapping.accountId, lossMapping.accountId);
    if (refusal !== null) {
      throw new FxRunG68RefusedError(refusal.debitTotal, refusal.creditTotal);
    }
    // THE NEXT PERIOD (the auto-reversal's landing window).
    const period = await this.requirePeriod(run.fiscalPeriodId);
    const allPeriods = await store.listPeriods();
    const next = allPeriods
      .filter((candidate) => candidate.kind === "REGULAR" && candidate.startDate > period.endDate)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
    if (next === undefined) {
      throw new FxRunNoNextPeriodError(period.endDate);
    }
    const { ownTenantBaseCurrency } = await import("../../../infra/settings/setting-reader");
    const base = await ownTenantBaseCurrency();
    const runJournal = await this.posting.post(
      {
        source: { docType: SOURCE_DOC_TYPE, docId: run.id, operation: "post" },
        entryDate: run.runDate,
        fiscalPeriodId: run.fiscalPeriodId,
        description: {
          en: `FX revaluation run ${run.runNo}`,
          ar: `دورة إعادة تقييم العملات ${run.runNo}`,
        },
        currency: base,
        lines: journal.map((line): JournalLineSpec => ({
          accountId: line.accountId,
          direction: line.direction,
          amount: line.amountBase,
          memo: { en: line.memo, ar: line.memo },
        })),
      },
      { postedBy: actorId },
    );
    // THE AUTO-REVERSAL PAIR: the fold's inverted journal in the NEXT
    // period — the reversal_of linkage stamped WITHOUT flipping the
    // original (the run's own paired entry, never an INV-014 reversal).
    const reversal = await this.posting.post(
      {
        source: { docType: SOURCE_DOC_TYPE, docId: run.id, operation: "reverse" },
        entryDate: next.startDate,
        fiscalPeriodId: next.id,
        description: {
          en: `FX revaluation auto-reversal — run ${run.runNo}`,
          ar: `العكس التلقائي لإعادة التقييم — الدورة ${run.runNo}`,
        },
        currency: base,
        lines: buildReversalPair(journal).map((line): JournalLineSpec => ({
          accountId: line.accountId,
          direction: line.direction,
          amount: line.amountBase,
          memo: { en: line.memo, ar: line.memo },
        })),
      },
      { postedBy: actorId, reversalOfId: runJournal.journalEntryId },
    );
    // THE POSTED FLOOR: the journal + the reversal + the period TOGETHER.
    const updated = await fxStore.stampRunPosted({
      id: run.id,
      journalEntryId: runJournal.journalEntryId,
      reversalEntryId: reversal.journalEntryId,
      reversalPeriodId: next.id,
    });
    if (updated === undefined) {
      throw new FxRunStateError({ runId: id, from: "APPROVED", to: "POSTED", reason: "the concurrent post already landed" });
    }
    await this.audit.record({
      action: "accounting.fx_revaluation_run_posted",
      entityType: "fx_revaluation_run",
      entityId: run.id,
      actorId: actorId ?? undefined,
      before: { status: "APPROVED" },
      after: {
        status: "POSTED",
        journalEntryNo: runJournal.entryNo,
        reversalEntryNo: reversal.entryNo,
        reversalPeriod: next.id,
        lines: journal.length,
      },
    });
    return updated;
  }

  // -- the hedge contracts (S-19/DF-55) --------------------------------------

  async listHedges(): Promise<fxStore.HedgeRow[]> {
    return fxStore.listHedges();
  }

  async createHedge(
    actorId: string | null,
    input: {
      contractNo: string;
      currencyCode: string;
      notionalAmount: string;
      notionalBase: string;
      rate: string;
      direction: "LONG" | "SHORT";
      startDate: string;
      maturityDate: string;
      counterparty?: string | null;
    },
  ): Promise<fxStore.HedgeRow> {
    await this.requireEnabled();
    const hedge = await fxStore.insertHedge({ ...input, counterparty: input.counterparty ?? null, createdBy: actorId });
    await this.audit.record({
      action: "accounting.fx_hedge_created",
      entityType: "fx_hedge_contract",
      entityId: hedge.id,
      actorId: actorId ?? undefined,
      after: { contractNo: hedge.contractNo, currency: hedge.currencyCode, direction: hedge.direction },
    });
    return hedge;
  }

  async cancelHedge(actorId: string | null, id: string): Promise<fxStore.HedgeRow> {
    const updated = await fxStore.updateHedgeStatus(id, "CANCELLED", null);
    if (updated === undefined) {
      throw new FxRunNotFoundError(id);
    }
    await this.audit.record({
      action: "accounting.fx_hedge_cancelled",
      entityType: "fx_hedge_contract",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { status: "CANCELLED" },
    });
    return updated;
  }

  /** THE EXPOSURE READ: the per-currency carried positions + the ACTIVE
   * hedges' notional net + the period-end revaluation view (the report's
   * own substrate — read-only, the report-provenance law). */
  async exposure(): Promise<
    { currencyCode: string; positionBase: string; hedgeNotionalNet: string; accounts: number }[]
  > {
    const { ownTenantBaseCurrency } = await import("../../../infra/settings/setting-reader");
    const base = await ownTenantBaseCurrency();
    const positions = await fxStore.foreignPositions(base);
    const hedges = (await fxStore.listHedges()).filter((hedge) => hedge.status === "ACTIVE");
    const byCurrency = new Map<string, { positionBase: number; hedgeNet: number; accounts: number }>();
    for (const position of positions) {
      const bucket = byCurrency.get(position.currencyCode) ?? { positionBase: 0, hedgeNet: 0, accounts: 0 };
      bucket.positionBase += Number(position.balanceBase);
      bucket.accounts += 1;
      byCurrency.set(position.currencyCode, bucket);
    }
    for (const hedge of hedges) {
      const bucket = byCurrency.get(hedge.currencyCode) ?? { positionBase: 0, hedgeNet: 0, accounts: 0 };
      bucket.hedgeNet += hedge.direction === "LONG" ? Number(hedge.notionalBase) : -Number(hedge.notionalBase);
      byCurrency.set(hedge.currencyCode, bucket);
    }
    return [...byCurrency.entries()]
      .map(([currencyCode, bucket]) => ({
        currencyCode,
        positionBase: bucket.positionBase.toFixed(4),
        hedgeNotionalNet: bucket.hedgeNet.toFixed(4),
        accounts: bucket.accounts,
      }))
      .sort((a, b) => a.currencyCode.localeCompare(b.currencyCode));
  }
}

/** base/foreign to 4dp (the effective carried rate); null when the
 * foreign magnitude is zero (no position — the caller skips). */
function divide4dp(base: string, foreign: string): string | null {
  const b = Number(base);
  const f = Number(foreign);
  if (f === 0) {
    return null;
  }
  return (b / f).toFixed(4);
}
