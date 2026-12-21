import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import {
  AccrualPeriodAlreadyGeneratedError,
  AccrualReversalAlreadyPostedError,
  AccrualReversalOrphanedError,
  AccrualTemplateInputInvalidError,
  AccrualTemplateNotFoundError,
  AccrualTemplateStatusInvalidError,
} from "../domain/accrual/accrual-errors";
import {
  ACCRUAL_KINDS,
  ACCRUAL_SCHEDULE,
  accrualIsoDateFloor,
  monthWindowOf,
  nextMonthlyRun,
  nextPeriodFirstDay,
  periodKeyOf,
  priorMonthWindow,
  requireBalancedTemplateLines,
  reversalOperationOf,
  type AccrualTemplateLine,
} from "../domain/accrual/accrual-pair";
import type { JournalSpec, JournalLineSpec } from "../domain/posting-engine/journal-spec";
import * as accountingStore from "../infrastructure/accounting.store";
import * as journalStore from "../infrastructure/journal.store";
import * as store from "../infrastructure/accrual.store";
import { JournalService } from "./journal-service";
import { PostingService } from "./posting-service";

/**
 * PHASE-068 (W-324 — T-06, CR-44) · **THE ACCRUAL AUTO-REVERSAL ENGINE
 * (BR-119 anchored, D-06)** — the recurring_journals machinery EXTENDED
 * with the auto-reversal pair, never re-implemented:
 *
 * **THE FLOW**: an accrual template (a `recurring_journals` row carrying
 * the 0267 §3 columns — reversal_mode AT_CLOSE + accrual_kind) accrues
 * **AT CLOSE** — the accrual DRAFT lands through the STANDING recurring
 * generation machinery (`JournalService.create`, recurrence_id = the
 * template: the same draft act the standing generate-due run rides) —
 * then **rides the EXISTING approval path from DRAFT** (the standing
 * submit → approve → post lifecycle + the BR-034 policies; JOURNAL_RULES
 * §2's own law — generation creates DRAFTs only) — and its REVERSAL
 * posts **on the first day of the next period** through the STANDING
 * PostingService (D-04 — the posting-engine monopoly): the exact mirror
 * of the posted accrual (debits ↔ credits, Σ DR = Σ CR), the
 * `reversal_of` linkage stamped on both journals, the pair links stamped
 * on the template row (the 0267 §3 reversal_pair columns).
 *
 * **THE PAIR LAW (BR-119/D-06)**:
 * - the accrual leg generates exactly once per (template, period key) —
 *   the (template, period) draft scan + **THE NEXT-RUN CLAIM** (the
 *   guarded next_run advance — a concurrent double-fire's loser never
 *   matches twice: the graceful skip, the contract_invoices pattern on
 *   the standing register);
 * - the reversal leg posts exactly once — the engine's own INV-013
 *   source key `recurring_journal:{templateId}:reverse_{period}` is
 *   the leg's exactly-once record (the unique floor at the engine);
 * - **the reversal NEVER posts without its accrual** — the reversal act
 *   requires the accrual draft to have ridden the approval path to
 *   POSTED (postedJournalId ≠ null); the orphan is the typed
 *   ACCRUAL_REVERSAL_ORPHANED rejection;
 * - a replayed reversal run is the typed ACCRUAL_REVERSAL_ALREADY_POSTED
 *   rejection naming the standing journal.
 *
 * **THE TRIGGERS**: the close-run (accrue at close — the tenant + period
 * sweep, the same shape the standing generate-due run rides) + the
 * period-start reversal run (reverse on the first day of the next
 * period — the missed pairs stay caught by the through-history scan,
 * never stranded).
 */

/** The monthly period-key floor (the YYYY-MM shape — the run's scan key). */
function requirePeriodKey(periodKey: string): string {
  if (typeof periodKey !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodKey)) {
    throw new AccrualTemplateInputInvalidError(
      `the periodKey must be the monthly shape YYYY-MM — received ${String(periodKey)}`,
      { periodKey: String(periodKey) },
    );
  }
  return periodKey;
}

@Injectable()
export class AccrualService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    /** THE STANDING RECURRING MACHINERY — the accrual DRAFT lands through
     * the standing draft act (JournalService.create: the same create the
     * generate-due run rides); never re-implemented here. */
    private readonly journals: JournalService,
    /** THE STANDING ENGINE (D-04 — the posting-engine monopoly): the
     * reversal leg posts through the same engine every journal rides. */
    private readonly posting: PostingService,
  ) {}

  // -- the authoring + the register board -----------------------------------

  /**
   * **THE ACCRUAL-TEMPLATE AUTHORING ACT** — a standing recurring_journals
   * row carrying the auto-reversal pair columns: the MONTHLY cadence
   * (L1-05's own «monthly accrual templates» convention), the balanced
   * template lines (Σ DR = Σ CR — the mirror law's own floor: a balanced
   * accrual reverses to a balanced reversal BY CONSTRUCTION), and the
   * accrual-kind taxonomy (the 0267 CHECK vocabulary).
   */
  async author(
    actorId: string | null,
    input: {
      name: string;
      schedule: string;
      startDate: string;
      endDate?: string | null;
      nextRunDate: string;
      accrualKind: string;
      amountPolicy: string;
      lines: readonly AccrualTemplateLine[];
    },
  ): Promise<store.AccrualTemplateRow> {
    if (typeof input.name !== "string" || input.name.trim().length === 0 || input.name.length > 200) {
      throw new AccrualTemplateInputInvalidError("the name must be a 1…200 character string");
    }
    if (input.schedule !== ACCRUAL_SCHEDULE) {
      throw new AccrualTemplateInputInvalidError(
        `the accrual cadence is MONTHLY (the monthly accrual convention, L1-05) — received ${input.schedule}`,
        { schedule: input.schedule },
      );
    }
    if (!(ACCRUAL_KINDS as readonly string[]).includes(input.accrualKind)) {
      throw new AccrualTemplateInputInvalidError(
        `the accrualKind must be one of ${ACCRUAL_KINDS.join(" / ")} — received ${input.accrualKind}`,
        { accrualKind: input.accrualKind },
      );
    }
    if (input.amountPolicy !== "FIXED" && input.amountPolicy !== "RE_ENTER") {
      throw new AccrualTemplateInputInvalidError(
        "the amountPolicy must be FIXED or RE_ENTER (the standing recurring template vocabulary)",
        { amountPolicy: input.amountPolicy },
      );
    }
    accrualIsoDateFloor(input.startDate, "startDate");
    accrualIsoDateFloor(input.nextRunDate, "nextRunDate");
    if (input.nextRunDate < input.startDate) {
      throw new AccrualTemplateInputInvalidError(
        `the nextRunDate ${input.nextRunDate} precedes the startDate ${input.startDate}`,
        { nextRunDate: input.nextRunDate, startDate: input.startDate },
      );
    }
    if (input.endDate !== undefined && input.endDate !== null) {
      accrualIsoDateFloor(input.endDate, "endDate");
      if (input.endDate < input.startDate) {
        throw new AccrualTemplateInputInvalidError(
          `the validity window is inverted — endDate ${input.endDate} precedes startDate ${input.startDate}`,
          { startDate: input.startDate, endDate: input.endDate },
        );
      }
    }
    // **THE BALANCE FLOOR** — Σ DR = Σ CR EXACTLY (the mirror law).
    requireBalancedTemplateLines(input.lines);
    const created = await store.insertAccrualTemplate({
      name: input.name,
      template: { lines: input.lines, amountPolicy: input.amountPolicy },
      schedule: ACCRUAL_SCHEDULE,
      startDate: input.startDate,
      endDate: input.endDate ?? null,
      nextRunDate: input.nextRunDate,
      accrualKind: input.accrualKind,
    });
    await this.audit.record({
      action: "accounting.accrual_template_created",
      entityType: "recurring_journal",
      entityId: created.id,
      actorId: actorId ?? undefined,
      after: {
        name: created.name,
        accrualKind: created.accrualKind,
        schedule: created.schedule,
        nextRunDate: created.nextRunDate,
      },
    });
    return created;
  }

  /** The accrual register board — the AT_CLOSE walk (the close
   * checklist's own template register feed). */
  async board(filter: { status?: string }): Promise<store.AccrualTemplateRow[]> {
    if (
      filter.status !== undefined &&
      filter.status !== "" &&
      !["ACTIVE", "PAUSED"].includes(filter.status)
    ) {
      throw new AccrualTemplateInputInvalidError(
        `the status filter must be ACTIVE or PAUSED — received ${filter.status}`,
        { status: filter.status },
      );
    }
    return store.listAccrualTemplates({
      ...(filter.status === undefined || filter.status === "" ? {} : { status: filter.status }),
    });
  }

  // -- the accrual leg (accrue at close) --------------------------------------

  /** One accrual-leg verdict (the shared core the per-template act and
   * the close-run sweep both ride). */
  private async accrueOne(
    actorId: string | null,
    template: store.AccrualTemplateRow,
    period: { periodKey: string; periodStart: string; periodEnd: string },
  ): Promise<
    | { kind: "GENERATED"; draftId: string; entryDate: string }
    | { kind: "ALREADY"; draftId: string }
    | { kind: "RACED" }
    | { kind: "SKIPPED"; reason: string }
  > {
    // The template payload floors (the standing recurring shape).
    const payload = template.template as {
      lines?: AccrualTemplateLine[];
      amountPolicy?: string;
    };
    if (payload?.lines === undefined || payload.lines.length < 2) {
      return { kind: "SKIPPED", reason: "template invalid" };
    }
    // **THE (TEMPLATE, PERIOD) IDEMPOTENCE SCAN** — the standing draft
    // names the replay (BR-119's accrual leg): the scan precedes every
    // other floor so the replay always refuses typed naming its draft,
    // whichever guard (the next-run advance included) made it one.
    const standing = await store.findAccrualDraft(
      template.id,
      period.periodStart,
      period.periodEnd,
    );
    if (standing !== undefined) {
      return { kind: "ALREADY", draftId: standing.id };
    }
    // The due floor: the accrual act accrues THIS period — the
    // template's own next run must fall inside it.
    if (template.nextRunDate < period.periodStart || template.nextRunDate > period.periodEnd) {
      return {
        kind: "SKIPPED",
        reason: `the template's next run ${template.nextRunDate} does not fall within ${period.periodKey}`,
      };
    }
    // The period gate (the standing skip rule: a LOCKED period never
    // receives a new accrual draft).
    const fiscal = await accountingStore.findPeriodForDate(template.nextRunDate);
    if (fiscal === undefined || fiscal.status === "LOCKED") {
      return { kind: "SKIPPED", reason: "period locked or missing" };
    }
    // **THE NEXT-RUN CLAIM (the exactly-once gate)** — the guarded
    // next_run advance: only the caller holding the expected cursor
    // wins the period; a concurrent sibling's loser never matches
    // twice. The advance itself is the accrual family's own clipped
    // monthly cadence (nextMonthlyRun — exactly one accrual per
    // calendar month; the standing setUTCMonth helper's month-end
    // overflow disclosed in the domain's own comment).
    const advanced = nextMonthlyRun(template.nextRunDate);
    const claimed = await store.claimAccrualRun(template.id, template.nextRunDate, advanced);
    if (claimed === undefined) {
      return { kind: "RACED" };
    }
    // **THE DRAFT** — through the STANDING recurring machinery (the same
    // create act the standing generate-due run rides; the approval path
    // from DRAFT is the tenant's own standing lifecycle).
    const draft = await this.journals.create(actorId ?? "", {
      entryDate: template.nextRunDate,
      description: `Accrual: ${template.name}`,
      descriptionAr: `استحقاق: ${template.name}`,
      lines: payload.lines,
      recurrenceId: template.id,
    });
    await this.audit.record({
      action: "accounting.accrual_generated",
      entityType: "manual_journal",
      entityId: draft.id,
      actorId: actorId ?? undefined,
      after: {
        templateId: template.id,
        templateName: template.name,
        accrualKind: template.accrualKind,
        entryDate: template.nextRunDate,
        periodKey: period.periodKey,
        reversalScheduledFor: nextPeriodFirstDay(template.nextRunDate),
      },
    });
    return { kind: "GENERATED", draftId: draft.id, entryDate: template.nextRunDate };
  }

  /** **THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT** — the accrual DRAFT for
   * the period; the replay (an already-generated period) and the lost
   * concurrent claim are the typed BR-119 rejections; the locked-period
   * and not-due floors are the typed input refusals. */
  async generateAccrualForPeriod(
    actorId: string | null,
    templateId: string,
    periodKey: string,
  ): Promise<{ templateId: string; periodKey: string; draftId: string; entryDate: string; reversalScheduledFor: string }> {
    const key = requirePeriodKey(periodKey);
    const template = await store.findAccrualTemplateById(templateId);
    if (template === undefined) {
      throw new AccrualTemplateNotFoundError(templateId);
    }
    if (template.reversalMode !== "AT_CLOSE") {
      throw new AccrualTemplateInputInvalidError(
        `the recurring journal ${template.id} is not an accrual template (reversal_mode ${template.reversalMode} — the accrual family carries AT_CLOSE)`,
        { reversalMode: template.reversalMode },
      );
    }
    if (template.status !== "ACTIVE") {
      throw new AccrualTemplateStatusInvalidError(template.status, "THE CLOSE-RUN (the run scans ACTIVE templates)");
    }
    const period = monthWindowOf(key);
    const verdict = await this.accrueOne(actorId, template, { periodKey: key, ...period });
    if (verdict.kind === "ALREADY" || verdict.kind === "RACED") {
      // **THE BR-119 ACCRUAL-LEG REPLAY REJECTION** — the (template,
      // period) pair accrues exactly once.
      const standing =
        verdict.kind === "ALREADY"
          ? verdict.draftId
          : ((await store.findAccrualDraft(template.id, period.periodStart, period.periodEnd))?.id ?? null);
      throw new AccrualPeriodAlreadyGeneratedError({
        templateId,
        periodKey: key,
        draftId: standing,
      });
    }
    if (verdict.kind === "SKIPPED") {
      throw new AccrualTemplateInputInvalidError(
        `the accrual for ${key} of template ${template.name} cannot generate — ${verdict.reason}`,
        { templateId, periodKey: key, reason: verdict.reason },
      );
    }
    return {
      templateId,
      periodKey: key,
      draftId: verdict.draftId,
      entryDate: verdict.entryDate,
      reversalScheduledFor: nextPeriodFirstDay(verdict.entryDate),
    };
  }

  /** **THE CLOSE-RUN SWEEP (accrue at close)** — the tenant + period
   * run over every ACTIVE AT_CLOSE template due in the period: each
   * accrual DRAFT generates exactly once (the replay + the concurrent
   * claim loss are the graceful skips — never a second draft, the D-06
   * discipline on the standing register). */
  async runAccrualClose(input: {
    periodKey: string;
    actorId: string | null;
  }): Promise<AccrualCloseRunResult> {
    const key = requirePeriodKey(input.periodKey);
    const period = monthWindowOf(key);
    const due = await store.listDueAccrualTemplates(period.periodStart, period.periodEnd);
    const generated: { templateId: string; templateName: string; draftId: string; entryDate: string; reversalScheduledFor: string }[] = [];
    const skippedDuplicate: { templateId: string; templateName: string; periodKey: string; draftId: string | null }[] = [];
    const skipped: { templateId: string; templateName: string; reason: string }[] = [];
    for (const template of due) {
      const verdict = await this.accrueOne(input.actorId, template, { periodKey: key, ...period });
      if (verdict.kind === "GENERATED") {
        generated.push({
          templateId: template.id,
          templateName: template.name,
          draftId: verdict.draftId,
          entryDate: verdict.entryDate,
          reversalScheduledFor: nextPeriodFirstDay(verdict.entryDate),
        });
      } else if (verdict.kind === "ALREADY" || verdict.kind === "RACED") {
        // **THE GRACEFUL CONCURRENT SKIP** — the sibling's draft stands;
        // never a second accrual here.
        skippedDuplicate.push({
          templateId: template.id,
          templateName: template.name,
          periodKey: key,
          draftId: verdict.kind === "ALREADY" ? verdict.draftId : null,
        });
      } else {
        skipped.push({
          templateId: template.id,
          templateName: template.name,
          reason: verdict.reason,
        });
      }
    }
    await this.audit.record({
      action: "accounting.accrual_close_run",
      entityType: "recurring_journal",
      entityId: due[0]?.id ?? "00000000-0000-4000-8000-000000000000",
      actorId: input.actorId ?? undefined,
      after: {
        periodKey: key,
        templatesScanned: due.length,
        generatedCount: generated.length,
        skippedDuplicateCount: skippedDuplicate.length,
        skippedCount: skipped.length,
      },
    });
    return { periodKey: key, templatesScanned: due.length, generated, skippedDuplicate, skipped };
  }

  // -- the reversal leg (reverse on the first day of the next period) -------

  /** The reversal spec — **THE EXACT MIRROR**: the posted accrual's legs
   * with every direction swapped and NOTHING else touched (the same
   * accounts, the same amounts, the same analytic stamps; Σ DR = Σ CR by
   * the authoring balance floor). D-04: the spec posts through the
   * standing engine, never a direct journal INSERT. */
  private buildReversalSpec(
    pair: store.AccrualPairRow,
    entry: journalStore.JournalEntryRow,
    lines: readonly journalStore.JournalLineRow[],
  ): { spec: JournalSpec; reversalDate: string; accrualPeriodKey: string } {
    const accrualPeriodKey = periodKeyOf(pair.entryDate);
    const reversalDate = nextPeriodFirstDay(pair.entryDate);
    const mirrored: JournalLineSpec[] = lines.map((line) => ({
      accountId: line.accountId,
      // **THE MIRROR** — debits ↔ credits, legs swapped.
      direction: line.direction === "DEBIT" ? "CREDIT" : "DEBIT",
      amount: line.amount,
      partnerId: line.partnerId ?? undefined,
      itemId: line.itemId ?? undefined,
      costCenterId: line.costCenterId ?? undefined,
      projectId: line.projectId ?? undefined,
      taxCodeId: line.taxCodeId ?? undefined,
      departmentId: line.departmentId ?? undefined,
      regionId: line.regionId ?? undefined,
      channelId: line.channelId ?? undefined,
      employeeId: line.employeeId ?? undefined,
      dimensions: line.dimensions ?? undefined,
      memo: { en: line.memo ?? undefined, ar: line.memoAr ?? undefined },
    }));
    return {
      spec: {
        source: {
          docType: "recurring_journal",
          docId: pair.templateId,
          operation: reversalOperationOf(accrualPeriodKey),
        },
        entryDate: reversalDate,
        description: {
          en: `Accrual auto-reversal — ${pair.templateName} · ${accrualPeriodKey} (the exact mirror of the accrual, debits ↔ credits)`,
          ar: `عكس الاستحقاق التلقائي — ${pair.templateName} · ${accrualPeriodKey} (العكس الكامل لقيد الاستحقاق)`,
        },
        currency: entry.currencyCode,
        ...(entry.exchangeRate !== "1" ? { exchangeRate: entry.exchangeRate } : {}),
        lines: mirrored,
      },
      reversalDate,
      accrualPeriodKey,
    };
  }

  /** One reversal-leg verdict (the shared core the per-template act and
   * the period-start sweep both ride). */
  private async reverseOne(
    actorId: string | null,
    pair: store.AccrualPairRow,
  ): Promise<
    | {
        kind: "POSTED";
        journalEntryId: string;
        entryNo: string | null;
        accrualPeriodKey: string;
        reversalDate: string;
      }
    | { kind: "ALREADY"; journalEntryId: string }
    | { kind: "ORPHANED"; reason: string }
  > {
    if (pair.draftStatus !== "POSTED" || pair.postedJournalId === null) {
      // **THE ORPHAN FLOOR (BR-119)** — the reversal NEVER posts without
      // its posted accrual: the draft must first ride the standing
      // approval path to POSTED.
      return { kind: "ORPHANED", reason: `accrual still ${pair.draftStatus}` };
    }
    const accrualPeriodKey = periodKeyOf(pair.entryDate);
    // **THE REPLAY CHECK** — the engine's own INV-013 source key is the
    // reversal leg's exactly-once record.
    const standing = await journalStore.findEntryBySourceKey(
      "recurring_journal",
      pair.templateId,
      reversalOperationOf(accrualPeriodKey),
    );
    if (standing !== undefined) {
      return { kind: "ALREADY", journalEntryId: standing.id };
    }
    // **THE MIRROR** — the posted accrual's own journal lines (the
    // standing engine's reads), directions swapped.
    const entry = await journalStore.findEntryById(pair.postedJournalId);
    if (entry === undefined) {
      return { kind: "ORPHANED", reason: "the posted accrual journal is missing (an integrity anomaly)" };
    }
    const lines = await journalStore.listLines(entry.id);
    const { spec, reversalDate } = this.buildReversalSpec(pair, entry, lines);
    const result = await this.posting.post(spec, { postedBy: actorId, reversalOfId: entry.id });
    if (result.idempotentReplay) {
      // A concurrent sibling's engine call converged on the standing
      // entry (INV-013) — the graceful skip, never a second reversal.
      return { kind: "ALREADY", journalEntryId: result.journalEntryId };
    }
    // **THE PAIR STAMP** — the template's accrual/reversal journal links
    // (the 0267 §3 reversal_pair columns; the latest standing pair).
    await store.stampReversalPair({
      templateId: pair.templateId,
      accrualJournalId: entry.id,
      reversalJournalId: result.journalEntryId,
    });
    await this.audit.record({
      action: "accounting.accrual_reversal_posted",
      entityType: "recurring_journal",
      entityId: pair.templateId,
      actorId: actorId ?? undefined,
      after: {
        templateName: pair.templateName,
        accrualPeriodKey,
        accrualJournalId: entry.id,
        reversalJournalId: result.journalEntryId,
        reversalEntryNo: result.entryNo,
        reversalDate,
      },
    });
    return {
      kind: "POSTED",
      journalEntryId: result.journalEntryId,
      entryNo: result.entryNo,
      accrualPeriodKey,
      reversalDate,
    };
  }

  /** **THE PER-TEMPLATE PERIOD-START REVERSAL ACT** — the exact mirror
   * of the template's prior-period accrual, posted at the first day of
   * the run period: the replay is the typed BR-119 rejection naming the
   * standing reversal journal; the orphan (an accrual not yet POSTED)
   * is the typed BR-119 rejection naming the draft's standing status. */
  async reverseAccrualForPeriod(
    actorId: string | null,
    templateId: string,
    periodKey: string,
  ): Promise<{
    templateId: string;
    accrualPeriodKey: string;
    draftId: string;
    reversalJournalId: string;
    reversalEntryNo: string | null;
    reversalDate: string;
  }> {
    const key = requirePeriodKey(periodKey);
    const template = await store.findAccrualTemplateById(templateId);
    if (template === undefined) {
      throw new AccrualTemplateNotFoundError(templateId);
    }
    if (template.reversalMode !== "AT_CLOSE") {
      throw new AccrualTemplateInputInvalidError(
        `the recurring journal ${template.id} is not an accrual template (reversal_mode ${template.reversalMode} — the accrual family carries AT_CLOSE)`,
        { reversalMode: template.reversalMode },
      );
    }
    if (template.status !== "ACTIVE" && template.status !== "PAUSED") {
      throw new AccrualTemplateStatusInvalidError(
        template.status,
        "THE REVERSAL RUN (the run scans ACTIVE and PAUSED templates — the owed reversal is never stranded by a pause)",
      );
    }
    const prior = priorMonthWindow(key);
    const draft = await store.findAccrualDraft(templateId, prior.periodStart, prior.periodEnd);
    if (draft === undefined) {
      throw new AccrualTemplateInputInvalidError(
        `no accrual draft of ${template.name} stands for ${prior.periodKey} — nothing to reverse`,
        { templateId, periodKey: prior.periodKey },
      );
    }
    const pair: store.AccrualPairRow = {
      templateId,
      templateName: template.name,
      accrualKind: template.accrualKind,
      templateStatus: template.status,
      draftId: draft.id,
      draftStatus: draft.status,
      entryDate: draft.entryDate,
      postedJournalId: draft.postedJournalId,
      amount: null,
    };
    const verdict = await this.reverseOne(actorId, pair);
    if (verdict.kind === "ALREADY") {
      // **THE BR-119 REVERSAL-LEG REPLAY REJECTION**.
      throw new AccrualReversalAlreadyPostedError({
        templateId,
        periodKey: prior.periodKey,
        journalId: verdict.journalEntryId,
      });
    }
    if (verdict.kind === "ORPHANED") {
      // **THE BR-119 ORPHAN REJECTION** — the reversal never posts
      // without its posted accrual.
      throw new AccrualReversalOrphanedError({
        templateId,
        periodKey: prior.periodKey,
        draftId: draft.id,
        draftStatus: draft.status,
      });
    }
    return {
      templateId,
      accrualPeriodKey: verdict.accrualPeriodKey,
      draftId: draft.id,
      reversalJournalId: verdict.journalEntryId,
      reversalEntryNo: verdict.entryNo,
      reversalDate: verdict.reversalDate,
    };
  }

  /** **THE PERIOD-START REVERSAL RUN** — the first day of the period:
   * every owed reversal posts exactly once paired with its POSTED
   * accrual (the through-history scan keeps the missed pairs caught,
   * never stranded); the fresh orphans (this period's prior-month
   * accruals still awaiting the approval path) are listed BLOCKED —
   * the reversal never posts without its accrual. */
  async runAccrualReversals(input: {
    periodKey: string;
    actorId: string | null;
  }): Promise<AccrualReversalRunResult> {
    const key = requirePeriodKey(input.periodKey);
    const period = monthWindowOf(key);
    const prior = priorMonthWindow(key);
    const rows = await store.listAccrualPairsForReversal({
      periodStart: period.periodStart,
      priorStart: prior.periodStart,
      priorEnd: prior.periodEnd,
    });
    const posted: {
      templateId: string;
      templateName: string;
      accrualPeriodKey: string;
      reversalJournalId: string;
      reversalEntryNo: string | null;
      reversalDate: string;
      amount: string | null;
    }[] = [];
    const skippedDuplicate: { templateId: string; templateName: string; accrualPeriodKey: string; journalId: string }[] = [];
    const blocked: { templateId: string; templateName: string; accrualPeriodKey: string; draftStatus: string; reason: string }[] = [];
    for (const pair of rows) {
      const verdict = await this.reverseOne(input.actorId, pair);
      const accrualPeriodKey = periodKeyOf(pair.entryDate);
      if (verdict.kind === "POSTED") {
        posted.push({
          templateId: pair.templateId,
          templateName: pair.templateName,
          accrualPeriodKey: verdict.accrualPeriodKey,
          reversalJournalId: verdict.journalEntryId,
          reversalEntryNo: verdict.entryNo,
          reversalDate: verdict.reversalDate,
          amount: pair.amount,
        });
      } else if (verdict.kind === "ALREADY") {
        // **THE GRACEFUL SKIP** — the reversal leg posted exactly once
        // (the standing journal is the record); never a second leg here.
        skippedDuplicate.push({
          templateId: pair.templateId,
          templateName: pair.templateName,
          accrualPeriodKey,
          journalId: verdict.journalEntryId,
        });
      } else {
        blocked.push({
          templateId: pair.templateId,
          templateName: pair.templateName,
          accrualPeriodKey,
          draftStatus: pair.draftStatus,
          reason: verdict.reason,
        });
      }
    }
    await this.audit.record({
      action: "accounting.accrual_reversal_run",
      entityType: "recurring_journal",
      entityId: posted[0]?.templateId ?? rows[0]?.templateId ?? "00000000-0000-4000-8000-000000000000",
      actorId: input.actorId ?? undefined,
      after: {
        periodKey: key,
        pairsScanned: rows.length,
        postedCount: posted.length,
        skippedDuplicateCount: skippedDuplicate.length,
        blockedCount: blocked.length,
      },
    });
    return { periodKey: key, pairsScanned: rows.length, posted, skippedDuplicate, blocked };
  }

  // -- the close-checklist section --------------------------------------------

  /**
   * **THE CLOSE-CHECKLIST SECTION READ** — the accrual/deferral close
   * section's own data plane (§2.9's «what released, what remains, what
   * reverses tomorrow»): the pending templates (due in the closing
   * period, no accrual yet), the generated accruals (DRAFT · awaiting
   * approval · posted), and the reversals scheduled for tomorrow's
   * period (the first day of the next period — plus the overdue
   * catch-up board, the honest full history).
   */
  async closeChecklistSection(periodKey: string): Promise<AccrualChecklistSection> {
    const key = requirePeriodKey(periodKey);
    const period = monthWindowOf(key);
    const rows = await store.listAccrualChecklistRows(period);
    const owed = await store.listOwedAccrualReversals(period.periodEnd);

    const pendingTemplates: { templateId: string; name: string; accrualKind: string | null; nextRunDate: string }[] = [];
    const generated: {
      templateId: string;
      name: string;
      accrualKind: string | null;
      draftId: string;
      entryDate: string;
      draftStatus: string;
      postedJournalId: string | null;
      amount: string | null;
      reversalScheduledFor: string;
    }[] = [];
    for (const row of rows) {
      if (row.draftId === null || row.draftStatus === null) {
        // The pending template — due in the closing period, no accrual
        // draft yet (the honest surface: it never vanishes).
        if (row.templateStatus === "ACTIVE"
          && row.nextRunDate >= period.periodStart
          && row.nextRunDate <= period.periodEnd) {
          pendingTemplates.push({
            templateId: row.templateId,
            name: row.templateName,
            accrualKind: row.accrualKind,
            nextRunDate: row.nextRunDate,
          });
        }
        continue;
      }
      generated.push({
        templateId: row.templateId,
        name: row.templateName,
        accrualKind: row.accrualKind,
        draftId: row.draftId,
        entryDate: row.entryDate ?? row.nextRunDate,
        draftStatus: row.draftStatus,
        postedJournalId: row.postedJournalId,
        amount: row.amount,
        reversalScheduledFor: nextPeriodFirstDay(row.entryDate ?? row.nextRunDate),
      });
    }

    // The owed reversals partitioned by landing date: tomorrow's period
    // (the first day of the next period) vs the overdue catch-up.
    const nextPeriodKey = periodKeyOf(nextPeriodFirstDay(period.periodStart));
    const nextWindow = monthWindowOf(nextPeriodKey);
    const reversalsTomorrow: {
      templateId: string;
      name: string;
      accrualKind: string | null;
      accrualPeriodKey: string;
      draftId: string;
      accrualJournalId: string | null;
      reversalDate: string;
      amount: string | null;
    }[] = [];
    const reversalsOverdue: {
      templateId: string;
      name: string;
      accrualKind: string | null;
      accrualPeriodKey: string;
      draftId: string;
      accrualJournalId: string | null;
      reversalDate: string;
      amount: string | null;
    }[] = [];
    for (const pair of owed) {
      const reversalDate = nextPeriodFirstDay(pair.entryDate);
      const view = {
        templateId: pair.templateId,
        name: pair.templateName,
        accrualKind: pair.accrualKind,
        accrualPeriodKey: periodKeyOf(pair.entryDate),
        draftId: pair.draftId,
        accrualJournalId: pair.postedJournalId,
        reversalDate,
        amount: pair.amount,
      };
      if (reversalDate >= nextWindow.periodStart && reversalDate <= nextWindow.periodEnd) {
        reversalsTomorrow.push(view);
      } else {
        reversalsOverdue.push(view);
      }
    }

    return {
      periodKey: key,
      nextPeriodKey: periodKeyOf(nextWindow.periodStart),
      reversalDate: nextWindow.periodStart,
      pendingTemplates,
      generated,
      reversalsTomorrow,
      reversalsOverdue,
      totals: {
        templates: rows.length,
        pending: pendingTemplates.length,
        generated: generated.length,
        awaitingApproval: generated.filter(
          (row) => row.draftStatus === "DRAFT" || row.draftStatus === "PENDING_APPROVAL" || row.draftStatus === "APPROVED",
        ).length,
        posted: generated.filter((row) => row.draftStatus === "POSTED").length,
        reversalsTomorrow: reversalsTomorrow.length,
        reversalsOverdue: reversalsOverdue.length,
      },
    };
  }
}

/** The close-run sweep result. */
export interface AccrualCloseRunResult {
  periodKey: string;
  templatesScanned: number;
  generated: readonly {
    templateId: string;
    templateName: string;
    draftId: string;
    entryDate: string;
    reversalScheduledFor: string;
  }[];
  skippedDuplicate: readonly {
    templateId: string;
    templateName: string;
    periodKey: string;
    draftId: string | null;
  }[];
  skipped: readonly { templateId: string; templateName: string; reason: string }[];
}

/** The period-start reversal-run result. */
export interface AccrualReversalRunResult {
  periodKey: string;
  pairsScanned: number;
  posted: readonly {
    templateId: string;
    templateName: string;
    accrualPeriodKey: string;
    reversalJournalId: string;
    reversalEntryNo: string | null;
    reversalDate: string;
    amount: string | null;
  }[];
  skippedDuplicate: readonly {
    templateId: string;
    templateName: string;
    accrualPeriodKey: string;
    journalId: string;
  }[];
  blocked: readonly {
    templateId: string;
    templateName: string;
    accrualPeriodKey: string;
    draftStatus: string;
    reason: string;
  }[];
}

/** The close-checklist accrual section (§2.9's «what released, what
 * remains, what reverses tomorrow» fold). */
export interface AccrualChecklistSection {
  periodKey: string;
  nextPeriodKey: string;
  reversalDate: string;
  pendingTemplates: readonly {
    templateId: string;
    name: string;
    accrualKind: string | null;
    nextRunDate: string;
  }[];
  generated: readonly {
    templateId: string;
    name: string;
    accrualKind: string | null;
    draftId: string;
    entryDate: string;
    draftStatus: string;
    postedJournalId: string | null;
    amount: string | null;
    reversalScheduledFor: string;
  }[];
  reversalsTomorrow: readonly {
    templateId: string;
    name: string;
    accrualKind: string | null;
    accrualPeriodKey: string;
    draftId: string;
    accrualJournalId: string | null;
    reversalDate: string;
    amount: string | null;
  }[];
  reversalsOverdue: readonly {
    templateId: string;
    name: string;
    accrualKind: string | null;
    accrualPeriodKey: string;
    draftId: string;
    accrualJournalId: string | null;
    reversalDate: string;
    amount: string | null;
  }[];
  totals: {
    templates: number;
    pending: number;
    generated: number;
    awaitingApproval: number;
    posted: number;
    reversalsTomorrow: number;
    reversalsOverdue: number;
  };
}
